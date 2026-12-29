const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

module.exports = withUniwindConfig(getDefaultConfig(__dirname), {
  cssEntryFile: "./global.css",
  extraThemes: ["grass", "grass-dark"],
  dtsFile: "./uniwind-types.d.ts",
});

// Only the dedicated development launcher can replace data sources. Keep the
// entry point, routes, components, PanelUI source glob and themes identical.
if (process.env.PAWPLATE_AI_QA === "1") {
  if (process.env.EXPO_NO_DOTENV !== "1" || process.env.EXPO_PUBLIC_SUPABASE_URL ||
      process.env.EXPO_PUBLIC_ANALYSIS_URL !== "https://ai.qa.invalid" ||
      process.env.EXPO_PUBLIC_PI_API_URL !== "https://local.qa.invalid") {
    throw new Error("Use npm run qa with isolated PawPlate data sources.");
  }
  // Metro's development virtual environment can also load dotenv via require.context.
  module.exports.resolver.blockList.push(/(?:^|[\\/])\.env(?:\..*)?$/);
  const resolve = module.exports.resolver.resolveRequest;
  module.exports.resolver.resolveRequest = (context, name, platform) => {
    const origin = context.originModulePath.replaceAll("\\", "/");
    const fixture = name.endsWith("/cloudSession") ? "session"
      : name.endsWith("/constants/api") ? "local"
      : name === "expo/fetch" && origin.endsWith("/services/aiGateway.ts") ? "gateway"
      : name === "@react-native-async-storage/async-storage" ? "storage" : null;
    if (fixture && !context.dev) throw new Error("PawPlate QA requires a development bundle.");
    if (fixture) return { type: "sourceFile", filePath: require.resolve(`./tests/qa/${fixture}.js`) };
    return (resolve ?? context.resolveRequest)(context, name, platform);
  };
}
