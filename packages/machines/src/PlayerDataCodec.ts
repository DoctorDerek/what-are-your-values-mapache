import {
  DEFAULT_HEROES99_APPEARANCE,
  getHeroes99Weapon,
  HEROES99_WEAPONS,
  readHeroes99Appearance,
  type Heroes99Appearance,
} from "@game/data/src/Heroes99Appearance"
import {
  decodeAchievementState,
  encodeAchievementState,
  type EncodedAchievementState,
} from "./AchievementStateCodec"
import {
  decodeBattleProfile,
  encodeBattleProfile,
  type EncodedBattleProfile,
} from "./BattleProfileCodec"
import { readIsoTimestamp, readTuple } from "./PersistenceValidation"
import { createPlayerData, type PlayerData } from "./PlayerData"
import {
  decodePlayerSettings,
  encodePlayerSettings,
  type EncodedPlayerSettings,
} from "./PlayerSettings"

export const PLAYER_DATA_CODEC_VERSION = 3 as const
export type PlayerDataCodecVersion = 1 | 2 | typeof PLAYER_DATA_CODEC_VERSION
type EncodedEquipment = readonly [
  packVersion: string,
  skinPalette: number,
  facePalette: number,
  hairStyle: string | null,
  hairPalette: number,
  clothingStyle: number,
  clothingPalette: number,
  weapon: string | null,
  weaponPalette: number,
]
type EncodedHeroes99Appearance =
  | EncodedEquipment
  | readonly [...EncodedEquipment, pendingWeaponChoice: true | null]

function encodeAppearance(
  appearance: Heroes99Appearance,
  version: 2 | typeof PLAYER_DATA_CODEC_VERSION,
): EncodedHeroes99Appearance {
  const fields: EncodedEquipment = [
    appearance.packVersion,
    appearance.skinPalette,
    appearance.facePalette,
    appearance.hairStyle,
    appearance.hairPalette,
    appearance.clothingStyle,
    appearance.clothingPalette,
    version === 2
      ? (getHeroes99Weapon(appearance.weaponId)?.legacyStyle ?? null)
      : appearance.weaponId,
    appearance.weaponPalette,
  ]
  return version === 2
    ? fields
    : [...fields, appearance.weaponChoicePending ?? null]
}

function decodeAppearance(
  value: unknown,
  version: 2 | typeof PLAYER_DATA_CODEC_VERSION,
): Heroes99Appearance {
  const tuple = readTuple(value, version === 2 ? 9 : 10, "Heroes99 appearance")
  const legacy =
    version === 2
      ? HEROES99_WEAPONS.find((weapon) => weapon.legacyStyle === tuple[7])
      : undefined
  if (version === 2 && tuple[7] !== null && !legacy)
    throw new Error("Invalid legacy Heroes99 weapon style")
  if (version !== 2 && tuple[9] !== null && tuple[9] !== true)
    throw new Error("Invalid Heroes99 weapon choice")
  return readHeroes99Appearance({
    packVersion: tuple[0],
    skinPalette: tuple[1],
    facePalette: tuple[2],
    hairStyle: tuple[3],
    hairPalette: tuple[4],
    clothingStyle: tuple[5],
    clothingPalette: tuple[6],
    weaponId: version === 2 ? (legacy?.sourceId ?? null) : tuple[7],
    weaponPalette: tuple[8],
    weaponChoicePending: (
      version === 2
        ? legacy && legacy.legacyStyle !== legacy.name
        : tuple[9] === true
    )
      ? true
      : undefined,
  })
}

export type EncodedPlayerData =
  | readonly [
      version: 1,
      profile: EncodedBattleProfile,
      achievements: EncodedAchievementState,
      settings: EncodedPlayerSettings,
      progressGenerationStartedAt: string,
    ]
  | readonly [
      version: 2 | typeof PLAYER_DATA_CODEC_VERSION,
      profile: EncodedBattleProfile,
      achievements: EncodedAchievementState,
      settings: EncodedPlayerSettings,
      progressGenerationStartedAt: string,
      appearance: EncodedHeroes99Appearance,
    ]

export function encodePlayerData(
  playerData: PlayerData,
  version: PlayerDataCodecVersion = PLAYER_DATA_CODEC_VERSION,
): EncodedPlayerData {
  const validated = createPlayerData(playerData)

  const fields = [
    encodeBattleProfile(validated.profile),
    encodeAchievementState(validated.achievements),
    encodePlayerSettings(validated.settings),
    validated.progressGenerationStartedAt,
  ] as const
  return version === 1
    ? [1, ...fields]
    : [version, ...fields, encodeAppearance(validated.appearance, version)]
}

export function readPlayerDataCodecVersion(
  value: unknown,
): PlayerDataCodecVersion {
  if (
    !Array.isArray(value) ||
    (value[0] !== 1 && value[0] !== 2 && value[0] !== PLAYER_DATA_CODEC_VERSION)
  ) {
    throw new Error("Unsupported Player Data codec version")
  }
  return value[0]
}

export function decodePlayerData(value: unknown) {
  const version = readPlayerDataCodecVersion(value)
  const tuple = readTuple(value, version === 1 ? 5 : 6, "Player Data")

  const profile = decodeBattleProfile(tuple[1])
  const playerData = createPlayerData({
    profile,
    achievements: decodeAchievementState(profile.activeDeck, tuple[2]),
    settings: decodePlayerSettings(tuple[3]),
    progressGenerationStartedAt: readIsoTimestamp(
      tuple[4],
      "Progress generation start timestamp",
    ),
    appearance:
      version === 1
        ? DEFAULT_HEROES99_APPEARANCE
        : decodeAppearance(tuple[5], version),
  })

  if (
    JSON.stringify(encodePlayerData(playerData, version)) !==
    JSON.stringify(value)
  ) {
    throw new Error("Player Data encoding is not canonical")
  }

  return playerData
}
