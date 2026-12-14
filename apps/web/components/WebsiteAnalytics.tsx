"use client"

import { Analytics } from "@vercel/analytics/next"
import { useSyncExternalStore } from "react"
import { isInstalledWindow, standaloneDisplay } from "@/lib/InstalledGame"
import { sanitizeWebsiteAnalyticsEvent } from "@/lib/WebsiteAnalytics"

function subscribe(onChange: () => void) {
  const display = standaloneDisplay()
  display?.addEventListener("change", onChange)
  window.addEventListener("offline", onChange)
  window.addEventListener("online", onChange)
  return () => {
    display?.removeEventListener("change", onChange)
    window.removeEventListener("offline", onChange)
    window.removeEventListener("online", onChange)
  }
}

function analyticsDisabled() {
  return isInstalledWindow() || navigator.onLine === false
}

const websiteOnly: typeof sanitizeWebsiteAnalyticsEvent = (event) =>
  analyticsDisabled() ? null : sanitizeWebsiteAnalyticsEvent(event)

export default function WebsiteAnalytics() {
  const disabled = useSyncExternalStore(
    subscribe,
    analyticsDisabled,
    () => true,
  )
  if (disabled) return null
  return <Analytics beforeSend={websiteOnly} debug={false} />
}
