import { graphemeSegments } from "unicode-segmenter/grapheme"
import type { ValuesCardCharacterTarget, ValuesCardModel } from "./ValuesCard"
import type { CardRectangle, ValuesCardPainter } from "./ValuesCardScene"

const rowHeight = 119
const contentRight = 1542

function rowMiddle(index: number) {
  return 235 + index * rowHeight
}

export function getValuesCardCharacterControlBounds(
  target: ValuesCardCharacterTarget,
): CardRectangle {
  if (target.key === "hero") return target
  return {
    x: target.x,
    y: rowMiddle(target.key) - rowHeight / 2,
    width: contentRight - target.x,
    height: rowHeight,
  }
}

function wrapCardName(
  value: string,
  width: number,
  size: number,
  painter: ValuesCardPainter,
) {
  const lines: string[] = []
  let line = ""
  for (const { segment } of graphemeSegments(value)) {
    const next = line + segment
    if (line && painter.measure(next, size, 900) > width) {
      const boundary = line.lastIndexOf(" ")
      if (boundary > 0) {
        lines.push(line.slice(0, boundary))
        line = line.slice(boundary + 1) + segment
      } else {
        lines.push(line)
        line = segment
      }
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

export function layoutValuesCardValues<Asset>(
  model: ValuesCardModel<Asset>,
  painter: ValuesCardPainter,
  includeHero: boolean,
  includeLevels: boolean,
) {
  const initialShift = includeHero ? 0 : -188
  const nameX = 731 + initialShift
  const rows = model.values.map((value, index) => {
    const middle = rowMiddle(index)
    const levelWidth = includeLevels
      ? painter.measure(value.levelLabel, 55, 400)
      : 0
    const nameWidth = contentRight - levelWidth - 24 - nameX
    let size = 78
    let lines = wrapCardName(value.name, nameWidth, size, painter)
    while ((lines.length > 2 || lines.length * size > 100) && size > 12) {
      size -= 2
      lines = wrapCardName(value.name, nameWidth, size, painter)
    }
    const bounds = value.animal?.visibleBounds
    const animalScale = bounds
      ? Math.max(
          1,
          Math.min(
            6,
            Math.floor(
              Math.min(
                (value.medal ? 110 : 170) / bounds.width,
                104 / bounds.height,
              ),
            ),
          ),
        )
      : 1
    const animal = bounds
      ? {
          x: Math.round(
            (value.medal ? 670 : 620) +
              initialShift -
              (bounds.width * animalScale) / 2,
          ),
          y: middle + 46 - bounds.height * animalScale,
          width: bounds.width * animalScale,
          height: bounds.height * animalScale,
        }
      : null
    const nameRight =
      nameX +
      Math.max(0, ...lines.map((line) => painter.measure(line, size, 900)))
    return {
      value,
      index,
      middle,
      size,
      lines,
      animal,
      left: Math.min(
        nameX,
        model.hasComparisons ? 450 + initialShift : nameX,
        animal?.x ?? nameX,
      ),
      right: Math.max(
        nameRight,
        includeLevels ? contentRight : nameRight,
        animal ? animal.x + animal.width : nameRight,
      ),
    }
  })
  const targetCenter = includeHero ? (450 + contentRight) / 2 : 800
  const adjustment =
    (includeHero && includeLevels) || rows.length === 0
      ? 0
      : targetCenter -
        (Math.min(...rows.map((row) => row.left)) +
          Math.max(...rows.map((row) => row.right))) /
          2
  return {
    rows,
    columnShift: initialShift + adjustment,
    nameX: nameX + adjustment,
    levelX: contentRight + adjustment,
    adjustment,
  }
}
