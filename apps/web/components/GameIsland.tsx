"use client"

import type { SupportedLocale } from "@game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import LocaleProvider from "@game/utils/src/LocaleContext"
import dynamic from "next/dynamic"
import GameFrame from "@/components/GameFrame"

const GameClient = dynamic(
  async () => {
    const [client] = await Promise.all([
      import("@/components/GameClient"),
      typeof document !== "undefined" &&
        document.fonts?.load('1em "WAYVM Condensed"').catch(() => undefined),
    ])
    return client
  },
  { loading: GameFrame },
)

export default function GameIsland({
  routeLocale,
}: {
  readonly routeLocale?: SupportedLocale
}) {
  const { introduction, interfaceCopy } = getLocaleCatalog(routeLocale)
  const copy = interfaceCopy.screen
  return (
    <section
      id="game"
      className="peer min-h-[100dvh] [@media(scripting:none)]:min-h-0"
    >
      <noscript>
        <header className="bg-mapache-vivid-dark grid gap-4 p-4 text-white xl:p-8">
          <h1 className="text-mapache-vivid-primary-cyan text-3xl font-black">
            {introduction.title}
          </h1>
          <span className="text-2xl leading-snug font-bold">
            {introduction.tagline}
          </span>
          <p>{copy.javascriptRequired}</p>
          <a href="#introduction" className="w-fit underline">
            {copy.readIntroduction}
          </a>
        </header>
      </noscript>
      <LocaleProvider locale={routeLocale}>
        <GameClient routeLocale={routeLocale} />
      </LocaleProvider>
    </section>
  )
}
