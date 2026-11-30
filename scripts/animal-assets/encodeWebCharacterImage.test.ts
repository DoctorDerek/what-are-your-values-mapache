import sharp from "sharp"
import { expect, it } from "vitest"
import encodeWebCharacterImage from "./encodeWebCharacterImage"

it("keeps each supported hero cell in playback order, including color behind transparent pixels", async () => {
  const width = 800
  const height = 680
  const pixels = Buffer.alloc(width * height * 4)
  for (let row = 0; row < 17; row++)
    for (let column = 0; column < 8; column++)
      pixels.set(
        [row, column, 202, 0, column, row, 97, 255],
        (row * 40 * width + column * 100) * 4,
      )
  const png = await sharp(pixels, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer()
  const encoded = await encodeWebCharacterImage(png, true)
  const { data, info } = await sharp(encoded)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  expect([info.width, info.height]).toEqual([2200, 40])
  const rows = [
    [0, [1, 2, 3, 4, 5, 0]],
    [5, [0, 1, 2, 3, 4, 5]],
    [6, [0, 1, 2, 3, 4, 5]],
    [7, [0, 1, 2, 3]],
  ] as const
  const cells = rows.flatMap(([row, columns]) =>
    columns.map((column) => [row, column] as const),
  )
  for (const [index, [row, column]] of cells.entries()) {
    const offset = index * 100 * 4
    expect([...data.subarray(offset, offset + 8)]).toEqual([
      row,
      column,
      202,
      0,
      column,
      row,
      97,
      255,
    ])
  }
})
