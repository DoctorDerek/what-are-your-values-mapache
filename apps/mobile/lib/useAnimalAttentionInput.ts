import { useState } from "react"

export default function useAnimalAttentionInput(
  onAttentionRequest?: () => void,
) {
  const [isHovered, setIsHovered] = useState(false)
  const [isTapped, setIsTapped] = useState(false)

  const [isFocused, setIsFocused] = useState(false)
  const [tapRequest, setTapRequest] = useState(0)
  return {
    tapRequest,
    isAttended: isHovered || isFocused || isTapped,
    attentionHandlers: {
      onHoverIn: () => {
        setIsHovered(true)
        onAttentionRequest?.()
      },
      onHoverOut: () => setIsHovered(false),
      onPressIn: () => setIsTapped(false),
      onPress: () => {
        setIsTapped(true)
        setTapRequest((previous) => previous + 1)
        onAttentionRequest?.()
      },
      onFocus: () => {
        setIsFocused(true)
        onAttentionRequest?.()
      },
      onBlur: () => {
        setIsFocused(false)
        setIsTapped(false)
      },
    },
  }
}
