import { IDBFactory } from "fake-indexeddb"
import { afterEach, expect, it, vi } from "vitest"
import { readRetainedArt, retainCharacterArt } from "@/lib/RetainedCharacterArt"

afterEach(() => vi.unstubAllGlobals())

it("retains the prior release while two tabs finish the same replacement", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory())
  const first = Uint8Array.of(1).buffer
  const second = Uint8Array.of(2).buffer
  const third = Uint8Array.of(3).buffer
  await retainCharacterArt("first", first)
  await Promise.all([
    retainCharacterArt("second", second),
    retainCharacterArt("second", second),
  ])
  await expect(readRetainedArt("first")).resolves.toEqual(first)
  await expect(readRetainedArt("second")).resolves.toEqual(second)
  await retainCharacterArt("third", third)
  await expect(readRetainedArt("first")).resolves.toBeUndefined()
  await expect(readRetainedArt("second")).resolves.toEqual(second)
  await expect(readRetainedArt("third")).resolves.toEqual(third)
})
