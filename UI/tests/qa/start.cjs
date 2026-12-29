// One Expo project. Never inherit hosted credentials or a physical API origin.
for (const key of Object.keys(process.env)) {
  if (key.startsWith("EXPO_PUBLIC_")) delete process.env[key];
}
Object.assign(process.env, {
  EXPO_NO_DOTENV: "1",
  EXPO_PUBLIC_ANALYSIS_URL: "https://ai.qa.invalid",
  EXPO_PUBLIC_PI_API_URL: "https://local.qa.invalid",
  PAWPLATE_AI_QA: "1",
});
process.argv.splice(2, 0, "start", "--go");
require("expo/bin/cli");
