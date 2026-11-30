import { createHash, randomUUID } from "node:crypto"
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { join, resolve } from "node:path"
import {
  CHARACTER_ART_HEADER_BYTES,
  CHARACTER_ART_ROOT,
  characterArtMember,
} from "#game/data/src/CharacterArtDelivery"
import encodeWebCharacterImage from "./encodeWebCharacterImage"

async function listMembers(
  root: string,
  family: "animals" | "heroes",
  prefix = "",
): Promise<{ key: string; file: string }[]> {
  const entries = await readdir(join(root, prefix), { withFileTypes: true })
  const members: { key: string; file: string }[] = []
  for (const entry of entries) {
    const path = prefix + entry.name
    if (entry.isDirectory())
      members.push(...(await listMembers(root, family, path + "/")))
    else if (entry.isFile() && path.endsWith(".png"))
      members.push({
        key: characterArtMember(family, path),
        file: join(root, path),
      })
  }
  return members
}

export default async function prepareWebCharacterArt(repositoryRoot: string) {
  const app = resolve(repositoryRoot, "apps/web")
  const members = [
    ...(await listMembers(join(app, "generated/seethingswarm"), "animals")),
    ...(await listMembers(join(app, "generated/heroes99"), "heroes")),
  ].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const index: [string, number, number][] = []
  const chunks: Buffer[] = []
  const offsets = new Map<string, number>()
  let nextOffset = 0
  for (const { key, file } of members) {
    const bytes = await encodeWebCharacterImage(
      await readFile(file),
      key.startsWith(characterArtMember("heroes", "layers/")),
    )
    const digest = createHash("sha256").update(bytes).digest("hex")
    let offset = offsets.get(digest)
    if (offset === undefined) {
      offset = nextOffset
      offsets.set(digest, offset)
      chunks.push(bytes)
      nextOffset += bytes.length
    }
    index.push([key, offset, bytes.length])
  }

  const output = join(app, "public", CHARACTER_ART_ROOT.slice(1))
  const bindings = join(app, "generated/character-art")
  await mkdir(output, { recursive: true })
  await mkdir(bindings, { recursive: true })
  let digest = ""
  if (index.length) {
    const table = Buffer.from(JSON.stringify(index))
    const header = Buffer.alloc(CHARACTER_ART_HEADER_BYTES)
    header.writeUInt32LE(table.length)
    const pack = Buffer.concat([header, table, ...chunks])
    digest = createHash("sha256").update(pack).digest("hex")
    const temporary = join(output, digest + "." + randomUUID() + ".tmp")
    try {
      await writeFile(temporary, pack, { flag: "wx" })
      await rename(temporary, join(output, digest + ".pack"))
    } finally {
      await rm(temporary, { force: true })
    }
  }
  const binding = join(bindings, "release.json")
  const temporary = binding + "." + randomUUID() + ".tmp"
  try {
    await writeFile(
      temporary,
      JSON.stringify({ digest, count: index.length }) + "\n",
      { flag: "wx" },
    )
    await rename(temporary, binding)
  } finally {
    await rm(temporary, { force: true })
  }
  for (const entry of await readdir(output)) {
    if (/^[a-f0-9]{64}\.pack$/.test(entry) && entry !== digest + ".pack")
      await rm(join(output, entry), { force: true })
  }
}
