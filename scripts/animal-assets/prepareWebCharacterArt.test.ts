import { createHash } from "node:crypto"
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import {
  CHARACTER_ART_HEADER_BYTES,
  characterArtMember,
} from "#game/data/src/CharacterArtDelivery"
import { afterEach, beforeEach, expect, it } from "vitest"
import prepareWebCharacterArt from "./prepareWebCharacterArt"

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "values-character-art-"))
  await mkdir(join(root, "apps/web/generated/heroes99/layers"), {
    recursive: true,
  })
  await mkdir(join(root, "apps/web/generated/seethingswarm/assets"), {
    recursive: true,
  })
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})
const readRelease = async () => {
  const release: { digest: string; count: number } = JSON.parse(
    await readFile(
      join(root, "apps/web/generated/character-art/release.json"),
      "utf8",
    ),
  )
  return release
}
it("reads the original bytes independently and deduplicates identical members across releases", async () => {
  const animal = join(root, "apps/web/generated/seethingswarm/assets/bat.png")
  const hero = join(root, "apps/web/generated/heroes99/layers/skin.png")
  const art = Buffer.from("original fixture bytes")
  await Promise.all([writeFile(animal, art), writeFile(hero, art)])
  await prepareWebCharacterArt(root)
  const { digest, count } = await readRelease()
  expect(count).toBe(2)
  const published = join(root, "apps/web/public/generated/character-art")
  const packed = await readFile(join(published, digest + ".pack"))
  expect(createHash("sha256").update(packed).digest("hex")).toBe(digest)
  const unpacked = gunzipSync(packed)
  const start = CHARACTER_ART_HEADER_BYTES + unpacked.readUInt32LE()
  const entries: unknown = JSON.parse(
    unpacked.toString("utf8", CHARACTER_ART_HEADER_BYTES, start),
  )
  expect(entries).toEqual([
    [characterArtMember("animals", "assets/bat.png"), 0, art.length],
    [characterArtMember("heroes", "layers/skin.png"), 0, art.length],
  ])
  expect(unpacked.subarray(start)).toEqual(art)
  await prepareWebCharacterArt(root)
  expect(await readRelease()).toEqual({ digest, count })
  await writeFile(hero, "changed source")
  await prepareWebCharacterArt(root)
  expect((await readRelease()).digest).not.toBe(digest)
  expect(await readdir(published)).toHaveLength(1)
  await Promise.all([rm(animal), rm(hero)])
  await prepareWebCharacterArt(root)
  expect(await readRelease()).toEqual({ digest: "", count: 0 })
  expect(await readdir(published)).toEqual([])
})
