const { mkdirSync, readFileSync, writeFileSync } = require("node:fs")
const path = require("node:path")
const metro = require("./metro.config")

module.exports = async function prepareNativeStyles(_, project) {
  const platform = project.haste.defaultPlatform
  const file = metro.transformer.uniwind.cssEntryFile
  const cache = path.join(project.rootDir, "node_modules/.cache/uniwind-jest")
  mkdirSync(cache, { recursive: true })
  const { transform } = require(metro.transformerPath)
  const result = await transform(
    {
      ...metro.transformer,
      uniwind: {
        ...metro.transformer.uniwind,
        dtsFile: path.join(cache, "uniwind-types.d.ts"),
      },
      unstable_disableModuleWrapping: true,
    },
    metro.projectRoot,
    file,
    readFileSync(path.resolve(metro.projectRoot, file)),
    {
      platform,
      type: "module",
      dev: false,
      minify: false,
      inlineRequires: false,
      experimentalImportSupport: false,
      customTransformOptions: {},
    },
  )
  writeFileSync(
    path.join(cache, `global.${platform}.js`),
    result.output[0].data.code,
  )
}
