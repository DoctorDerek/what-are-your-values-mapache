import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { BattleAnimationSpeed } from "@game/machines/src/BattleAnimationSpeed"
import { ScrollView, View } from "react-native"
import NativeBattleSpeedControl from "@/components/NativeBattleSpeedControl"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"

export default function NativeBattleActionBar({
  animationSpeed,
  canChangeAnimationSpeed,
  onAnimationSpeedChange,
  canOpenMenu,
  canUndo,
  canRedo,
  canStop,
  onOpenMenu,
  onUndo,
  onRedo,
  onStop,
}: {
  animationSpeed: BattleAnimationSpeed
  canChangeAnimationSpeed: boolean
  onAnimationSpeedChange: (speed: BattleAnimationSpeed) => void
  canOpenMenu: boolean
  canUndo: boolean
  canRedo: boolean
  canStop: boolean
  onOpenMenu: () => void
  onUndo: () => void
  onRedo: () => void
  onStop: () => void
}) {
  const localizedCopy = useLocaleCatalog()

  return (
    <ScrollView
      accessibilityLabel={localizedCopy.interfaceCopy.screen.battleActions}
      className="max-h-[60vh] w-full max-w-3xl shrink-0 grow-0 self-center"
      contentContainerClassName="gap-[min(8px,max(4px,calc(100vh-440px)))] px-3 pt-(--battle-action-inset) pb-[calc(var(--battle-action-inset)+16px)] [--battle-action-inset:min(12px,max(4px,calc(10vh-50px)))] xl:gap-4 xl:px-6 xl:pt-3 xl:pb-7"
    >
      <View className="min-w-0 flex-row flex-wrap gap-2 xl:gap-4">
        <Button
          accessibilityLabel={localizedCopy.interfaceCopy.controlActions.menu}
          disabled={!canOpenMenu}
          size="battle"
          variant="outline"
          onPress={onOpenMenu}
        >
          <Text>{localizedCopy.interfaceCopy.controlActions.menu}</Text>
        </Button>
        <Button
          accessibilityLabel={localizedCopy.interfaceCopy.controlActions.redo}
          disabled={!canRedo}
          size="battle"
          variant="outline"
          onPress={onRedo}
        >
          <Text>{localizedCopy.interfaceCopy.controlActions.redo}</Text>
        </Button>
        <Button
          accessibilityLabel={localizedCopy.interfaceCopy.controlActions.undo}
          disabled={!canUndo}
          size="battle"
          variant="outline"
          onPress={onUndo}
        >
          <Text>{localizedCopy.interfaceCopy.controlActions.undo}</Text>
        </Button>
      </View>
      <View className="min-w-0 flex-row flex-wrap items-stretch gap-2 xl:gap-4">
        <NativeBattleSpeedControl
          speed={animationSpeed}
          disabled={!canChangeAnimationSpeed}
          onChange={onAnimationSpeedChange}
        />
        <Button
          accessibilityLabel={localizedCopy.interfaceCopy.controlActions.stop}
          disabled={!canStop}
          size="battle"
          variant="destructive"
          onPress={onStop}
        >
          <Text>{localizedCopy.interfaceCopy.controlActions.stop}</Text>
        </Button>
      </View>
    </ScrollView>
  )
}
