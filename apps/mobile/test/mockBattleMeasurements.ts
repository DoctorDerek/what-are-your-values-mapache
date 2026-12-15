import { jest } from "@jest/globals"
import type { View } from "react-native"

const { View: NativeView } = jest.requireActual<typeof import("react-native")>(
  "react-native/index.js",
)

export default function mockBattleMeasurements(
  axis: "horizontal" | "vertical",
) {
  jest
    .spyOn(NativeView.prototype, "measureInWindow")
    .mockImplementation(function (this: View, callback) {
      const offset = this.props.testID === "battle-combatant-first" ? 0 : 200
      callback(
        axis === "horizontal" ? offset : 0,
        axis === "vertical" ? offset : 0,
        112,
        112,
      )
    })
}
