import type {
  PreparedValuesCard,
  PrepareValuesCard,
} from "@game/data/src/ValuesCard"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createActor, waitFor } from "xstate"
import {
  VALUES_CARD_PREPARATION_TIMEOUT_MS,
  valuesCardShareMachine,
} from "./ValuesCardShareMachine"

function artifact(): PreparedValuesCard {
  return {
    format: "gif",
    characterTargets: [],
    previewUri: "card.gif",
    stillPreviewUri: "card.png",
    byteLength: 123,
    canShare: true,
    save: vi.fn(async () => "saved" as const),
    share: vi.fn(async () => "handed-off" as const),
    dispose: vi.fn(),
  }
}
afterEach(() => vi.useRealTimers())

describe("values-card share lifecycle", () => {
  it("keeps the first frame visible, rejects superseded frames, and delivers only the finished file", async () => {
    const jobs: Parameters<PrepareValuesCard>[0][] = []
    const result = Promise.withResolvers<PreparedValuesCard>()
    const started = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    const actor = createActor(valuesCardShareMachine, {
      input: {
        prepare: (options) => {
          jobs.push(options)
          if (jobs.length === 1) {
            started.resolve()
            return new Promise<PreparedValuesCard>(() => {})
          }
          second.resolve()
          return result.promise
        },
      },
    }).start()
    await started.promise
    const initial = artifact(),
      stale = artifact(),
      next = artifact(),
      file = artifact()
    jobs[0]!.onPreview!(initial)
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "save" })
    expect(actor.getSnapshot().matches("Preparing")).toBe(true)
    expect(actor.getSnapshot().context.preview).toBe(initial)
    expect(initial.save).not.toHaveBeenCalled()
    actor.send({ type: "CARD_SHARE.LEVELS", includeLevels: false })
    await second.promise
    jobs[0]!.onPreview!(stale)
    expect(stale.dispose).toHaveBeenCalledOnce()
    expect(actor.getSnapshot().context.preview).toBe(initial)
    jobs[1]!.onPreview!(next)
    expect(initial.dispose).toHaveBeenCalledOnce()
    result.resolve(file)
    await waitFor(actor, (state) => state.matches("Ready"))
    expect(next.dispose).toHaveBeenCalledOnce()
    expect(actor.getSnapshot().context.artifact).toBe(file)
    actor.send({ type: "CARD_SHARE.CLOSE" })
    expect(file.dispose).toHaveBeenCalledOnce()
  })

  it("defaults to GIF, delivers only on request, and releases a replaced artifact", async () => {
    const first = artifact()
    const next = artifact()
    const replacement = Promise.withResolvers<PreparedValuesCard>()
    const prepare = vi
      .fn<PrepareValuesCard>()
      .mockResolvedValueOnce(first)
      .mockReturnValueOnce(replacement.promise)
    const actor = createActor(valuesCardShareMachine, {
      input: { prepare },
    }).start()
    await waitFor(actor, (state) => state.matches("Ready"))
    expect(prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        format: "gif",
        includeHero: true,
        includeLevels: true,
      }),
    )
    expect(first.save).not.toHaveBeenCalled()
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "save" })
    await waitFor(actor, (state) => state.context.outcome === "saved")
    actor.send({ type: "CARD_SHARE.LEVELS", includeLevels: false })
    expect(actor.getSnapshot().context.artifact).toBe(first)
    expect(first.dispose).not.toHaveBeenCalled()
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "share" })
    expect(first.share).not.toHaveBeenCalled()
    replacement.resolve(next)
    await waitFor(actor, (state) => state.matches("Ready"))
    expect(first.dispose).toHaveBeenCalledOnce()
    expect(prepare).toHaveBeenLastCalledWith(
      expect.objectContaining({
        format: "gif",
        includeHero: true,
        includeLevels: false,
      }),
    )
    actor.send({ type: "CARD_SHARE.CLOSE" })
    expect(next.dispose).toHaveBeenCalledOnce()
    actor.stop()
  })

  it("retains format and hero choice after a preparation failure, and permits retry", async () => {
    const prepare = vi
      .fn<PrepareValuesCard>()
      .mockRejectedValueOnce(new Error("Missing art"))
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(artifact())
    const actor = createActor(valuesCardShareMachine, {
      input: { prepare },
    }).start()
    await waitFor(actor, (state) => state.matches("Failed"))
    actor.send({ type: "CARD_SHARE.HERO", includeHero: false })
    await waitFor(actor, (state) => state.matches("Failed"))
    expect(actor.getSnapshot().context.error).toBe("Offline")
    actor.send({ type: "CARD_SHARE.RETRY" })
    await waitFor(actor, (state) => state.matches("Ready"))
    expect(prepare).toHaveBeenLastCalledWith(
      expect.objectContaining({ includeHero: false }),
    )
    actor.send({ type: "CARD_SHARE.CLOSE" })
    actor.stop()
  })

  it("keeps the ready file after delivery rejection or user cancellation", async () => {
    const file = {
      ...artifact(),
      share: vi.fn(async () => {
        throw new Error("Sharing unavailable")
      }),
    }
    const actor = createActor(valuesCardShareMachine, {
      input: { prepare: async () => file },
    }).start()
    await waitFor(actor, (state) => state.matches("Ready"))
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "share" })
    await waitFor(
      actor,
      (state) => state.context.error === "Sharing unavailable",
    )
    expect(actor.getSnapshot().context.artifact).toBe(file)
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "save" })
    await waitFor(actor, (state) => state.context.outcome === "saved")
    expect(actor.getSnapshot().context.error).toBeNull()
    actor.send({ type: "CARD_SHARE.CLOSE" })
  })

  it.each(["retained", "dropped"])(
    "reports the deadline when the controller's reason is %s and rejects a late file after retry",
    async (reason) => {
      vi.useFakeTimers()
      const late = Promise.withResolvers<PreparedValuesCard>()
      const discarded = artifact()
      const kept = artifact()
      const prepare = vi
        .fn<PrepareValuesCard>()
        .mockImplementationOnce(({ signal }) => {
          if (reason === "dropped")
            Object.defineProperty(signal, "reason", { value: undefined })
          return late.promise
        })
        .mockResolvedValueOnce(kept)
      const actor = createActor(valuesCardShareMachine, {
        input: { prepare },
      }).start()
      await vi.advanceTimersByTimeAsync(VALUES_CARD_PREPARATION_TIMEOUT_MS)
      expect(prepare.mock.calls[0][0].signal.aborted).toBe(true)
      expect(actor.getSnapshot().matches("Failed")).toBe(true)
      expect(actor.getSnapshot().context.error).toBe(
        "Card preparation took too long. Please retry.",
      )
      actor.send({ type: "CARD_SHARE.RETRY" })
      await waitFor(actor, (state) => state.matches("Ready"))
      late.resolve(discarded)
      await vi.advanceTimersByTimeAsync(0)
      expect(discarded.dispose).toHaveBeenCalledOnce()
      expect(actor.getSnapshot().context.artifact).toBe(kept)
      expect(actor.getSnapshot().context.error).toBeNull()
      actor.send({ type: "CARD_SHARE.CLOSE" })
      expect(kept.dispose).toHaveBeenCalledOnce()
    },
  )

  it("aborts obsolete preparation without adopting its late file", async () => {
    let complete: (file: PreparedValuesCard) => void = () => undefined
    const discarded = artifact()
    const kept = artifact()
    const prepare = vi
      .fn<PrepareValuesCard>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            complete = resolve
          }),
      )
      .mockResolvedValueOnce(kept)
    const actor = createActor(valuesCardShareMachine, {
      input: { prepare },
    }).start()
    const signal = prepare.mock.calls[0][0].signal
    actor.send({ type: "CARD_SHARE.LEVELS", includeLevels: false })
    await waitFor(actor, (state) => state.matches("Ready"))
    complete(discarded)
    await vi.waitFor(() => expect(discarded.dispose).toHaveBeenCalledOnce())
    expect(signal.aborted).toBe(true)
    expect(actor.getSnapshot().context.artifact).toBe(kept)
    actor.send({ type: "CARD_SHARE.CLOSE" })
  })

  it("keeps both inclusion choices and the delivered file stable until sharing completes", async () => {
    let complete: (outcome: "handed-off") => void = () => undefined
    const file = {
      ...artifact(),
      share: vi.fn(
        () =>
          new Promise<"handed-off">((resolve) => {
            complete = resolve
          }),
      ),
    }
    const prepare = vi.fn<PrepareValuesCard>(async () => file)
    const actor = createActor(valuesCardShareMachine, {
      input: { prepare },
    }).start()
    await waitFor(actor, (state) => state.matches("Ready"))
    actor.send({ type: "CARD_SHARE.DELIVER", delivery: "share" })
    actor.send({ type: "CARD_SHARE.LEVELS", includeLevels: false })
    actor.send({ type: "CARD_SHARE.HERO", includeHero: false })
    expect(actor.getSnapshot().context).toMatchObject({
      includeHero: true,
      includeLevels: true,
      artifact: file,
    })
    expect(prepare).toHaveBeenCalledOnce()
    expect(file.dispose).not.toHaveBeenCalled()
    complete("handed-off")
    await waitFor(actor, (state) => state.context.outcome === "handed-off")
    actor.send({ type: "CARD_SHARE.LEVELS", includeLevels: false })
    await waitFor(actor, (state) => state.matches("Ready"))
    expect(prepare).toHaveBeenLastCalledWith(
      expect.objectContaining({ includeHero: true, includeLevels: false }),
    )
    actor.send({ type: "CARD_SHARE.CLOSE" })
  })
})
