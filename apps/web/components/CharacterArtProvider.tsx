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
    const prepare = () => {
      void art.prepare().catch(() => undefined)
    }
    prepare()
    window.addEventListener("online", prepare)
    return () => {
      window.removeEventListener("online", prepare)
      art.releaseUrls()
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
  return { url, failed: Boolean(packed && !url && status !== "idle") }
}

export function CharacterImage({
  src,
  alt,
  onError,
  ...props
}: Omit<ComponentProps<typeof Image>, "src" | "onError"> & {
  src: StaticImageData
  onError?: () => void
}) {
  const { url, failed } = useCharacterSource(src.src)
  const reportFailure = useEffectEvent(() => onError?.())
  useEffect(() => {
    if (failed) reportFailure()
  }, [failed, src.src])
  if (!url) return null
  return <Image {...props} src={url} alt={alt} onError={onError} />
}
