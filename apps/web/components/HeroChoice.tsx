import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import {
  applyHeroes99Choice,
  type Heroes99Category,
  type Heroes99Choice,
} from "@game/data/src/Heroes99DressingRoom"
import { cx } from "classix"
import { useMemo, useState, type ReactNode } from "react"
import Heroes99Hero from "@/components/Heroes99Hero"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

export default function HeroChoice({
  choice,
  category,
  selected,
  disabled,
  reduced,
  select,
  poster,
}: {
  choice: Heroes99Choice
  category: Heroes99Category
  selected: boolean
  disabled: boolean
  reduced: boolean
  select: () => void
  poster: ReactNode
}) {
  const [request, setRequest] = useState(0)
  const { attentionHandlers, activateAttention, acceptsClick } =
    useAnimalAttentionInput(() => {
      if (!disabled) setRequest((value) => value + 1)
    })
  const appearance = useMemo(
    () => applyHeroes99Choice(DEFAULT_HEROES99_APPEARANCE, choice.change),
    [choice],
  )
  const thumbnail = {
    request,
    portrait: category === "Skin" || category === "Face" || category === "Hair",
    poster,
  }
  return (
    <button
      type="button"
      {...attentionHandlers}
      aria-label={choice.label}
      aria-pressed={selected}
      disabled={disabled}
      onClick={(e) => {
        if (acceptsClick(e)) {
          activateAttention(e)
          select()
        }
      }}
      className={cx(
        "flex min-h-28 cursor-pointer flex-col items-center justify-center border-4 border-black p-1 text-black focus-visible:outline-4 focus-visible:outline-white active:brightness-90 motion-reduce:hover:outline-2",
        selected
          ? "bg-mapache-vivid-primary-cyan"
          : "hover:bg-mapache-vivid-light bg-white",
      )}
    >
      {!!poster && (
        <Heroes99Hero
          appearance={appearance}
          thumbnail={thumbnail}
          className="h-20 w-16"
          shouldReduceMotion={reduced}
          stillAtRest
        />
      )}
      <span className="text-sm font-bold">{choice.label}</span>
    </button>
  )
}
