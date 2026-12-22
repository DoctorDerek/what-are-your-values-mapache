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

const actionText =
  "text-center text-[length:min(var(--text-base),max(var(--text-sm),4.2vw))] font-black text-black xl:text-lg"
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
        contentContainerClassName="grow gap-[8px] pb-[8px]"
        nestedScrollEnabled
      >
        <View className="px-3 pt-3">
          <Text
            accessibilityRole="header"
            className="text-mapache-vivid-primary-cyan text-[length:min(var(--text-2xl),max(var(--text-lg),6.25vw))] font-black xl:text-4xl"
          >
            {DRESSING_ROOM_COPY.title}
          </Text>
        </View>
        <View className="min-h-[260px] flex-1 gap-[12px] px-3 xl:min-h-80 xl:flex-row xl:justify-center xl:gap-5">
          <View className="z-10 shrink-0 flex-row items-center justify-around gap-[8px] border-4 border-black bg-white px-[8px] py-[4px] xl:flex-1 xl:flex-col xl:gap-4 xl:p-4">
            <NativeHeroes99Hero
              appearance={draft}
              shouldReduceMotion={shouldReduceMotion}
              sizeClassName="h-[min(192px,max(56px,16vh))] w-[min(44vw,16rem)] xl:h-96 xl:w-96"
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
          <View className="min-h-0 flex-1 gap-[4px] xl:gap-4">
            <ScrollView
              horizontal
              accessibilityLabel={DRESSING_ROOM_COPY.category}
              className="max-h-[40%] shrink-0 grow-0"
              contentContainerClassName="grow gap-[4px] pb-[4px] xl:gap-2"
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
                    "min-h-[44px] min-w-[44px] shrink-0 grow items-center justify-center border-4 border-black px-[2px] py-[4px] xl:grow-0 xl:px-3 xl:py-2",
                    category === item
                      ? "bg-mapache-vivid-primary-cyan"
                      : "bg-white",
                  )}
                >
                  <Text className="text-[length:min(var(--text-base),max(0.8125rem,4vw))] font-black text-black xl:text-base">
                    {categories[item]}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView
              ref={choicesPane}
              className="min-h-0 flex-1"
              contentContainerClassName="gap-[8px] p-[4px] xl:gap-4 xl:p-0"
              nestedScrollEnabled
            >
              <View
                ref={choiceGrid}
                accessibilityLabel={DRESSING_ROOM_COPY.choices(
                  categories[category],
                )}
                className="flex-row flex-wrap gap-[8px] xl:gap-3"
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
                  className="flex-row flex-wrap gap-x-[8px] gap-y-[4px] xl:gap-2"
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
                      className="min-h-[44px] min-w-[44px] grow basis-1/5 items-center justify-center border-4 border-black xl:size-12 xl:grow-0 xl:basis-auto"
                      style={{
                        backgroundColor: assets.palettes[paletteId]?.[index],
                      }}
                    >
                      {isHeroes99ChoiceSelected(draft, choice) && (
                        <Text className="min-h-[28px] min-w-[28px] rounded-full bg-black text-center text-[18px] font-black text-white">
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
      <View className="shrink-0 gap-[8px] px-3 pb-4">
        <View className="flex-row gap-[8px]">
          <Button
            size="navigation"
            className="min-w-0 flex-auto px-[4px] py-[4px]"
            variant="outline"
            disabled={isSaving}
            onPress={() => actor.send({ type: "AVATAR.BACK_REQUESTED" })}
          >
            <Text className={footerText}>{DRESSING_ROOM_COPY.back}</Text>
          </Button>
          <Button
            size="navigation"
            className="min-w-0 flex-auto px-[4px] py-[4px]"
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
          className="py-[4px]"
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
