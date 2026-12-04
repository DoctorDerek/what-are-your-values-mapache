import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, resolve } from "node:path"
import { expect, it, vi } from "vitest"
import runGhostAssetArchiveCreatorCli from "./createGhostAssetArchive.cli"
import {
  decryptHeroes99Assets,
  getHeroes99AssetCustodyPaths,
} from "./Heroes99AssetCustody"
import {
  getSeethingSwarmAssetCustodyPaths,
  SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME,
} from "./SeethingSwarmAssetCustody"

it("recovers Heroes99 animation and portrait custody from a verified archive after an incomplete replacement fails", async () => {
  const repositoryRoot = await mkdtemp(
    resolve(tmpdir(), "wayvm-heroes99-author-"),
  )
  try {
    const hero = getHeroes99AssetCustodyPaths(repositoryRoot)
    const animal = getSeethingSwarmAssetCustodyPaths(repositoryRoot)
    const environment = {
      [SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME]:
        " synthetic test key ",
    }
    const sources = [
      ["animated/skin/skin_c1.png", Buffer.from([0, 19, 255])],
      ["portrait/base/base_c1.png", Buffer.from([1, 27, 0])],
      ["portrait/hair/extra.png", Buffer.from([255, 41, 0])],
    ] as const
    for (const [name, bytes] of sources) {
      const path = resolve(hero.custodyDirectory, name)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, bytes)
    }
    const animalBytes = Buffer.from("original sibling fixture")
    await mkdir(animal.ghostAssetsDirectory, { recursive: true })
    await writeFile(animal.archivePath, animalBytes)

    const writeStatus = vi.fn()
    const options = {
      bundleArguments: ["--bundle=heroes99"],
      environment,
      repositoryRoot,
      writeStatus,
    }
    await expect(
      runGhostAssetArchiveCreatorCli(options),
    ).resolves.toMatchObject({ fileCount: sources.length })
    const workingArchive = await readFile(hero.archivePath)
    await unlink(resolve(hero.custodyDirectory, "portrait/base/base_c1.png"))
    await expect(runGhostAssetArchiveCreatorCli(options)).rejects.toThrow(
      "missing required files",
    )
    expect(writeStatus).toHaveBeenCalledTimes(1)
    expect(await readFile(hero.archivePath)).toEqual(workingArchive)
    expect(await readFile(animal.archivePath)).toEqual(animalBytes)
    expect((await readdir(animal.ghostAssetsDirectory)).sort()).toEqual([
      "heroes99-assets.zip",
      "seethingswarm-assets.zip",
    ])

    await rename(
      hero.custodyDirectory,
      resolve(repositoryRoot, "original-hero-sources"),
    )
    await decryptHeroes99Assets(repositoryRoot, environment)
    for (const [name, bytes] of sources)
      expect(await readFile(resolve(hero.custodyDirectory, name))).toEqual(
        bytes,
      )
  } finally {
    await rm(repositoryRoot, { recursive: true, force: true })
  }
})
