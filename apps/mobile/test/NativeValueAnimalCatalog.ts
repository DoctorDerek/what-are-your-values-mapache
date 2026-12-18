import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { ZOO_ANIMALS } from "@game/data/src/ZooAnimals"

const licensedRuntimeClipCatalog = Object.freeze({
  mode: "licensed",
  evidenceSnapshotId: "seethingswarm-animals:hub-integration-test",
  animals: Object.freeze(
    ZOO_ANIMALS.map(({ id }, index) => {
      const { width, height } =
        id === "tigerpack" ? { width: 55, height: 29 } : { width: 1, height: 1 }
      const bounds = Object.freeze({ left: 0, top: 0, width, height })
      return Object.freeze({
        animalId: id,
        characterClips: Object.freeze([
          Object.freeze({
            kind: "character",
            animalId: id,
            animationId: id === "bat" ? "idle_upright" : "idle",
            relativePath: `${id}/idle.png`,
            frameWidth: width,
            frameHeight: height,
            frameCount: 1,
            visibleBounds: bounds,
            asset: index + 1,
          }),
        ]),
        auxiliaryEffectClips: Object.freeze([]),
        referencePose: Object.freeze({
          animationId: id === "bat" ? "idle_upright" : "idle",
          frameIndex: 0,
          bounds,
          anchor: Object.freeze({ x: width / 2, y: height }),
        }),
      })
    }),
  ),
  characterClipCount: ZOO_ANIMALS.length,
  auxiliaryEffectClipCount: 0,
}) satisfies SeethingSwarmRuntimeClipCatalog<number>

export default licensedRuntimeClipCatalog
