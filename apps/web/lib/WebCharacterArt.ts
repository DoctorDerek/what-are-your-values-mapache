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
  const urls = new Map<string, string>()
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
      let url = urls.get(source)
      if (!url) {
        const member = memberFor?.(source)
        if (!member) return undefined
        url = URL.createObjectURL(member)
        urls.set(source, url)
      }
      return url
    },
    async blob(source: string, signal: AbortSignal) {
      await prepare()
      signal.throwIfAborted()
      const member = memberFor?.(source)
      if (!member) throw new Error("Character art member is unavailable")
      return member
    },
    releaseUrls() {
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
    },
  }
}

export type WebCharacterArt = ReturnType<typeof createWebCharacterArt>
export async function readCharacterImage(
  source: string,
  signal: AbortSignal,
  art?: WebCharacterArt,
) {
  if (source.startsWith(CHARACTER_ART_MEMBER_PREFIX)) {
    if (!art) throw new Error("Missing character art owner")
    return art.blob(source, signal)
  }
  const response = await fetch(source, { signal })
  if (!response.ok) throw new Error("Image could not be loaded")
  return response.blob()
}
