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
  const data = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).blob()
  const header = await data.slice(0, CHARACTER_ART_HEADER_BYTES).arrayBuffer()
  const start =
    CHARACTER_ART_HEADER_BYTES + new DataView(header).getUint32(0, true)
  if (start > data.size) throw new Error("Invalid character art index length")
  const index: unknown = JSON.parse(
    await data.slice(CHARACTER_ART_HEADER_BYTES, start).text(),
  )
  if (!Array.isArray(index) || index.length !== count)
    throw new Error("Invalid character art index")
  const members = new Map<string, { start: number; end: number }>()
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
      start + offset + length > data.size
    )
      throw new Error("Invalid character art bounds")
    members.set(key, { start: start + offset, end: start + offset + length })
  }
  return (source: string) => {
    const range = members.get(source)
    return range && data.slice(range.start, range.end, "image/png")
  }
}
