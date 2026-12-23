import type { Heroes99Appearance } from "@game/data/src/Heroes99Appearance"
import {
  HEROES99_CATEGORIES,
  isHeroes99ChoiceSelected,
} from "@game/data/src/Heroes99DressingRoom"
import {
  HEROES99_THUMBNAIL,
  type Heroes99RuntimeAssets,
} from "@game/data/src/Heroes99RuntimeAssets"
import useDressingRoomChoices, {
  getEquippedChoiceScrollTop,
} from "@game/data/src/useDressingRoomChoices"
import type { avatarMachine } from "@game/machines/src/AvatarMachine"
import useRecoverableActorSnapshot from "@game/utils/src/useRecoverableActorSnapshot"
import { cx } from "classix"
import { useLayoutEffect, useRef } from "react"
import { Image, Pressable, ScrollView, View } from "react-native"
import type { ActorRefFrom } from "xstate"
import MapacheScreen from "@/components/MapacheScreen"
import NativeHeroChoice from "@/components/NativeHeroChoice"
import NativeHeroes99Hero from "@/components/NativeHeroes99Hero"
import NativeUnsavedChangesDialog from "@/components/NativeUnsavedChangesDialog"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { HEROES99_ASSETS } from "@/generated/heroes99/Heroes99Assets"

const assets: Heroes99RuntimeAssets<number> = HEROES99_ASSETS

const actionText = "text-center text-sm font-black text-black xl:text-lg"
const footerText = cx(actionText, "uppercase")

export default function NativeDressingRoom({
  actor,
  shouldReduceMotion,
  onShare,
}: {
  actor: ActorRefFrom<typeof avatarMachine>
  shouldReduceMotion: boolean
  onShare: (appearance: Heroes99Appearance) => void
}) {
  const state = useRecoverableActorSnapshot(actor)
  const { draft } = state.context
  const isSaving = state.matches("Saving")
  const {
    DRESSING_ROOM_COPY,
    VALUES_CARD_COPY,
    categories,
    category,
    setCategory,
    choices,
    paletteChoices,
    paletteId,
  } = useDressingRoomChoices(draft)
  const choicesPane = useRef<ScrollView>(null)
  const choiceGrid = useRef<View>(null)
  const equippedChoice = useRef<View>(null)

  useLayoutEffect(() => {
    const pane = choicesPane.current
    const viewport = pane?.getNativeScrollRef()
    const grid = choiceGrid.current
    const equipped = equippedChoice.current
    if (!pane || !viewport || !grid || !equipped) return

    const y = getEquippedChoiceScrollTop(viewport, grid, equipped)
    if (y !== null) pane.scrollTo({ y, animated: false })
  }, [category])

  return (
    <MapacheScreen>
      <ScrollView
        className="min-h-0 flex-1"
        contentContainerClassName="grow gap-2 pb-2"
        nestedScrollEnabled
      >
        <View className="px-3 pt-3">
          <Text
            accessibilityRole="header"
            className="text-mapache-vivid-primary-cyan text-xl font-black xl:text-4xl"
          >
            {DRESSING_ROOM_COPY.title}
          </Text>
        </View>
        <View className="min-h-64 flex-1 gap-3 px-3 xl:min-h-80 xl:flex-row xl:justify-center xl:gap-5">
          <View className="z-10 shrink-0 flex-row items-center justify-around gap-2 border-4 border-black bg-white px-2 py-1 xl:flex-1 xl:flex-col xl:gap-4 xl:px-4 xl:py-4">
            <NativeHeroes99Hero
              appearance={draft}
              shouldReduceMotion={shouldReduceMotion}
              sizeClassName="h-28 w-36 xl:size-96"
            />
            <Button
              size="navigation"
              className="min-w-0 shrink"
              variant="secondary"
              disabled={isSaving}
              onPress={() => actor.send({ type: "AVATAR.RANDOMIZE" })}
            >
              <Text className={actionText}>{DRESSING_ROOM_COPY.randomize}</Text>
            </Button>
          </View>
          <View className="min-h-0 flex-1 gap-1 xl:gap-4">
            <ScrollView
              horizontal
              accessibilityLabel={DRESSING_ROOM_COPY.category}
              className="max-h-2/5 shrink-0 grow-0"
              contentContainerClassName="grow gap-0.5 pb-1 xl:gap-2"
            >
              {HEROES99_CATEGORIES.map((item) => (
                <Pressable
                  key={categories[item]}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: category === item,
                    disabled: isSaving,
                  }}
                  disabled={isSaving}
                  onPress={() => setCategory(item)}
                  className={cx(
                    "min-h-11 min-w-11 shrink-0 grow items-center justify-center border-4 border-black px-0.5 py-1 xl:grow-0 xl:px-3 xl:py-2",
                    category === item
                      ? "bg-mapache-vivid-primary-cyan"
                      : "bg-white",
                  )}
                >
                  <Text className="text-sm font-black text-black xl:text-base">
                    {categories[item]}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView
              ref={choicesPane}
              className="min-h-0 flex-1"
              contentContainerClassName="gap-2 p-1 xl:gap-4 xl:p-0"
              nestedScrollEnabled
            >
              <View
                ref={choiceGrid}
                accessibilityLabel={DRESSING_ROOM_COPY.choices(
                  categories[category],
                )}
                className="flex-row flex-wrap gap-2 xl:gap-3"
              >
                {choices.map((choice) => {
                  const index = assets.thumbnailIndexByChoiceId[choice.id]
                  return (
                    <NativeHeroChoice
                      key={choice.id}
                      equippedRef={equippedChoice}
                      choice={choice}
                      category={category}
                      selected={isHeroes99ChoiceSelected(draft, choice)}
                      disabled={isSaving}
                      reduced={shouldReduceMotion}
                      select={() =>
                        actor.send({
                          type: "AVATAR.CHANGE",
                          change: choice.change,
                        })
                      }
                      poster={
                        assets.thumbnailAtlas && index !== undefined ? (
                          <View
                            pointerEvents="none"
                            className="relative size-full overflow-hidden"
                          >
                            <Image
                              alt=""
                              aria-hidden
                              source={assets.thumbnailAtlas}
                              className="absolute"
                              resizeMode="stretch"
                              style={{
                                width:
                                  HEROES99_THUMBNAIL.width *
                                  HEROES99_THUMBNAIL.columns,
                                height:
                                  Math.ceil(
                                    Object.keys(assets.thumbnailIndexByChoiceId)
                                      .length / HEROES99_THUMBNAIL.columns,
                                  ) * HEROES99_THUMBNAIL.height,
                                left:
                                  -(index % HEROES99_THUMBNAIL.columns) *
                                  HEROES99_THUMBNAIL.width,
                                top:
                                  -Math.floor(
                                    index / HEROES99_THUMBNAIL.columns,
                                  ) * HEROES99_THUMBNAIL.height,
                              }}
                            />
                          </View>
                        ) : null
                      }
                    />
                  )
                })}
              </View>
              {paletteChoices.length > 0 && (
                <View
                  accessibilityLabel={DRESSING_ROOM_COPY.palette(
                    categories[category],
                  )}
                  className="flex-row flex-wrap gap-x-2 gap-y-1 xl:gap-2"
                >
                  {paletteChoices.map((choice, index) => (
                    <Pressable
                      key={choice.id}
                      accessibilityRole="button"
                      accessibilityLabel={choice.label}
                      accessibilityState={{
                        selected: isHeroes99ChoiceSelected(draft, choice),
                        disabled: isSaving,
                      }}
                      disabled={isSaving}
                      onPress={() =>
                        actor.send({
                          type: "AVATAR.CHANGE",
                          change: choice.change,
                        })
                      }
                      className="min-h-11 min-w-11 grow basis-1/5 items-center justify-center border-4 border-black xl:size-12 xl:grow-0 xl:basis-auto"
                      style={{
                        backgroundColor: assets.palettes[paletteId]?.[index],
                      }}
                    >
                      {isHeroes99ChoiceSelected(draft, choice) && (
                        <Text className="min-h-7 min-w-7 rounded-full bg-black text-center text-lg font-black text-white">
                          ✓
                        </Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
        {state.context.hasEditFailure && (
          <Text
            accessibilityRole="alert"
            className="mx-3 border-4 border-black bg-white p-3 text-black"
          >
            {DRESSING_ROOM_COPY.editError}
          </Text>
        )}
        {state.matches("SaveFailed") && (
          <View
            accessibilityRole="alert"
            className="mx-3 gap-2 border-4 border-black bg-white p-3"
          >
            <Text className="font-black text-black">
              ✕ {DRESSING_ROOM_COPY.error}
            </Text>
            <Text className="text-black">{DRESSING_ROOM_COPY.errorDetail}</Text>
            <Button onPress={() => actor.send({ type: "AVATAR.SAVE" })}>
              <Text>{DRESSING_ROOM_COPY.retry}</Text>
            </Button>
          </View>
        )}
      </ScrollView>
      <View className="shrink-0 gap-2 px-3 pb-4">
        <View className="flex-row gap-2">
          <Button
            size="navigation"
            className="min-w-0 flex-auto p-1"
            variant="outline"
            disabled={isSaving}
            onPress={() => actor.send({ type: "AVATAR.BACK_REQUESTED" })}
          >
            <Text className={footerText}>{DRESSING_ROOM_COPY.back}</Text>
          </Button>
          <Button
            size="navigation"
            className="min-w-0 flex-auto p-1"
            disabled={isSaving}
            accessibilityState={{ busy: isSaving }}
            accessibilityLabel={
              isSaving ? DRESSING_ROOM_COPY.saving : DRESSING_ROOM_COPY.save
            }
            onPress={() => actor.send({ type: "AVATAR.SAVE" })}
          >
            <Text className={footerText}>
              {isSaving
                ? DRESSING_ROOM_COPY.saving
                : DRESSING_ROOM_COPY.saveAction}
            </Text>
          </Button>
        </View>
        <Button
          size="navigation"
          className="py-1"
          variant="secondary"
          disabled={isSaving}
          accessibilityLabel={VALUES_CARD_COPY.title}
          onPress={() => onShare(draft)}
        >
          <Text className={footerText}>{DRESSING_ROOM_COPY.shareAction}</Text>
        </Button>
      </View>
      <NativeUnsavedChangesDialog
        title={DRESSING_ROOM_COPY.keepTitle}
        visible={state.matches("ConfirmingLeave")}
        animationType={shouldReduceMotion ? "none" : "fade"}
        onKeepEditing={() => actor.send({ type: "AVATAR.KEEP_EDITING" })}
        onDiscard={() => actor.send({ type: "AVATAR.CANCEL" })}
        onSave={() => actor.send({ type: "AVATAR.SAVE" })}
        titleClassName="text-2xl"
        contentClassName="max-w-lg"
        edgeSpacing="compact"
      />
    </MapacheScreen>
  )
}
