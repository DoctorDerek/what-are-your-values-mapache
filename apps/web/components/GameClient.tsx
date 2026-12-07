"use client"

import { type InformationPanelId } from "@game/data/src/InformationPanels"
import type { SupportedLocale } from "@game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import {
  type ProductMenuDestination,
  type ProductMenuRouteDestination,
} from "@game/data/src/ProductMenu"
import useBattleEntryRequest from "@game/data/src/useBattleEntryRequest"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { CustomValueId, ValueId } from "@game/data/src/Value"
import { rankValues } from "@game/data/src/ValueRanking"
import {
  createValuesCardModel,
  type ValuesCardModel,
} from "@game/data/src/ValuesCard"
import {
  getPendingAchievementPresentations,
  projectAchievementCatalog,
  type AchievementPresentation,
} from "@game/machines/src/AchievementPresentation"
import { createBattleExitResults } from "@game/machines/src/BattleExitResults"
import { BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY } from "@game/machines/src/BattleProfileStore"
import {
  projectBattlePair,
  type BattleSchedulerRestorePoint,
} from "@game/machines/src/BattleScheduler"
import { prepareWayvmDownload } from "@game/machines/src/PlayerDataPortabilityActors"
import {
  DELETE_ALL_DATA_ACKNOWLEDGMENT,
  type PlayerDataResetKind,
  type PlayerDataResetReview,
} from "@game/machines/src/PlayerDataReset"
import { resolveShouldReduceMotion } from "@game/machines/src/PlayerSettingsPresentation"
import { projectRootBackDisposition } from "@game/machines/src/RootNavigation"
import type { RootActor } from "@game/machines/src/RuntimeRecovery"
import { getHubPreparationClips } from "@game/machines/src/SeethingSwarmAssetPreparation"
import { getErrorMessage } from "@game/utils/src/Errors"
import RenderRecoveryBoundary from "@game/utils/src/RenderRecoveryBoundary"
import useRecoverableActorSnapshot from "@game/utils/src/useRecoverableActorSnapshot"
import type { StaticImageData } from "next/image"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react"
import AchievementBanner from "@/components/AchievementBanner"
import Achievements from "@/components/Achievements"
import AllValues from "@/components/AllValues"
import CharacterArtProvider from "@/components/CharacterArtProvider"
import Controls from "@/components/Controls"
import Crucible from "@/components/Crucible"
import DataManagement, {
  type DataManagementActivity,
} from "@/components/DataManagement"
import DressingRoom from "@/components/DressingRoom"
import GameFrame from "@/components/GameFrame"
import GameSession from "@/components/GameSession"
import Hub, { HUB_MENU_BUTTON_ID } from "@/components/Hub"
import { ReopenedInformationPanel } from "@/components/InformationPanel"
import InformationPanelContent from "@/components/InformationPanelContent"
import PlayerDataRecovery, {
  type PlayerDataRecoveryActivity,
} from "@/components/PlayerDataRecovery"
import ProductMenu from "@/components/ProductMenu"
import ReadOnlyGameClient from "@/components/ReadOnlyGameClient"
import Results from "@/components/Results"
import RuntimeRecovery from "@/components/RuntimeRecovery"
import SeethingSwarmAssetPreparation, {
  usePreparedSeethingSwarmBattle,
  usePreparedSeethingSwarmClips,
} from "@/components/SeethingSwarmAssetPreparation"
import Settings from "@/components/Settings"
import Splash from "@/components/Splash"
import ValuesCardShare from "@/components/ValuesCardShare"
import WebControlsProvider, {
  useWebControllerActions,
} from "@/components/WebControlsProvider"
import { SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import { createIndexedDbDurableStore } from "@/lib/IndexedDbDurableStore"
import {
  downloadPlayerDataFile,
  readPlayerDataFile,
} from "@/lib/PlayerDataFiles"
import useSystemReducedMotion from "@/lib/useSystemReducedMotion"
import useWebExclusiveWriterLease from "@/lib/useWebExclusiveWriterLease"
import useWebSemanticBack from "@/lib/useWebSemanticBack"
import { activateWebControllerMenu } from "@/lib/WebControllerFocus"
import { rememberIntroductionLocale } from "@/lib/WebStorage"
import packageMetadata from "@/package.json"

const SOURCE_APP_VERSION = packageMetadata.version
const SOURCE_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "development"
const WEB_REDUCED_MOTION_ATTRIBUTE = "data-wayvm-reduced-motion"

function WritableGameClient({ gameActor }: { readonly gameActor: RootActor }) {
  const localizedCopy = useLocaleCatalog()
  const INFORMATION_PANELS = localizedCopy.interfaceCopy.information
  const PRODUCT_MENU_COPY = localizedCopy.interfaceCopy.menu
  const playerDataPortabilityCopy = localizedCopy.interfaceCopy.portability
  const PLAYER_SETTINGS_COPY = localizedCopy.interfaceCopy.settings

  const state = useRecoverableActorSnapshot(gameActor)
  const send = gameActor.send
  const systemShouldReduceMotion = useSystemReducedMotion()
  const browseAllValuesButtonRef = useRef<HTMLButtonElement>(null)
  const hubRosterScrollTop = useRef(0)
  const preserveHubRosterScroll = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    node.scrollTop = hubRosterScrollTop.current
    return () => {
      hubRosterScrollTop.current = node.scrollTop
    }
  }, [])
  const returnFocusTargetIdRef = useRef("hub-browse-all-values-button")
  const [pendingAllValuesValueId, setPendingAllValuesValueId] =
    useState<ValueId | null>(null)
  const [customValueInitialName, setCustomValueInitialName] = useState("")
  const [customValueBuilderRequestId, setCustomValueBuilderRequestId] =
    useState(0)
  const shouldRestoreHubFocusRef = useRef(false)
  const deliveredDownloadsRef = useRef(new WeakSet<object>())
  const [isReadingImportFile, setIsReadingImportFile] = useState(false)
  const [isReadingRecoveryImportFile, setIsReadingRecoveryImportFile] =
    useState(false)
  const [isProductMenuOpen, setIsProductMenuOpen] = useState(false)
  const [isControlsOpen, setIsControlsOpen] = useState(false)
  const [activeInformationPanelId, setActiveInformationPanelId] =
    useState<InformationPanelId | null>(null)
  const isProductOverlayOpen =
    isProductMenuOpen || activeInformationPanelId !== null || isControlsOpen
  const productMenuReturnFocusTargetRef = useRef<HTMLElement | null>(null)
  const playerData = state.context.playerData
  const shouldReduceMotion = playerData
    ? resolveShouldReduceMotion(
        playerData.settings.reducedMotion,
        systemShouldReduceMotion,
      )
    : systemShouldReduceMotion
  const battleProfile = playerData?.profile ?? null
  const rankedValues = useMemo(
    () =>
      battleProfile
        ? rankValues(battleProfile.activeDeck, battleProfile.progressById)
        : [],
    [battleProfile],
  )
  const achievementPresentations = useMemo(
    () =>
      playerData
        ? projectAchievementCatalog({
            localization: localizedCopy,
            achievementState: playerData.achievements,
            battleProfile: playerData.profile,
          })
        : [],
    [playerData, localizedCopy],
  )
  const pendingAchievementPresentations = useMemo(() => {
    if (!playerData) return []

    return getPendingAchievementPresentations({
      achievementState: playerData.achievements,
      achievementPresentations,
    })
  }, [achievementPresentations, playerData])
  const presentedBattle = useMemo(
    () =>
      battleProfile
        ? Object.freeze({
            pair: projectBattlePair(
              battleProfile.activeDeck,
              battleProfile.scheduler,
            ),
            scheduler: battleProfile.scheduler,
          })
        : null,
    [battleProfile],
  )
  const isBattleLikely =
    state.matches("Splash") ||
    state.matches("InitializingProfile") ||
    state.matches("Hub") ||
    state.matches("Results") ||
    state.matches("Crucible")
  const isBattlePrepared = usePreparedSeethingSwarmBattle(
    isBattleLikely ? presentedBattle : null,
    SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG,
  )
  const isHubImminent =
    state.matches("InitializingProfile") || state.matches("Results")
  const hubClips = useMemo(
    () =>
      isHubImminent
        ? getHubPreparationClips<StaticImageData>(
            rankedValues,
            SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG,
          )
        : [],
    [isHubImminent, rankedValues],
  )
  usePreparedSeethingSwarmClips(hubClips)
  const isRecordingAchievementPresentation = state.matches(
    "RecordingAchievementPresentation",
  )
  const achievementPresentationReturnTarget =
    state.context.achievementPresentationReturnTarget
  const isHubSurface =
    state.matches("Hub") ||
    state.matches("AddingCustomValues") ||
    (isRecordingAchievementPresentation &&
      achievementPresentationReturnTarget === "hub")
  const cardSurface = isHubSurface
    ? "Hub"
    : state.matches("DressingRoom")
      ? "DressingRoom"
      : null
  const [shareRequest, setShareRequest] = useState<{
    surface: "Hub" | "DressingRoom"
    model: ValuesCardModel<StaticImageData>
  } | null>(null)
  const sharedCard =
    shareRequest &&
    shareRequest.surface === cardSurface &&
    !isProductOverlayOpen
      ? shareRequest.model
      : null
  if (shareRequest && !sharedCard) setShareRequest(null)
  const shareTriggerRef = useRef<HTMLElement | null>(null)
  const closeSharedCard = useCallback(() => setShareRequest(null), [])
  const restoreShareTriggerFocus = useCallback((event: Event) => {
    event.preventDefault()
    shareTriggerRef.current?.focus()
  }, [])
  const [isCustomValueDraftActive, setIsCustomValueDraftActive] =
    useState(false)
  const [customValueBackRequestId, setCustomValueBackRequestId] = useState(0)
  const [isAllValuesNavigationBlocked, setIsAllValuesNavigationBlocked] =
    useState(false)
  const [allValuesBackRequestId, setAllValuesBackRequestId] = useState(0)
  const backDisposition = projectRootBackDisposition(state)
  const hasSemanticParent =
    backDisposition.kind !== "root" ||
    sharedCard !== null ||
    isProductMenuOpen ||
    isControlsOpen ||
    activeInformationPanelId !== null ||
    isCustomValueDraftActive
  const handleSemanticBack = useWebSemanticBack({
    hasParent: hasSemanticParent,
    onBack: () => {
      if (sharedCard !== null) {
        closeSharedCard()
        return true
      }
      if (activeInformationPanelId !== null) {
        setActiveInformationPanelId(null)
        return true
      }
      if (isControlsOpen) {
        setIsControlsOpen(false)
        return true
      }
      if (isProductMenuOpen) {
        setIsProductMenuOpen(false)
        return true
      }
      if (isCustomValueDraftActive) {
        setCustomValueBackRequestId((id) => id + 1)
        return true
      }
      if (isAllValuesNavigationBlocked) {
        setAllValuesBackRequestId((id) => id + 1)
        return true
      }
      if (isReadingImportFile || isReadingRecoveryImportFile) return true
      if (backDisposition.kind === "event") send(backDisposition.event)
      return backDisposition.kind !== "root"
    },
  })
  const { isBattleRequested, requestBattle } = useBattleEntryRequest({
    isHubReady: state.matches("Hub"),
    isShareOpen: sharedCard !== null,
    isCustomValueDraftActive,
    isProductMenuOpen,
    isInformationPanelOpen: activeInformationPanelId !== null,
    isControlsOpen,
    isBattlePrepared,
    send,
  })
  const handleWinnerSelected = useCallback(
    (winnerId: ValueId, expectedScheduler: BattleSchedulerRestorePoint) => {
      send({
        type: "BATTLE.WINNER_SELECTED",
        winnerId,
        expectedScheduler,
      })
    },
    [send],
  )
  const handleAllValuesClose = useCallback(() => {
    send({ type: "ALL_VALUES.CLOSE_REQUESTED" })
  }, [send])
  const openAllValues = useCallback(
    ({
      focusTargetId,
      valueId,
    }: {
      focusTargetId: string
      valueId?: ValueId | null
    }) => {
      returnFocusTargetIdRef.current = focusTargetId
      setPendingAllValuesValueId(valueId ?? null)
      shouldRestoreHubFocusRef.current = true
      send({ type: "ALL_VALUES.OPEN_REQUESTED" })
    },
    [send],
  )
  const handleAddCustomValue = useCallback(
    (name = "") => {
      setCustomValueInitialName(name)
      setCustomValueBuilderRequestId((requestId) => requestId + 1)
      returnFocusTargetIdRef.current = "hub-add-custom-value-button"
      send({ type: "ALL_VALUES.CLOSE_REQUESTED" })
    },
    [send],
  )
  const handleUpdateCustomValue = useCallback(
    (valueId: CustomValueId, name: string, definition: string) => {
      send({
        type: "ALL_VALUES.UPDATE_REQUESTED",
        valueId,
        name,
        definition,
      })
    },
    [send],
  )
  const openDataManagement = useCallback(
    (focusTargetId: string) => {
      returnFocusTargetIdRef.current = focusTargetId
      shouldRestoreHubFocusRef.current = true
      send({ type: "DATA_MANAGEMENT.OPEN_REQUESTED" })
    },
    [send],
  )
  const openAchievements = useCallback(
    (focusTargetId: string) => {
      returnFocusTargetIdRef.current = focusTargetId
      shouldRestoreHubFocusRef.current = true
      send({ type: "ACHIEVEMENTS.OPEN_REQUESTED" })
    },
    [send],
  )
  const handleProductMenuOpen = useCallback(
    (event?: MouseEvent<HTMLButtonElement>) => {
      const returnFocusTarget =
        event?.currentTarget ??
        document.getElementById(HUB_MENU_BUTTON_ID) ??
        document.activeElement
      productMenuReturnFocusTargetRef.current =
        returnFocusTarget instanceof HTMLElement ? returnFocusTarget : null
      setIsProductMenuOpen(true)
    },
    [],
  )
  useWebControllerActions(0, (command) => {
    if (command === "back" || command === "cancel") return handleSemanticBack()
    if (command !== "menu") return false
    activateWebControllerMenu()
    return true
  })
  const closeInformationPanel = useCallback(
    () => setActiveInformationPanelId(null),
    [],
  )
  const handleInformationPanelCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault()
    productMenuReturnFocusTargetRef.current?.focus()
  }, [])
  const handleProductMenuCloseAutoFocus = useCallback(
    (event: Event) => {
      event.preventDefault()
      if (!isProductOverlayOpen)
        productMenuReturnFocusTargetRef.current?.focus({ preventScroll: true })
    },
    [isProductOverlayOpen],
  )
  const handleProductMenuDestinationSelect = useCallback(
    (destination: ProductMenuDestination) => {
      setIsProductMenuOpen(false)
      if (destination.kind === "information-panel") {
        setActiveInformationPanelId(destination.id)
        return
      }
      if (destination.id === "controls") {
        setIsControlsOpen(true)
        return
      }
      if (destination.id === "settings") {
        send({ type: "SETTINGS.OPEN_REQUESTED" })
        return
      }
      const settingsReturnTarget = state.matches("Settings")
        ? state.context.settingsReturnTarget
        : null
      if (state.matches("Settings")) send({ type: "SETTINGS.CLOSE_REQUESTED" })
      if (state.matches("Crucible") || settingsReturnTarget === "crucible") {
        send({ type: "BATTLE.EXIT_REQUESTED" })
        send({ type: "RESULTS.CLOSE_REQUESTED" })
      }
      if (state.matches("Results") || settingsReturnTarget === "results")
        send({ type: "RESULTS.CLOSE_REQUESTED" })
      if (
        state.matches("Achievements") ||
        settingsReturnTarget === "achievements"
      )
        send({ type: "ACHIEVEMENTS.CLOSE_REQUESTED" })
      if (
        state.matches("DataManagement") ||
        settingsReturnTarget === "data-management"
      )
        send({ type: "DATA_MANAGEMENT.CLOSE_REQUESTED" })
      if (state.matches("AllValues") || settingsReturnTarget === "all-values")
        send({ type: "ALL_VALUES.CLOSE_REQUESTED" })
      const destinationActions = {
        "browse-all-values": () =>
          openAllValues({ focusTargetId: HUB_MENU_BUTTON_ID }),
        "custom-values": () => handleAddCustomValue(),
        achievements: () => openAchievements(HUB_MENU_BUTTON_ID),
        "import-export": () => openDataManagement(HUB_MENU_BUTTON_ID),
      } satisfies Record<
        Exclude<ProductMenuRouteDestination["id"], "controls" | "settings">,
        () => void
      >

      destinationActions[destination.id]()
    },
    [
      handleAddCustomValue,
      openAchievements,
      openAllValues,
      openDataManagement,
      send,
      state,
    ],
  )
  const handleAchievementPresented = useCallback(
    (achievementId: AchievementPresentation["id"]) => {
      send({ type: "ACHIEVEMENT.PRESENTED", achievementId })
    },
    [send],
  )
  const handleImportFile = useCallback(
    async (file: File) => {
      send({ type: "DATA_MANAGEMENT.IMPORT_FILE_READ_REQUESTED" })
      setIsReadingImportFile(true)
      try {
        const serialized = await readPlayerDataFile(file, localizedCopy)
        send({
          type: "DATA_MANAGEMENT.IMPORT_PREPARE_REQUESTED",
          serialized,
        })
      } catch (error) {
        send({
          type: "DATA_MANAGEMENT.PLATFORM_FAILURE_REPORTED",
          issue: getErrorMessage(error),
        })
      } finally {
        setIsReadingImportFile(false)
      }
    },
    [send, localizedCopy],
  )
  const handleResetRequested = useCallback(
    (resetKind: PlayerDataResetKind) => {
      if (resetKind === "delete-all-custom-values")
        return send({ type: "CUSTOM_VALUE.DELETE_ALL_REQUESTED" })
      if (resetKind === "reset-levels-and-experience")
        return send({ type: "RESET.LEVELS_AND_EXPERIENCE_REQUESTED" })
      if (resetKind === "reset-achievements")
        return send({ type: "RESET.ACHIEVEMENTS_REQUESTED" })

      return send({ type: "DELETE_ALL_DATA.REQUESTED" })
    },
    [send],
  )
  const handleRecoveryImportFile = useCallback(
    async (file: File) => {
      setIsReadingRecoveryImportFile(true)
      try {
        const serialized = await readPlayerDataFile(file, localizedCopy)
        send({
          type: "RECOVERY.IMPORT_PREPARE_REQUESTED",
          serialized,
        })
      } catch (error) {
        send({
          type: "RECOVERY.PLATFORM_FAILURE_REPORTED",
          issue: getErrorMessage(error),
        })
      } finally {
        setIsReadingRecoveryImportFile(false)
      }
    },
    [send, localizedCopy],
  )
  const handleResetConfirmed = useCallback(
    (review: PlayerDataResetReview) => {
      const { confirmationId, resetKind } = review
      if (resetKind === "delete-all-custom-values")
        return send({
          type: "CUSTOM_VALUE.DELETE_ALL_CONFIRMED",
          confirmationId,
        })
      if (resetKind === "reset-levels-and-experience")
        return send({
          type: "RESET.LEVELS_AND_EXPERIENCE_CONFIRMED",
          confirmationId,
        })
      if (resetKind === "reset-achievements")
        return send({
          type: "RESET.ACHIEVEMENTS_CONFIRMED",
          confirmationId,
        })

      return send({
        type: "DELETE_ALL_DATA.CONFIRMED",
        confirmationId,
        phrase: DELETE_ALL_DATA_ACKNOWLEDGMENT,
      })
    },
    [send],
  )

  useEffect(() => {
    document.documentElement.toggleAttribute(
      WEB_REDUCED_MOTION_ATTRIBUTE,
      shouldReduceMotion,
    )

    return () =>
      document.documentElement.removeAttribute(WEB_REDUCED_MOTION_ATTRIBUTE)
  }, [shouldReduceMotion])

  useEffect(() => {
    if (state.matches("Hub") && shouldRestoreHubFocusRef.current) {
      shouldRestoreHubFocusRef.current = false
      document.getElementById(returnFocusTargetIdRef.current)?.focus()
    }
  }, [state])

  useEffect(() => {
    const preparedDownload = state.context.preparedDownload
    const isDataControlDownload =
      state.matches("DataManagement") || state.matches("Settings")
    const isRecoveryDownload = state.matches("PersistenceFailure")
    if (
      (!isDataControlDownload && !isRecoveryDownload) ||
      !preparedDownload ||
      deliveredDownloadsRef.current.has(preparedDownload)
    )
      return

    deliveredDownloadsRef.current.add(preparedDownload)
    try {
      downloadPlayerDataFile(preparedDownload)
      if (isDataControlDownload)
        send({ type: "DATA_MANAGEMENT.EXPORT_CONSUMED" })
      if (isRecoveryDownload) send({ type: "RECOVERY.EXPORT_CONSUMED" })
    } catch {
      if (isDataControlDownload)
        send({
          type: "DATA_MANAGEMENT.PLATFORM_FAILURE_REPORTED",
          issue: playerDataPortabilityCopy.exportFailure,
        })
      if (isRecoveryDownload)
        send({
          type: "RECOVERY.PLATFORM_FAILURE_REPORTED",
          issue: playerDataPortabilityCopy.exportFailure,
        })
    }
  }, [send, state, playerDataPortabilityCopy.exportFailure])

  const dataManagementActivity: DataManagementActivity | null =
    isReadingImportFile || state.matches({ DataManagement: "PreparingImport" })
      ? localizedCopy.interfaceCopy.portability.activity.checkingBackup
      : state.matches({ DataManagement: "Exporting" })
        ? localizedCopy.interfaceCopy.portability.activity.creatingBackup
        : state.matches({ DataManagement: "CreatingPreImportBackup" })
          ? localizedCopy.interfaceCopy.portability.activity
              .creatingSafetyBackup
          : state.matches({ DataManagement: "ReplacingImport" })
            ? localizedCopy.interfaceCopy.portability.activity.restoringBackup
            : state.matches({ DataManagement: "ExportingResetBackup" })
              ? localizedCopy.interfaceCopy.portability.activity.creatingBackup
              : state.matches({ DataManagement: "ApplyingScopedReset" })
                ? localizedCopy.interfaceCopy.portability.activity.applyingReset
                : state.matches({ DataManagement: "DeletingAllData" })
                  ? localizedCopy.interfaceCopy.portability.activity
                      .deletingData
                  : null
  const playerDataRecoveryActivity: PlayerDataRecoveryActivity | null =
    isReadingRecoveryImportFile ||
    state.matches({ PersistenceFailure: "PreparingImport" })
      ? localizedCopy.interfaceCopy.portability.activity.checkingBackup
      : state.matches({ PersistenceFailure: "ExportingCurrentData" })
        ? localizedCopy.interfaceCopy.portability.activity.creatingBackup
        : state.matches({ PersistenceFailure: "ExportingEvidence" })
          ? localizedCopy.interfaceCopy.portability.activity.creatingDiagnostic
          : state.matches({ PersistenceFailure: "ReplacingPlayerData" })
            ? localizedCopy.interfaceCopy.portability.activity.restoringBackup
            : state.matches({ PersistenceFailure: "DeletingAllData" })
              ? localizedCopy.interfaceCopy.portability.activity.deletingData
              : null
  const isBackgroundCheckpointing = state.matches("BackgroundCheckpointing")
  const isSettingsSurface =
    state.matches("Settings") ||
    (isBackgroundCheckpointing &&
      state.context.backgroundCheckpointReturnTarget === "settings")
  const settingsActivity =
    state.matches({ Settings: "Persisting" }) || isBackgroundCheckpointing
      ? PLAYER_SETTINGS_COPY.savingStatus
      : state.matches({ Settings: "ExportingResetBackup" })
        ? localizedCopy.interfaceCopy.portability.activity.creatingBackup
        : state.matches({ Settings: "ApplyingScopedReset" })
          ? localizedCopy.interfaceCopy.portability.activity.applyingReset
          : state.matches({ Settings: "DeletingAllData" })
            ? localizedCopy.interfaceCopy.portability.activity.deletingData
            : null

  if (state.matches("PersistenceFailure")) {
    const issue =
      state.context.portabilityIssue ?? state.context.persistenceIssue
    const hasRecoveryEntries = state.context.recoveryEntries !== null

    if (hasRecoveryEntries)
      return (
        <PlayerDataRecovery
          mode="unreadable-data"
          activity={playerDataRecoveryActivity}
          hasLastKnownGoodSave={
            state.context.recoveryEntries?.has(
              BATTLE_PROFILE_PRE_IMPORT_BACKUP_KEY,
            ) ?? false
          }
          issue={issue}
          notice={state.context.portabilityNotice}
          pendingImportSource={state.context.pendingRecoveryImportSource}
          preview={state.context.pendingImport?.preview ?? null}
          resetReview={state.context.pendingResetReview}
          onCancelImport={() =>
            send({ type: "RECOVERY.IMPORT_CANCEL_REQUESTED" })
          }
          onCancelReset={() =>
            send({ type: "RECOVERY.DELETE_ALL_CANCEL_REQUESTED" })
          }
          onConfirmImport={() =>
            send({ type: "RECOVERY.IMPORT_CONFIRM_REQUESTED" })
          }
          onConfirmReset={(review) =>
            send({
              type: "RECOVERY.DELETE_ALL_CONFIRMED",
              confirmationId: review.confirmationId,
              phrase: DELETE_ALL_DATA_ACKNOWLEDGMENT,
            })
          }
          onDeleteAllData={() =>
            send({ type: "RECOVERY.DELETE_ALL_REQUESTED" })
          }
          onExportUnreadableData={() =>
            send({ type: "RECOVERY.EXPORT_REQUESTED" })
          }
          onImportFile={(file) => void handleRecoveryImportFile(file)}
          onRestoreLastKnownGoodSave={() =>
            send({ type: "RECOVERY.RESTORE_BACKUP_REQUESTED" })
          }
          onTryAgain={() => send({ type: "STORAGE_RECOVERY.RETRY_REQUESTED" })}
        />
      )

    const canExportCurrentData =
      state.context.playerData !== null &&
      state.context.persistenceFailureOrigin !== null &&
      state.context.persistenceFailureOrigin !== "loading"
    const canReturnWithoutNewChanges =
      state.context.persistenceFailureOrigin === "initialization" ||
      state.context.persistenceFailureOrigin === "achievement-presentation"

    return (
      <PlayerDataRecovery
        mode="storage-unavailable"
        hasPendingSave={state.context.pendingBattleProfileCommit !== null}
        activity={playerDataRecoveryActivity}
        canExportCurrentData={canExportCurrentData}
        canReturnWithoutNewChanges={canReturnWithoutNewChanges}
        issue={issue}
        notice={state.context.portabilityNotice}
        onExportCurrentData={() =>
          send({ type: "STORAGE_RECOVERY.EXPORT_REQUESTED" })
        }
        onReturnWithoutNewChanges={() =>
          send({ type: "STORAGE_RECOVERY.RETURN_REQUESTED" })
        }
        onTryAgain={() => send({ type: "STORAGE_RECOVERY.RETRY_REQUESTED" })}
      />
    )
  }

  if (state.matches("Splash") || state.matches("InitializingProfile")) {
    return (
      <Splash
        locale={playerData?.settings.locale}
        shouldReduceMotion={shouldReduceMotion}
        onLocaleChange={(locale) => {
          send({ type: "INTRODUCTION.LOCALE_SELECTED", locale })
          rememberIntroductionLocale(locale)
        }}
        isPending={state.matches("InitializingProfile")}
        notice={state.context.portabilityNotice}
        onComplete={() => send({ type: "INTRODUCTION.COMPLETED" })}
      />
    )
  }

  if (!playerData || !battleProfile || !presentedBattle) {
    throw new Error("Battle profile is unavailable after hydration")
  }

  const activeInformationPanel = activeInformationPanelId
    ? INFORMATION_PANELS[activeInformationPanelId]
    : null
  const reopenedInformationPanel = activeInformationPanel ? (
    <ReopenedInformationPanel
      accessibleCloseLabel={activeInformationPanel.accessibleCloseLabel}
      open
      primaryActionLabel={activeInformationPanel.primaryActionLabel}
      title={activeInformationPanel.title}
      onCloseAutoFocus={handleInformationPanelCloseAutoFocus}
      onOpenChange={(open) => {
        if (!open) closeInformationPanel()
      }}
      onPrimaryAction={closeInformationPanel}
    >
      <InformationPanelContent informationPanel={activeInformationPanel} />
    </ReopenedInformationPanel>
  ) : null
  const controls = isControlsOpen ? (
    <Controls
      open
      onCloseAutoFocus={handleInformationPanelCloseAutoFocus}
      onOpenChange={setIsControlsOpen}
    />
  ) : null
  const isAchievementsSurface =
    state.matches("Achievements") ||
    (isRecordingAchievementPresentation &&
      achievementPresentationReturnTarget === "achievements")
  const isCrucibleSurface =
    state.matches("Crucible") ||
    (isRecordingAchievementPresentation &&
      achievementPresentationReturnTarget === "crucible")
  const isResultsSurface =
    state.matches("Results") ||
    (isRecordingAchievementPresentation &&
      achievementPresentationReturnTarget === "results")
  const achievementBanner = (
    <AchievementBanner
      achievements={pendingAchievementPresentations}
      isAcknowledgementPending={isRecordingAchievementPresentation}
      shouldReduceMotion={shouldReduceMotion}
      onPresented={handleAchievementPresented}
    />
  )
  const results =
    isResultsSurface &&
    state.context.battleEntryProfile &&
    state.context.resultsExitProfile
      ? createBattleExitResults(
          state.context.battleEntryProfile,
          state.context.resultsExitProfile,
        )
      : null

  if (cardSurface === "DressingRoom") {
    const avatar = state.children.avatar
    if (!avatar) throw new Error("Expected the appearance editor actor")
    return (
      <>
        <DressingRoom
          actor={avatar}
          shouldReduceMotion={shouldReduceMotion}
          onShare={(appearance) => {
            shareTriggerRef.current = document.getElementById(
              "dressing-room-share-button",
            )
            setShareRequest({
              surface: "DressingRoom",
              model: createValuesCardModel(
                rankedValues,
                appearance,
                SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG,
                getLocaleCatalog(playerData.settings.locale),
              ),
            })
          }}
        />
        {sharedCard && (
          <ValuesCardShare
            model={sharedCard}
            trigger={shareTriggerRef}
            shouldReduceMotion={shouldReduceMotion}
            onClose={closeSharedCard}
            onCloseAutoFocus={restoreShareTriggerFocus}
          />
        )}
      </>
    )
  }

  if (cardSurface === "Hub") {
    return (
      <>
        <Hub
          notifications={achievementBanner}
          appearance={playerData.appearance}
          onShare={() => {
            shareTriggerRef.current =
              document.getElementById("hub-share-button")
            setShareRequest({
              surface: "Hub",
              model: createValuesCardModel(
                rankedValues,
                playerData.appearance,
                SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG,
                getLocaleCatalog(playerData.settings.locale),
              ),
            })
          }}
          onCustomize={() => {
            shouldRestoreHubFocusRef.current = true
            returnFocusTargetIdRef.current = "hub-customize-button"
            send({ type: "AVATAR.OPEN_REQUESTED" })
          }}
          customValueInvitation={
            state.context.playerData
              ? {
                  editorRequestId: customValueBuilderRequestId,
                  backRequestId: customValueBackRequestId,
                  onClosed: () => setCustomValueBuilderRequestId(0),
                  initialName: customValueInitialName,
                  deckRevision:
                    state.context.playerData.profile.scheduler.deckRevision,
                  isSaving: state.matches("AddingCustomValues"),
                  onNavigationBlockedChange: setIsCustomValueDraftActive,
                  saveIssue: state.context.persistenceIssue,
                  onApply: (drafts) => {
                    setCustomValueBuilderRequestId(0)
                    send({ type: "HUB.CUSTOM_VALUES_APPLY_REQUESTED", drafts })
                  },
                  onExport: async () => {
                    const playerData = state.context.playerData
                    if (!playerData)
                      throw new Error("Expected a loaded player profile")
                    const preparedDownload = await prepareWayvmDownload({
                      exportedAt: new Date().toISOString(),
                      sourceAppVersion: SOURCE_APP_VERSION,
                      sourceBuild: SOURCE_BUILD,
                      playerData,
                    })
                    downloadPlayerDataFile(preparedDownload)
                  },
                }
              : undefined
          }
          rankedValues={rankedValues}
          runtimeClipCatalog={SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG}
          browseAllValuesButtonRef={browseAllValuesButtonRef}
          rosterRef={preserveHubRosterScroll}
          dataNotice={state.context.portabilityNotice}
          importConfirmation={state.context.importConfirmation}
          shouldReduceMotion={shouldReduceMotion}
          onBrowseAllValues={(focusTargetId) =>
            openAllValues({ focusTargetId })
          }
          onOpenAchievements={openAchievements}
          onAddCustomValue={() => handleAddCustomValue()}
          onOpenMenu={handleProductMenuOpen}
          isBattlePending={isBattleRequested}
          onStartBattle={requestBattle}
        />
        {sharedCard && (
          <ValuesCardShare
            model={sharedCard}
            trigger={shareTriggerRef}
            shouldReduceMotion={shouldReduceMotion}
            onClose={closeSharedCard}
            onCloseAutoFocus={restoreShareTriggerFocus}
          />
        )}
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (isAchievementsSurface) {
    return (
      <>
        <Achievements
          achievements={achievementPresentations}
          canClose={!isRecordingAchievementPresentation}
          notifications={achievementBanner}
          onClose={() => send({ type: "ACHIEVEMENTS.CLOSE_REQUESTED" })}
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (isResultsSurface && results) {
    return (
      <>
        <Results
          notifications={achievementBanner}
          openedAt={state.context.resultsOpenedAt}
          areRowPositionsSettled={state.context.resultsPositionsSettled}
          isPresentationComplete={state.context.resultsPresentationComplete}
          onSettleRowPositions={() =>
            send({ type: "RESULTS.POSITIONS_SETTLED" })
          }
          onPresentationCompleted={() =>
            send({ type: "RESULTS.PRESENTATION_COMPLETED" })
          }
          results={results}
          runtimeClipCatalog={SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG}
          shouldReduceMotion={shouldReduceMotion}
          isMenuOpen={isProductOverlayOpen}
          onOpenMenu={handleProductMenuOpen}
          onSeeValues={() => send({ type: "RESULTS.CLOSE_REQUESTED" })}
          onKeepBattling={() =>
            send({ type: "RESULTS.KEEP_BATTLING_REQUESTED" })
          }
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (isSettingsSurface) {
    return (
      <>
        <Settings
          activity={settingsActivity}
          customValueCount={battleProfile.activeDeck.customValues.length}
          issue={
            state.context.portabilityIssue ?? state.context.persistenceIssue
          }
          notice={state.context.portabilityNotice}
          resetReview={state.context.pendingResetReview}
          settings={playerData.settings}
          onCancelReset={() =>
            send({ type: "DATA_MANAGEMENT.RESET_CANCEL_REQUESTED" })
          }
          onClose={() => send({ type: "SETTINGS.CLOSE_REQUESTED" })}
          onConfirmReset={handleResetConfirmed}
          onExport={() => send({ type: "DATA_MANAGEMENT.EXPORT_REQUESTED" })}
          onOpenMenu={handleProductMenuOpen}
          onRequestReset={handleResetRequested}
          onUpdateSettings={(settings) =>
            send({ type: "SETTINGS.UPDATE_REQUESTED", settings })
          }
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (state.matches("DataManagement")) {
    return (
      <>
        <DataManagement
          activity={dataManagementActivity}
          customValueCount={battleProfile.activeDeck.customValues.length}
          issue={state.context.portabilityIssue}
          notice={state.context.portabilityNotice}
          preview={state.context.pendingImport?.preview ?? null}
          resetReview={state.context.pendingResetReview}
          onCancelImport={() =>
            send({ type: "DATA_MANAGEMENT.IMPORT_CANCEL_REQUESTED" })
          }
          onCancelReset={() =>
            send({ type: "DATA_MANAGEMENT.RESET_CANCEL_REQUESTED" })
          }
          onClose={() => send({ type: "DATA_MANAGEMENT.CLOSE_REQUESTED" })}
          onConfirmImport={() =>
            send({ type: "DATA_MANAGEMENT.IMPORT_CONFIRM_REQUESTED" })
          }
          onConfirmReset={handleResetConfirmed}
          onExport={() => send({ type: "DATA_MANAGEMENT.EXPORT_REQUESTED" })}
          onImportFile={(file) => void handleImportFile(file)}
          onOpenMenu={handleProductMenuOpen}
          onRequestReset={handleResetRequested}
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (state.matches("AllValues")) {
    return (
      <>
        <AllValues
          localization={getLocaleCatalog(playerData.settings.locale)}
          runtimeClipCatalog={SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG}
          shouldReduceMotion={shouldReduceMotion}
          key={battleProfile.scheduler.deckRevision}
          rankedValues={rankedValues}
          initialValueId={pendingAllValuesValueId}
          isMenuOpen={isProductOverlayOpen}
          isPersistencePending={state.matches({ AllValues: "Persisting" })}
          persistenceIssue={state.context.persistenceIssue}
          onClose={handleAllValuesClose}
          onOpenMenu={handleProductMenuOpen}
          onNavigationBlockedChange={setIsAllValuesNavigationBlocked}
          backRequestId={allValuesBackRequestId}
          onAddCustomValue={handleAddCustomValue}
          onUpdateCustomValue={handleUpdateCustomValue}
          onDeleteCustomValue={(valueId) =>
            send({ type: "ALL_VALUES.DELETE_REQUESTED", valueId })
          }
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.closeAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  if (isCrucibleSurface) {
    const isBattleReady = state.matches({ Crucible: "Ready" })

    return (
      <>
        <Crucible
          animationSpeed={
            state.context.pendingPlayerSettings?.battleAnimationSpeed ??
            playerData.settings.battleAnimationSpeed
          }
          onAnimationSpeedChange={(speed) =>
            send({ type: "BATTLE.SPEED_CHANGE_REQUESTED", speed })
          }
          activeDeck={battleProfile.activeDeck}
          achievements={pendingAchievementPresentations}
          battle={presentedBattle}
          progressById={battleProfile.progressById}
          runtimeClipCatalog={SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG}
          canUndo={battleProfile.history.length > 0}
          canRedo={battleProfile.redo.length > 0}
          controlHintPreference={playerData.settings.controlHints}
          isAchievementAcknowledgementPending={
            isRecordingAchievementPresentation
          }
          isMenuOpen={isProductOverlayOpen}
          isPersistencePending={!isBattleReady}
          shouldReduceMotion={shouldReduceMotion}
          onAchievementPresented={handleAchievementPresented}
          onExit={() => send({ type: "BATTLE.EXIT_REQUESTED" })}
          onOpenMenu={handleProductMenuOpen}
          onUndo={() => send({ type: "BATTLE.UNDO_REQUESTED" })}
          onRedo={() => send({ type: "BATTLE.REDO_REQUESTED" })}
          onWinnerSelected={handleWinnerSelected}
        />
        <ProductMenu
          onCloseAutoFocus={handleProductMenuCloseAutoFocus}
          contextActionLabel={PRODUCT_MENU_COPY.resumeBattleAction}
          open={isProductMenuOpen}
          onDestinationSelect={handleProductMenuDestinationSelect}
          onOpenChange={setIsProductMenuOpen}
        />
        {reopenedInformationPanel}
        {controls}
      </>
    )
  }

  return null
}

function GameClientShell({
  routeLocale,
}: {
  readonly routeLocale?: SupportedLocale
}) {
  const durableStore = useMemo(() => createIndexedDbDurableStore(), [])
  const writerLease = useWebExclusiveWriterLease()
  const [sessionRevision, setSessionRevision] = useState(0)

  if (writerLease.status === "checking") return <GameFrame />
  if (writerLease.status === "read-only")
    return (
      <div data-game-surface="active">
        <ReadOnlyGameClient
          durableStore={durableStore}
          routeLocale={routeLocale}
        />
      </div>
    )

  return (
    <GameSession
      key={sessionRevision}
      durableStore={durableStore}
      routeLocale={routeLocale}
      onReopen={() => setSessionRevision((revision) => revision + 1)}
    >
      {(gameActor) => (
        <CharacterArtProvider>
          <SeethingSwarmAssetPreparation>
            <WritableGameClient gameActor={gameActor} />
          </SeethingSwarmAssetPreparation>
        </CharacterArtProvider>
      )}
    </GameSession>
  )
}

export default function GameClient({
  routeLocale,
}: {
  readonly routeLocale?: SupportedLocale
}) {
  return (
    <RenderRecoveryBoundary
      fallback={(retry) => <RuntimeRecovery onRetry={retry} />}
    >
      <WebControlsProvider>
        <GameClientShell routeLocale={routeLocale} />
      </WebControlsProvider>
    </RenderRecoveryBoundary>
  )
}
