import { useSyncExternalStore } from "react"

const preference = "(prefers-reduced-motion: reduce)"

function subscribe(notify: () => void) {
  const media = window.matchMedia?.(preference)
  media?.addEventListener("change", notify)
  return () => media?.removeEventListener("change", notify)
}
const readPreference = () => window.matchMedia?.(preference).matches ?? false
const initialPreference = () => false

export default function useSystemReducedMotion() {
  return useSyncExternalStore(subscribe, readPreference, initialPreference)
}
