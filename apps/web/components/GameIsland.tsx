"use client"

import type { SupportedLocale } from "@game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import LocaleProvider from "@game/utils/src/LocaleContext"
import dynamic from "next/dynamic"
import GameFrame from "@/components/GameFrame"

const GameClient = dynamic(() => import("@/components/GameClient"), {
  ssr: false,
  loading: GameFrame,
})

export default function GameIsland({
  routeLocale,
}: {
  readonly routeLocale?: SupportedLocale
}) {
  const copy = getLocaleCatalog(routeLocale).interfaceCopy.screen
  return (
    <section id="game" className="peer min-h-[100dvh]">
      <noscript>
        <p>{copy.javascriptRequired}</p>
        <a href="#introduction">{copy.readIntroduction}</a>
      </noscript>
      <LocaleProvider locale={routeLocale}>
        <GameClient routeLocale={routeLocale} />
      </LocaleProvider>
    </section>
  )
}
