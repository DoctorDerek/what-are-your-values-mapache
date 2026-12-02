import { HEROES99_CARD_IDLE_BOUNDS } from "@game/data/src/Heroes99RuntimeAssets"
import { cx } from "classix"
import {
  useId,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react"

export default function Heroes99CardFrame({
  children,
  flourishing,
  thumbnail,
}: {
  children: ReactNode
  flourishing: boolean
  thumbnail: boolean
}) {
  const anchor = `--values-hero-${useId().replaceAll(":", "")}`
  const layer = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = layer.current
    if (
      !flourishing ||
      !element?.showPopover ||
      !CSS.supports("top", "anchor(top)")
    )
      return
    element.popover = "manual"
    element.showPopover()
    return () => {
      element.hidePopover()
      element.removeAttribute("popover")
    }
  }, [flourishing, thumbnail])
  if (thumbnail) return children
  return (
    <span
      className="pointer-events-none relative block aspect-(--card-hero-aspect) w-[min(100cqw,calc(100cqh*var(--card-hero-aspect)))] [anchor-name:var(--hero-anchor)]"
      style={
        {
          "--hero-anchor": anchor,
          "--card-hero-aspect":
            HEROES99_CARD_IDLE_BOUNDS.width / HEROES99_CARD_IDLE_BOUNDS.height,
        } as CSSProperties
      }
    >
      <span
        ref={layer}
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-0 block border-0 bg-transparent p-0 [position-anchor:var(--hero-anchor)] backdrop:pointer-events-none [&:popover-open]:fixed [&:popover-open]:inset-auto [&:popover-open]:top-[anchor(top)] [&:popover-open]:left-[anchor(left)] [&:popover-open]:m-0 [&:popover-open]:h-[anchor-size(height)] [&:popover-open]:w-[anchor-size(width)]",
          flourishing ? "overflow-visible" : "overflow-hidden",
        )}
      >
        {children}
      </span>
    </span>
  )
}
