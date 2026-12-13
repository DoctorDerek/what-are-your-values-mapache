import { characterArtMember } from "@game/data/src/CharacterArtDelivery"
import type { SeethingSwarmLicensedRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { createInitialBattleCycle } from "@game/machines/src/BattleCycle"
import { projectScheduledPair } from "@game/machines/src/PairScheduler"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { StaticImageData } from "next/image"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import CharacterArtProvider from "@/components/CharacterArtProvider"
import SeethingSwarmAssetPreparation, {
  usePreparedSeethingSwarmBattle,
} from "@/components/SeethingSwarmAssetPreparation"
import SeethingSwarmBattleStage from "@/components/SeethingSwarmBattleStage"
import { createSeethingSwarmBattleStageTestCatalog } from "@/components/SeethingSwarmBattleStage.test-fixture"
import openCharacterArt from "@/lib/OpenCharacterArt"

vi.mock("@/generated/character-art/release.json", () => ({
  default: { digest: "battle-fixture", count: 1 },
}))
vi.mock("@/lib/WaitForCharacterArtPaint", () => ({ default: async () => {} }))
vi.mock("@/lib/OpenCharacterArt", () => ({ default: vi.fn() }))

const cycle = createInitialBattleCycle("prepared-before-intent")
const battle = {
  pair: projectScheduledPair(cycle.activeDeck, cycle.scheduler).pair,
  scheduler: cycle.scheduler,
}
const catalog = createSeethingSwarmBattleStageTestCatalog(battle)

beforeEach(() =>
  vi
    .spyOn(HTMLImageElement.prototype, "complete", "get")
    .mockReturnValue(false),
)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function PreparedBattleTrial({
  clips = catalog,
}: {
  clips?: SeethingSwarmLicensedRuntimeClipCatalog<StaticImageData>
}) {
  const ready = usePreparedSeethingSwarmBattle(battle, clips)
  const [requested, setRequested] = useState(false)
  return requested && ready ? (
    <SeethingSwarmBattleStage
      battle={battle}
      runtimeClipCatalog={clips}
      isNextBattleReady={false}
      winnerId={null}
      shouldReduceMotion
      onResultAnimationComplete={() => undefined}
    >
      {({ first, second }) => (
        <>
          {first(false)}
          {second(false)}
        </>
      )}
    </SeethingSwarmBattleStage>
  ) : (
    <button onClick={() => setRequested(true)}>Battle</button>
  )
}

describe("prepared animal presentation", () => {
  it("requests selected sprites before intent and reveals decoded animals without a placeholder frame", async () => {
    const { container } = render(
      <SeethingSwarmAssetPreparation>
        <PreparedBattleTrial />
      </SeethingSwarmAssetPreparation>,
    )
    const preparedImages = [
      ...container.querySelectorAll<HTMLImageElement>("[hidden] img"),
    ]
    expect(preparedImages.length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole("button", { name: "Battle" }))
    expect(screen.getByRole("button", { name: "Battle" })).toBeVisible()
    expect(container.querySelector("[data-battle-stage-state]")).toBeNull()
    for (const image of preparedImages) {
      Object.defineProperty(image, "decode", {
        value: vi.fn(async () => undefined),
      })
      await act(async () => fireEvent.load(image))
    }
    await waitFor(() =>
      expect(
        container.querySelectorAll('[data-battle-active-clip="true"]'),
      ).toHaveLength(2),
    )
    expect(container.querySelector("[data-placeholder-playback]")).toBeNull()
    for (const animal of container.querySelectorAll(
      '[data-battle-active-clip="true"]',
    ))
      expect(animal).toBeVisible()
  })

  it.each(["missing", "undecodable"] as const)(
    "restores the available animal when the other animal's art is %s after reconnect",
    async (fault) => {
      const clips = {
        ...catalog,
        animals: catalog.animals.map((animal) => ({
          ...animal,
          characterClips: animal.characterClips.map((clip) => ({
            ...clip,
            asset: {
              ...clip.asset,
              src: characterArtMember("animals", clip.relativePath),
            },
          })),
        })),
      }
      const [available, broken] = clips.animals
      const brokenDirectory = `${broken.animalId}/`
      vi.mocked(openCharacterArt).mockResolvedValueOnce((source) =>
        fault === "missing" &&
        source.startsWith(characterArtMember("animals", brokenDirectory))
          ? undefined
          : `/test-assets/${source}`,
      )
      const first = Promise.withResolvers<Response>()
      const fetchPack = vi
        .fn<typeof fetch>()
        .mockReturnValueOnce(first.promise)
        .mockRejectedValueOnce(new Error("connection still down"))
        .mockResolvedValueOnce(new Response(Uint8Array.of(1)))
      vi.stubGlobal("fetch", fetchPack)
      const { container } = render(
        <CharacterArtProvider>
          <SeethingSwarmAssetPreparation>
            <PreparedBattleTrial clips={clips} />
          </SeethingSwarmAssetPreparation>
        </CharacterArtProvider>,
      )
      fireEvent.click(screen.getByRole("button", { name: "Battle" }))
      await waitFor(() => expect(fetchPack).toHaveBeenCalledOnce())
      fireEvent(window, new Event("online"))
      await act(async () => first.reject(new Error("offline")))
      await waitFor(() => expect(fetchPack).toHaveBeenCalledTimes(2))
      expect(
        container.querySelectorAll("[data-placeholder-playback]"),
      ).toHaveLength(2)

      await act(async () => {
        fireEvent(window, new Event("online"))
      })
      const images =
        container.querySelectorAll<HTMLImageElement>("[hidden] img")
      expect(images.length).toBeGreaterThan(0)
      for (const image of images) {
        const brokenImage = image.dataset.clip?.startsWith(brokenDirectory)
        Object.defineProperty(image, "decode", {
          value: async () => {
            if (brokenImage) throw new Error("Invalid image")
          },
        })
        await act(async () => fireEvent.load(image))
      }
      expect(
        container.querySelector(
          `[data-animal-id="${available.animalId}"] [data-battle-active-clip="true"]`,
        ),
      ).toBeVisible()
      expect(
        container.querySelector(
          `[data-animal-id="${broken.animalId}"] [data-placeholder-playback]`,
        ),
      ).toBeVisible()
      expect(fetchPack).toHaveBeenCalledTimes(3)
    },
  )

  it("settles broken assets into the actual no-art fallback instead of waiting forever", async () => {
    const { container } = render(
      <SeethingSwarmAssetPreparation>
        <PreparedBattleTrial />
      </SeethingSwarmAssetPreparation>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Battle" }))
    for (const image of container.querySelectorAll("[hidden] img"))
      await act(async () => fireEvent.error(image))
    await waitFor(() =>
      expect(
        container.querySelectorAll("[data-placeholder-playback]"),
      ).toHaveLength(2),
    )
    expect(screen.queryByRole("button", { name: "Battle" })).toBeNull()
  })
})
