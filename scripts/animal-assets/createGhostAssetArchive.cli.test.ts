import { resolve } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  getHeroes99AssetCustodyPaths,
  HEROES99_ARCHIVE_CONTRACT,
} from "./Heroes99AssetCustody"
import {
  getSeethingSwarmAssetCustodyPaths,
  SEETHING_SWARM_ARCHIVE_CONTRACT,
  SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME,
} from "./SeethingSwarmAssetCustody"

const dependencyMocks = vi.hoisted(() => ({
  createArchive: vi.fn(),
}))

vi.mock("./GhostAssetArchiveCreator", () => ({
  createGhostAssetArchive: dependencyMocks.createArchive,
}))

const ORIGINAL_ARGUMENTS = process.argv
const DIRECT_ENTRY_PATH = resolve(
  process.cwd(),
  "scripts/animal-assets/createGhostAssetArchive.cli.ts",
)
const SYNTHETIC_KEY = "synthetic-direct-execution-key"

afterEach(() => {
  process.argv = ORIGINAL_ARGUMENTS
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  dependencyMocks.createArchive.mockReset()
  vi.resetModules()
})

describe("licensed archive creator direct execution", () => {
  it.each([
    {
      label: "the established animal default",
      args: [],
      contract: SEETHING_SWARM_ARCHIVE_CONTRACT,
      paths: getSeethingSwarmAssetCustodyPaths(process.cwd()),
      filename: "seethingswarm-assets.zip",
    },
    {
      label: "explicit animal selection",
      args: ["--bundle=seethingswarm"],
      contract: SEETHING_SWARM_ARCHIVE_CONTRACT,
      paths: getSeethingSwarmAssetCustodyPaths(process.cwd()),
      filename: "seethingswarm-assets.zip",
    },
    {
      label: "explicit Heroes99 selection",
      args: ["--bundle=heroes99"],
      contract: HEROES99_ARCHIVE_CONTRACT,
      paths: getHeroes99AssetCustodyPaths(process.cwd()),
      filename: "heroes99-assets.zip",
    },
  ])(
    "uses the matching contract and destination for $label",
    async ({ args, contract, paths, filename }) => {
      process.argv = [
        ...ORIGINAL_ARGUMENTS.slice(0, 2),
        DIRECT_ENTRY_PATH,
        ...args,
      ]
      vi.stubEnv(
        SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME,
        SYNTHETIC_KEY,
      )
      dependencyMocks.createArchive.mockResolvedValue({
        fileCount: 4,
        totalSize: 128,
      })
      const write = vi
        .spyOn(process.stdout, "write")
        .mockImplementation(() => true)

      await import("./createGhostAssetArchive.cli")

      expect(dependencyMocks.createArchive).toHaveBeenCalledExactlyOnceWith({
        contract,
        archivePath: paths.archivePath,
        assetKey: SYNTHETIC_KEY,
        custodyDirectory: paths.custodyDirectory,
      })
      expect(write).toHaveBeenCalledWith(
        `Created and verified ${filename} with 4 licensed custody files.\n`,
      )
    },
  )

  it.each([
    { args: ["--bundle=unknown"] },
    { args: ["--bundle=heroes99", "--bundle=seethingswarm"] },
    { args: ["--bundle=heroes99", "--bundle=heroes99"] },
  ])("rejects $args before opening either archive", async ({ args }) => {
    process.argv = [
      ...ORIGINAL_ARGUMENTS.slice(0, 2),
      DIRECT_ENTRY_PATH,
      ...args,
    ]
    vi.stubEnv(SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME, undefined)
    await expect(import("./createGhostAssetArchive.cli")).rejects.toThrow(
      "Choose one bundle: --bundle=seethingswarm or --bundle=heroes99.",
    )
    expect(dependencyMocks.createArchive).not.toHaveBeenCalled()
  })
})
