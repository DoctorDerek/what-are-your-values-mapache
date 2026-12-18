import { cx } from "classix"
import { View } from "react-native"

export default function NativeResultsProgress({
  percentage,
  surface,
}: {
  percentage: number
  surface: "value" | "profile"
}) {
  return (
    <View
      className={cx(
        "mt-1 flex-row overflow-hidden border border-black bg-white",
        surface === "profile" ? "h-3" : "h-2",
      )}
    >
      <View
        className="bg-mapache-vivid-primary-raspberry"
        style={{ flex: percentage }}
      />
      <View style={{ flex: 100 - percentage }} />
    </View>
  )
}
