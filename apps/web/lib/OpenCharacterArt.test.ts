import { createHash } from "node:crypto"
import {
  CHARACTER_ART_HEADER_BYTES,
  characterArtMember,
} from "@game/data/src/CharacterArtDelivery"
import { afterEach, expect, it, vi } from "vitest"
import openCharacterArt from "@/lib/OpenCharacterArt"

afterEach(() => vi.restoreAllMocks())

it("opens the last indexed member when offline Blob text reads are unavailable", async () => {
  vi.spyOn(Blob.prototype, "text").mockRejectedValue(
    new DOMException("Offline blob read", "NotReadableError"),
  )
  const first = characterArtMember("animals", "first.png")
  const last = characterArtMember("heroes", "last.png")
  const table = new TextEncoder().encode(
    JSON.stringify([
      [first, 0, 2],
      [last, 2, 3],
    ]),
  )
  const start = CHARACTER_ART_HEADER_BYTES + table.length
  const pack = new Uint8Array(start + 5)
  new DataView(pack.buffer).setUint32(0, table.length, true)
  pack.set(table, CHARACTER_ART_HEADER_BYTES)
  pack.set([7, 8, 0, 128, 255], start)
  const digest = createHash("sha256").update(pack).digest("hex")
  const find = await openCharacterArt(pack.buffer, digest, 2)
  expect(find(last)).toBe("data:image/webp;base64,AID/")
  expect(find("missing")).toBeUndefined()
  pack[start] = 0
  await expect(openCharacterArt(pack.buffer, digest, 2)).rejects.toThrow(
    "integrity",
  )
})
