import { HEROES99_CHOICE_COPY } from "@game/data/src/Heroes99ChoiceCopy"
import {
  applyHeroes99Choice,
  getLegacyWeaponChoices,
} from "@game/data/src/Heroes99DressingRoom"
import { expect, it } from "vitest"
import {
  createBattleProfileCheckpoint,
  decodeBattleProfileCheckpoint,
  encodeBattleProfileCheckpoint,
  serializeBattleProfileCheckpoint,
} from "./BattleProfileCheckpoint"
import { createInitialPlayerData } from "./PlayerData"
import { decodePlayerData, encodePlayerData } from "./PlayerDataCodec"
import { createSha256Hex } from "./Sha256"
import {
  createWayvmExport,
  decodeWayvmExport,
  encodeWayvmExport,
  serializeWayvmExport,
} from "./WayvmExport"

const createdAt = "2026-10-12T00:00:00.000Z"

async function signedEnvelope(fields: readonly unknown[]) {
  return JSON.stringify([
    ...fields,
    await createSha256Hex(JSON.stringify(fields)),
  ])
}

it.each([
  ["wand", 1, "weapon3", ["Equip Wand", "Keep Dagger"]],
  ["dagger", 1, "weapon5", ["Equip Dagger", "Keep Wand"]],
  ["dagger", 4, "weapon5", ["Equip Dagger", "Keep Wand · Palette 4"]],
  ["sword", 1, "weapon1", []],
  [null, 1, null, []],
] as const)(
  "opens released %s palette %i identically from a checkpoint and a JSON backup",
  async (style, palette, expectedId, options) => {
    const playerData = createInitialPlayerData({
      schedulerSeed: "legacy-weapon",
      createdAt,
    })
    const legacy = [
      2,
      ...encodePlayerData(playerData, 1).slice(1),
      ["1.2", 1, 2, "m4", 4, 14, 4, style, palette],
    ]
    const checkpoint = await createBattleProfileCheckpoint({
      generation: 1,
      revision: 1,
      createdAt,
      updatedAt: createdAt,
      appVersion: "0.1.0",
      playerData,
    })
    const exportInput = {
      exportedAt: createdAt,
      sourceAppVersion: "0.1.0",
      sourceBuild: "development",
      playerData,
    }
    const backup = await createWayvmExport(exportInput)
    const checkpointBytes = await signedEnvelope([
      ...encodeBattleProfileCheckpoint(checkpoint).slice(0, 8),
      legacy,
    ])
    const backupBytes = await signedEnvelope([
      ...encodeWayvmExport(backup).slice(0, 10),
      legacy,
    ])
    const local = await decodeBattleProfileCheckpoint(checkpointBytes)
    const imported = await decodeWayvmExport(backupBytes)
    expect(serializeBattleProfileCheckpoint(local)).toBe(checkpointBytes)
    expect(serializeWayvmExport(imported)).toBe(backupBytes)
    expect(local.playerData).toEqual(imported.playerData)
    const migrated = imported.playerData.appearance
    expect(migrated.weaponId).toBe(expectedId)
    expect(migrated.weaponPalette).toBe(palette)
    const choices = getLegacyWeaponChoices(
      migrated,
      HEROES99_CHOICE_COPY,
      String,
    )
    expect(choices.map(({ label }) => label)).toEqual(options)
    expect(
      applyHeroes99Choice(migrated, { skinPalette: 3 }).weaponChoicePending,
    ).toBe(migrated.weaponChoicePending)
    for (const appearance of [
      migrated,
      ...choices.map(({ change }) => applyHeroes99Choice(migrated, change)),
    ]) {
      const data = { ...imported.playerData, appearance }
      const encoded = encodePlayerData(data)
      expect(encoded[0]).toBe(3)
      expect(decodePlayerData(encoded)).toEqual(data)
      const exported = await createWayvmExport({
        ...exportInput,
        playerData: data,
      })
      expect(
        (await decodeWayvmExport(serializeWayvmExport(exported))).playerData,
      ).toEqual(data)
      if (appearance !== migrated)
        expect(appearance.weaponChoicePending).toBeUndefined()
    }
  },
)
