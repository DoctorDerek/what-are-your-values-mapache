"use client"

import { useEffect } from "react"
import {
  isInstalledWindow,
  PREPARE_INSTALLED_GAME,
  standaloneDisplay,
} from "@/lib/InstalledGame"
import waitForCharacterArtPaint from "@/lib/WaitForCharacterArtPaint"

export default function InstalledGamePreparation() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    const workers = navigator.serviceWorker
    const display = standaloneDisplay()
    const lifetime = new AbortController()
    const { signal } = lifetime
    let installed = isInstalledWindow()
    let waiting = false

    async function prepare() {
      if (!installed || waiting) return
      waiting = true
      try {
        const [, registration] = await Promise.all([
          waitForCharacterArtPaint(),
          workers.ready,
        ])
        if (!signal.aborted)
          registration.active?.postMessage(PREPARE_INSTALLED_GAME)
      } finally {
        waiting = false
      }
    }
    function installedHere() {
      installed = true
      void prepare()
    }
    function resume() {
      if (document.visibilityState === "visible") void prepare()
    }

    window.addEventListener("appinstalled", installedHere, { signal })
    display?.addEventListener(
      "change",
      (event) => {
        if (event.matches) installedHere()
      },
      { signal },
    )
    window.addEventListener("online", prepare, { signal })
    document.addEventListener("visibilitychange", resume, { signal })
    workers.addEventListener("controllerchange", prepare, { signal })
    void prepare()
    return () => lifetime.abort()
  }, [])
  return null
}
