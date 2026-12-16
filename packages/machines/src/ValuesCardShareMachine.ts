import {
  type PreparedValuesCard,
  type PrepareValuesCard,
  type ValuesCardDelivery,
  type ValuesCardFormat,
  type ValuesCardPreview,
} from "@game/data/src/ValuesCard"
import { getErrorMessage } from "@game/utils/src/Errors"
import { throwIfAborted } from "@game/utils/src/ThrowIfAborted"
import { assign, fromPromise, setup } from "xstate"

export const VALUES_CARD_PREPARATION_TIMEOUT_MS = 30_000
type ShareContext = {
  prepare: PrepareValuesCard
  format: ValuesCardFormat
  includeHero: boolean
  includeLevels: boolean
  artifact: PreparedValuesCard | null
  preview: ValuesCardPreview | null
  error: string | null
  outcome: ValuesCardDelivery | null
  delivery: "save" | "share"
}
type ShareEvent =
  | { type: "CARD_SHARE.PREVIEW_READY"; preview: ValuesCardPreview }
  | { type: "CARD_SHARE.FORMAT"; format: ValuesCardFormat }
  | { type: "CARD_SHARE.HERO"; includeHero: boolean }
  | { type: "CARD_SHARE.LEVELS"; includeLevels: boolean }
  | { type: "CARD_SHARE.RETRY" }
  | { type: "CARD_SHARE.DELIVER"; delivery: "save" | "share" }
  | { type: "CARD_SHARE.CLOSE" }

type PreparationInput = ShareContext & {
  onPreview: (preview: ValuesCardPreview) => void
}

const prepare = fromPromise<PreparedValuesCard, PreparationInput>(
  async ({ input, signal }) => {
    throwIfAborted(signal)
    const controller = new AbortController()
    const abort = () => controller.abort(signal.reason)
    signal.addEventListener("abort", abort, { once: true })
    let timeoutError: Error | undefined
    const timeout = setTimeout(() => {
      timeoutError = new Error("Card preparation took too long. Please retry.")
      controller.abort(timeoutError)
    }, VALUES_CARD_PREPARATION_TIMEOUT_MS)
    let rejectAborted: () => void = () => undefined
    const aborted = new Promise<never>((_, reject) => {
      rejectAborted = () => reject(timeoutError ?? controller.signal.reason)
      controller.signal.addEventListener("abort", rejectAborted, { once: true })
    })
    try {
      return await Promise.race([
        aborted,
        input
          .prepare({
            format: input.format,
            includeHero: input.includeHero,
            includeLevels: input.includeLevels,
            signal: controller.signal,
            onPreview: (preview) => {
              if (controller.signal.aborted) preview.dispose()
              else input.onPreview(preview)
            },
          })
          .then((artifact) => {
            if (controller.signal.aborted) {
              artifact.dispose()
              throwIfAborted(controller.signal)
            }
            return artifact
          }),
      ])
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener("abort", abort)
      controller.signal.removeEventListener("abort", rejectAborted)
    }
  },
)

export const valuesCardShareMachine = setup({
  types: {
    context: {} as ShareContext,
    input: {} as { prepare: PrepareValuesCard },
    events: {} as ShareEvent,
  },
  actors: {
    prepare,
    deliver: fromPromise<ValuesCardDelivery, ShareContext>(({ input }) => {
      if (!input.artifact) throw new Error("The card is not ready")
      return input.artifact[input.delivery]()
    }),
  },
  actions: {
    releaseArtifact: assign(({ context }) => {
      context.artifact?.dispose()
      context.preview?.dispose()
      return { artifact: null, preview: null, error: null, outcome: null }
    }),
  },
}).createMachine({
  id: "valuesCardShare",
  context: ({ input }) => ({
    ...input,
    format: "gif",
    includeHero: true,
    includeLevels: true,
    artifact: null,
    preview: null,
    error: null,
    outcome: null,
    delivery: "save",
  }),
  initial: "Preparing",
  on: {
    "CARD_SHARE.CLOSE": { target: ".Closed", actions: "releaseArtifact" },
    "CARD_SHARE.FORMAT": {
      target: ".Preparing",
      reenter: true,
      actions: assign({ format: ({ event }) => event.format, outcome: null }),
    },
    "CARD_SHARE.HERO": {
      target: ".Preparing",
      reenter: true,
      actions: assign({
        includeHero: ({ event }) => event.includeHero,
        outcome: null,
      }),
    },
    "CARD_SHARE.LEVELS": {
      target: ".Preparing",
      reenter: true,
      actions: assign({
        includeLevels: ({ event }) => event.includeLevels,
        outcome: null,
      }),
    },
  },
  states: {
    Preparing: {
      on: {
        "CARD_SHARE.PREVIEW_READY": {
          actions: assign(({ context, event }) => {
            context.preview?.dispose()
            return { preview: event.preview }
          }),
        },
      },
      invoke: {
        src: "prepare",
        input: ({ context, self }) => ({
          ...context,
          onPreview: (preview) =>
            self.send({ type: "CARD_SHARE.PREVIEW_READY", preview }),
        }),
        onDone: {
          target: "Ready",
          actions: assign(({ context, event }) => {
            if (context.artifact !== event.output) context.artifact?.dispose()
            context.preview?.dispose()
            return { artifact: event.output, preview: null, error: null }
          }),
        },
        onError: {
          target: "Failed",
          actions: assign({
            error: ({ event }) => getErrorMessage(event.error),
          }),
        },
      },
    },
    Failed: {
      on: {
        "CARD_SHARE.RETRY": { target: "Preparing" },
      },
    },
    Ready: {
      on: {
        "CARD_SHARE.DELIVER": {
          target: "Delivering",
          actions: assign({
            delivery: ({ event }) => event.delivery,
            error: null,
            outcome: null,
          }),
        },
      },
    },
    Delivering: {
      on: {
        "CARD_SHARE.FORMAT": {},
        "CARD_SHARE.HERO": {},
        "CARD_SHARE.LEVELS": {},
      },
      invoke: {
        src: "deliver",
        input: ({ context }) => context,
        onDone: {
          target: "Ready",
          actions: assign({ outcome: ({ event }) => event.output }),
        },
        onError: {
          target: "Ready",
          actions: assign({
            error: ({ event }) => getErrorMessage(event.error),
          }),
        },
      },
    },
    Closed: { type: "final" },
  },
})
