const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

module.exports = withUniwindConfig(getDefaultConfig(__dirname), {
  cssEntryFile: "./global.css",
  extraThemes: ["grass", "grass-dark"],
  dtsFile: "./uniwind-types.d.ts",
});
