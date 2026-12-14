import { CHARACTER_ART_ROOT } from "@game/data/src/CharacterArtDelivery"
import openCharacterArt from "@/lib/OpenCharacterArt"
import { readRetainedArt, retainCharacterArt } from "@/lib/RetainedCharacterArt"

export type CharacterRelease = Readonly<{ digest: string; count: number }>
export type CharacterMembers = Awaited<ReturnType<typeof openCharacterArt>>

export default async function acquireCharacterArt(
  { digest, count }: CharacterRelease,
  live?: { retry: boolean; display: (members: CharacterMembers) => void },
) {
  if (!count) return
  async function acquire() {
    const retained = await readRetainedArt(digest).catch(() => undefined)
    if (retained) {
      const members = await openCharacterArt(retained, digest, count).catch(
        () => undefined,
      )
      if (members) {
        live?.display(members)
        return
      }
    }

    const response = await fetch(CHARACTER_ART_ROOT + digest + ".pack", {
      cache: retained || live?.retry ? "reload" : "force-cache",
    })
    if (response.status !== 200)
      throw new Error("Character art could not be loaded")
    const bytes = await response.arrayBuffer()
    const members = await openCharacterArt(bytes, digest, count)
    live?.display(members)
    await retainCharacterArt(digest, bytes)
    if (!live) {
      const saved = await readRetainedArt(digest)
      if (!saved) throw new Error("Character art was not retained")
      await openCharacterArt(saved, digest, count)
    }
  }

  if (navigator.locks)
    return navigator.locks.request("wayvm-character-art:" + digest, acquire)
  return acquire()
}
