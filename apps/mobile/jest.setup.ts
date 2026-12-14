import { jest } from "@jest/globals"

// ONE-TIME EXCEPTION: Hermes 250829098 lacks toSorted. Match it before native imports so Node cannot mask startup crashes.
Reflect.deleteProperty(Array.prototype, "toSorted")

jest.mock("react-native-worklets", () =>
  jest.requireActual("react-native-worklets/src/mock"),
)

const { setUpTests } = jest.requireActual<
  typeof import("react-native-reanimated")
>("react-native-reanimated")

jest.mock(
  "react-native-safe-area-context",
  () =>
    jest.requireActual<
      typeof import("react-native-safe-area-context/jest/mock")
    >("react-native-safe-area-context/jest/mock").default,
)

jest.mock("uniwind", () => ({
  withUniwind: <ComponentType>(Component: ComponentType) => Component,
}))

setUpTests()
