import { playerDataPortabilityCopy } from "@game/data/src/PlayerDataPortabilityCopy"
import { playerDataRecoveryCopy } from "@game/data/src/PlayerDataRecoveryCopy"
import {
  playerDataResetBackupReadyNotice,
  playerDataResetCopy,
} from "@game/data/src/PlayerDataResetCopy"
import {
  createSeethingSwarmTypographyOnlyRuntimeClipCatalog,
  type SeethingSwarmRuntimeClipCatalog,
} from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { ZOO_ANIMALS } from "@game/data/src/ZooAnimals"
import {
  BATTLE_PROFILE_MANIFEST_KEY,
  BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY,
  BATTLE_PROFILE_SNAPSHOT_A_KEY,
} from "@game/machines/src/BattleProfileStore"
import { createInMemoryDurableStore } from "@game/machines/src/InMemoryDurableStore"
import { DELETE_ALL_DATA_ACKNOWLEDGMENT } from "@game/machines/src/PlayerDataReset"
import { createWayvmExportV1TestVector } from "@game/machines/src/WayvmExportV1TestVector"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals"
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native"
import { AppState, BackHandler, type AppStateStatus } from "react-native"
import NativeGameClient from "@/components/NativeGameClient"
import useNativePlayerDataFiles from "@/components/useNativePlayerDataFiles"
import { expoDurableStore } from "@/lib/ExpoDurableStore"
import type { NativePlayerDataFileDestination } from "@/lib/NativePlayerDataFileEvents"

jest.mock("@/components/NativeHeroes99Hero", () => ({
  __esModule: true,
  default: () => null,
}))

jest.mock("@/components/NativeValuesCardShare", () => ({
  __esModule: true,
  default: () => null,
}))

jest.mock("@/lib/ExpoDurableStore", () => ({
  expoDurableStore: {
    readAll: jest.fn(),
    compareAndSwapVerified: jest.fn(),
  },
}))

jest.mock("@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog", () => {
  const { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } =
    jest.requireActual<
      typeof import("@game/data/src/SeethingSwarmRuntimeClipCatalog")
    >("@game/data/src/SeethingSwarmRuntimeClipCatalog")
  return {
    SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG:
      createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
  }
})

jest.mock("@/components/useNativePlayerDataFiles", () => ({
  __esModule: true,
  default: jest.fn(),
}))

jest.mock("expo-crypto", () => {
  let nextUuid = 0

  return {
    randomUUID: () => {
      nextUuid += 1
      return `00000000-0000-4000-8000-${nextUuid.toString().padStart(12, "0")}`
    },
  }
})

const readAll = jest.mocked(expoDurableStore.readAll)
const compareAndSwapVerified = jest.mocked(
  expoDurableStore.compareAndSwapVerified,
)
const usePlayerDataFiles = jest.mocked(useNativePlayerDataFiles)
const runtimeCatalogModule = jest.requireMock<{
  SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG: SeethingSwarmRuntimeClipCatalog<number>
}>("@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog")
const chooseBackup = jest.fn(async () => undefined)

beforeEach(() => {
  AppState.currentState = "active"
  runtimeCatalogModule.SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG =
    createSeethingSwarmTypographyOnlyRuntimeClipCatalog()
  const store = createInMemoryDurableStore()
  readAll.mockImplementation(store.readAll)
  compareAndSwapVerified.mockImplementation(store.compareAndSwapVerified)
  usePlayerDataFiles.mockReturnValue({
    isReadingImportFile: false,
    chooseBackup,
  })
})

afterEach(() => {
  jest.useRealTimers()
})

async function acknowledgeCompleteErasure() {
  const control = screen.getByLabelText(DELETE_ALL_DATA_ACKNOWLEDGMENT)
  expect(control).toHaveProp("accessibilityRole", "switch")
  await fireEvent(control, "valueChange", true)
}

async function openMenuDestination(
  user: ReturnType<typeof userEvent.setup>,
  destinationLabel: string,
) {
  await user.press(await screen.findByRole("button", { name: "Menu" }))
  const menu = (await screen.findAllByLabelText("Menu")).find(
    ({ props }) => props.role === "dialog",
  )
  if (!menu) throw new Error("The native Product Menu dialog is unavailable")
  await user.press(within(menu).getByRole("button", { name: destinationLabel }))
}

function getPresentedChoiceNames() {
  return screen
    .getAllByRole("button", {
      name: /^Choose .+\. Level \d+\. Choice [12]\.$/,
    })
    .map(({ props }) => props.accessibilityLabel as unknown)
}

function getOpenDialog(label: string) {
  return screen
    .queryAllByLabelText(label)
    .find(({ props }) => props.role === "dialog")
}

describe("NativeGameClient Menu navigation", () => {
  it("routes hardware Back through overlays and secondary parents, then permits Hub departure", async () => {
    jest.useFakeTimers()
    let hardwareBack:
      Parameters<typeof BackHandler.addEventListener>[1] | undefined
    const remove = jest.fn()
    jest
      .spyOn(BackHandler, "addEventListener")
      .mockImplementation((_event, handler) => {
        hardwareBack = handler
        return { remove }
      })
    const pressBack = async () => {
      if (!hardwareBack) throw new Error("Expected hardware Back listener")
      let consumed: boolean | null | undefined
      await act(async () => {
        consumed = hardwareBack?.({
          type: "hardwareBackPress",
          timeStamp: Date.now(),
        })
      })
      return consumed
    }
    const user = userEvent.setup()
    const { unmount } = await render(<NativeGameClient />)
    await screen.findByRole("button", { name: "Start" })
    expect(await pressBack()).toBe(true)
    await user.press(screen.getByRole("button", { name: "Start" }))
    await screen.findByRole("button", { name: "Battle" })
    expect(await pressBack()).toBe(false)
    await openMenuDestination(user, "Settings")
    expect(await pressBack()).toBe(true)
    await screen.findByRole("button", { name: "Battle" })
    await user.press(screen.getByRole("button", { name: "Add value" }))
    await fireEvent.changeText(screen.getByLabelText("Value name"), "Health")
    expect(await pressBack()).toBe(true)
    await user.press(screen.getByRole("button", { name: "Keep editing" }))
    expect(screen.getByLabelText("Value name")).toHaveDisplayValue("Health")
    await user.press(screen.getByRole("button", { name: "Menu" }))
    await user.press(screen.getByRole("button", { name: "Discard changes" }))
    await user.press(await screen.findByRole("button", { name: "Close Menu" }))
    await user.press(screen.getByRole("button", { name: "Add value" }))
    await fireEvent.changeText(screen.getByLabelText("Value name"), "Health")
    expect(screen.getByRole("header", { name: "Health" })).toBeOnTheScreen()
    expect(
      screen.queryByRole("button", { name: "Open Health" }),
    ).not.toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))
    await user.press(screen.getByRole("button", { name: "Discard changes" }))
    await user.press(
      await screen.findByRole("button", { name: "Browse All Values" }),
    )
    expect(await screen.findByText("All Values")).toBeOnTheScreen()
    await screen.findByRole("button", { name: "Back" })
    expect(await pressBack()).toBe(true)
    await screen.findByRole("button", { name: "Battle" })
    expect(await pressBack()).toBe(false)
    await unmount()
    expect(remove).toHaveBeenCalled()
  })
  it.each(["Menu", "Achievements"])(
    "prepares animals before Battle and cancels a cold intent when %s opens",
    async (destination) => {
      const animals = ZOO_ANIMALS.map((animal, index) => ({
        animalId: animal.id,
        characterClips: [
          {
            kind: "character" as const,
            animalId: animal.id,
            animationId: animal.id === "bat" ? "idle_upright" : "idle",
            relativePath: `${animal.id}/idle.png`,
            frameWidth: 32,
            frameHeight: 32,
            frameCount: 4,
            visibleBounds: { left: 0, top: 0, width: 32, height: 32 },
            asset: index + 1,
          },
        ],
        auxiliaryEffectClips: [],
        referencePose: Object.freeze({
          animationId: animal.id === "bat" ? "idle_upright" : "idle",
          frameIndex: 0,
          bounds: Object.freeze({ left: 0, top: 0, width: 32, height: 32 }),
          anchor: Object.freeze({ x: 16, y: 32 }),
        }),
      }))
      runtimeCatalogModule.SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG = {
        mode: "licensed",
        evidenceSnapshotId: "native-intent-test",
        animals,
        characterClipCount: animals.length,
        auxiliaryEffectClipCount: 0,
      }
      await render(<NativeGameClient />)
      await fireEvent.press(
        await screen.findByRole("button", { name: "Start" }),
      )
      expect(
        screen.getAllByTestId(/^prepared-animal-/, {
          includeHiddenElements: true,
        }).length,
      ).toBeGreaterThan(0)
      await fireEvent.press(
        await screen.findByRole("button", { name: "Battle" }),
      )
      expect(
        screen.getByRole("button", {
          name: "Preparing battle. Press to cancel.",
        }),
      ).toBeBusy()
      await fireEvent.press(screen.getByRole("button", { name: destination }))
      await fireEvent.press(
        await screen.findByRole("button", {
          name: destination === "Menu" ? "Close Menu" : "Back",
        }),
      )
      expect(screen.getByRole("button", { name: "Battle" })).not.toBeBusy()
      await fireEvent.press(screen.getByRole("button", { name: "Battle" }))
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Preparing battle. Press to cancel.",
        }),
      )
      expect(screen.getByRole("button", { name: "Battle" })).not.toBeBusy()
      await fireEvent.press(screen.getByRole("button", { name: "Battle" }))
      const preparedAnimals = screen.getAllByTestId(/^prepared-animal-/, {
        includeHiddenElements: true,
      })
      await act(async () => {
        for (const prepared of preparedAnimals)
          await fireEvent(prepared, "load")
      })
      expect(
        await screen.findAllByRole("button", { name: /^Choose / }),
      ).toHaveLength(2)
    },
  )

  it("retains the introduction during initial persistence instead of showing another loading surface", async () => {
    const store = createInMemoryDurableStore()
    const write = Promise.withResolvers<void>()
    readAll.mockImplementation(store.readAll)
    compareAndSwapVerified.mockImplementation(async (transaction) => {
      await write.promise
      return store.compareAndSwapVerified(transaction)
    })
    await render(<NativeGameClient />)
    const start = await screen.findByRole("button", { name: "Start" })
    await fireEvent.press(start)
    expect(screen.getByRole("button", { name: "Start" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Start" })).toBeBusy()
    expect(screen.queryByLabelText("Loading your values…")).toBeNull()
    await act(async () => write.resolve())
    expect(await screen.findByRole("button", { name: "Battle" })).toBeEnabled()
  })

  it("routes every shipped destination and resumes the exact active pair", async () => {
    jest.useFakeTimers()
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()

    await openMenuDestination(user, "Browse All Values")
    expect(await screen.findByText("All Values")).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Back" }))
    await openMenuDestination(user, "Custom Values")
    expect(await screen.findByLabelText("Value name")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))

    await openMenuDestination(user, "Achievements")
    expect(await screen.findByText("Achievements")).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Back" }))
    await openMenuDestination(user, "Import & Export")
    expect(await screen.findByText("Import & Export")).toBeOnTheScreen()

    await openMenuDestination(user, "Browse All Values")
    await user.press(await screen.findByRole("button", { name: "Back" }))
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Battle" }))
    const presentedChoiceNames = getPresentedChoiceNames()
    expect(presentedChoiceNames).toHaveLength(2)

    await openMenuDestination(user, "Settings")
    expect(
      await screen.findByRole("heading", { name: "Settings" }),
    ).toBeOnTheScreen()
    const getControlHintsGroup = () => {
      const group = screen
        .getAllByLabelText("Control Hints")
        .find(({ props }) => props.accessibilityRole === "radiogroup")
      if (!group)
        throw new Error("The native Control Hints group is unavailable")
      return group
    }
    const controlHintsGroup = getControlHintsGroup()
    expect(
      within(controlHintsGroup).getByRole("radio", { name: "Auto" }),
    ).toBeChecked()
    await user.press(
      within(controlHintsGroup).getByRole("radio", { name: "Off" }),
    )
    await waitFor(() => {
      expect(
        within(getControlHintsGroup()).getByRole("radio", {
          name: "Off",
        }),
      ).toBeChecked()
      expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    })

    await user.press(screen.getByRole("button", { name: "Menu" }))
    const settingsMenu = getOpenDialog("Menu")
    if (!settingsMenu)
      throw new Error("The native Settings Menu dialog is unavailable")
    await user.press(
      within(settingsMenu).getByRole("button", { name: "Close Menu" }),
    )
    expect(screen.getByRole("heading", { name: "Settings" })).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Reset Achievements" }))
    expect(await screen.findByText("Reset Achievements?")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("heading", { name: "Settings" })).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Back" }))
    await waitFor(() =>
      expect(getPresentedChoiceNames()).toEqual(presentedChoiceNames),
    )

    await openMenuDestination(user, "Settings")
    expect(
      within(getControlHintsGroup()).getByRole("radio", {
        name: "Off",
      }),
    ).toBeChecked()
    await user.press(screen.getByRole("button", { name: "Back" }))
    expect(getPresentedChoiceNames()).toEqual(presentedChoiceNames)

    await openMenuDestination(user, "Controls")
    const controls = (await screen.findAllByLabelText("Controls")).find(
      ({ props }) => props.role === "dialog",
    )
    if (!controls) throw new Error("The native Controls dialog is unavailable")
    expect(
      within(controls).getByText("Tap the first value card"),
    ).toBeOnTheScreen()
    getPresentedChoiceNames().forEach((choiceName) =>
      expect(
        screen.getByRole("button", { name: String(choiceName) }),
      ).toBeDisabled(),
    )
    await user.press(
      within(controls).getAllByRole("button", { name: "Close" })[1],
    )
    expect(getPresentedChoiceNames()).toEqual(presentedChoiceNames)

    await openMenuDestination(user, "How It Works")
    expect(await screen.findByLabelText("How It Works")).toBeOnTheScreen()
    expect(
      screen.getByText("Start With 103 Values or Add Your Own"),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Close" }))

    expect(getPresentedChoiceNames()).toEqual(presentedChoiceNames)

    await user.press(screen.getByRole("button", { name: "Menu" }))
    await user.press(
      await screen.findByRole("button", { name: "Resume Battle" }),
    )

    expect(getPresentedChoiceNames()).toEqual(presentedChoiceNames)
  }, 10_000)

  it("routes Hub and Menu destinations back to the same durable profile", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))

    await openMenuDestination(user, "Achievements")
    expect(await screen.findByText("Achievements")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))

    await openMenuDestination(user, "Import & Export")
    expect(await screen.findByText("Import & Export")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))

    await user.press(screen.getByRole("button", { name: "Browse All Values" }))
    expect(await screen.findByText("All Values")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))

    await fireEvent(
      screen.getByTestId("hub-animal-pvcs-2011:acceptance", {
        includeHiddenElements: true,
      }),
      "pressIn",
    )
    expect(
      screen.getByRole("header", { name: /^My (?:Top Five Life )?Values$/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText("All Values")).not.toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: "Add value" }))
    expect(await screen.findByLabelText("Value name")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Back" }))

    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
  }, 10_000)

  it("leaves active and return-target surfaces before routing onward", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await user.press(screen.getByRole("button", { name: "Battle" }))
    expect(getPresentedChoiceNames()).toHaveLength(2)

    await openMenuDestination(user, "Achievements")
    expect(await screen.findByText("Achievements")).toBeOnTheScreen()
    expect(screen.queryByLabelText("Value battle")).toBeNull()

    await user.press(screen.getByRole("button", { name: "Back" }))
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
    await openMenuDestination(user, "Settings")
    expect(
      await screen.findByRole("heading", { name: "Settings" }),
    ).toBeOnTheScreen()

    await openMenuDestination(user, "Browse All Values")
    expect(await screen.findByText("All Values")).toBeOnTheScreen()
    expect(screen.queryByText("Achievements")).toBeNull()
    expect(screen.queryByRole("heading", { name: "Settings" })).toBeNull()

    await user.press(screen.getByRole("button", { name: "Back" }))
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
  }, 10_000)
})

describe("NativeGameClient battle routing", () => {
  it("commits a winner then routes Undo Redo and Stop through the native shell", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Settings")
    await user.press(screen.getByRole("radio", { name: "On" }))
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Back" })).toBeEnabled(),
    )
    await user.press(screen.getByRole("button", { name: "Back" }))
    await user.press(screen.getByRole("button", { name: "Battle" }))

    await user.press(
      screen.getAllByRole("button", {
        name: /^Choose .+\. Level \d+\. Choice [12]\.$/,
      })[0],
    )
    await user.press(
      await screen.findByRole("button", { name: /^Dismiss achievement/ }),
    )

    const undo = await screen.findByRole("button", { name: "Undo" })
    await waitFor(() => expect(undo).toBeEnabled())
    await user.press(undo)

    const redo = screen.getByRole("button", { name: "Redo" })
    await waitFor(() => expect(redo).toBeEnabled())
    await user.press(redo)
    await waitFor(() => expect(undo).toBeEnabled())

    await user.press(screen.getByRole("button", { name: "Stop" }))
    expect(await screen.findByText("Results")).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "See my values" }))
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
  }, 10_000)
})

describe("NativeGameClient persistence recovery and lifecycle", () => {
  it("offers only a retry after initial durable storage cannot be read", async () => {
    readAll.mockRejectedValueOnce(new Error("Native storage unavailable"))
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    expect(
      await screen.findByText(playerDataRecoveryCopy.storageUnavailable.title),
    ).toBeOnTheScreen()
    expect(screen.getByText("Native storage unavailable")).toHaveProp(
      "accessibilityRole",
      "alert",
    )
    expect(screen.getAllByRole("button")).toHaveLength(1)

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.tryAgain,
      }),
    )

    expect(await screen.findByRole("button", { name: "Start" })).toBeEnabled()
  })

  it("preserves corrupt local bytes behind the unreadable-data recovery surface", async () => {
    readAll.mockResolvedValue(
      new Map([
        [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
        [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      ]),
    )
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    expect(
      await screen.findByText(playerDataRecoveryCopy.unreadableData.title),
    ).toBeOnTheScreen()
    expect(
      screen.getByText(playerDataRecoveryCopy.unreadableData.noKnownGoodSave),
    ).toHaveProp("accessibilityRole", "alert")
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.importBackup,
      }),
    ).toBeEnabled()
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.exportUnreadableData,
      }),
    ).toBeEnabled()
    expect(
      screen.queryByRole("button", {
        name: playerDataRecoveryCopy.actions.restoreLastKnownGoodSave,
      }),
    ).not.toBeOnTheScreen()

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.tryAgain,
      }),
    )
    await waitFor(() => expect(readAll).toHaveBeenCalledTimes(2))
    expect(
      await screen.findByText(playerDataRecoveryCopy.unreadableData.title),
    ).toBeOnTheScreen()
  })

  it("blocks corrupt-data recovery actions while a selected backup is read", async () => {
    readAll.mockResolvedValue(
      new Map([
        [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
        [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      ]),
    )
    usePlayerDataFiles.mockReturnValue({
      isReadingImportFile: true,
      chooseBackup,
    })
    await render(<NativeGameClient />)

    expect(await screen.findByText("Checking backup…")).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    )
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.importBackup,
      }),
    ).toBeDisabled()
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.deleteAllData,
      }),
    ).toBeDisabled()
  })

  it("allows a safe return when first-run initialization cannot persist", async () => {
    compareAndSwapVerified.mockRejectedValueOnce(
      new Error("Native storage write failed"),
    )
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    expect(
      await screen.findByText(playerDataRecoveryCopy.storageUnavailable.title),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.exportCurrentData,
      }),
    ).toBeEnabled()
    expect(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.returnWithoutNewChanges,
      }),
    ).toBeEnabled()

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.exportCurrentData,
      }),
    )
    expect(
      await screen.findByText(
        playerDataRecoveryCopy.storageUnavailable.currentBackupReady,
      ),
    ).toHaveProp("accessibilityLiveRegion", "polite")

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.returnWithoutNewChanges,
      }),
    )

    expect(await screen.findByRole("button", { name: "Start" })).toBeEnabled()
  })

  it("closes overlays and checkpoints only when the app enters background", async () => {
    const appStateListeners = new Set<(appState: AppStateStatus) => void>()
    const notifyAppState = (appState: AppStateStatus) =>
      [...appStateListeners].forEach((listener) => listener(appState))
    const remove = jest.fn()
    const subscriptions = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((eventType, listener) => {
        if (eventType === "change") appStateListeners.add(listener)
        return {
          remove: () => {
            appStateListeners.delete(listener)
            remove()
          },
        }
      })
    const user = userEvent.setup()
    const { unmount } = await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await user.press(await screen.findByRole("button", { name: "Menu" }))
    expect(getOpenDialog("Menu")).toBeDefined()

    await act(async () => {
      notifyAppState("active")
      await Promise.resolve()
    })
    expect(getOpenDialog("Menu")).toBeDefined()

    await act(async () => {
      notifyAppState("background")
      await Promise.resolve()
    })
    await waitFor(() => expect(getOpenDialog("Menu")).toBeUndefined())
    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()

    await unmount()
    expect(remove).toHaveBeenCalledTimes(subscriptions.mock.calls.length)
  })
})

describe("NativeGameClient file operations and destructive actions", () => {
  it("cancels then acknowledges complete deletion from corrupt-data recovery", async () => {
    const corruptStore = createInMemoryDurableStore([
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ])
    readAll.mockImplementation(corruptStore.readAll)
    compareAndSwapVerified.mockImplementation(
      corruptStore.compareAndSwapVerified,
    )
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(
      await screen.findByRole("button", {
        name: playerDataRecoveryCopy.actions.deleteAllData,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["delete-all-data"].confirmationTitle,
      ),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Cancel" }))
    expect(
      await screen.findByText(playerDataRecoveryCopy.unreadableData.title),
    ).toBeOnTheScreen()

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.deleteAllData,
      }),
    )
    await acknowledgeCompleteErasure()
    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["delete-all-data"].actionLabel,
      }),
    )

    expect(await screen.findByRole("button", { name: "Start" })).toBeEnabled()
  })

  it("updates and deletes a Custom Value through the durable native shell", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await user.press(await screen.findByRole("button", { name: "Add value" }))
    await fireEvent.changeText(
      screen.getByLabelText("Value name"),
      "Craftsmanship",
    )
    await fireEvent.changeText(
      screen.getByLabelText("Definition"),
      "To hone my craft.",
    )
    await user.press(screen.getByRole("button", { name: "Save" }))
    await user.press(
      await screen.findByRole("button", { name: "Browse All Values" }),
    )

    await fireEvent.changeText(
      screen.getByLabelText("Search All Values"),
      "Craftsmanship",
    )
    const craftsmanship = await screen.findByLabelText("Craftsmanship details")
    await user.press(
      within(craftsmanship).getByRole("button", { name: "Edit" }),
    )
    const definition = screen.getByLabelText("What This Value Means to Me")
    await fireEvent.changeText(
      definition,
      "Resourceful and original problem solving.",
    )
    await user.press(screen.getByRole("button", { name: "Review Update" }))
    await user.press(screen.getByRole("button", { name: "Update Value" }))

    await fireEvent.changeText(
      screen.getByLabelText("Search All Values"),
      "Craftsmanship",
    )
    expect(
      await screen.findByText("“Resourceful and original problem solving.”"),
    ).toBeOnTheScreen()
    await user.press(
      within(screen.getByLabelText("Craftsmanship details")).getByRole(
        "button",
        {
          name: "Delete",
        },
      ),
    )
    await user.press(screen.getByRole("button", { name: "Remove Value" }))

    await waitFor(() =>
      expect(
        screen.queryByLabelText("Craftsmanship details"),
      ).not.toBeOnTheScreen(),
    )
  }, 10_000)

  it("routes ordinary backup selection and export through the native file boundary", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Import & Export")
    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.chooseBackupAction,
      }),
    )
    expect(chooseBackup).toHaveBeenCalledWith("data-management")

    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.exportAction,
      }),
    )
    expect(
      await screen.findByText(playerDataPortabilityCopy.exportSuccess),
    ).toHaveProp("accessibilityLiveRegion", "polite")

    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["reset-levels-and-experience"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-levels-and-experience"].confirmationTitle,
      ),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByText("Import & Export")).toBeOnTheScreen()
  })

  it("cancels then confirms a reviewed backup from Import and Export", async () => {
    const { serialized } = await createWayvmExportV1TestVector()
    usePlayerDataFiles.mockImplementation(({ send }) => ({
      isReadingImportFile: false,
      chooseBackup: async (destination: NativePlayerDataFileDestination) => {
        if (destination !== "data-management")
          throw new Error("The backup picker received the wrong destination")

        send({
          type: "DATA_MANAGEMENT.IMPORT_PREPARE_REQUESTED",
          serialized,
        })
      },
    }))
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Import & Export")
    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.chooseBackupAction,
      }),
    )
    expect(
      await screen.findByText(playerDataPortabilityCopy.importPreviewTitle),
    ).toBeOnTheScreen()

    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.importCancelAction,
      }),
    )
    expect(
      await screen.findByText(playerDataPortabilityCopy.importCancelled),
    ).toHaveProp("accessibilityLiveRegion", "polite")

    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.chooseBackupAction,
      }),
    )
    await user.press(
      await screen.findByRole("button", {
        name: playerDataPortabilityCopy.importReplaceAction,
      }),
    )

    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
  }, 10_000)

  it("blocks Import and Export navigation while a selected backup is read", async () => {
    usePlayerDataFiles.mockReturnValue({
      isReadingImportFile: true,
      chooseBackup,
    })
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Import & Export")

    expect(await screen.findByText("Checking backup…")).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    )
    expect(screen.getByRole("button", { name: "Menu" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled()
  })

  it("routes unreadable-save import and diagnostic export through recovery", async () => {
    readAll.mockResolvedValue(
      new Map([
        [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
        [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      ]),
    )
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(
      await screen.findByRole("button", {
        name: playerDataRecoveryCopy.actions.importBackup,
      }),
    )
    expect(chooseBackup).toHaveBeenCalledWith("recovery")

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.exportUnreadableData,
      }),
    )
    expect(
      await screen.findByText(
        playerDataRecoveryCopy.unreadableData.diagnosticReady,
      ),
    ).toHaveProp("accessibilityLiveRegion", "polite")
  })

  it("cancels then confirms a selected backup from corrupt-data recovery", async () => {
    const { serialized } = await createWayvmExportV1TestVector()
    const corruptStore = createInMemoryDurableStore([
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
    ])
    readAll.mockImplementation(corruptStore.readAll)
    compareAndSwapVerified.mockImplementation(
      corruptStore.compareAndSwapVerified,
    )
    usePlayerDataFiles.mockImplementation(({ send }) => ({
      isReadingImportFile: false,
      chooseBackup: async (destination: NativePlayerDataFileDestination) => {
        if (destination !== "recovery")
          throw new Error("The recovery picker received the wrong destination")

        send({ type: "RECOVERY.IMPORT_PREPARE_REQUESTED", serialized })
      },
    }))
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(
      await screen.findByRole("button", {
        name: playerDataRecoveryCopy.actions.importBackup,
      }),
    )
    expect(
      await screen.findByText(
        playerDataRecoveryCopy.unreadableData.selectedBackupReviewTitle,
      ),
    ).toBeOnTheScreen()

    await user.press(
      screen.getByRole("button", {
        name: playerDataPortabilityCopy.importCancelAction,
      }),
    )
    expect(
      await screen.findByText(playerDataRecoveryCopy.unreadableData.title),
    ).toBeOnTheScreen()

    await user.press(
      screen.getByRole("button", {
        name: playerDataRecoveryCopy.actions.importBackup,
      }),
    )
    await user.press(
      await screen.findByRole("button", {
        name: playerDataRecoveryCopy.unreadableData.selectedBackupReviewAction,
      }),
    )

    expect(
      await screen.findByRole("header", {
        name: /^My (?:Top Five Life )?Values$/,
      }),
    ).toBeOnTheScreen()
  }, 10_000)

  it("reviews a retained last-known-good backup from corrupt-data recovery", async () => {
    const { serialized } = await createWayvmExportV1TestVector()
    const corruptStore = createInMemoryDurableStore([
      [BATTLE_PROFILE_MANIFEST_KEY, "corrupt-manifest"],
      [BATTLE_PROFILE_SNAPSHOT_A_KEY, "corrupt-checkpoint"],
      [BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY, serialized],
    ])
    readAll.mockImplementation(corruptStore.readAll)
    compareAndSwapVerified.mockImplementation(
      corruptStore.compareAndSwapVerified,
    )
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(
      await screen.findByRole("button", {
        name: playerDataRecoveryCopy.actions.restoreLastKnownGoodSave,
      }),
    )

    expect(
      await screen.findByText(
        playerDataRecoveryCopy.unreadableData.restoreReviewTitle,
      ),
    ).toBeOnTheScreen()
  })

  it("routes every scoped reset through review and preserves remaining data", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await user.press(await screen.findByRole("button", { name: "Add value" }))
    await user.type(screen.getByLabelText("Value name"), "Craftsmanship")
    await user.type(screen.getByLabelText("Definition"), "To hone my craft.")
    await user.press(screen.getByRole("button", { name: "Save" }))
    await screen.findByRole("button", { name: "Battle" })
    await openMenuDestination(user, "Import & Export")

    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["delete-all-custom-values"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["delete-all-custom-values"].confirmationTitle,
      ),
    ).toBeOnTheScreen()
    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["delete-all-custom-values"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["delete-all-custom-values"].successAnnouncement,
      ),
    ).toHaveProp("accessibilityLiveRegion", "polite")

    await openMenuDestination(user, "Settings")

    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["reset-levels-and-experience"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-levels-and-experience"].confirmationTitle,
      ),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Export Data" }))
    expect(
      await screen.findByText(playerDataResetBackupReadyNotice),
    ).toHaveProp("accessibilityLiveRegion", "polite")
    await user.press(screen.getByRole("button", { name: "Cancel" }))

    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["reset-achievements"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-achievements"].confirmationTitle,
      ),
    ).toBeOnTheScreen()
    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["reset-achievements"].actionLabel,
      }),
    )
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-achievements"].successAnnouncement,
      ),
    ).toHaveProp("accessibilityLiveRegion", "polite")
  }, 10_000)

  it("requires explicit acknowledgement before deleting every local record", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Settings")
    await user.press(
      screen.getByRole("button", {
        name: playerDataResetCopy["delete-all-data"].actionLabel,
      }),
    )

    const confirmDeletion = await screen.findByRole("button", {
      name: playerDataResetCopy["delete-all-data"].actionLabel,
    })
    expect(confirmDeletion).toBeDisabled()
    await acknowledgeCompleteErasure()
    const acknowledgedDeletion = screen.getByRole("button", {
      name: playerDataResetCopy["delete-all-data"].actionLabel,
    })
    expect(acknowledgedDeletion).toBeEnabled()
    await user.press(acknowledgedDeletion)

    expect(await screen.findByRole("button", { name: "Start" })).toBeEnabled()
  })

  it("confirms a reviewed level reset and reports the durable result", async () => {
    const user = userEvent.setup()
    await render(<NativeGameClient />)

    await user.press(await screen.findByRole("button", { name: "Start" }))
    await openMenuDestination(user, "Import & Export")
    const actionLabel =
      playerDataResetCopy["reset-levels-and-experience"].actionLabel

    await user.press(screen.getByRole("button", { name: actionLabel }))
    expect(
      await screen.findByText(
        playerDataResetCopy["reset-levels-and-experience"].confirmationTitle,
      ),
    ).toBeOnTheScreen()

    await user.press(screen.getByRole("button", { name: actionLabel }))

    expect(
      await screen.findByText(
        playerDataResetCopy["reset-levels-and-experience"].successAnnouncement,
      ),
    ).toHaveProp("accessibilityLiveRegion", "polite")
  })
})
