import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { ZOO_ANIMALS } from "@game/data/src/ZooAnimals"

const licensedRuntimeClipCatalog = Object.freeze({
  mode: "licensed",
  evidenceSnapshotId: "seethingswarm-animals:hub-integration-test",
  animals: Object.freeze(
    ZOO_ANIMALS.map(({ id }, index) =>
      Object.freeze({
        animalId: id,
        characterClips: Object.freeze([
          Object.freeze({
            kind: "character",
            animalId: id,
            animationId: id === "bat" ? "idle_upright" : "idle",
            relativePath: `${id}/idle.png`,
            frameWidth: 1,
            frameHeight: 1,
            frameCount: 1,
            visibleBounds: Object.freeze({
              left: 0,
              top: 0,
              width: 1,
              height: 1,
            }),
            asset: index + 1,
          }),
        ]),
        auxiliaryEffectClips: Object.freeze([]),
        referencePose: Object.freeze({
          animationId: id === "bat" ? "idle_upright" : "idle",
          frameIndex: 0,
          bounds: Object.freeze({ left: 0, top: 0, width: 1, height: 1 }),
          anchor: Object.freeze({ x: 0.5, y: 1 }),
        }),
      }),
    ),
  ),
  characterClipCount: ZOO_ANIMALS.length,
  auxiliaryEffectClipCount: 0,
}) satisfies SeethingSwarmRuntimeClipCatalog<number>

export default licensedRuntimeClipCatalog
