import {
  CHARACTER_ART_MEMBER_PREFIX,
  CHARACTER_ART_ROOT,
} from "@game/data/src/CharacterArtDelivery"
import openCharacterArt from "@/lib/OpenCharacterArt"
import { readRetainedArt, retainCharacterArt } from "@/lib/RetainedCharacterArt"
import waitForCharacterArtPaint from "@/lib/WaitForCharacterArtPaint"

export default function createWebCharacterArt(
  release: Readonly<{ digest: string; count: number }>,
) {
  let memberFor: Awaited<ReturnType<typeof openCharacterArt>> | undefined
  let pending: Promise<void> | undefined
  let status: "idle" | "ready" | "failed" = release.count ? "idle" : "ready"
  const listeners = new Set<() => void>()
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
    await retainCharacterArt(digest, bytes).catch(() => undefined)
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
  return {
    prepare,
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
    await art.prepare()
    signal.throwIfAborted()
    const url = art.url(source)
    if (!url) throw new Error("Character art member is unavailable")
    const image = new Image()
    image.src = url
    await image.decode()
    signal.throwIfAborted()
    return createImageBitmap(image)
  }
  const response = await fetch(source, { signal })
  if (!response.ok) throw new Error("Image could not be loaded")
  return createImageBitmap(await response.blob())
}
