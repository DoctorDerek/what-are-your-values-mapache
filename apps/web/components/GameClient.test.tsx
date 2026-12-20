import type { SupportedLocale } from "@game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { playerDataPortabilityCopy } from "@game/data/src/PlayerDataPortabilityCopy"
import { playerDataResetCopy } from "@game/data/src/PlayerDataResetCopy"
import type { ProductMenuDestination } from "@game/data/src/ProductMenu"
import * as AchievementPresentation from "@game/machines/src/AchievementPresentation"
import { createInitialAchievementState } from "@game/machines/src/AchievementState"
import { createBattleChoiceCommit } from "@game/machines/src/BattleProfileCommit"
import {
  BATTLE_PROFILE_MANIFEST_KEY,
  BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY,
  BATTLE_PROFILE_SNAPSHOT_A_KEY,
  commitBattleProfileStoreEvent,
  initializeBattleProfileStore,
} from "@game/machines/src/BattleProfileStore"
import { projectBattlePair } from "@game/machines/src/BattleScheduler"
import { createCustomValueAddCommit } from "@game/machines/src/CustomValueCommands"
import type { DurableStoreTransaction } from "@game/machines/src/DurableStoreAdapter"
import { createInMemoryDurableStore } from "@game/machines/src/InMemoryDurableStore"
import {
  createInitialPlayerData,
  createPlayerData,
} from "@game/machines/src/PlayerData"
import { DELETE_ALL_DATA_ACKNOWLEDGMENT } from "@game/machines/src/PlayerDataReset"
import {
  createWayvmExport,
  decodeWayvmExport,
  serializeWayvmExport,
} from "@game/machines/src/WayvmExport"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as ValuesCardExport from "@/lib/ValuesCardExport"
import { webStorage } from "@/lib/WebStorage"
import GameClient from "./GameClient"

vi.mock("@/components/Heroes99Hero", () => ({ default: () => null }))

const VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN =
  /^Choose .+\. Level \d+\. Choice [12]\.$/

vi.mock(
  "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog",
  async () => {
    const { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } =
      await import("@game/data/src/SeethingSwarmRuntimeClipCatalog")
    return {
      SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG:
        createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
    }
  },
)

const durableStoreFailure = vi.hoisted(() => ({
  initialEntries: [] as [string, string][],
  readCount: 0,
  readEnabled: false,
  writeCount: 0,
  writeEnabled: false,
  writeGate: null as Promise<void> | null,
}))

const webExclusiveWriterLease = vi.hoisted(() => ({
  status: "writer" as "checking" | "read-only" | "writer",
}))

vi.mock("@/lib/useWebExclusiveWriterLease", () => ({
  default: () => {
    if (webExclusiveWriterLease.status === "checking")
      return Object.freeze({ status: "checking" as const })
    if (webExclusiveWriterLease.status === "read-only")
      return Object.freeze({
        status: "read-only" as const,
        reason: "lock-unavailable" as const,
      })

    return Object.freeze({
      status: "writer" as const,
      release: () => undefined,
    })
  },
}))

vi.mock("@/lib/IndexedDbDurableStore", async () => {
  const { createInMemoryDurableStore } =
    await import("@game/machines/src/InMemoryDurableStore")

  return {
    createIndexedDbDurableStore: () => {
      const durableStore = createInMemoryDurableStore(
        durableStoreFailure.initialEntries,
      )

      return {
        readAll: async () => {
          durableStoreFailure.readCount += 1
          if (durableStoreFailure.readEnabled) {
            throw new Error("IndexedDB unavailable")
          }

          return durableStore.readAll()
        },
        compareAndSwapVerified: async (
          transaction: DurableStoreTransaction,
        ) => {
          durableStoreFailure.writeCount += 1
          if (durableStoreFailure.writeGate) await durableStoreFailure.writeGate
          if (durableStoreFailure.writeEnabled) {
            throw new Error("IndexedDB write failed")
          }

          return durableStore.compareAndSwapVerified(transaction)
        },
      }
    },
  }
})

vi.mock("./SeethingSwarmBattleStage", async () => {
  const { useEffect } = await import("react")

  return {
    default: function MockSeethingSwarmBattleStage({
      isNextBattleReady,
      winnerId,
      onResultAnimationComplete,
      children,
      achievementOverlay,
    }: {
      readonly isNextBattleReady: boolean
      readonly winnerId: string | null
      readonly onResultAnimationComplete: () => void
      readonly children: (combatants: {
        first: (isAttended: boolean, reward?: ReactNode) => ReactNode
        second: (isAttended: boolean, reward?: ReactNode) => ReactNode
      }) => ReactNode
      readonly achievementOverlay?: ReactNode
    }) {
      useEffect(() => {
        if (winnerId && isNextBattleReady) onResultAnimationComplete()
      }, [isNextBattleReady, onResultAnimationComplete, winnerId])

      return (
        <div data-testid="mock-battle-stage">
          {children({
            first: (_isAttended, reward) => (
              <span aria-hidden="true">{reward}</span>
            ),
            second: (_isAttended, reward) => (
              <span aria-hidden="true">{reward}</span>
            ),
          })}
          {achievementOverlay}
        </div>
      )
    },
  }
})

async function createSerializedGameClientBackup({
  schedulerSeed,
  sourceBuild,
}: {
  schedulerSeed: string
  sourceBuild: string
}) {
  const createdAt = "2026-08-07T12:00:00.000Z"
  const wayvmExport = await createWayvmExport({
    exportedAt: createdAt,
    sourceAppVersion: "5.2.0",
    sourceBuild,
    playerData: createInitialPlayerData({ schedulerSeed, createdAt }),
  })

  return serializeWayvmExport(wayvmExport)
}

async function createStoredGameClientProfile(
  schedulerSeed: string,
  locale?: SupportedLocale,
) {
  const createdAt = "2026-08-20T12:00:00.000Z"
  const playerData = createInitialPlayerData({
    schedulerSeed,
    createdAt,
    locale,
  })
  const store = createInMemoryDurableStore()
  await initializeBattleProfileStore({
    store,
    playerData,
    createdAt,
    appVersion: "0.1.0",
  })

  return Object.freeze({
    entries: Array.from(await store.readAll()),
    playerData,
  })
}

async function openProductMenuDestination(
  destinationLabel: ProductMenuDestination["label"],
) {
  fireEvent.click(await screen.findByRole("button", { name: "Menu" }))
  fireEvent.click(await screen.findByRole("button", { name: destinationLabel }))
}

describe("GameClient Integration", () => {
  beforeEach(() => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true)
  })
  afterEach(() => {
    durableStoreFailure.initialEntries = []
    durableStoreFailure.readCount = 0
    durableStoreFailure.readEnabled = false
    durableStoreFailure.writeCount = 0
    durableStoreFailure.writeEnabled = false
    durableStoreFailure.writeGate = null
    webExclusiveWriterLease.status = "writer"
    localStorage.clear()
    document.documentElement.removeAttribute("data-wayvm-reduced-motion")
    vi.restoreAllMocks()
  })

  it("retains the introduction and disables duplicate starts until its initial save completes", async () => {
    const write = Promise.withResolvers<void>()
    durableStoreFailure.writeGate = write.promise
    render(<GameClient />)
    const start = await screen.findByRole("button", {
      name: "Start",
    })
    fireEvent.click(start)
    expect(screen.getByRole("button", { name: "Start" })).toBe(start)
    expect(start).toBeDisabled()
    expect(start).toHaveAttribute("aria-busy", "true")
    expect(
      screen.queryByRole("main", { name: "Loading your values…" }),
    ).toBeNull()
    write.resolve()
    await screen.findByRole("button", { name: "Battle" })
  })

  it("keeps storage and game input unavailable while writer ownership is unresolved", () => {
    webExclusiveWriterLease.status = "checking"

    render(<GameClient />)

    expect(screen.getByRole("main", { busy: true })).toBeEmptyDOMElement()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Start" }),
    ).not.toBeInTheDocument()
    expect(durableStoreFailure.readCount).toBe(0)
    expect(durableStoreFailure.writeCount).toBe(0)
  })

  it("shares the Dressing Room draft and discards a late preview after returning to the Hub", async () => {
    const { entries } = await createStoredGameClientProfile("editor-share")
    durableStoreFailure.initialEntries = entries
    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof ValuesCardExport.prepareWebValuesCard>>
      >()
    const prepare = vi
      .spyOn(ValuesCardExport, "prepareWebValuesCard")
      .mockReturnValue(pending.promise)
    render(<GameClient />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Customize my values card" }),
    )
    fireEvent.click(await screen.findByRole("button", { name: "Skin 6" }))
    const share = screen.getByRole("button", { name: "Share my values card" })
    fireEvent.click(share)
    await waitFor(() => expect(prepare).toHaveBeenCalledOnce())
    const [model, options] = prepare.mock.calls[0]!
    expect(model.appearance.skinPalette).toBe(6)
    expect(share).toHaveAttribute("aria-busy", "true")
    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Discard changes" }),
    )
    expect(
      await screen.findByRole("button", { name: "Customize my values card" }),
    ).toBeVisible()
    expect(options.signal.aborted).toBe(true)
    await act(async () => pending.reject(new Error("Abandoned draft")))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByText("Abandoned draft")).toBeNull()
  })

  it("keeps Hub Share open when a background achievement acknowledgement finishes", async () => {
    const createdAt = "2026-08-20T12:00:00.000Z"
    const player = createInitialPlayerData({
      schedulerSeed: "home-share",
      createdAt,
    })
    const store = createInMemoryDurableStore()
    const state = await initializeBattleProfileStore({
      store,
      createdAt,
      appVersion: "0.1.0",
      playerData: player,
    })
    const { profile } = player
    const { event } = createBattleChoiceCommit({
      profile,
      winnerId: projectBattlePair(profile.activeDeck, profile.scheduler)[0],
      expectedScheduler: profile.scheduler,
    })
    await commitBattleProfileStoreEvent({
      store,
      state,
      event,
      committedAt: createdAt,
    })
    durableStoreFailure.initialEntries = Array.from(await store.readAll())
    const write = Promise.withResolvers<void>()
    const preview =
      Promise.withResolvers<
        Awaited<ReturnType<typeof ValuesCardExport.prepareWebValuesCard>>
      >()
    vi.spyOn(ValuesCardExport, "prepareWebValuesCard").mockReturnValue(
      preview.promise,
    )
    render(<GameClient />)
    const dismiss = await screen.findByRole("button", {
      name: /^Dismiss achievement/,
    })
    durableStoreFailure.writeGate = write.promise
    fireEvent.click(dismiss)
    await waitFor(() =>
      expect(durableStoreFailure.writeCount).toBeGreaterThan(0),
    )
    const share = screen.getByRole("button", { name: "Share my values card" })
    fireEvent.click(share)
    try {
      await waitFor(() => expect(share).toHaveAttribute("aria-busy", "true"))
    } finally {
      write.resolve()
    }
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /^Dismiss achievement/ }),
      ).toBeNull(),
    )
    expect(share).toHaveAttribute("aria-busy", "true")
    preview.reject(new Error("Preview unavailable"))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Preview unavailable",
    )
  })

  it("keeps a secondary tab read-only and reloads only through Load Latest", async () => {
    webExclusiveWriterLease.status = "read-only"
    const reload = vi
      .spyOn(window.location, "reload")
      .mockImplementation(() => undefined)

    render(<GameClient />)

    expect(
      await screen.findByRole("heading", { name: "Another Tab Is Active" }),
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Start" }),
    ).not.toBeInTheDocument()
    expect(durableStoreFailure.readCount).toBe(1)
    expect(durableStoreFailure.writeCount).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Load Latest" }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it("opens a secondary tab in its saved Spanish language without starting or writing a game", async () => {
    webExclusiveWriterLease.status = "read-only"
    const storedProfile = await createStoredGameClientProfile(
      "read-only-spanish",
      "es-MX",
    )
    durableStoreFailure.initialEntries = storedProfile.entries
    const copy = getLocaleCatalog("es-MX").interfaceCopy.writerConflict

    render(<GameClient routeLocale="en" />)

    expect(screen.getByRole("main", { busy: true })).toBeEmptyDOMElement()
    const heading = await screen.findByRole("heading", { name: copy.title })
    expect(heading.closest("[lang]")).toHaveAttribute("lang", "es-MX")
    expect(
      screen.queryByRole("button", { name: "Start" }),
    ).not.toBeInTheDocument()
    expect(durableStoreFailure.readCount).toBe(1)
    expect(durableStoreFailure.writeCount).toBe(0)
  })

  it("keeps recovery available in the route language when a secondary tab cannot read storage", async () => {
    webExclusiveWriterLease.status = "read-only"
    durableStoreFailure.readEnabled = true
    const copy = getLocaleCatalog("es-MX").interfaceCopy.writerConflict

    render(<GameClient routeLocale="es-MX" />)

    expect(
      await screen.findByRole("heading", { name: copy.title }),
    ).toBeVisible()
    expect(durableStoreFailure.writeCount).toBe(0)
  })

  it("exports validated durable Player Data without mounting the writable game", async () => {
    webExclusiveWriterLease.status = "read-only"
    const storedProfile = await createStoredGameClientProfile(
      "read-only-export-seed",
    )
    durableStoreFailure.initialEntries = storedProfile.entries
    const downloadedBlobs: Blob[] = []
    vi.spyOn(URL, "createObjectURL").mockImplementation((source) => {
      if (!(source instanceof Blob))
        throw new Error("The read-only backup was not a Blob")
      downloadedBlobs.push(source)
      return "blob:read-only-game-client-backup"
    })
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    )

    render(<GameClient />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Export This Tab" }),
    )

    expect(
      await screen.findByText(playerDataPortabilityCopy.exportSuccess),
    ).toBeVisible()
    const downloadedBlob = downloadedBlobs[0]
    if (!downloadedBlob)
      throw new Error("The read-only backup was not delivered")
    const wayvmExport = await decodeWayvmExport(await downloadedBlob.text())
    expect(wayvmExport.playerData).toEqual(storedProfile.playerData)
    expect(durableStoreFailure.readCount).toBe(2)
    expect(durableStoreFailure.writeCount).toBe(0)
    expect(
      screen.queryByRole("button", { name: "Start" }),
    ).not.toBeInTheDocument()
  })

  it.each([
    {
      condition: "has no saved profile",
      entries: [] as [string, string][],
    },
    {
      condition: "contains damaged profile records",
      entries: [
        [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
        [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      ] as [string, string][],
    },
  ])(
    "reports export failure without mutation when durable storage $condition",
    async ({ entries }) => {
      webExclusiveWriterLease.status = "read-only"
      durableStoreFailure.initialEntries = entries

      render(<GameClient />)
      fireEvent.click(
        await screen.findByRole("button", { name: "Export This Tab" }),
      )

      expect(await screen.findByRole("alert")).toHaveTextContent(
        playerDataPortabilityCopy.exportFailure,
      )
      expect(durableStoreFailure.readCount).toBe(2)
      expect(durableStoreFailure.writeCount).toBe(0)
    },
  )

  it("reports a read-only storage outage without attempting recovery writes", async () => {
    webExclusiveWriterLease.status = "read-only"
    durableStoreFailure.readEnabled = true

    render(<GameClient />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Export This Tab" }),
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      playerDataPortabilityCopy.exportFailure,
    )
    expect(durableStoreFailure.readCount).toBe(2)
    expect(durableStoreFailure.writeCount).toBe(0)
  })

  it("limits a loading-origin storage failure to retry without inventing player data", async () => {
    durableStoreFailure.readEnabled = true

    render(<GameClient />)

    expect(
      await screen.findByRole("heading", {
        name: "Progress Cannot Be Saved Reliably",
      }),
    ).toBeVisible()
    expect(
      screen.getByText(/Continuing without a reliable save could lose/),
    ).toBeVisible()
    expect(screen.getByRole("alert")).toHaveTextContent("IndexedDB unavailable")
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled()
    expect(
      screen.queryByRole("button", { name: "Export Current Data" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Return Without New Changes" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Delete All Data" }),
    ).not.toBeInTheDocument()

    durableStoreFailure.readEnabled = false
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }))
    expect(await screen.findByRole("button", { name: "Start" })).toBeEnabled()
    expect(
      screen.getByRole("heading", { name: "What Are Your Values, Mapache?" }),
    ).toBeVisible()
  })

  it("downloads captured unreadable records without claiming they were erased", async () => {
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:unreadable-wayvm-data")
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined)

    render(<GameClient />)

    expect(
      await screen.findByRole("heading", {
        name: "Your Saved Data Needs Attention",
      }),
    ).toBeVisible()
    expect(screen.getByText(/Nothing has been erased\./)).toBeVisible()
    expect(
      screen.getByText(/No last known-good save is available\./),
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole("button", { name: "Export Unreadable Data" }),
    )

    expect(
      await screen.findByText(
        "Your unreadable local data is ready as a diagnostic recovery file.",
      ),
    ).toBeVisible()
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:unreadable-wayvm-data")
    expect(screen.getByText(/Nothing has been erased\./)).toBeVisible()
  })

  it("keeps unreadable data recoverable when browser diagnostic delivery fails", async () => {
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("Browser download failed")
    })

    render(<GameClient />)

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Export Unreadable Data",
      }),
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      playerDataPortabilityCopy.exportFailure,
    )
    expect(screen.getByText(/Nothing has been erased\./)).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Export Unreadable Data" }),
    ).toBeEnabled()
  })

  it("preserves captured unreadable records when retry encounters a temporary storage outage", async () => {
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]

    render(<GameClient />)

    await screen.findByRole("heading", {
      name: "Your Saved Data Needs Attention",
    })
    durableStoreFailure.readEnabled = true
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "IndexedDB unavailable",
    )
    expect(
      screen.getByRole("heading", {
        name: "Your Saved Data Needs Attention",
      }),
    ).toBeVisible()
    expect(screen.getByText(/Nothing has been erased\./)).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Export Unreadable Data" }),
    ).toBeEnabled()
  })

  it("deletes captured unreadable records only after exact complete-erasure acknowledgment", async () => {
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000111",
    )

    render(<GameClient />)

    fireEvent.click(
      await screen.findByRole("button", { name: "Delete All Data" }),
    )
    expect(
      await screen.findByRole("heading", { name: "Delete All Data?" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Delete All Data" }),
      ).toHaveFocus(),
    )
    fireEvent.click(screen.getByRole("button", { name: "Delete All Data" }))
    await screen.findByRole("heading", { name: "Delete All Data?" })
    const deleteAllDataButton = screen.getByRole("button", {
      name: "Delete All Data",
    })
    expect(deleteAllDataButton).toBeDisabled()
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: DELETE_ALL_DATA_ACKNOWLEDGMENT,
      }),
    )
    expect(deleteAllDataButton).toBeEnabled()
    fireEvent.click(deleteAllDataButton)

    expect(
      await screen.findByRole("heading", {
        name: "What Are Your Values, Mapache?",
      }),
    ).toBeVisible()
    expect(
      screen.getByText(
        playerDataResetCopy["delete-all-data"].successAnnouncement,
      ),
    ).toBeVisible()
  })

  it("restores a retained last-known-good save only after validated browser review", async () => {
    const serializedBackup = await createSerializedGameClientBackup({
      schedulerSeed: "known-good-browser-recovery",
      sourceBuild: "known-good-browser-build",
    })
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      [BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY, serializedBackup],
    ]

    render(<GameClient />)

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Restore Last Known-Good Save",
      }),
    )
    expect(
      await screen.findByRole("heading", {
        name: "Restore Last Known-Good Save?",
      }),
    ).toBeVisible()
    fireEvent.click(screen.getByText("Technical details"))
    expect(screen.getByText("known-good-browser-build")).toBeVisible()
    expect(
      screen.getByText(/unreadable current save will be preserved/),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: "Restore Last Known-Good Save",
        }),
      ).toHaveFocus(),
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Restore Last Known-Good Save" }),
    )
    await screen.findByRole("heading", {
      name: "Restore Last Known-Good Save?",
    })
    fireEvent.click(screen.getByRole("button", { name: "Restore Save" }))

    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(screen.getByText("Last known-good save restored.")).toBeVisible()
  })

  it("validates and explicitly imports a selected backup over corrupt browser storage", async () => {
    const serializedBackup = await createSerializedGameClientBackup({
      schedulerSeed: "selected-browser-recovery",
      sourceBuild: "selected-browser-build",
    })
    const backupFile = new File(
      [serializedBackup],
      "selected-wayvm-recovery.json",
      { type: "application/json" },
    )
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]

    render(<GameClient />)

    await screen.findByRole("heading", {
      name: "Your Saved Data Needs Attention",
    })
    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for recovery in What Are Your Values, Mapache?",
      ),
      { target: { files: [backupFile] } },
    )
    expect(
      await screen.findByRole("heading", { name: "Review Import" }),
    ).toBeVisible()
    fireEvent.click(screen.getByText("Technical details"))
    expect(screen.getByText("selected-browser-build")).toBeVisible()
    expect(
      screen.getByText(
        "Import this backup? The unreadable current save will be preserved until replacement succeeds.",
      ),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Import & Replace" }))

    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(
      screen.getByText("Your backup replaced the unreadable local data."),
    ).toBeVisible()
  })

  it("keeps corrupt data recoverable when the browser cannot read a selected backup", async () => {
    durableStoreFailure.initialEntries = [
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ]
    const unreadableBackup = new File(
      ['["wayvm-export"]'],
      "unreadable-recovery-backup.json",
      { type: "application/json" },
    )
    vi.spyOn(unreadableBackup, "text").mockRejectedValue(
      new Error("Browser file access failed"),
    )

    render(<GameClient />)

    await screen.findByRole("heading", {
      name: "Your Saved Data Needs Attention",
    })
    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for recovery in What Are Your Values, Mapache?",
      ),
      { target: { files: [unreadableBackup] } },
    )

    const issue = await screen.findByRole("alert")
    expect(issue).toHaveTextContent(playerDataPortabilityCopy.importInvalid)
    expect(issue).toHaveFocus()
    expect(screen.getByText(/Nothing has been erased\./)).toBeVisible()
    expect(screen.getByRole("button", { name: "Import Backup" })).toBeEnabled()
  })

  it("exports the in-memory profile and returns safely after first-run persistence fails", async () => {
    durableStoreFailure.writeEnabled = true
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000112",
    )
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    vi.spyOn(URL, "createObjectURL").mockReturnValue(
      "blob:initialization-recovery",
    )
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))

    expect(
      await screen.findByRole("heading", {
        name: "Progress Cannot Be Saved Reliably",
      }),
    ).toBeVisible()
    expect(screen.getByRole("alert")).toHaveTextContent(
      "IndexedDB write failed",
    )
    expect(
      screen.getByRole("button", { name: "Export Current Data" }),
    ).toBeEnabled()
    expect(
      screen.getByRole("button", { name: "Return Without New Changes" }),
    ).toBeEnabled()
    expect(
      screen.queryByRole("button", { name: "Delete All Data" }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Export Current Data" }))
    expect(
      await screen.findByText("Your current data backup is ready."),
    ).toBeVisible()
    expect(click).toHaveBeenCalledOnce()
    fireEvent.click(
      screen.getByRole("button", { name: "Return Without New Changes" }),
    )

    expect(
      await screen.findByRole("heading", {
        name: "What Are Your Values, Mapache?",
      }),
    ).toBeVisible()
  })

  it(
    "retains a failed Battle choice until Retry save accepts it exactly once",
    { timeout: 10_000 },
    async () => {
      vi.spyOn(crypto, "randomUUID").mockReturnValue(
        "00000000-0000-4000-8000-000000000113",
      )
      render(<GameClient />)
      fireEvent.click(await screen.findByRole("button", { name: "Start" }))
      fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
      const winnerCard = await screen.findByRole("button", {
        name: /Choice 1\.$/,
      })

      durableStoreFailure.writeEnabled = true
      fireEvent.click(winnerCard)

      expect(
        await screen.findByRole("heading", {
          name: "Local save error",
        }),
      ).toBeVisible()
      expect(screen.getByRole("alert")).toHaveTextContent(
        "IndexedDB write failed",
      )
      expect(
        screen.getByRole("button", { name: "Export pending data" }),
      ).toBeEnabled()
      expect(
        screen.queryByRole("button", { name: "Return Without New Changes" }),
      ).not.toBeInTheDocument()
      fireEvent.keyDown(window, { key: "Escape" })
      expect(
        screen.getByRole("heading", { name: "Local save error" }),
      ).toBeVisible()
      expect(screen.queryByText("Saved locally")).not.toBeInTheDocument()
      durableStoreFailure.writeEnabled = false
      fireEvent.click(screen.getByRole("button", { name: "Retry save" }))
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled(),
      )
      fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
      expect(
        await screen.findByRole("heading", { name: "Results" }),
      ).toBeVisible()
      expect(screen.getByText("Saved locally")).toBeVisible()
      await waitFor(
        () =>
          expect(
            screen.getByRole("region", { name: "Profile progress" }),
          ).toHaveTextContent("Profile XP 4"),
        { timeout: 5000 },
      )
    },
  )

  it("preserves a Custom Value review after failed saving and commits on retry", async () => {
    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Add value" }))
    fireEvent.change(await screen.findByLabelText("Value name"), {
      target: { value: "Craftsmanship" },
    })
    fireEvent.change(screen.getByLabelText("Definition"), {
      target: { value: "To make original solutions." },
    })
    durableStoreFailure.writeEnabled = true
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "IndexedDB write failed",
    )
    expect(screen.getByText("To make original solutions.")).toBeVisible()
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
    durableStoreFailure.writeEnabled = false
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(
      await screen.findByText(
        "Your Custom Values are saved and ready to battle.",
      ),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))
    expect(await screen.findByText("104 Active Values")).toBeVisible()
  })

  it("carries one canonical battle result back to the earned Hub ranking", async () => {
    const setItem = vi.spyOn(webStorage, "setItem")
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000041",
    )

    render(<GameClient />)

    expect(await screen.findByRole("button", { name: "Start" })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Start" }))

    expect(await screen.findByText("Not ranked yet")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Battle" }))

    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    const winnerName = winnerCard.querySelector("h2")?.textContent
    if (!winnerName) {
      throw new Error("The projected winner card is unavailable")
    }

    fireEvent.click(winnerCard)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
    expect(
      await screen.findByRole("heading", { name: "Results" }),
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "See my values" })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "See my values" }))

    expect(
      await screen.findByRole("heading", { name: "My Top Five Life Values" }),
    ).toBeVisible()
    const winningValue = screen.getByText(winnerName).closest("li")
    expect(winningValue).toBeVisible()
    expect(winningValue).toHaveTextContent("#1")
    expect(screen.getAllByText("Level 3")[0]).toBeVisible()
    expect(setItem).not.toHaveBeenCalled()
  })

  it("routes app-level Undo and Redo actions through the durable history", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000043",
    )

    render(<GameClient />)

    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))

    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    fireEvent.click(winnerCard)

    const undoButton = await screen.findByRole("button", { name: "Undo" })
    await waitFor(() => expect(undoButton).toBeEnabled())
    fireEvent.click(undoButton)

    const redoButton = screen.getByRole("button", { name: "Redo" })
    await waitFor(() => expect(redoButton).toBeEnabled())
    fireEvent.click(redoButton)

    await waitFor(() => expect(redoButton).toBeDisabled())
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled()
  })

  it("remembers a language across introductions without saving a profile before Start", async () => {
    const firstVisit = render(<GameClient routeLocale="en" />)
    fireEvent.change(
      await screen.findByRole("combobox", { name: "Language" }),
      {
        target: { value: "es-MX" },
      },
    )
    expect(await screen.findByRole("button", { name: "Empezar" })).toBeEnabled()
    firstVisit.unmount()

    render(<GameClient routeLocale="en" />)
    expect(await screen.findByRole("combobox", { name: "Idioma" })).toHaveValue(
      "es-MX",
    )
    expect(screen.getByRole("button", { name: "Empezar" })).toBeEnabled()
    expect(durableStoreFailure.writeCount).toBe(0)
  })

  it("persists a first-run profile only after introduction completion", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000042",
    )

    render(<GameClient />)

    const start = await screen.findByRole("button", { name: "Start" })
    expect(
      screen.getByRole("heading", { name: "What Are Your Values, Mapache?" }),
    ).toBeVisible()

    fireEvent.click(start)

    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
  })

  it("opens the complete All Values ranking and returns to the unchanged Hub", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000044",
    )

    render(<GameClient />)

    expect(await screen.findByRole("button", { name: "Start" })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Start" }))

    expect(await screen.findByText("Not ranked yet")).toBeVisible()
    screen.getByRole("region", { name: "Included values" }).scrollTop = 400
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))

    expect(
      await screen.findByRole("heading", { name: "All Values", level: 1 }),
    ).toBeVisible()
    expect(screen.getByText("103 Active Values")).toBeVisible()
    expect(screen.getAllByRole("listitem")).toHaveLength(103)

    fireEvent.click(screen.getByRole("button", { name: "Back" }))

    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(screen.getByText("Not ranked yet")).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Browse All Values" }),
    ).toHaveFocus()
    expect(
      screen.getByRole("region", { name: "Included values" }).scrollTop,
    ).toBe(400)
  })

  it("keeps Hub drafts through a failed batch save and clears them only after a successful retry", async () => {
    const downloadedBlobs: Blob[] = []
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    )
    vi.spyOn(URL, "createObjectURL").mockImplementation((source) => {
      if (!(source instanceof Blob)) throw new Error("Expected a backup Blob")
      downloadedBlobs.push(source)
      return "blob:custom-value-backup"
    })
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Add value" }))
    fireEvent.change(screen.getByLabelText("Value name"), {
      target: { value: "Craftsmanship" },
    })
    fireEvent.change(screen.getByLabelText("Definition"), {
      target: { value: "To solve problems in my own way." },
    })
    fireEvent.click(screen.getByRole("button", { name: "Export Data" }))
    await waitFor(() => expect(downloadedBlobs).toHaveLength(1))
    const backup = downloadedBlobs[0]
    if (!backup) throw new Error("Expected the pre-change backup")
    const decodedBackup = await decodeWayvmExport(await backup.text())
    expect(
      decodedBackup.playerData.profile.activeDeck.customValues,
    ).toHaveLength(0)
    durableStoreFailure.writeEnabled = true
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "IndexedDB write failed",
    )
    expect(screen.getByLabelText("Definition")).toHaveValue(
      "To solve problems in my own way.",
    )
    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    expect(
      screen.getByRole("dialog", { name: "Keep your changes?" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }))
    expect(screen.getByLabelText("Definition")).toHaveValue(
      "To solve problems in my own way.",
    )
    durableStoreFailure.writeEnabled = false
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(
      await screen.findByText(
        "Your Custom Values are saved and ready to battle.",
      ),
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Edit Craftsmanship" }),
    ).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add value" })).toHaveFocus(),
    )
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))
    expect(await screen.findByText("104 Active Values")).toBeVisible()
  })

  it("preserves the active pair while Menu resumes or routes through Browse All Values", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000065",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const initialChoiceNames = (
      await screen.findAllByRole("button", {
        name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
      })
    ).map((button) => button.getAttribute("aria-label"))

    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    expect(await screen.findByRole("dialog", { name: "Menu" })).toBeVisible()
    fireEvent.keyDown(window, { key: "1" })
    fireEvent.click(screen.getByRole("button", { name: "Resume Battle" }))

    expect(
      screen
        .getAllByRole("button", {
          name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
        })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(initialChoiceNames)
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Browse All Values" }),
    )
    expect(
      await screen.findByRole("heading", { name: "All Values", level: 1 }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))

    expect(
      (
        await screen.findAllByRole("button", {
          name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
        })
      ).map((button) => button.getAttribute("aria-label")),
    ).toEqual(initialChoiceNames)
  })

  it("persists Settings from an active battle and returns through the shared reset review to the exact pair", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000069",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const initialChoiceNames = (
      await screen.findAllByRole("button", {
        name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
      })
    ).map((button) => button.getAttribute("aria-label"))

    await openProductMenuDestination("Settings")
    expect(
      await screen.findByRole("heading", { name: "Settings", level: 1 }),
    ).toBeVisible()
    const controlHintsGroup = screen.getByRole("group", {
      name: "Control Hints",
    })
    expect(
      within(controlHintsGroup).getByRole("radio", { name: /^Auto/ }),
    ).toBeChecked()

    fireEvent.click(
      within(controlHintsGroup).getByRole("radio", { name: /^Off/ }),
    )
    await waitFor(() => {
      expect(
        within(screen.getByRole("group", { name: "Control Hints" })).getByRole(
          "radio",
          { name: /^Off/ },
        ),
      ).toBeChecked()
      expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    })

    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(
      await screen.findByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(
      screen.getByRole("heading", { name: "Settings", level: 1 }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("button", {
            name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
          })
          .map((button) => button.getAttribute("aria-label")),
      ).toEqual(initialChoiceNames),
    )

    await openProductMenuDestination("Settings")
    expect(
      within(
        await screen.findByRole("group", { name: "Control Hints" }),
      ).getByRole("radio", { name: /^Off/ }),
    ).toBeChecked()
  })

  it("makes the persisted Reduced Motion setting authoritative for CSS presentation", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000070",
    )

    render(<GameClient />)
    expect(document.documentElement).not.toHaveAttribute(
      "data-wayvm-reduced-motion",
    )
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Settings")

    const getReducedMotionOption = (name: RegExp) =>
      within(screen.getByRole("group", { name: "Reduced Motion" })).getByRole(
        "radio",
        { name },
      )

    expect(getReducedMotionOption(/^Follow System/)).toBeChecked()
    fireEvent.click(getReducedMotionOption(/^On/))
    await waitFor(() => {
      expect(getReducedMotionOption(/^On/)).toBeChecked()
      expect(document.documentElement).toHaveAttribute(
        "data-wayvm-reduced-motion",
      )
    })

    fireEvent.click(getReducedMotionOption(/^Off/))
    await waitFor(() => {
      expect(getReducedMotionOption(/^Off/)).toBeChecked()
      expect(document.documentElement).not.toHaveAttribute(
        "data-wayvm-reduced-motion",
      )
    })

    fireEvent.click(getReducedMotionOption(/^Follow System/))
    await waitFor(() => {
      expect(getReducedMotionOption(/^Follow System/)).toBeChecked()
      expect(document.documentElement).not.toHaveAttribute(
        "data-wayvm-reduced-motion",
      )
    })
  })

  it("reopens guidance above the exact active pair and restores focus to its Menu action", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000067",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const initialChoiceNames = (
      await screen.findAllByRole("button", {
        name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
      })
    ).map((button) => button.getAttribute("aria-label"))
    const menuAction = screen.getByRole("button", { name: "Menu" })
    expect(menuAction).not.toHaveFocus()

    fireEvent.click(menuAction)
    fireEvent.click(await screen.findByRole("button", { name: "How It Works" }))

    expect(
      await screen.findByRole("dialog", { name: "How It Works" }),
    ).toBeVisible()
    expect(
      screen.getByText("Start With 103 Values or Add Your Own"),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Close" }))

    await waitFor(() => expect(menuAction).toHaveFocus())
    expect(
      screen
        .getAllByRole("button", {
          name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
        })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(initialChoiceNames)
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  })

  it("opens Controls above the exact active pair and restores focus without accepting battle input", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000068",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const initialChoiceNames = (
      await screen.findAllByRole("button", {
        name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
      })
    ).map((button) => button.getAttribute("aria-label"))
    const menuAction = screen.getByRole("button", { name: "Menu" })
    menuAction.focus()

    fireEvent.click(menuAction)
    fireEvent.click(await screen.findByRole("button", { name: "Controls" }))

    const controls = await screen.findByRole("dialog", { name: "Controls" })
    expect(within(controls).getByText("1 or A")).toBeVisible()
    fireEvent.keyDown(window, { key: "1" })
    fireEvent.click(
      within(controls).getAllByRole("button", { name: "Close" })[1],
    )

    await waitFor(() => expect(menuAction).toHaveFocus())
    expect(
      screen
        .getAllByRole("button", {
          name: VALUE_CHOICE_ACCESSIBLE_NAME_PATTERN,
        })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(initialChoiceNames)
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  })

  it("routes the flat Menu between every shipped utility surface", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000066",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Achievements")
    expect(
      await screen.findByRole("heading", { name: "Achievements", level: 1 }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    await openProductMenuDestination("Import & Export")
    expect(
      await screen.findByRole("heading", {
        name: "Import & Export",
        level: 1,
      }),
    ).toBeVisible()

    await openProductMenuDestination("Browse All Values")
    expect(
      await screen.findByRole("heading", { name: "All Values", level: 1 }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    await openProductMenuDestination("Custom Values")
    expect(
      await screen.findByRole("form", { name: "Add Custom Value" }),
    ).toBeVisible()
  })

  it("returns an unmatched All Values search to the single Hub editor", async () => {
    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Browse All Values" }),
    )
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search All Values" }),
      {
        target: { value: "My craftsmanship" },
      },
    )
    fireEvent.click(screen.getByRole("button", { name: "Add value" }))
    expect(await screen.findByLabelText("Value name")).toHaveValue(
      "My craftsmanship",
    )
    expect(
      screen.getAllByRole("form", { name: "Add Custom Value" }),
    ).toHaveLength(1)
    expect(
      screen.getByRole("heading", {
        name: "What Are Your Values, Mapache?",
        level: 1,
      }),
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Battle" }),
    ).not.toBeInTheDocument()
  })

  it("opens the complete live achievement catalog and restores focus to its Hub action", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000054",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Achievements")

    expect(
      await screen.findByRole("heading", { name: "Achievements", level: 1 }),
    ).toHaveFocus()
    expect(screen.getByText("0 of 40 unlocked")).toBeVisible()
    expect(screen.getAllByRole("listitem")).toHaveLength(40)
    expect(screen.getByText("2,400 Battles")).toBeVisible()
    expect(screen.getByText("Reach Level 100")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(await screen.findByRole("button", { name: "Menu" })).toHaveFocus()

    fireEvent.click(screen.getByRole("button", { name: "Battle" }))
    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    fireEvent.click(winnerCard)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
    await openProductMenuDestination("Achievements")

    expect(await screen.findByText("1 of 40 unlocked")).toBeVisible()
    const firstBattle = screen.getAllByRole("listitem")[0]!
    expect(within(firstBattle).getByText("Unlocked")).toBeVisible()
    expect(within(firstBattle).getByRole("time")).toBeVisible()
    expect(
      within(firstBattle).queryByText("1 of 1 comparisons"),
    ).not.toBeInTheDocument()
  })

  it("announces the first durable milestone without blocking the next comparison and persists explicit dismissal", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000055",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    fireEvent.click(winnerCard)

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "First Battle" }),
      ).toBeVisible(),
    )
    const battleSurface = screen.getByRole("main", { name: "Value battle" })
    const achievementBanner = screen.getByRole("complementary", {
      name: "Achievement unlocked",
    })
    expect(within(achievementBanner).getByRole("status")).toHaveTextContent(
      "Achievement unlocked: First Battle.",
    )
    expect(battleSurface).toContainElement(achievementBanner)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled(),
    )
    expect(battleSurface).toHaveAttribute("aria-busy", "false")
    const nextChoices = within(battleSurface).getAllByRole("button", {
      name: /^Choose /,
    })
    expect(nextChoices).toHaveLength(2)
    for (const choice of nextChoices) expect(choice).toBeEnabled()

    fireEvent.click(
      screen.getByRole("button", { name: /^Dismiss achievement/ }),
    )

    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Achievement unlocked" }),
      ).not.toBeInTheDocument(),
    )
    expect(battleSurface).toBeVisible()
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled()
  })

  it("contains a missing achievement presentation and retries without losing earned progress", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000057",
    )
    vi.spyOn(console, "error").mockImplementation(() => undefined)

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })

    const brokenProjection = vi
      .spyOn(AchievementPresentation, "projectAchievementCatalog")
      .mockReturnValue(Object.freeze([]))
    fireEvent.click(winnerCard)

    expect(
      await screen.findByRole("heading", {
        name: "Let’s get you back to your game",
      }),
    ).toBeVisible()
    brokenProjection.mockRestore()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("button", { name: "Undo" })).toBeEnabled()
  })

  it("preserves the unlocked milestone and complete recovery choices when banner acknowledgement cannot persist", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000056",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    fireEvent.click(winnerCard)
    await screen.findByRole("heading", { name: "First Battle" })

    durableStoreFailure.writeEnabled = true
    fireEvent.click(
      screen.getByRole("button", { name: /^Dismiss achievement/ }),
    )

    expect(
      await screen.findByRole("heading", {
        name: "Progress Cannot Be Saved Reliably",
      }),
    ).toBeVisible()
    expect(screen.getByRole("alert")).toHaveTextContent(
      "IndexedDB write failed",
    )
    expect(
      screen.getByRole("button", { name: "Export Current Data" }),
    ).toBeEnabled()
    expect(
      screen.getByRole("button", { name: "Return Without New Changes" }),
    ).toBeEnabled()
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled()

    durableStoreFailure.writeEnabled = false
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }))

    expect(
      await screen.findByRole("main", { name: "Value battle" }),
    ).toBeVisible()
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Achievement unlocked" }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled()
  })

  it("keeps Hub rows informational and restores the explicit Browse action on return", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000046",
    )

    render(<GameClient />)

    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    const acceptance = await screen.findByRole("heading", {
      name: "Acceptance",
      level: 3,
    })
    fireEvent.click(acceptance)
    expect(
      screen.getByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(acceptance.closest("li")).toHaveAttribute("tabindex", "-1")
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))

    expect(
      await screen.findByRole("heading", { name: "All Values", level: 1 }),
    ).toBeVisible()
    expect(screen.getByRole("heading", { name: "Acceptance" })).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Browse All Values" }),
    ).toHaveFocus()
  })

  it(
    "adds, edits, and deletes a Custom Value without resetting retained rankings",
    { timeout: 10_000 },
    async () => {
      vi.spyOn(crypto, "randomUUID").mockReturnValue(
        "00000000-0000-4000-8000-000000000045",
      )

      render(<GameClient />)

      fireEvent.click(await screen.findByRole("button", { name: "Start" }))
      fireEvent.click(await screen.findByRole("button", { name: "Add value" }))

      fireEvent.change(await screen.findByLabelText("Value name"), {
        target: { value: "Craftsmanship" },
      })
      fireEvent.change(screen.getByLabelText("Definition"), {
        target: { value: "To make original solutions." },
      })
      fireEvent.click(screen.getByRole("button", { name: "Save" }))
      await screen.findByText(
        "Your Custom Values are saved and ready to battle.",
      )
      fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))
      await screen.findByText("104 Active Values")

      const customValueRow = await waitFor(() => {
        const valueText = screen
          .getAllByText("Craftsmanship")
          .find((element) => element.closest("li"))
        const valueRow = valueText?.closest("li")
        if (!valueRow) {
          throw new Error("The added Custom Value row is unavailable")
        }
        return valueRow
      })
      expect(
        screen.queryByRole("form", { name: "Add Custom Value" }),
      ).not.toBeInTheDocument()
      fireEvent.click(
        within(customValueRow).getByRole("button", { name: "Edit" }),
      )
      fireEvent.change(screen.getByLabelText("Value Name"), {
        target: { value: "Curiosity Engine" },
      })
      fireEvent.change(screen.getByLabelText("What This Value Means to Me"), {
        target: { value: "To explore how things connect." },
      })
      fireEvent.click(screen.getByRole("button", { name: "Review Update" }))
      fireEvent.click(screen.getByRole("button", { name: "Update Value" }))

      const updatedValueRow = await waitFor(() => {
        const valueText = screen
          .getAllByText("Curiosity Engine")
          .find((element) => element.closest("li"))
        const valueRow = valueText?.closest("li")
        if (!valueRow) {
          throw new Error("The updated Custom Value row is unavailable")
        }
        return valueRow
      })
      expect(
        screen.queryByRole("alertdialog", { name: "Update Craftsmanship?" }),
      ).not.toBeInTheDocument()
      fireEvent.click(
        within(updatedValueRow).getByRole("button", { name: "Delete" }),
      )
      fireEvent.click(screen.getByRole("button", { name: "Delete Value" }))

      await waitFor(() =>
        expect(screen.getAllByRole("listitem")).toHaveLength(103),
      )
      expect(screen.getByText("103 Active Values")).toBeVisible()
    },
  )

  it("downloads a private JSON backup and restores Hub focus after closing", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000048",
    )
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:game-client-backup")
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined)

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Export Data" }))

    expect(
      await screen.findByText(playerDataPortabilityCopy.exportSuccess),
    ).toBeVisible()
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:game-client-backup")

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        level: 2,
      }),
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus()
  })

  it("previews and restores a complete local backup before returning to Hub", async () => {
    const createdAt = "2026-08-06T12:00:00.000Z"
    const initialPlayerData = createInitialPlayerData({
      schedulerSeed: "imported-game-client-seed",
      createdAt,
    })
    const customValueCommit = createCustomValueAddCommit({
      profile: initialPlayerData.profile,
      name: "Craftsmanship",
      definition: "To make original solutions.",
      now: () => createdAt,
      randomUuid: () => "00000000-0000-4000-8000-000000000049",
    })
    const importedPlayerData = createPlayerData({
      ...initialPlayerData,
      profile: customValueCommit.profile,
      achievements: createInitialAchievementState(
        customValueCommit.profile.activeDeck,
      ),
    })
    const wayvmExport = await createWayvmExport({
      exportedAt: createdAt,
      sourceAppVersion: "5.2.0",
      sourceBuild: "portable-build-49",
      playerData: importedPlayerData,
    })
    const backupFile = new File(
      [serializeWayvmExport(wayvmExport)],
      "wayvm-backup.json",
      { type: "application/json" },
    )
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000050",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for What Are Your Values, Mapache?",
      ),
      {
        target: { files: [backupFile] },
      },
    )

    expect(
      await screen.findByRole("heading", { name: "Review Import" }),
    ).toBeVisible()
    fireEvent.click(screen.getByText("Technical details"))
    expect(screen.getByText("portable-build-49")).toBeVisible()
    expect(screen.queryByText("Craftsmanship")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(
      await screen.findByText(playerDataPortabilityCopy.importCancelled),
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Choose Backup" })).toHaveFocus()
    expect(screen.queryByText("Craftsmanship")).not.toBeInTheDocument()

    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for What Are Your Values, Mapache?",
      ),
      {
        target: { files: [backupFile] },
      },
    )
    expect(
      screen.queryByText(playerDataPortabilityCopy.importCancelled),
    ).not.toBeInTheDocument()
    expect(
      await screen.findByRole("heading", { name: "Review Import" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Import & Replace" }))

    expect(
      await screen.findByText(playerDataPortabilityCopy.importSuccess),
    ).toBeVisible()
    expect(screen.getAllByRole("listitem")).toHaveLength(104)
    expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus()
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))
    expect(await screen.findByText("Craftsmanship")).toBeVisible()
    expect(screen.getAllByRole("listitem")).toHaveLength(104)
  })

  it("reports browser backup delivery failure without leaving private bytes pending", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000051",
    )
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("Browser download failed")
    })

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Export Data" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      playerDataPortabilityCopy.exportFailure,
    )
    expect(screen.getByRole("button", { name: "Export Data" })).toBeEnabled()
  })

  it("rejects an invalid selected backup and preserves the current Hub values", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000052",
    )
    const invalidBackup = new File(["{}"], "invalid-wayvm-backup.json", {
      type: "application/json",
    })

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for What Are Your Values, Mapache?",
      ),
      {
        target: { files: [invalidBackup] },
      },
    )

    const issue = await screen.findByRole("alert")
    expect(issue).toHaveTextContent(playerDataPortabilityCopy.importInvalid)
    expect(issue).toHaveFocus()
    expect(screen.getByRole("button", { name: "Choose Backup" })).toBeEnabled()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(await screen.findAllByRole("listitem")).toHaveLength(103)
  })

  it("normalizes an unreadable browser file and keeps backup selection retryable", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000053",
    )
    const unreadableBackup = new File(
      ['["wayvm-export"]'],
      "unreadable-wayvm-backup.json",
      { type: "application/json" },
    )
    vi.spyOn(unreadableBackup, "text").mockRejectedValue(
      new Error("Browser file access failed"),
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.change(
      screen.getByLabelText(
        "Choose JSON backup for What Are Your Values, Mapache?",
      ),
      {
        target: { files: [unreadableBackup] },
      },
    )

    const issue = await screen.findByRole("alert")
    expect(issue).toHaveTextContent(playerDataPortabilityCopy.importInvalid)
    expect(issue).toHaveFocus()
    expect(screen.getByRole("button", { name: "Choose Backup" })).toBeEnabled()
  })

  it("deletes every Custom Value through one exact review without touching canonical values", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000060",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Add value" }))
    fireEvent.change(await screen.findByLabelText("Value name"), {
      target: { value: "Craftsmanship" },
    })
    fireEvent.change(screen.getByLabelText("Definition"), {
      target: { value: "To make original solutions." },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await screen.findByText("Your Custom Values are saved and ready to battle.")
    fireEvent.click(screen.getByRole("button", { name: "Browse All Values" }))
    await screen.findByText("104 Active Values")
    expect(await screen.findByText("104 Active Values")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    await openProductMenuDestination("Import & Export")

    fireEvent.click(
      screen.getByRole("button", { name: "Delete All Custom Values" }),
    )
    expect(
      await screen.findByRole("heading", {
        name: "Delete All Custom Values?",
      }),
    ).toBeVisible()
    expect(
      screen.getByText(/Your battles return to the 103 included values/),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Delete All Custom Values" }),
      ).toHaveFocus(),
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Delete All Custom Values" }),
    )
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Delete All Custom Values",
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["delete-all-custom-values"].successAnnouncement,
      ),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Delete All Custom Values" }),
    ).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(await screen.findAllByRole("listitem")).toHaveLength(103)
    expect(
      screen.queryByText("Craftsmanship", { selector: "span" }),
    ).not.toBeInTheDocument()
  })

  it("resets played levels and ranking through the durable scoped flow", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000061",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    fireEvent.click(await screen.findByRole("button", { name: "Battle" }))
    const winnerCard = await screen.findByRole("button", {
      name: /Choice 1\.$/,
    })
    fireEvent.click(winnerCard)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
    expect(
      await screen.findByRole("heading", { name: "Results" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "See my values" }))
    expect((await screen.findAllByText("Level 3"))[0]).toBeVisible()
    await openProductMenuDestination("Import & Export")

    fireEvent.click(
      screen.getByRole("button", { name: "Reset Levels & Experience" }),
    )
    expect(
      await screen.findByText(
        /Your value ranking starts over with all values tied/,
      ),
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole("button", { name: "Reset Levels & Experience" }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-levels-and-experience"].successAnnouncement,
      ),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(await screen.findByText("Not ranked yet")).toBeVisible()
    expect(
      screen.queryByRole("heading", { name: "My Top Five Life Values" }),
    ).toBeNull()
    expect(screen.getAllByRole("listitem")).toHaveLength(103)
  })

  it("exports a private backup without dismissing the reviewed reset", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000062",
    )
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:reset-backup")
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(
      await screen.findByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Export Data" }))

    expect(
      await screen.findByText(
        "Your private backup is ready. Review the reset when you are ready.",
      ),
    ).toBeVisible()
    expect(
      screen.getByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Reset Achievements" }),
    ).toBeEnabled()
    expect(click).toHaveBeenCalledOnce()
  })

  it("keeps the reviewed reset available after browser backup delivery fails", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000065",
    )
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("Browser download failed")
    })

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(
      await screen.findByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Export Data" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      playerDataPortabilityCopy.exportFailure,
    )
    expect(
      screen.getByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Reset Achievements" }),
    ).toBeEnabled()
  })

  it("preserves the reviewed reset and current data after a failed write then retries", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000063",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(
      await screen.findByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()

    durableStoreFailure.writeEnabled = true
    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))

    const issue = await screen.findByRole("alert")
    expect(issue).toHaveTextContent("IndexedDB write failed")
    expect(issue).toHaveFocus()
    expect(
      screen.getByRole("heading", { name: "Reset Achievements?" }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Reset Achievements" }),
    ).toBeEnabled()

    durableStoreFailure.writeEnabled = false
    fireEvent.click(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-achievements"].successAnnouncement,
      ),
    ).toBeVisible()
  })

  it("requires acknowledgment then deletes all local data and returns to Introduction", async () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000064",
    )

    render(<GameClient />)
    fireEvent.click(await screen.findByRole("button", { name: "Start" }))
    await openProductMenuDestination("Import & Export")
    fireEvent.click(screen.getByRole("button", { name: "Delete All Data" }))

    expect(
      await screen.findByRole("heading", { name: "Delete All Data?" }),
    ).toBeVisible()
    const confirmation = screen.getByRole("button", {
      name: "Delete All Data",
    })
    expect(confirmation).toBeDisabled()
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: DELETE_ALL_DATA_ACKNOWLEDGMENT,
      }),
    )
    expect(confirmation).toBeEnabled()
    fireEvent.click(confirmation)

    expect(
      await screen.findByRole("heading", {
        name: "What Are Your Values, Mapache?",
      }),
    ).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent(
      playerDataResetCopy["delete-all-data"].successAnnouncement,
    )

    fireEvent.click(screen.getByRole("button", { name: "Start" }))
    expect(
      await screen.findByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeVisible()
    expect(
      screen.queryByText(
        playerDataResetCopy["delete-all-data"].successAnnouncement,
      ),
    ).not.toBeInTheDocument()
  })
})
