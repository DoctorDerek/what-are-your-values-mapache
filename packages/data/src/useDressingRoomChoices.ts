import { useMemo, useState } from "react"
import type { Heroes99Appearance } from "./Heroes99Appearance"
import {
  getHeroes99Choices,
  getHeroes99PaletteChoices,
  getHeroes99PaletteId,
  type Heroes99Category,
} from "./Heroes99DressingRoom"
import { createLocaleFormatters } from "./LocaleFormatters"
import useLocaleCatalog from "./useLocaleCatalog"

type ChoiceSurface = {
  getBoundingClientRect(): { top: number; bottom: number }
}

export function getEquippedChoiceScrollTop(
  pane: ChoiceSurface,
  grid: ChoiceSurface,
  equipped: ChoiceSurface,
) {
  const tile = equipped.getBoundingClientRect()
  const visible = pane.getBoundingClientRect()
  if (tile.top >= visible.top && tile.bottom <= visible.bottom) return null
  return tile.top - grid.getBoundingClientRect().top
}

export default function useDressingRoomChoices(draft: Heroes99Appearance) {
  const localizedCopy = useLocaleCatalog()
  const choiceCopy = localizedCopy.interfaceCopy.heroChoices
  const { integer } = useMemo(
    () => createLocaleFormatters(localizedCopy.metadata.languageTag),
    [localizedCopy.metadata.languageTag],
  )
  const choices = useMemo(
    () => getHeroes99Choices(choiceCopy, integer),
    [choiceCopy, integer],
  )
  const [category, setCategory] = useState<Heroes99Category>("Skin")

  return {
    DRESSING_ROOM_COPY: localizedCopy.interfaceCopy.dressingRoom,
    VALUES_CARD_COPY: localizedCopy.card,
    categories: choiceCopy.categories,
    category,
    setCategory,
    choices: choices[category],
    paletteChoices: getHeroes99PaletteChoices(
      category,
      draft,
      choiceCopy,
      integer,
    ),
    paletteId: getHeroes99PaletteId(category, draft),
  }
}
