import { createSeethingSwarmStageGeometry } from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { ValueId } from "@game/data/src/Value"
import type { ZooAnimalId } from "@game/data/src/ZooAnimals"
import {
  DEFAULT_BATTLE_ANIMATION_SPEED,
  type BattleAnimationSpeed,
} from "@game/machines/src/BattleAnimationSpeed"
import type { PresentedBattle } from "@game/machines/src/CombatMachine"
import {
  type SeethingSwarmBattleChoreography,
  type SeethingSwarmBattleCombatantSide,
} from "@game/machines/src/SeethingSwarmBattleChoreography"
import {
  createSeethingSwarmBattleTravel,
  requiresSeethingSwarmReturnTravel,
  resolveSeethingSwarmPlaceholderRole,
  resolveSeethingSwarmTravelDuration,
  type SeethingSwarmBattleExchangeCue,
  type SeethingSwarmBattlePoint,
} from "@game/machines/src/SeethingSwarmBattleExchange"
import type { SeethingSwarmVariedRole } from "@game/machines/src/SeethingSwarmBattleVariation"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AppState, ScrollView, View } from "react-native"
import { usePreparedNativeSeethingSwarmBattle } from "@/components/NativeSeethingSwarmAssetPreparation"
import NativeSeethingSwarmBattleTraveler from "@/components/NativeSeethingSwarmBattleTraveler"
import { useNativeSeethingSwarmActiveBattle } from "@/components/NativeSeethingSwarmBattleVariation"
import NativeSeethingSwarmCombatant from "@/components/NativeSeethingSwarmCombatant"
import NativeSeethingSwarmPlaceholder from "@/components/NativeSeethingSwarmPlaceholder"

function NativeBattlePlayback({
  animationSpeed,
  choreography,
  winnerId,
  isNextBattleReady,
  shouldReduceMotion,
  onResultComplete,
  onRoleEntered,
  children,
}: {
  animationSpeed: BattleAnimationSpeed
  choreography: SeethingSwarmBattleChoreography<number>
  winnerId: ValueId | null
  isNextBattleReady: boolean
  shouldReduceMotion: boolean
  onResultComplete: () => void
  onRoleEntered: (animalId: ZooAnimalId, role: SeethingSwarmVariedRole) => void
  children: (combatants: {
    first: (isAttended: boolean, reward?: ReactNode) => ReactNode
    second: (isAttended: boolean, reward?: ReactNode) => ReactNode
  }) => ReactNode
}) {
  const [resultCue, setResultCue] =
    useState<SeethingSwarmBattleExchangeCue>("approach")
  const [readySides, setReadySides] = useState<
    ReadonlyMap<SeethingSwarmBattleCombatantSide, boolean>
  >(() => new Map())
  const [travel, setTravel] = useState<SeethingSwarmBattlePoint | null>(null)
  const [layoutRevision, setLayoutRevision] = useState(0)
  const firstAnchorRef = useRef<View>(null)
  const secondAnchorRef = useRef<View>(null)
  const winnerSide = choreography.combatants.find(
    (combatant) => combatant.valueId === winnerId,
  )?.side
  const canWinnerTravel =
    winnerSide !== undefined && readySides.get(winnerSide) === true
  const cue = !winnerId
    ? "introduction"
    : resultCue === "approach" && readySides.size === 2 && !canWinnerTravel
      ? "strike"
      : resultCue
  const completedSidesRef = useRef(new Set<SeethingSwarmBattleCombatantSide>())
  const hasReportedResultRef = useRef(false)
  const hasFinishedPlaybackRef = useRef(false)
  const reportResult = useCallback(() => {
    if (!winnerId || !isNextBattleReady || hasReportedResultRef.current) return
    if (!shouldReduceMotion && !hasFinishedPlaybackRef.current) return
    hasReportedResultRef.current = true
    onResultComplete()
  }, [isNextBattleReady, onResultComplete, shouldReduceMotion, winnerId])
  useEffect(() => reportResult(), [reportResult])

  const measureTravel = useCallback(() => {
    if (
      !winnerId ||
      !canWinnerTravel ||
      shouldReduceMotion ||
      readySides.size !== 2
    )
      return
    let isActive = true
    firstAnchorRef.current?.measureInWindow(
      (firstX, firstY, firstWidth, firstHeight) => {
        secondAnchorRef.current?.measureInWindow(
          (secondX, secondY, secondWidth, secondHeight) => {
            if (!isActive) return
            const firstPoint = {
              x: firstX + firstWidth / 2,
              y: firstY + firstHeight / 2,
            }
            const secondPoint = {
              x: secondX + secondWidth / 2,
              y: secondY + secondHeight / 2,
            }
            const isFirstWinner =
              choreography.combatants[0].valueId === winnerId
            const nextTravel = createSeethingSwarmBattleTravel({
              attacker: isFirstWinner ? firstPoint : secondPoint,
              defender: isFirstWinner ? secondPoint : firstPoint,
              attackerSide: isFirstWinner ? "first" : "second",
              combatantWidth: isFirstWinner ? firstWidth : secondWidth,
            })
            setTravel(nextTravel)
          },
        )
      },
    )
    return () => {
      isActive = false
    }
  }, [choreography, readySides, canWinnerTravel, shouldReduceMotion, winnerId])
  useEffect(() => measureTravel(), [layoutRevision, measureTravel])

  const handlePlaybackComplete = (side: SeethingSwarmBattleCombatantSide) => {
    if (cue === "strike") {
      if (
        choreography.combatants.find((combatant) => combatant.side === side)
          ?.valueId === winnerId
      )
        setResultCue("impact")
      return
    }
    if (cue !== "impact") return
    completedSidesRef.current.add(side)
    if (completedSidesRef.current.size !== 2) return
    if (
      canWinnerTravel &&
      requiresSeethingSwarmReturnTravel(choreography, winnerId)
    ) {
      setResultCue("recovery")
      return
    }
    hasFinishedPlaybackRef.current = true
    setResultCue("settled")
    reportResult()
  }

  const handleTravelComplete = () => {
    if (cue === "approach") setResultCue("strike")
    if (cue === "recovery") {
      hasFinishedPlaybackRef.current = true
      setResultCue("settled")
      reportResult()
    }
  }

  const handleReady = (
    side: SeethingSwarmBattleCombatantSide,
    canPlaySequence = true,
  ) => {
    if (cue !== "approach" && canPlaySequence) return
    setReadySides((previous) =>
      previous.get(side) === canPlaySequence
        ? previous
        : new Map([...previous, [side, canPlaySequence]]),
    )
  }

  const stageGeometry = createSeethingSwarmStageGeometry(
    choreography.combatants.map((combatant) =>
      "geometry" in combatant ? combatant.geometry : null,
    ),
  )
  const combatants = choreography.combatants.map(
    (combatant) =>
      function renderCardCombatant(isAttended: boolean, reward?: ReactNode) {
        return (
          <View
            key={combatant.side}
            ref={combatant.side === "first" ? firstAnchorRef : secondAnchorRef}
            accessibilityElementsHidden
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            collapsable={false}
            testID={`battle-combatant-${combatant.side}`}
            className="items-center justify-end"
            style={{
              width: stageGeometry.width,
              height: stageGeometry.height,
              paddingBottom:
                stageGeometry.belowAnchor -
                ("geometry" in combatant
                  ? combatant.geometry.height - combatant.geometry.anchorY
                  : 0),
            }}
          >
            <NativeSeethingSwarmBattleTraveler
              cue={cue}
              travel={combatant.valueId === winnerId ? travel : null}
              shouldReduceMotion={shouldReduceMotion}
              durationMs={resolveSeethingSwarmTravelDuration(
                choreography,
                winnerId,
                animationSpeed,
              )}
              onTravelComplete={handleTravelComplete}
            >
              {reward ? (
                <View className="absolute top-full left-0 z-10 w-full items-center pt-1">
                  {reward}
                </View>
              ) : null}
              {"clips" in combatant ? (
                <NativeSeethingSwarmCombatant
                  animationSpeed={animationSpeed}
                  combatant={combatant}
                  isAttended={isAttended}
                  winnerId={winnerId}
                  cue={cue}
                  isTravelReady={travel !== null}
                  shouldReduceMotion={shouldReduceMotion}
                  onPlaybackComplete={() =>
                    handlePlaybackComplete(combatant.side)
                  }
                  onReady={(canPlaySequence) =>
                    handleReady(combatant.side, canPlaySequence)
                  }
                  onRoleEntered={onRoleEntered}
                />
              ) : (
                <NativeSeethingSwarmPlaceholder
                  animationSpeed={animationSpeed}
                  key={cue}
                  side={combatant.side}
                  role={resolveSeethingSwarmPlaceholderRole(
                    cue,
                    winnerId === combatant.valueId,
                  )}
                  shouldReduceMotion={shouldReduceMotion}
                  onPlaybackComplete={() =>
                    handlePlaybackComplete(combatant.side)
                  }
                  onReady={() => handleReady(combatant.side)}
                />
              )}
            </NativeSeethingSwarmBattleTraveler>
          </View>
        )
      },
  )
  return (
    <ScrollView
      testID="seething-swarm-battle-stage"
      contentContainerClassName="grow"
      removeClippedSubviews={false}
      onLayout={() => setLayoutRevision((revision) => revision + 1)}
      className="min-h-0 flex-1"
    >
      {children({
        first: combatants[0],
        second: combatants[1],
      })}
    </ScrollView>
  )
}

export default function NativeSeethingSwarmBattleStage({
  animationSpeed = DEFAULT_BATTLE_ANIMATION_SPEED,
  shouldSkipAnimation = false,
  battle,
  catalog,
  winnerId,
  isNextBattleReady,
  isPaused,
  shouldReduceMotion,
  onResultComplete,
  children,
}: {
  animationSpeed?: BattleAnimationSpeed
  shouldSkipAnimation?: boolean
  battle: PresentedBattle
  catalog: SeethingSwarmRuntimeClipCatalog<number>
  winnerId: ValueId | null
  isNextBattleReady: boolean
  isPaused: boolean
  shouldReduceMotion: boolean
  onResultComplete: () => void
  children: (combatants: {
    first: (isAttended: boolean, reward?: ReactNode) => ReactNode
    second: (isAttended: boolean, reward?: ReactNode) => ReactNode
  }) => ReactNode
}) {
  const [isForeground, setIsForeground] = useState(
    AppState.currentState === "active",
  )
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setIsForeground(state === "active"),
    )
    return () => subscription.remove()
  }, [])
  const { choreography, onRoleEntered } = useNativeSeethingSwarmActiveBattle(
    battle,
    catalog,
  )
  usePreparedNativeSeethingSwarmBattle(battle, catalog)

  return (
    <NativeBattlePlayback
      animationSpeed={animationSpeed}
      key={choreography.choreographyIdentity}
      choreography={choreography}
      winnerId={winnerId}
      isNextBattleReady={isNextBattleReady}
      shouldReduceMotion={
        shouldReduceMotion ||
        isPaused ||
        !isForeground ||
        (winnerId !== null && shouldSkipAnimation)
      }
      onResultComplete={onResultComplete}
      onRoleEntered={onRoleEntered}
    >
      {children}
    </NativeBattlePlayback>
  )
}
