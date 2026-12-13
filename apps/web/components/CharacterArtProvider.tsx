"use client"

import { CHARACTER_ART_MEMBER_PREFIX } from "@game/data/src/CharacterArtDelivery"
import Image, { type StaticImageData } from "next/image"
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import release from "@/generated/character-art/release.json"
import createWebCharacterArt, {
  type WebCharacterArt,
} from "@/lib/WebCharacterArt"

const ArtContext = createContext<WebCharacterArt | undefined>(undefined)
const idle = () => "idle" as const
const withoutSubscription = () => () => undefined

export default function CharacterArtProvider({
  children,
}: {
  children: ReactNode
}) {
  const [art] = useState(() => createWebCharacterArt(release))
  useEffect(() => {
    let mounted = true
    const retryOnReconnect = () => {
      void art.retryOnReconnect(() => mounted).catch(() => undefined)
    }
    window.addEventListener("online", retryOnReconnect)
    void art.prepare().catch(() => undefined)
    return () => {
      mounted = false
      window.removeEventListener("online", retryOnReconnect)
    }
  }, [art])
  return <ArtContext value={art}>{children}</ArtContext>
}

export function useCharacterArt() {
  return useContext(ArtContext)
}

export function useCharacterArtStatus() {
  const art = useCharacterArt()
  return useSyncExternalStore(
    art?.subscribe ?? withoutSubscription,
    art?.status ?? idle,
    idle,
  )
}

export function useCharacterSource(source: string | undefined) {
  const art = useCharacterArt()
  const status = useCharacterArtStatus()
  const packed = source?.startsWith(CHARACTER_ART_MEMBER_PREFIX)
  const url = source && (packed ? art?.url(source) : source)
  return {
    url,
    unavailable: packed && status === "failed",
    missing: packed && !url && status === "ready",
  }
}

export function CharacterImage({
  src,
  alt,
  onError,
  onUnavailable,
  ...props
}: Omit<ComponentProps<typeof Image>, "src" | "onError"> & {
  src: StaticImageData
  onError?: () => void
  onUnavailable?: () => void
}) {
  const { url, unavailable, missing } = useCharacterSource(src.src)
  const reportUnavailable = useEffectEvent(() => onUnavailable?.())
  const reportMissing = useEffectEvent(() => onError?.())
  useEffect(() => {
    if (unavailable) reportUnavailable()
    if (missing) reportMissing()
  }, [unavailable, missing, src.src])
  if (!url) return null
  return <Image {...props} src={url} alt={alt} onError={onError} />
}
