import {
  getHeroes99Weapon,
  HEROES99_CLOTHING_STYLE_COUNT,
  HEROES99_HAIR_STYLES,
  HEROES99_PALETTE_COUNTS,
  HEROES99_WEAPONS,
  readHeroes99Appearance,
  type Heroes99Appearance,
} from "./Heroes99Appearance"
import {
  HEROES99_CHOICE_COPY,
  type Heroes99ChoiceCopy,
} from "./Heroes99ChoiceCopy"

export const HEROES99_CATEGORIES = [
  "Skin",
  "Face",
  "Hair",
  "Clothing",
  "Weapon",
] as const
export type Heroes99Category = (typeof HEROES99_CATEGORIES)[number]
export type Heroes99Choice = Readonly<{
  id: string
  label: string
  change: Partial<Heroes99Appearance>
}>
const numbered = (count: number) =>
  Array.from({ length: count }, (_, index) => index + 1)

export function getHeroes99Choices(
  copy: Heroes99ChoiceCopy = HEROES99_CHOICE_COPY,
  formatInteger: (value: number) => string = String,
): Readonly<Record<Heroes99Category, readonly Heroes99Choice[]>> {
  return Object.freeze({
    Skin: numbered(HEROES99_PALETTE_COUNTS.skin).map((skinPalette) => ({
      id: `skin-${skinPalette}`,
      label: copy.skin(formatInteger(skinPalette)),
      change: { skinPalette },
    })),
    Face: numbered(HEROES99_PALETTE_COUNTS.face).map((facePalette) => ({
      id: `face-${facePalette}`,
      label: copy.face(formatInteger(facePalette)),
      change: { facePalette },
    })),
    Hair: [
      { id: "hair-none", label: copy.none, change: { hairStyle: null } },
      ...HEROES99_HAIR_STYLES.map((hairStyle, index) => ({
        id: `hair-${hairStyle}`,
        label: copy.style(formatInteger(index + 1)),
        change: { hairStyle },
      })),
    ],
    Clothing: numbered(HEROES99_CLOTHING_STYLE_COUNT).map((clothingStyle) => ({
      id: `clothing-${clothingStyle}`,
      label: copy.outfit(formatInteger(clothingStyle)),
      change: { clothingStyle },
    })),
    Weapon: [
      {
        id: "weapon-none",
        label: copy.none,
        change: { weaponId: null, weaponPalette: 1 },
      },
      ...HEROES99_WEAPONS.map(({ sourceId: weaponId, name, paletteCount }) => ({
        id: weaponId,
        label: copy.weapons[name],
        change:
          paletteCount > 1 ? { weaponId } : { weaponId, weaponPalette: 1 },
      })),
    ],
  })
}

export const HEROES99_CHOICES = getHeroes99Choices()

export function applyHeroes99Choice(
  appearance: Heroes99Appearance,
  change: Partial<Heroes99Appearance>,
) {
  return readHeroes99Appearance({
    ...appearance,
    ...change,
    ...("weaponId" in change || "weaponPalette" in change
      ? { weaponChoicePending: undefined }
      : {}),
  })
}

export function getLegacyWeaponChoices(
  appearance: Heroes99Appearance,
  copy: Heroes99ChoiceCopy,
  formatInteger: (value: number) => string,
) {
  const pictured = getHeroes99Weapon(appearance.weaponId)
  if (!appearance.weaponChoicePending || !pictured) return []
  const labeled = HEROES99_WEAPONS.find(
    (weapon) => weapon.name === pictured.legacyStyle,
  )!
  return [labeled, pictured].map((weapon) => {
    const palette = weapon === pictured ? appearance.weaponPalette : 1
    const name =
      palette > 1
        ? `${copy.weapons[weapon.name]} · ${copy.palette(formatInteger(palette))}`
        : copy.weapons[weapon.name]
    return {
      label:
        weapon === pictured ? copy.keepWeapon(name) : copy.equipWeapon(name),
      change: { weaponId: weapon.sourceId, weaponPalette: palette },
    }
  })
}

export function isHeroes99ChoiceSelected(
  appearance: Heroes99Appearance,
  choice: Heroes99Choice,
) {
  return Object.entries(choice.change).every(
    ([key, value]) => Reflect.get(appearance, key) === value,
  )
}

export function getHeroes99PaletteChoices(
  category: Heroes99Category,
  appearance: Heroes99Appearance,
  copy: Heroes99ChoiceCopy = HEROES99_CHOICE_COPY,
  formatInteger: (value: number) => string = String,
): readonly Heroes99Choice[] {
  const weaponPalettes =
    getHeroes99Weapon(appearance.weaponId)?.paletteCount ?? 1
  const field =
    category === "Hair" && appearance.hairStyle
      ? "hairPalette"
      : category === "Clothing"
        ? "clothingPalette"
        : category === "Weapon" && weaponPalettes > 1
          ? "weaponPalette"
          : null
  if (!field) return []
  const count =
    field === "hairPalette"
      ? HEROES99_PALETTE_COUNTS.hair
      : field === "clothingPalette"
        ? HEROES99_PALETTE_COUNTS.clothing
        : weaponPalettes
  return numbered(count).map((palette) => ({
    id: `${field}-${palette}`,
    label: copy.palette(formatInteger(palette)),
    change: { [field]: palette },
  }))
}

export function getHeroes99PaletteId(
  category: Heroes99Category,
  appearance: Heroes99Appearance,
) {
  return category === "Hair"
    ? `Hair-${appearance.hairStyle}`
    : category === "Clothing"
      ? `Clothing-${appearance.clothingStyle}`
      : (appearance.weaponId ?? "none")
}

export const DRESSING_ROOM_COPY = Object.freeze({
  legacyWeaponChoice:
    "Older versions swapped the Wand and Dagger names. Which weapon did you mean?",
  preview: "Appearance preview",
  category: "Appearance category",
  character: "Your Heroes99 character",
  choices: (category: string) => `${category} choices`,
  palette: (category: string) => `${category} palette`,
  title: "Dressing Room",
  customize: "Customize my values card",
  randomize: "Randomize",
  save: "Save appearance",
  saveAction: "Save",
  shareAction: "Share",
  cancel: "Cancel",
  back: "Back",
  saving: "Saving…",
  error: "Local save error",
  errorDetail:
    "Your appearance changes are still here, but have not been saved.",
  retry: "Retry save",
  editError:
    "That appearance change could not be applied. Your previous selection is still here. Try another option.",
  keepTitle: "Keep your changes?",
  saveReturn: "Save and return",
  discard: "Discard changes",
  keepEditing: "Keep editing",
  placeholder: "Hero preview unavailable",
  loading: "Loading your hero…",
})
