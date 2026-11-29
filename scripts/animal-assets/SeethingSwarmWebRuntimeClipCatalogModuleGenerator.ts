import { characterArtMember } from "#game/data/src/CharacterArtDelivery"
import type { SeethingSwarmRuntimeClipCatalog } from "#game/data/src/SeethingSwarmRuntimeClipCatalog"
import {
  generateSeethingSwarmTypographyOnlyRuntimeClipCatalogModule,
  serializeSeethingSwarmLicensedRuntimeClipCatalog,
} from "./SeethingSwarmRuntimeClipCatalogModuleGenerator"

const WEB_RUNTIME_CLIP_CATALOG_EXPORT_NAME =
  "SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG"

export function generateSeethingSwarmWebRuntimeClipCatalogModule(
  catalog: SeethingSwarmRuntimeClipCatalog<string>,
  arrival?: { path: string; source: string },
) {
  if (catalog.mode === "typography-only") {
    return generateSeethingSwarmTypographyOnlyRuntimeClipCatalogModule(
      WEB_RUNTIME_CLIP_CATALOG_EXPORT_NAME,
    )
  }

  const catalogLines = serializeSeethingSwarmLicensedRuntimeClipCatalog(
    catalog,
    (clip) =>
      JSON.stringify({
        src:
          arrival?.path === clip.relativePath
            ? arrival.source
            : characterArtMember("animals", `assets/${clip.relativePath}`),
        width: clip.frameWidth * clip.frameCount,
        height: clip.frameHeight,
      }),
  )
  const licensedCatalogLines = [
    ...catalogLines.slice(0, -1),
    `${catalogLines.at(-1)!} satisfies SeethingSwarmLicensedRuntimeClipCatalog<StaticImageData>`,
  ]

  return `${[
    'import type { SeethingSwarmLicensedRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"',
    'import type { StaticImageData } from "next/image"',
    "",
    `export const ${WEB_RUNTIME_CLIP_CATALOG_EXPORT_NAME} = ${licensedCatalogLines[0]}`,
    ...licensedCatalogLines.slice(1),
    "",
  ].join("\n")}`
}
