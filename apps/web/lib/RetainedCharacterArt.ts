import {
  CHARACTER_ART_DATABASE,
  CHARACTER_ART_STORE,
} from "@game/data/src/CharacterArtDelivery"

function access<T>(
  mode: IDBTransactionMode,
  command: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open(CHARACTER_ART_DATABASE, 1)
    let blocked = false
    opening.onblocked = () => {
      blocked = true
      reject(new Error("Character art storage is blocked"))
    }
    opening.onerror = () => reject(opening.error)
    opening.onupgradeneeded = () => {
      if (blocked) opening.transaction?.abort()
      else opening.result.createObjectStore(CHARACTER_ART_STORE)
    }
    opening.onsuccess = () => {
      const database = opening.result
      if (blocked) {
        database.close()
        return
      }
      database.onversionchange = () => database.close()
      try {
        const transaction = database.transaction(CHARACTER_ART_STORE, mode)
        const request = command(transaction.objectStore(CHARACTER_ART_STORE))
        transaction.oncomplete = () => {
          database.close()
          resolve(request.result)
        }
        transaction.onabort = () => {
          database.close()
          reject(
            transaction.error ??
              new Error("Character art transaction interrupted"),
          )
        }
      } catch (error) {
        database.close()
        reject(error)
      }
    }
  })
}

export async function readRetainedArt(digest: string) {
  const value: unknown = await access<unknown>("readonly", (store) =>
    store.get(digest),
  )
  return value instanceof ArrayBuffer ? value : undefined
}

export async function retainCharacterArt(digest: string, bytes: ArrayBuffer) {
  await access("readwrite", (store) => {
    const previous = store.get("current")
    previous.onsuccess = () => {
      const prior: unknown = previous.result
      if (prior === digest) return
      const keys = store.getAllKeys()
      keys.onsuccess = () => {
        for (const key of keys.result)
          if (key !== "current" && key !== prior && key !== digest)
            store.delete(key)
      }
      store.put(digest, "current")
    }
    return store.put(bytes, digest)
  })
}
