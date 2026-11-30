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
import {
  CHARACTER_ART_HEADER_BYTES,
  characterArtMember,
} from "#game/data/src/CharacterArtDelivery"
import sharp from "sharp"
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
it("directly decodes exact WebP pixels and deduplicates identical images across releases", async () => {
  const animal = join(root, "apps/web/generated/seethingswarm/assets/bat.png")
  const picker = join(root, "apps/web/generated/heroes99/choices.png")
  const art = Buffer.from([3, 17, 70, 0, 101, 89, 5, 127, 0, 23, 61, 255])
  const raw = { width: 3, height: 1, channels: 4 } as const
  const png = await sharp(art, { raw }).png().toBuffer()
  await Promise.all([writeFile(animal, png), writeFile(picker, png)])
  await prepareWebCharacterArt(root)
  const { digest, count } = await readRelease()
  expect(count).toBe(2)
  const published = join(root, "apps/web/public/generated/character-art")
  const packed = await readFile(join(published, digest + ".pack"))
  expect(createHash("sha256").update(packed).digest("hex")).toBe(digest)
  const start = CHARACTER_ART_HEADER_BYTES + packed.readUInt32LE()
  const member = packed.subarray(start)
  const entries: unknown = JSON.parse(
    packed.toString("utf8", CHARACTER_ART_HEADER_BYTES, start),
  )
  expect(entries).toEqual([
    [characterArtMember("animals", "assets/bat.png"), 0, member.length],
    [characterArtMember("heroes", "choices.png"), 0, member.length],
  ])
  expect(await sharp(member).metadata()).toMatchObject({
    format: "webp",
    width: 3,
    height: 1,
  })
  expect(await sharp(member).ensureAlpha().raw().toBuffer()).toEqual(art)
  await prepareWebCharacterArt(root)
  expect(await readRelease()).toEqual({ digest, count })
  const changed = await sharp(Buffer.alloc(art.length, 255), { raw })
    .png()
    .toBuffer()
  await writeFile(picker, changed)
  await prepareWebCharacterArt(root)
  expect((await readRelease()).digest).not.toBe(digest)
  expect(await readdir(published)).toHaveLength(1)
  await Promise.all([rm(animal), rm(picker)])
  await prepareWebCharacterArt(root)
  expect(await readRelease()).toEqual({ digest: "", count: 0 })
  expect(await readdir(published)).toEqual([])
})
