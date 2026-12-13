import {
  CHARACTER_ART_MEMBER_PREFIX,
  CHARACTER_ART_ROOT,
} from "@game/data/src/CharacterArtDelivery"
import openCharacterArt from "@/lib/OpenCharacterArt"
import { readRetainedArt, retainCharacterArt } from "@/lib/RetainedCharacterArt"
import waitForCharacterArtPaint from "@/lib/WaitForCharacterArtPaint"

const MAX_DECODED_CHARACTER_IMAGES = 96

export default function createWebCharacterArt(
  release: Readonly<{ digest: string; count: number }>,
) {
  let memberFor: Awaited<ReturnType<typeof openCharacterArt>> | undefined
  let pending: Promise<void> | undefined
  let status: "idle" | "ready" | "failed" = release.count ? "idle" : "ready"
  const listeners = new Set<() => void>()
  const decodedImages = new Map<string, Promise<HTMLImageElement>>()
  const publish = (next: typeof status) => {
    status = next
    for (const listener of listeners) listener()
  }

  async function acquire() {
    await waitForCharacterArtPaint()
    const { digest, count } = release
    const retained = await readRetainedArt(digest).catch(() => undefined)
    if (retained) {
      memberFor = await openCharacterArt(retained, digest, count).catch(
        () => undefined,
      )
      if (memberFor) return
    }
    const response = await fetch(CHARACTER_ART_ROOT + digest + ".pack", {
      cache: retained || status === "failed" ? "reload" : "force-cache",
    })
    if (!response.ok) throw new Error("Character art could not be loaded")
    const bytes = await response.arrayBuffer()
    memberFor = await openCharacterArt(bytes, digest, count)
    void retainCharacterArt(digest, bytes).catch(() => undefined)
  }
  function prepare() {
    if (status === "ready") return Promise.resolve()
    pending ??= acquire()
      .then(
        () => publish("ready"),
        (error: unknown) => {
          publish("failed")
          throw error
        },
      )
      .finally(() => {
        pending = undefined
      })
    return pending
  }
  function loadImage(source: string) {
    const cached = decodedImages.get(source)
    if (cached) return cached
    const ready = prepare()
      .then(async () => {
        const url = memberFor?.(source)
        if (!url) throw new Error("Character art member is unavailable")
        const image = new Image()
        image.src = url
        await image.decode()
        return image
      })
      .catch((error: unknown) => {
        if (decodedImages.get(source) === ready) decodedImages.delete(source)
        throw error
      })
    const oldest = decodedImages.keys().next()
    if (decodedImages.size >= MAX_DECODED_CHARACTER_IMAGES && !oldest.done)
      decodedImages.delete(oldest.value)
    decodedImages.set(source, ready)
    return ready
  }
  return {
    loadImage,
    prepare,
    retryOnReconnect: (needed: () => boolean) =>
      pending
        ? pending.catch(() => (needed() ? prepare() : undefined))
        : prepare(),
    status: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    url(source: string) {
      return memberFor?.(source)
    },
  }
}

export type WebCharacterArt = ReturnType<typeof createWebCharacterArt>
export async function decodeCharacterImage(
  source: string,
  signal: AbortSignal,
  art?: WebCharacterArt,
) {
  if (source.startsWith(CHARACTER_ART_MEMBER_PREFIX)) {
    if (!art) throw new Error("Missing character art owner")
    signal.throwIfAborted()
    const image = await art.loadImage(source)
    signal.throwIfAborted()
    return createImageBitmap(image)
  }
  const response = await fetch(source, { signal })
  if (!response.ok) throw new Error("Image could not be loaded")
  return createImageBitmap(await response.blob())
}
