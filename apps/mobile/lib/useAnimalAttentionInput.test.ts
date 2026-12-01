import { act, renderHook } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import useAnimalAttentionInput from "./useAnimalAttentionInput"

it("accepts a completed press once and keeps independently held hover or focus", () => {
  const request = vi.fn()
  const { result } = renderHook(() => useAnimalAttentionInput(request))
  const input = () => result.current.attentionHandlers

  act(() => input().onHoverIn())
  act(() => input().onFocus())
  act(() => input().onHoverOut())
  expect(result.current.isAttended).toBe(true)
  act(() => input().onBlur())
  expect(result.current.isAttended).toBe(false)
  expect(request).toHaveBeenCalledTimes(2)

  act(() => input().onPressIn())
  expect(result.current.tapRequest).toBe(0)
  expect(result.current.isAttended).toBe(false)
  act(() => input().onPress())
  expect(result.current.tapRequest).toBe(1)
  expect(result.current.isAttended).toBe(true)
  act(() => input().onPressIn())
  act(() => input().onBlur())
  expect(request).toHaveBeenCalledTimes(3)
  expect(result.current.tapRequest).toBe(1)
  expect(result.current.isAttended).toBe(false)
})
