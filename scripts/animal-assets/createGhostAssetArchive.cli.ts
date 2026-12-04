import { basename, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { createGhostAssetArchive } from "./GhostAssetArchiveCreator"
import {
  getHeroes99AssetCustodyPaths,
  HEROES99_ARCHIVE_CONTRACT,
} from "./Heroes99AssetCustody"
import {
  getSeethingSwarmAssetCustodyPaths,
  getSeethingSwarmAssetKey,
  SEETHING_SWARM_ARCHIVE_CONTRACT,
  SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME,
  type SeethingSwarmAssetEnvironment,
} from "./SeethingSwarmAssetCustody"

type ArchiveCreatorCliOptions = {
  bundleArguments?: readonly string[]
  environment?: SeethingSwarmAssetEnvironment
  repositoryRoot?: string
  writeStatus?: (message: string) => unknown
}

function selectArchiveTarget(
  repositoryRoot: string,
  bundleArguments: readonly string[],
) {
  const [bundle = "--bundle=seethingswarm"] = bundleArguments
  if (bundleArguments.length <= 1) {
    if (bundle === "--bundle=seethingswarm")
      return {
        contract: SEETHING_SWARM_ARCHIVE_CONTRACT,
        paths: getSeethingSwarmAssetCustodyPaths(repositoryRoot),
      }
    if (bundle === "--bundle=heroes99")
      return {
        contract: HEROES99_ARCHIVE_CONTRACT,
        paths: getHeroes99AssetCustodyPaths(repositoryRoot),
      }
  }
  throw new Error(
    "Choose one bundle: --bundle=seethingswarm or --bundle=heroes99.",
  )
}

export default async function runGhostAssetArchiveCreatorCli({
  bundleArguments = [],
  environment = process.env,
  repositoryRoot = process.cwd(),
  writeStatus = (message) => process.stdout.write(message),
}: ArchiveCreatorCliOptions = {}) {
  const { contract, paths } = selectArchiveTarget(
    repositoryRoot,
    bundleArguments,
  )
  const assetKey = getSeethingSwarmAssetKey(environment)
  if (!assetKey)
    throw new Error(
      `${SEETHING_SWARM_ASSET_KEY_ENVIRONMENT_VARIABLE_NAME} is required to create the protected archive.`,
    )

  const result = await createGhostAssetArchive({
    contract,
    archivePath: paths.archivePath,
    assetKey,
    custodyDirectory: paths.custodyDirectory,
  })
  writeStatus(
    `Created and verified ${basename(paths.archivePath)} with ${result.fileCount} licensed custody files.\n`,
  )
  return result
}

const directEntryPath = process.argv[2] ? resolve(process.argv[2]) : ""
if (directEntryPath === fileURLToPath(import.meta.url))
  await runGhostAssetArchiveCreatorCli({
    bundleArguments: process.argv.slice(3),
  })
