import {
  CHARACTER_ART_HEADER_BYTES,
  CHARACTER_ART_MEMBER_PREFIX,
} from "@game/data/src/CharacterArtDelivery"

export default async function openCharacterArt(
  bytes: ArrayBuffer,
  digest: string,
  count: number,
) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  if (
    Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("") !==
    digest
  )
    throw new Error("Character art release integrity changed")
  if (bytes.byteLength < CHARACTER_ART_HEADER_BYTES)
    throw new Error("Invalid character art header")
  const indexLength = new DataView(bytes).getUint32(0, true)
  const start = CHARACTER_ART_HEADER_BYTES + indexLength
  if (start > bytes.byteLength)
    throw new Error("Invalid character art index length")
  const index: unknown = JSON.parse(
    new TextDecoder().decode(
      new Uint8Array(bytes, CHARACTER_ART_HEADER_BYTES, indexLength),
    ),
  )
  if (!Array.isArray(index) || index.length !== count)
    throw new Error("Invalid character art index")
  const members = new Map<
    string,
    { start: number; length: number; url?: string }
  >()
  for (const entry of index) {
    if (!Array.isArray(entry) || entry.length !== 3)
      throw new Error("Invalid character art entry")
    const [key, offset, length]: unknown[] = entry
    if (
      typeof key !== "string" ||
      !key.startsWith(CHARACTER_ART_MEMBER_PREFIX) ||
      members.has(key) ||
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 1 ||
      start + offset + length > bytes.byteLength
    )
      throw new Error("Invalid character art bounds")
    members.set(key, { start: start + offset, length })
  }
  return (source: string) => {
    const range = members.get(source)
    if (!range) return undefined
    if (!range.url) {
      const image = new Uint8Array(bytes, range.start, range.length)
      const base64 =
        typeof image.toBase64 === "function"
          ? image.toBase64()
          : btoa(
              Array.from(image, (byte) => String.fromCharCode(byte)).join(""),
            )
      range.url = `data:image/webp;base64,${base64}`
    }
    return range.url
  }
}
