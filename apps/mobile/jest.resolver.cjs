const path = require("node:path")
const resolve = require(require("jest-expo/jest-preset").resolver)
const mobileRoot = path.dirname(require.resolve("./package.json"))
const nativeRoot = path.dirname(require.resolve("react-native"))

module.exports = function resolveNativeModule(request, options) {
  if (
    request === "react-native" ||
    (path.isAbsolute(request) && path.resolve(request) === nativeRoot)
  ) {
    const origin = path.relative(mobileRoot, options.basedir).split(path.sep)
    if (origin[0] !== ".." && !origin.includes("node_modules")) {
      return resolve("uniwind/components", {
        ...options,
        conditions: ["require", "react-native"],
      })
    }
  }
  return resolve(request, options)
}
