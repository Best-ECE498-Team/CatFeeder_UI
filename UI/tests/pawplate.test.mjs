import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import ts from "typescript";

import { AppState, mountProvider, mountScreen, storage } from "./providerHarness.mjs";

const appRoot = new URL("../", import.meta.url).href;
const harness = new URL("./providerHarness.mjs", import.meta.url).href;
const routes = [];
const alerts = [];
globalThis.pawPlateTestAlerts = alerts;
const testRouter = { replace: (target) => routes.push(target), push: (target) => routes.push(target), navigate: (target) => routes.push(target), canGoBack: () => false };
const nativeComponents = ["ActivityIndicator", "Pressable", "RefreshControl", "ScrollView", "Switch", "Text", "TextInput", "View"];
const mockModules = {
  react: `export * from '${harness}';`,
  "@react-native-async-storage/async-storage": `export { storage as default } from '${harness}';`,
  "expo-router": `export { useFocusEffect } from '${harness}'; export const useIsFocused = () => true; export const useLocalSearchParams = () => ({}); export const router = globalThis.pawPlateTestRouter;`,
  "expo-image": `export const Image = "Image";`,
  "react-native-safe-area-context": `export const SafeAreaView = "SafeAreaView";`,
  "panelui-native/theme": `export const PanelUITheme = { setTheme(theme) { globalThis.pawPlateTestColorScheme = theme; globalThis.pawPlateTestThemeOverride = true; } };`,
  "panelui-native/components/switch": `export const Switch = "Switch";`,
  "panelui-native/components/badge": `export const Badge = "Badge";`,
  "panelui-native/components/kpi": `export const Kpi = Object.assign(({ children }) => children, { Title: "Text" });`,
  "panelui-native/components/progress": `export const Progress = "Progress";`,
  "react-native-reanimated": `export default { View: "AnimatedView" }; export const useReducedMotion = () => globalThis.pawPlateReduceMotion ?? false;`,
  "panelui-native/components/bottom-sheet": `export const BottomSheet = Object.assign(({ open, children }) => open ? children : null, { Content: "Content", Body: "Body" });`,
  "react-native-svg": `export default "Svg"; export const Circle = "Circle"; export const Path = "Path";`,
  uniwind: `export const Uniwind = {
    get currentTheme() { return globalThis.pawPlateTestColorScheme ?? "light"; },
    get hasAdaptiveThemes() { return !globalThis.pawPlateTestThemeOverride; },
    setTheme(theme) { globalThis.pawPlateTestColorScheme = theme; globalThis.pawPlateTestThemeOverride = true; },
  }; export const useUniwind = () => ({ theme: Uniwind.currentTheme });`,
  "expo-crypto": `export { randomUUID } from 'node:crypto';`,
  "expo-secure-store": `export { storage as default } from '${harness}';`,
  "react-native-url-polyfill/auto": "",
  "panelui-native/components/time-picker": `export const TimePicker = "TimePicker";`,
  "panelui-native/components/toggle-button": `export const ToggleButtonGroup = "ToggleButtonGroup"; export const ToggleButton = "ToggleButton";`,
  "expo-constants": `export default { expoConfig: { version: "1.0.0" } };`,
  "cloud-session": `export let cloudClient = null; export function setClient(client) { cloudClient = client; }`,
  "feeder-primitives": `export const FeederCard = "View"; export const FeederButton = "Pressable"; export const FeederInput = "TextInput";`,
  "react-native": `export { AppState } from '${harness}'; export const Alert = { alert(...args) { globalThis.pawPlateTestAlerts.push(args); } }; export const Linking = { openSettings: async () => {} }; export const Platform = { OS: "ios" }; export const useColorScheme = () => globalThis.pawPlateTestColorScheme ?? "light"; export const useWindowDimensions = () => ({ width: 390, fontScale: 1 }); export const StyleSheet = { create: styles => styles }; ${nativeComponents.map((name) => `export const ${name} = '${name}';`).join("\n")}`,
};
globalThis.pawPlateTestRouter = testRouter;
const lucideImports = new Set();
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "pawplate-test:cloud-session") return { url: specifier, shortCircuit: true };
    // Exercise Lucide's real exports while keeping the native SVG renderer out of Node.
    if (specifier === "react-native-svg") return { url: "pawplate-test:react-native-svg", shortCircuit: true };
    if (context.parentURL?.startsWith(appRoot) && /\.tsx?$/.test(context.parentURL)) {
      if (specifier.endsWith("/services/cloudSession")) return { url: "pawplate-test:cloud-session", shortCircuit: true };
      if (specifier.endsWith("/feederPrimitives")) return { url: "pawplate-test:feeder-primitives", shortCircuit: true };
      if (specifier.startsWith("lucide-react-native")) lucideImports.add(specifier);
      if (Object.hasOwn(mockModules, specifier)) {
        return { url: `pawplate-test:${specifier}`, shortCircuit: true };
      }
      if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) {
        const extension = existsSync(new URL(`${specifier}.ts`, context.parentURL)) ? ".ts" : ".tsx";
        return nextResolve(`${specifier}${extension}`, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("pawplate-test:")) {
      return { format: "module", shortCircuit: true, source: mockModules[url.slice("pawplate-test:".length)] };
    }
    if (url.startsWith(appRoot) && /\.tsx?$/.test(url)) {
      const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
      }).outputText;
      return { format: "module", shortCircuit: true,
        source: url.endsWith("/feederDesign.tsx") ? `const require = (asset) => asset;
${source}` : source };
    }
    return nextLoad(url, context);
  },
});

const { PawPlateProvider } = await import("../state/PawPlateContext.tsx");
const { LocalDiagnostics: DiagnosticsScreen } = await import("../app/(tabs)/diagnostics.tsx");
const { default: LocalDevelopment } = await import("../app/local.tsx");
const { default: SettingsScreen } = await import("../app/(tabs)/settings.tsx");
const { default: NotificationsScreen } = await import("../app/(tabs)/notifications.tsx");
const { nextFeeding } = await import("../services/upcomingFeeding.ts");
const { nextCloudFeeding } = await import("../services/upcomingCloudFeeding.ts");
const { LocalDashboard: HomeScreen } = await import("../app/(tabs)/index.tsx");
const { LocalBowls: BowlsScreen } = await import("../app/(tabs)/bowls.tsx");
const { default: ScheduleScreen, SimulatorScheduleScreen } = await import("../app/(tabs)/schedule.tsx");
const { LocalHistory: HistoryScreen } = await import("../app/(tabs)/history.tsx");
const { detectFood, getPawPlateStatus } = await import("../services/pawplateApi.ts");
const { loadSavedBowlResults, saveBowlResults } = await import("../services/bowlStorageService.ts");
const { loadHistoryEvents } = await import("../services/historyStorageService.ts");
const { loadSchedules, saveSchedules } = await import("../services/scheduleStorageService.ts");
const { colors, darkColors, design, restoreFeederTheme, ScreenHeading, useFeederTheme } = await import("../components/feederDesign.tsx");
const { createCloudClient } = await import("../services/cloudAccount.ts");
const { isCloudStatusFresh, loadCloudBowls, loadCloudHistory, loadCloudStatus } = await import("../services/cloudTelemetry.ts");
const { loadCloudCommands, resolveRemoteFeed } = await import("../services/cloudCommands.ts");
const { FeederSheet, ConfirmFeed } = await import("../components/FeederSheet.tsx");
const { CloudFeed, CloudSchedules } = await import("../components/CloudCommands.tsx");
const { CloudDashboard } = await import("../components/CloudDashboard.tsx");
const { FeederOverview } = await import("../components/FeederOverview.tsx");
const { WifiOff, TriangleAlert } = await import("lucide-react-native");
const { CloudHistory } = await import("../components/CloudHistory.tsx");
const { CloudAccountCard } = await import("../components/CloudAccountCard.tsx");
const { CloudEntry } = await import("../components/CloudEntry.tsx");
const { setClient } = await import("pawplate-test:cloud-session");

const bowlKey = "pawplate:bowl-results:v1";
const historyKey = "pawplate:history:v1";
const scheduleKey = "pawplate:schedules:v1";
const existingSchedule = { id: "existing", bowlId: 1, time: "8:00 AM", enabled: true };

test("Expo refuses a server key or an untrusted Supabase URL before bundling", () => {
  const key = "sb_secret_test_only_not_a_real_key";
  const check = (url, credential) => spawnSync(process.execPath, [
    "-e", "require('./app.config.js')({config: {}})",
  ], {
    cwd: new URL(appRoot),
    encoding: "utf8",
    env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: credential },
  });
  const secret = check("https://test.supabase.co", key);
  assert.notEqual(secret.status, 0);
  assert.match(secret.stderr, /must contain a Supabase publishable key/);
  assert.ok(!secret.stderr.includes(key));
  assert.notEqual(check("https://test.supabase.co.example.org", "sb_publishable_fixture").status, 0);
  assert.equal(check("https://test.supabase.co", "sb_publishable_fixture").status, 0);
  assert.equal(check("", "").status, 0);
});

test("PawPlate sign-in distinguishes rejected credentials from unconfirmed email", async (t) => {
  let code = "invalid_credentials";
  t.mock.method(globalThis, "fetch", async () => Response.json({ code, message: "Raw auth detail" },
    { status: 400, headers: { "x-supabase-api-version": "2024-01-01" } }));
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  const account = CloudAccountCard();
  const screen = mountScreen(() => account.type(account.props), undefined, () => ({ session: null }));
  const field = (label) => findNode(screen.read(), (node) => node.props?.accessibilityLabel === label);
  const submit = async () => {
    field("Password").props.onChangeText("fixture-password");
    findNode(screen.read(), (node) => node.type === "Pressable").props.onPress();
    await setImmediate();
  };
  field("Email address").props.onChangeText("fixture@example.test");
  await submit();
  assert.match(screenText(screen.read()).join(" "), /Use an active PawPlate account/);
  code = "email_not_confirmed";
  await submit();
  const text = screenText(screen.read()).join(" ");
  assert.match(text, /Confirm your email before signing in/);
  assert.match(text, /Resend confirmation email/);
  assert.doesNotMatch(text, /Raw auth detail/);
});

test("the feeder entry displays and retries the unassigned state before allowing a selection", () => {
  let selected;
  let retries = 0;
  const workspace = { session: { user: { id: "owner" } }, feeders: [], listFailed: false,
    listFeeders: () => retries++, selectFeeder: (id) => { selected = id; } };
  const entry = mountScreen(CloudEntry, undefined, () => workspace);
  const chooser = findNode(entry.read(), (node) => node.type?.name === "FeederChooser");
  const screen = mountScreen(() => chooser.type(chooser.props), undefined, () => workspace);
  const action = (name) => findNode(screen.read(), (node) => node.type === "Pressable" && screenText(node).includes(name));
  assert.ok(screenText(screen.read()).includes("No feeder assigned"));
  assert.equal(action("Continue"), undefined);
  action("Check again").props.onPress();
  assert.equal(retries, 1);

  workspace.feeders = [{ id: "one", name: "Kitchen feeder" }, { id: "two", name: "Second feeder" }];
  const second = () => action("Second feeder");
  assert.equal(second().props.accessibilityState.checked, false);
  second().props.onPress();
  assert.equal(second().props.accessibilityState.checked, true);
  assert.ok(screenText(screen.read()).includes("Choose your feeder"));
  action("Continue").props.onPress();
  assert.equal(selected, "two");
});

test("a heading switch changes the app theme and restores the saved choice on launch", async (t) => {
  const key = "pawplate:appearance:v1";
  const resetAppearance = () => {
    delete globalThis.pawPlateTestColorScheme;
    delete globalThis.pawPlateTestThemeOverride;
  };
  t.after(async () => { resetAppearance(); await storage.removeItem(key); });

  for (const session of [undefined, null]) {
    const entry = mountScreen(CloudEntry, undefined, () => ({ session }));
    const heading = findNode(entry.read(), (node) => node.type === ScreenHeading);
    assert.equal(heading.props.title, "PawPlate");
  }

  const getSwitch = (title) => findNode(ScreenHeading({ title }), (node) => node.props?.accessibilityRole === "switch");
  const signIn = getSwitch("PawPlate");
  assert.equal(signIn.props.accessibilityLabel, "Dark mode");
  assert.equal(signIn.props.accessibilityState.checked, false);
  assert.equal(signIn.props.style({ pressed: false })[0].width, 44);
  signIn.props.onPress();
  assert.equal(globalThis.pawPlateTestColorScheme, "grass-dark");
  assert.equal(getSwitch("Settings").props.accessibilityState.checked, true);
  assert.equal(useFeederTheme().colors, darkColors);
  assert.equal(await storage.getItem(key), "dark");

  resetAppearance();
  await restoreFeederTheme();
  assert.equal(getSwitch("Notifications").props.accessibilityState.checked, true);
  getSwitch("Notifications").props.onPress();
  assert.equal(globalThis.pawPlateTestColorScheme, "grass");
  assert.equal(useFeederTheme().colors, colors);
  assert.equal(await storage.getItem(key), "light");
});

test("cloud Settings opens notifications and keeps push controls gated in an unsupported build", async (t) => {
  t.after(() => { routes.length = 0; });
  const workspace = { local: false, session: { user: { id: "owner" } }, selected: { id: "one", name: "Kitchen feeder" } };
  const settings = mountScreen(SettingsScreen, () => ({}), () => workspace);
  findNode(settings.read(), (item) => item.type === "Pressable" && screenText(item).includes("Notification preferences")).props.onPress();
  assert.deepEqual(routes, ["/notifications"]);
  const notifications = mountScreen(NotificationsScreen, undefined, () => workspace);
  const page = notifications.read();
  const screen = mountScreen(() => page.type(page.props), undefined, () => workspace);
  const toggle = findNode(screen.read(), (item) => item.type === "Switch");
  assert.equal(toggle.props.disabled, true);
  assert.ok(screenText(screen.read()).includes("Push notifications require a configured native development build."));
  const heading = findNode(screen.read(), (item) => item.props?.title === "Notifications");
  assert.equal(heading.props.leading.props.accessibilityLabel, "Back to Settings");
  heading.props.leading.props.onPress();
  assert.deepEqual(routes, ["/notifications", "/settings"]);
  workspace.selected = undefined;
  assert.equal(notifications.read(), null);
});

test("cloud Settings tests only the selected cloud feeder and opens About and local setup", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    calls.push([init.method, url.pathname, url.searchParams.get("id")]);
    return Response.json({ id: "owned" });
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => { setClient(null); routes.length = 0; alerts.length = 0; });
  const workspace = { local: false, session: { user: { id: "owner" } }, selected: { id: "owned" } };
  const screen = mountScreen(SettingsScreen, () => ({}), () => workspace);
  const press = name => findNode(screen.read(), n => n.type === "Pressable" && screenText(n).includes(name)).props.onPress();
  await press("Test connection");
  assert.ok(findNode(screen.read(), node => node.props?.children === "Cloud connection confirmed."));
  assert.deepEqual(calls, [["GET", "/rest/v1/feeders", "eq.owned"]]);
  press("About PawPlate");
  assert.equal(alerts.at(-1)[0], "About PawPlate");
  press("Local development mode");
  assert.deepEqual(routes, ["/local"]);
  assert.equal(workspace.local, false);
});

test("local setup tests the API without entering local mode or sending a feeder command", async (t) => {
  let local = false;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push([init?.method ?? "GET", new URL(url).pathname]);
    return Response.json(legacyStatus);
  });
  t.after(() => { routes.length = 0; });
  const screen = mountScreen(LocalDevelopment, undefined, () => ({ setLocal: value => { local = value; } }));
  const press = name => findNode(screen.read(), n => n.type === "Pressable" && screenText(n).includes(name)).props.onPress();
  await press("Test connection");
  assert.deepEqual(calls, [["GET", "/status"]]);
  assert.ok(screenText(screen.read()).includes("Local API reachable."));
  assert.equal(local, false);
  press("Continue locally");
  assert.equal(local, true);
  assert.deepEqual(routes, ["/"]);
});

test("PawPlate account creation offers a password-free resend while confirmation is pending", async (t) => {
  const requests = [];
  let resendBlocked = false;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    requests.push({ path: url.pathname, body: JSON.parse(init.body) });
    if (url.pathname === "/auth/v1/resend" && resendBlocked) {
      return Response.json({ error_code: "email_address_not_authorized" }, { status: 400 });
    }
    return Response.json({ id: "new-account", email: "fixture@example.test" });
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  const account = CloudAccountCard();
  const screen = mountScreen(() => account.type(account.props), undefined, () => ({ session: null }));
  const field = (label) => findNode(screen.read(), (node) => node.props?.accessibilityLabel === label);
  const button = (name) => findNode(screen.read(), (node) => node.type === "Pressable" && screenText(node).includes(name));
  button("Create an account").props.onPress();
  assert.equal(field("Password").props.autoComplete, "new-password");
  assert.equal(button("Create account").props.disabled, true);
  field("Email address").props.onChangeText(" fixture@example.test ");
  field("Password").props.onChangeText("fixture-password");
  button("Create account").props.onPress();
  await setImmediate();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, "/auth/v1/signup");
  assert.equal(requests[0].body.email, "fixture@example.test");
  assert.equal(requests[0].body.password, "fixture-password");
  assert.ok(screenText(screen.read()).some((text) => text.includes("Check your email for a confirmation link")));
  assert.equal(button("Sign in").props.disabled, true);
  assert.equal(field("Email address").props.value.trim(), "fixture@example.test");
  assert.equal(field("Password").props.value, "");
  button("Resend confirmation email").props.onPress();
  await setImmediate();
  assert.equal(requests[1].path, "/auth/v1/resend");
  assert.equal(requests[1].body.type, "signup");
  assert.equal(requests[1].body.email, "fixture@example.test");
  assert.equal(requests[1].body.password, undefined);
  assert.match(screenText(screen.read()).join(" "), /If this account is awaiting confirmation/);
  resendBlocked = true;
  button("Resend confirmation email").props.onPress();
  await setImmediate();
  assert.match(screenText(screen.read()).join(" "), /can’t send email to this address/);
});

test("remote feeding retries the same ID and checks an expired attempt without submitting", async (t) => {
  const writes = [];
  t.mock.method(globalThis, "fetch", async (_input, init) => {
    if (init.method === "POST") {
      writes.push(JSON.parse(init.body));
      if (writes.length === 1) return Response.json({ message: "lost response" }, { status: 503 });
      return new Response(null, { status: 201 });
    }
    return Response.json([{ id: "request-id", bowl_id: "bowl-id", status: "completed" }]);
  });
  const client = createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false });
  const attempt = { id: "request-id", bowl_id: "bowl-id", issuedAt: Date.now() };
  await assert.rejects(resolveRemoteFeed(client, "feeder-id", "owner-id", attempt));
  assert.equal((await resolveRemoteFeed(client, "feeder-id", "owner-id", attempt)).status, "completed");
  assert.equal((await resolveRemoteFeed(client, "feeder-id", "owner-id", { ...attempt, issuedAt: 0 })).status, "completed");
  assert.deepEqual(writes, Array(2).fill({
    id: "request-id", feeder_id: "feeder-id", bowl_id: "bowl-id", requested_by: "owner-id",
  }));
});

test("cloud freshness rejects failed, expired, invalid, and future snapshots", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const at = (offset) => ({ occurred_at: new Date(now + offset).toISOString() });
  assert.equal(isCloudStatusFresh(at(-1000), false, now), true);
  assert.equal(isCloudStatusFresh(at(-1000), true, now), false);
  assert.equal(isCloudStatusFresh(at(-21_000), false, now), false);
  assert.equal(isCloudStatusFresh(at(60_000), false, now), false);
  assert.equal(isCloudStatusFresh({ occurred_at: "bad" }, false, now), false);
});

test("PawPlate text tokens have readable contrast and shared buttons have 44-point targets", () => {
  const luminance = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const channel = parseInt(hex.slice(index * 2 + 1, index * 2 + 3), 16) / 255;
    return sum + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  }, 0);
  const css = readFileSync(new URL("../global.css", import.meta.url), "utf8");
  for (const [mode, palette] of [["light", colors], ["dark", darkColors], ["grass", colors], ["grass-dark", darkColors]]) {
    const block = css.match(new RegExp(`@variant ${mode} \\{([^}]+)\\}`))[1];
    for (const [token, value] of Object.entries({ background: palette.background, card: palette.panel,
      foreground: palette.ink, primary: palette.teal, "primary-foreground": palette.onTeal,
      "muted-foreground": palette.muted, secondary: palette.mint, accent: palette.hero,
      border: palette.border, muted: palette.disabled, warning: palette.peach, "warning-foreground": palette.amber,
    })) assert(block.includes(`--color-${token}: ${value};`), `${mode} ${token} matches PanelUI`);
    for (const [foreground, background] of [
      [palette.ink, palette.background], [palette.ink, palette.panel], [palette.ink, palette.hero],
      [palette.muted, palette.background], [palette.amber, palette.peach],
      [palette.danger, palette.panel], [palette.amber, palette.panel], [palette.teal, palette.panel],
      [palette.onTeal, palette.teal], [palette.teal, palette.mint],
    ]) {
      const levels = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      assert((levels[0] + 0.05) / (levels[1] + 0.05) >= 4.5, `${mode}: ${foreground} on ${background}`);
    }
  }
  assert(design.button.minHeight >= 44);
  const home = mountScreen(CloudDashboard);
  assert.equal(home.read().props.style.backgroundColor, colors.background);
  try {
    globalThis.pawPlateTestColorScheme = "dark";
    assert.equal(home.read().props.style.backgroundColor, darkColors.background);
  } finally {
    delete globalThis.pawPlateTestColorScheme;
  }
});

test("cloud next feeding uses the schedule time zone and suppresses an already claimed day", () => {
  const feeder = { feeding_schedules: [
    { id: "a", bowl_id: "one", local_time: "08:00:00", timezone: "America/Toronto", enabled: true },
    { id: "b", bowl_id: "two", local_time: "13:30:00", timezone: "UTC", enabled: true },
  ], simulator_feed_requests: [] };
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(nextCloudFeeding(feeder, now).at, Date.parse("2026-12-22T13:00:00Z"));
  feeder.simulator_feed_requests.push({ schedule_id: "a", schedule_day: "2026-12-22" });
  assert.equal(nextCloudFeeding(feeder, now).bowlId, "two");
});

test("selected feeder scopes cloud telemetry, history, and command reads", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    requests.push(new URL(typeof input === "string" ? input : input.url));
    return Response.json([]);
  });
  const client = createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false });
  const signal = new AbortController().signal;

  await loadCloudStatus(client, signal, "selected");
  await loadCloudBowls(client, signal, "selected");
  await loadCloudHistory(client, signal, "selected");
  await loadCloudCommands(client, signal, "selected");

  assert.deepEqual(requests.map((url) => [url.pathname.split("/").at(-1),
    url.searchParams.get("feeder_id") ?? url.searchParams.get("id")]), [
    ["feeder_events", "eq.selected"], ["bowls", "eq.selected"], ["feeder_events", "eq.selected"], ["feeders", "eq.selected"],
  ]);
  assert.equal(requests[3].searchParams.get("is_development"), "eq.true");
});

test("cloud telemetry reads saved status, the latest result per bowl, and scan history", async (t) => {
  const reads = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    reads.push(url);
    if (url.pathname.endsWith("/bowls")) {
      return Response.json([{ position: 2, food_detections: [{ food_class: "stew_wet_food_bowl" }] }]);
    }
    if (url.searchParams.get("event_type") === "eq.simulator_status") {
      return Response.json([{ details: JSON.stringify({ hardware: { board_link: "online", sample_age_ms: 0, temperatures: {} } }) }]);
    }
    return Response.json([{ details: JSON.stringify({ source_detection_id: "scan-id" }) }, { details: "invalid" }]);
  });
  const client = createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false });
  const signal = new AbortController().signal;
  assert.equal((await loadCloudStatus(client, signal))[0].details.hardware.board_link, "online");
  assert.equal((await loadCloudBowls(client, signal))[0].food_detections[0].food_class, "stew_wet_food_bowl");
  const rows = await loadCloudHistory(client, signal);
  assert.equal(rows[0].details.source_detection_id, "scan-id");
  assert.equal(rows[1].details, null);
  assert.equal(reads[1].searchParams.get("food_detections.limit"), "1");
  assert.equal(reads[2].searchParams.get("event_type"), "in.(simulator_detection,schedule_change,simulator_fault)");
});

test("Home loads Lucide icons from the package entry point", () => {
  assert.deepEqual([...lucideImports], ["lucide-react-native"]);
});

test("Home status labels, meter and motion follow each reading's freshness", (t) => {
  const power = { power_source: "wall", battery_percent: 86, charge_state: "charging" };
  const hardware = { board_link: "online", thermal: { cooling_state: "cooling" }, power };
  const render = (props = {}) => FeederOverview({ hardware, operation: "Scanning", stale: false,
    temperaturesAreStale: false, powerIsFresh: true, bowls: [], ...props });
  const meter = (tree) => findNode(tree, n => n.type === "Progress");
  const animated = (tree) => findNode(tree, n => n.type === "AnimatedView" && n.props.style);
  const status = (tree, label) => findNode(tree, n => n.props.accessible && n.props.accessibilityLabel === label);
  const live = render();
  assert.equal(meter(live)?.props.value, 86);
  assert.ok(animated(status(live, "Battery, 86%, Charging")));
  assert.ok(animated(status(live, "Operation, Scanning")));
  assert.ok(animated(status(live, "Cooling, Active")));
  assert.ok(status(live, "Connectivity, Board online"));
  const expired = render({ powerIsFresh: false, temperaturesAreStale: true });
  assert.ok(status(expired, "Battery, 86% (stale)"));
  assert.ok(status(expired, "Cooling, Stale"));
  assert.ok(!meter(expired));
  assert.ok(!animated(render({ stale: true })));
  assert.ok(!meter(render({ hardware: undefined })));
  const backup = render({ operation: "Idle", faults: { active: ["battery_low"], observed: true },
    hardware: { ...hardware, board_link: "unreachable", thermal: undefined,
      power: { power_source: "battery", battery_percent: 20, charge_state: "discharging" } } });
  assert.equal(meter(backup).props.indicatorClassName, "bg-warning-foreground");
  assert.ok(!animated(backup));
  assert.ok(findNode(status(backup, "Connectivity, Board offline"), n => n.type === WifiOff && n.props.color === colors.danger));
  assert.ok(findNode(status(backup, "Active faults, 1"), n => n.type === TriangleAlert && n.props.color === colors.danger));
  const depleted = render({ hardware: { power: { power_source: "offline", battery_percent: 0, charge_state: "depleted" } } });
  assert.equal(meter(depleted).props.value, 0);
  assert.ok(status(depleted, "Battery, 0%, Depleted"));
  globalThis.pawPlateReduceMotion = true;
  t.after(() => { delete globalThis.pawPlateReduceMotion; });
  assert.ok(!animated(render()));
  assert.equal(meter(render()).props.value, 86);
});

test("cloud Home shows feeder status and bowl summaries and clears last reported data on feeder switch", async (t) => {
  let unreachable = false;
  let reportedAt = new Date();
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (unreachable) return Response.json({ message: "Unavailable" }, { status: 400 });
    if (!url.pathname.endsWith("/feeder_events") || url.searchParams.get("feeder_id") !== "eq.one") {
      return Response.json([]);
    }
    return Response.json([{ occurred_at: reportedAt.toISOString(), details: JSON.stringify({
      detection_in_progress: true,
      hardware: { ...freshHardware, power: { source: "simulator", state: "fresh", sample_age_ms: 50,
        power_source: "wall", battery_percent: 86, charge_state: "charging" }, thermal: { source: "simulator", heater_state: "idle", cooling_state: "cooling",
        temperatures: { serving_food_ir: { state: "fresh", celsius: 38 } } } },
    }) }]);
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  const workspace = { local: false, session: { user: { id: "owner" } }, selected: { id: "one" } };
  const screen = mountScreen(CloudDashboard, undefined, () => workspace);
  t.after(() => screen.blur());
  const visible = () => screenText(screen.read()).join(" ");
  const reload = async () => {
    screen.blur();
    screen.read();
    screen.focus();
    await setImmediate();
  };
  await reload();
  assert.match(visible(), /Operation Scanning Connectivity Board online Battery 86% Power source Wall adapter Cooling Cooling Active faults Unavailable/);
  assert.match(visible(), /Bowl 1.*Bowl 2.*Bowl 3/);
  assert.doesNotMatch(visible(), /38 °C|Cooling 2|Feeder readings/);
  reportedAt = new Date(Date.now() - 7_000);
  await reload();
  assert.match(visible(), /Board online.*86% \(stale\).*Cooling Stale/);
  reportedAt = new Date(Date.now() - 60_000);
  await reload();
  assert.match(visible(), /Feeder status is out of date.*Retry.*Feeding status is unconfirmed.*Operation Unconfirmed/);
  unreachable = true;
  await reload();
  assert.match(visible(), /Cloud connection unavailable.*86% \(stale\)/);
  unreachable = false;
  reportedAt = new Date();
  await reload();
  assert.match(visible(), /Board online.*Cooling Cooling/);
  workspace.selected = { id: "two" };
  assert.doesNotMatch(visible(), /86%|Board online|Scanning/);
});

test("cloud History filters and deduplicates activity for the selected feeder", async (t) => {
  const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.searchParams.get("feeder_id") !== "eq.one") return Response.json([]);
    if (url.pathname.endsWith("/simulator_feed_requests")) {
      return Response.json([{ id: "feed", schedule_id: null, status: "completed", finished_at: ago(0) }]);
    }
    const scan = { event_type: "simulator_detection", status: "info", occurred_at: ago(2),
      details: JSON.stringify({ source_detection_id: "same-scan", food_class: "stew_wet_food_bowl" }) };
    return Response.json([
      { ...scan, id: "scan-1" }, { ...scan, id: "scan-2" },
      { id: "schedule", event_type: "schedule_change", occurred_at: ago(12), details: '{"action":"updated"}' },
      { id: "old", event_type: "simulator_fault", status: "warning", occurred_at: ago(31), details: '{"fault":"overheat"}' },
    ]);
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  const workspace = { local: false, session: { user: { id: "owner" } }, selected: { id: "one" } };
  const screen = mountScreen(CloudHistory, undefined, () => workspace);
  t.after(() => screen.blur());
  screen.focus();
  await setImmediate();

  const visible = () => screenText(screen.read());
  const press = (label) => findNode(screen.read(), (node) => node.props?.accessibilityLabel === label).props.onPress();
  assert.equal(visible().filter((text) => text === "Bowl scanned").length, 1);
  assert.ok(visible().includes("Manual feeding · completed"));
  assert.ok(visible().includes("Schedule updated"));
  assert.ok(!visible().includes("overheat"));
  press("Past 30 days");
  press("Past 24 hours");
  assert.ok(!visible().includes("Bowl scanned"));
  press("Past 24 hours");
  press("Past 7 days");
  press("Scans");
  assert.ok(visible().includes("Bowl scanned"));
  assert.ok(!visible().includes("Manual feeding · completed"));
  press("Past 7 days");
  press("Past 30 days");
  press("Past 30 days");
  press("Schedules");
  assert.ok(visible().includes("Schedule updated"));
  assert.ok(!visible().includes("Bowl scanned"));
  press("All");
  workspace.selected = { id: "two" };
  assert.ok(!visible().includes("Bowl scanned"));
});

function detection(fields = {}) {
  return {
    success: true,
    bowl_id: 2,
    detection_id: "pi-result",
    captured_at: new Date().toISOString(),
    analysis: { food_class: "empty_bowl", confidence: "high" },
    ...fields,
  };
}

function mockPi(t, { latest, scan = detection(), status, feed, schedules, simulatorDetections, recovery } = {}) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    if (feed && path.startsWith("/simulator/manual-feed")) return feed(path, init);
    if (recovery && path === "/simulator/recover") return recovery(init);
    if (schedules && path.startsWith("/simulator/schedules")) return schedules(path, init);
    if (simulatorDetections && ["/simulator/detect-all", "/simulator/detections"].includes(path)) {
      return simulatorDetections(path, init);
    }
    switch (path) {
      case "/status":
        return Response.json(await status());
      case "/latest-detection":
        return latest ? Response.json(await latest) : Response.json({}, { status: 404 });
      case "/detect-food":
        assert.equal(init.method, "POST");
        assert.deepEqual(JSON.parse(init.body), { bowl_id: 2 });
        return Response.json(scan);
      default:
        throw new Error(`Unexpected Pi request: ${url}`);
    }
  });
}

async function startApp() {
  const app = mountProvider(PawPlateProvider);
  await setImmediate();
  return app;
}

function rejectWrites(t, key) {
  const setItem = storage.setItem;
  t.mock.method(storage, "setItem", async (storageKey, value) => {
    if (storageKey === key) throw new Error("Storage unavailable");
    return setItem(storageKey, value);
  });
}

test.beforeEach((t) => {
  storage.reset();
  alerts.length = 0;
  t.mock.method(console, "warn", () => {});
});

test("manual feeding is gated by simulator capability and records one confirmed outcome", async (t) => {
  let status = legacyStatus;
  let starts = 0;
  mockPi(t, {
    status: () => status,
    feed: async (path, init) => {
      starts++;
      assert.equal(path, "/simulator/manual-feed");
      assert.equal(init.method, "POST");
      const command = JSON.parse(init.body);
      assert.equal(command.bowl_id, 3);
      return Response.json({ ...command, status: "completed", detail: "Simulated feed completed.", finished_at: new Date().toISOString() });
    },
  });
  const app = await startApp();
  await app.read().refreshStatus();
  const screen = mountScreen(BowlsScreen, () => app.read());
  assert.doesNotMatch(JSON.stringify(screen.read()), /Simulate feeding from Bowl 3/);
  await app.read().runManualFeed(3);
  status = { ...legacyStatus, manual_feeding: "simulator" };
  await app.read().refreshStatus();
  assert.match(JSON.stringify(screen.read()), /Simulate feeding from Bowl 3/);
  const button = findNode(screen.read(), (node) => node.props?.accessibilityLabel === "Simulate feeding from Bowl 3");
  button.props.onPress();
  const confirmation = () => findNode(screen.read(), (node) => node.type?.name === "ConfirmFeed");
  assert.equal(confirmation().props.position, 3);
  confirmation().props.onCancel();
  assert.equal(confirmation(), undefined);
  assert.equal(starts, 0);
  button.props.onPress();
  confirmation().props.onConfirm();
  await app.read().runManualFeed(3);
  await setImmediate();
  assert.equal(starts, 1);
  assert.equal(app.read().manualFeed.pending, false);
  assert.equal(app.read().manualFeed.phase, "completed");
  const [event, extra] = await loadHistoryEvents();
  assert.equal(extra, undefined);
  assert.deepEqual([event.eventType, event.bowlId, event.status], ["simulated_feeding", 3, "success"]);
});

test("an ambiguous feed is checked by GET and a mismatched reply cannot create history", async (t) => {
  let command;
  let lookups = 0;
  let starts = 0;
  mockPi(t, {
    status: () => ({ ...legacyStatus, manual_feeding: "simulator" }),
    feed: async (path, init) => {
      if (init?.method === "POST") {
        starts++;
        command = JSON.parse(init.body);
        return Response.json({ ...command, bowl_id: 3, status: "completed", detail: "Wrong bowl", finished_at: new Date().toISOString() });
      }
      assert.equal(path, `/simulator/manual-feed/${command.request_id}`);
      lookups++;
      return Response.json({ ...command, status: "failed", detail: "Heating failed.", finished_at: new Date().toISOString() });
    },
  });
  const app = await startApp();
  await app.read().refreshStatus();
  await app.read().runManualFeed(2);
  assert.equal(app.read().manualFeed.pending, true);
  assert.equal(app.read().manualFeed.phase, "unconfirmed");
  assert.deepEqual(await loadHistoryEvents(), []);
  const bowls = mountScreen(BowlsScreen, app.read);
  const check = findNode(bowls.read(), (node) => node.type === "Pressable" && screenText(node).includes("Check feed result"));
  assert(check);
  assert(screenText(bowls.read()).includes("Feeding unconfirmed"));
  await app.read().runManualFeed(1);
  check.props.onPress();
  await setImmediate();
  assert.equal(starts, 1);
  assert.equal(lookups, 1);
  assert.equal(app.read().manualFeed.pending, false);
  const [event] = await loadHistoryEvents();
  assert.deepEqual([event.bowlId, event.status], [2, "warning"]);
  assert.equal(event.feedOutcome, "failed");
  const history = mountScreen(HistoryScreen, app.read);
  const labels = screenText(history.read());
  assert(labels.includes("Feeding failed"));
  assert(labels.includes("Heating failed."));
});

function findNode(node, predicate) {
  if (!node || typeof node !== "object") return undefined;
  if (!Array.isArray(node) && predicate(node)) return node;
  for (const child of Array.isArray(node) ? node : [node.props?.children]) {
    const match = findNode(child, predicate);
    if (match) return match;
  }
}

test("simulator bowl actions share a wrapping row and connection labels identify the simulator", async (t) => {
  let status = { ...legacyStatus, manual_feeding: "simulator", food_detection: "simulator" };
  mockPi(t, { status: () => status });
  const app = await startApp();
  await app.read().refreshStatus();
  const bowls = mountScreen(BowlsScreen, app.read);
  const card = findNode(bowls.read(), (node) => node.props?.bowlId === 1 && typeof node.type === "function");
  const actions = findNode(card.type(card.props), (node) => node.props?.style?.flexWrap === "wrap");
  assert.ok(actions, "Scan and Feed need a shared wrapping action row");
  assert.deepEqual(screenText(actions), ["Scan", "Feed"]);
  assert.equal(screenText(bowls.read()).filter((label) => label === "Bowls").length, 1);
  const settings = mountScreen(SettingsScreen, app.read);
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  assert(screenText(settings.read()).includes("Simulator API"));
  assert(screenText(diagnostics.read()).includes("Simulated controller link"));
  assert(!screenText(diagnostics.read()).includes("Raspberry Pi"));
  status = legacyStatus;
  await app.read().refreshStatus();
  assert(screenText(settings.read()).includes("Feeder API"));
  assert(screenText(diagnostics.read()).includes("STM32 board link"));
  assert(screenText(diagnostics.read()).includes("Raspberry Pi"));
});

test("an empty saved bowl disables Feed while keeping Scan available after a refill", async (t) => {
  mockPi(t, { status: () => ({ ...legacyStatus, manual_feeding: "simulator", food_detection: "simulator" }) });
  const app = await startApp();
  await app.read().refreshStatus();
  const context = () => ({
    ...app.read(), bowlResults: { 1: {
      capturedAt: "2026-12-20T15:00:00Z",
      analysis: { foodClass: "empty_bowl", confidence: "high", uncertain: false },
    }, 2: null, 3: null },
  });
  const screen = mountScreen(BowlsScreen, context);
  const card = findNode(screen.read(), (node) => node.props?.bowlId === 1 && typeof node.type === "function");
  const rendered = card.type(card.props);
  const feed = findNode(rendered, (node) => node.props?.accessibilityLabel?.startsWith("Simulate feeding from Bowl 1"));
  const scan = findNode(rendered, (node) => node.props?.accessibilityLabel === "Scan Bowl 1");
  assert.equal(feed.props.disabled, true);
  assert.match(feed.props.accessibilityLabel, /Rescan after refilling/);
  assert.equal(scan.props.disabled, false);
});

function timeEditor(screen) {
  const read = () => {
    const field = findNode(screen.read(), node => node.type?.name === "ScheduleTimeField");
    assert.ok(field, "shared schedule time field");
    return field.type(field.props);
  };
  return {
    mode: (mode) => findNode(read(), node => node.type === "ToggleButtonGroup").props.onValueChange([mode]),
    input: () => findNode(read(), node => node.type === "TextInput")?.props,
    wheel: () => findNode(read(), node => node.type === "TimePicker")?.props,
    touch: () => findNode(read(), node => node.props.onTouchStart)?.props,
  };
}

test("remote schedule save explains an invalid time or missing time zone", () => {
  const feeder = { id: "test", name: "Test feeder", bowls: [{ id: "bowl", position: 1 }],
    simulator_feed_requests: [], feeding_schedules: [] };
  const screen = mountScreen(() => CloudSchedules({ feeder, userId: "owner", stale: false }));
  const action = (title) => findNode(screen.read(), (node) => node.props?.title === title);
  const field = (label) => findNode(screen.read(), (node) => node.props?.accessibilityLabel === label);
  action("Add schedule").props.onPress();
  const save = () => {
    const button = action("Save schedule");
    assert.equal(button.props.disabled, false);
    button.props.onPress();
  };
  save();
  assert(screenText(screen.read()).some((label) => label.includes("Enter a 24-hour time")));
  const time = timeEditor(screen);
  time.input().onChangeText("25:70");
  time.mode("wheel");
  assert.equal(time.input().value, "25:70");
  assert.equal(time.wheel(), undefined);
  time.input().onChangeText("9:30");
  time.mode("wheel");
  assert.deepEqual(time.wheel().value, { hour: 9, minute: 30 });
  field("Remote feeding time zone").props.onChangeText(" ");
  save();
  assert(screenText(screen.read()).some((label) => label.includes("Enter a time zone")));
});

test("a busy sheet cannot dismiss and a blocked confirmation cannot submit", () => {
  let closed = 0;
  let sends = 0;
  const props = { open: true, title: "Confirm feeding", onClose: () => closed++ };
  const sheet = FeederSheet({ ...props, busy: true });
  assert.equal(sheet.props.children.props.dismissible, false);
  assert.equal(sheet.props.children.props.showClose, false);
  sheet.props.onOpenChange(false);
  assert.equal(closed, 0);
  FeederSheet(props).props.onOpenChange(false);
  assert.equal(closed, 1);
  const confirm = ConfirmFeed({ position: 2, disabled: true, onConfirm: () => sends++, onCancel: props.onClose });
  const submit = findNode(confirm, (node) => node.type === "Pressable" && screenText(node).includes("Confirm feed"));
  assert.equal(submit.props.disabled, true);
  submit.props.onPress();
  assert.equal(sends, 0);
});

test("remote bowl confirmation queues one request and shows its pending outcome", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_input, init) => {
    if (init.method === "POST") {
      requests.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    }
    return Response.json([{ id: requests[0].id, bowl_id: "bowl", status: "pending" }]);
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  const feeder = { id: "remote-feed-test", name: "Test feeder", bowls: [{ id: "bowl", position: 1 }], simulator_feed_requests: [] };
  const props = { feeder, userId: "owner", stale: false, reportedAt: new Date().toISOString(), bowls: [] };
  const screen = mountScreen(() => CloudFeed(props));
  await setImmediate();

  const feed = () => findNode(screen.read(), (node) => node.props?.accessibilityLabel === "Feed bowl 1");
  assert.equal(feed().props.disabled, false);
  feed().props.onPress();
  const confirmation = () => findNode(screen.read(), (node) => node.type?.name === "ConfirmFeed");
  assert.equal(confirmation().props.position, 1);
  confirmation().props.onCancel();
  assert.equal(confirmation(), undefined);
  assert.equal(requests.length, 0);
  feed().props.onPress();
  const oldConfirm = confirmation().props.onConfirm;
  props.stale = true;
  assert.equal(confirmation().props.disabled, true);
  oldConfirm();
  assert.equal(requests.length, 0);
  props.stale = false;
  props.reportedAt = new Date(Date.now() - 60_000).toISOString();
  confirmation().props.onConfirm();
  assert.equal(requests.length, 0);
  props.reportedAt = new Date().toISOString();
  const confirm = confirmation().props.onConfirm;
  confirm();
  confirm();
  await setImmediate();
  assert.equal(requests.length, 1);
  assert.deepEqual({ ...requests[0], id: undefined }, {
    id: undefined, feeder_id: feeder.id, bowl_id: "bowl", requested_by: "owner",
  });
  assert.match(screenText(screen.read()).join(" "), /Waiting for simulator.*Bowl 1 · Manual feed/);
  const sheet = () => findNode(screen.read(), (node) => node.type?.name === "FeederSheet");
  sheet().props.onClose();
  assert.equal(sheet().props.open, false);
  assert.equal(feed().props.disabled, true);
  findNode(screen.read(), (node) => node.props?.title === "Feeding request").props.onPress();
  assert.equal(sheet().props.open, true);
  assert.equal(requests.length, 1);
  const key = "pawplate:remote-feed:owner:remote-feed-test";
  assert.equal(JSON.parse(await storage.getItem(key)).id, requests[0].id);
  const restored = mountScreen(() => CloudFeed({ ...props, stale: true }));
  await setImmediate();
  assert.equal(findNode(restored.read(), (node) => node.type?.name === "FeederSheet").props.open, true);
  findNode(restored.read(), (node) => node.props?.title === "Check feed result").props.onPress();
  await setImmediate();
  assert.equal(requests.length, 1);
  assert.equal(JSON.parse(await storage.getItem(key)).id, requests[0].id);
  await storage.removeItem(key);
});

test("cloud schedule picker preserves wall time and scopes updates and deletion to its feeder", async (t) => {
  const writes = [];
  const feeder = { id: "test-feeder", name: "Test feeder", bowls: [{ id: "bowl", position: 1 }],
    simulator_feed_requests: [], feeding_schedules: [] };
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    writes.push({ method: init.method, body, filters: Object.fromEntries(url.searchParams) });
    feeder.feeding_schedules = body ? [{ ...feeder.feeding_schedules[0], ...body, id: "test-schedule" }] : [];
    return Response.json({ id: "test-schedule" });
  });
  setClient(createCloudClient("https://test.supabase.co", "sb_publishable_test", { persistSession: false }));
  t.after(() => setClient(null));
  let refreshes = 0;
  const screen = mountScreen(() => CloudSchedules({ feeder, userId: "owner", stale: false, onChange: () => refreshes++ }));
  const press = (title) => findNode(screen.read(), (node) => node.props?.title === title && node.props.onPress).props.onPress();
  press("Add schedule");
  const time = timeEditor(screen);
  assert.equal(time.input().value, "");
  time.mode("wheel");
  assert.equal(time.wheel().presentation, "inline");
  assert.equal(time.wheel().layout, "wheel");
  assert.equal(time.wheel().hourCycle, 24);
  assert.equal(time.wheel().minuteStep, 1);
  assert.deepEqual(time.wheel().value, { hour: 8, minute: 0 });
  const sheet = () => findNode(screen.read(), n => n.type?.name === "FeederSheet").props;
  time.touch().onTouchStart();
  assert.equal(sheet().wheelTouch, true);
  assert.equal(FeederSheet(sheet()).props.children.props.dismissible, false);
  time.touch().onTouchCancel();
  assert.equal(sheet().wheelTouch, false);
  time.touch().onTouchStart();
  time.touch().onTouchEnd();
  assert.equal(FeederSheet(sheet()).props.children.props.dismissible, true);
  time.wheel().onValueChange({ hour: 0, minute: 0 });
  time.mode("keyboard");
  assert.equal(time.input().value, "00:00");
  time.input().onChangeText("23:59");
  time.mode("wheel");
  assert.deepEqual(time.wheel().value, { hour: 23, minute: 59 });
  time.wheel().onValueChange({ hour: 16, minute: 45 });
  time.mode("keyboard");
  assert.equal(time.input().value, "16:45");
  assert.equal(writes.length, 0);
  findNode(screen.read(), (node) => node.props?.accessibilityLabel === "Remote feeding time zone")
    .props.onChangeText("America/Toronto");
  const scheduleEnabled = () => findNode(screen.read(), (node) => node.props?.accessibilityLabel === "Daily schedule enabled");
  assert.equal(scheduleEnabled().props.value, false);
  scheduleEnabled().props.onValueChange(true);
  press("Save schedule");
  await setImmediate();
  assert.ok(screenText(screen.read()).includes("Remote schedule saved."));
  assert.deepEqual(writes[0].body, { feeder_id: feeder.id, bowl_id: "bowl", local_time: "16:45",
    timezone: "America/Toronto", enabled: true, remote_owner: "owner", execute_remotely: true });

  findNode(screen.read(), node => node.props?.accessibilityLabel?.startsWith("Edit schedule,")).props.onPress();
  assert.deepEqual(time.wheel().value, { hour: 16, minute: 45 });
  assert.equal(scheduleEnabled().props.value, true);
  scheduleEnabled().props.onValueChange(false);
  press("Save schedule");
  await setImmediate();
  assert.equal(writes[1].body.enabled, false);
  const toggle = findNode(screen.read(), node => node.props?.accessibilityLabel?.startsWith("Enable Bowl"));
  assert.equal(toggle.props.value, false);
  toggle.props.onValueChange(true);
  toggle.props.onValueChange(true);
  await setImmediate();
  assert.deepEqual(writes[2].body, { enabled: true });
  findNode(screen.read(), node => node.props?.accessibilityLabel?.startsWith("Edit schedule,")).props.onPress();
  press("Delete schedule");
  await setImmediate();
  assert.ok(screenText(screen.read()).includes("Remote schedule deleted."));
  assert.deepEqual(writes.map(({ method }) => method), ["POST", "PATCH", "PATCH", "DELETE"]);
  for (const { filters } of writes.slice(1)) {
    assert.equal(filters.id, "eq.test-schedule");
    assert.equal(filters.feeder_id, "eq.test-feeder");
    assert.equal(filters.execute_remotely, "eq.true");
  }
  assert.equal(refreshes, 4);
});

test("the simulator schedule screen creates, edits, disables, and deletes wireless schedules", async (t) => {
  let status = legacyStatus;
  let items = [];
  const calls = [];
  mockPi(t, { status: () => status, schedules: async (path, init) => {
    calls.push({ method: init.method ?? "GET", path, body: init.body ? JSON.parse(init.body) : undefined });
    if (init.method === "POST" || init.method === "PUT") {
      items = [{ id: 1, ...JSON.parse(init.body) }];
      return Response.json(items[0], { status: init.method === "POST" ? 201 : 200 });
    }
    if (init.method === "DELETE") {
      items = [];
      return new Response(null, { status: 204 });
    }
    return Response.json({ timezone: "America/Toronto", schedules: items, runs: [] });
  } });
  const app = await startApp();
  await app.read().refreshStatus();
  const route = mountScreen(ScheduleScreen, () => app.read());
  assert.match(JSON.stringify(route.read()), /Add Demo Feeding Time/);
  assert.deepEqual(calls, []);
  status = { ...legacyStatus, scheduled_feeding: "simulator" };
  await app.read().refreshStatus();
  assert.equal(route.read().type, SimulatorScheduleScreen);

  const screen = mountScreen(SimulatorScheduleScreen, app.read);
  screen.focus();
  await setImmediate();
  assert.match(JSON.stringify(screen.read()), /America\/Toronto/);
  assert.equal(screenText(screen.read()).filter((label) => label === "Schedule").length, 1);
  const press = async (label) => {
    const button = findNode(screen.read(), (node) => node.type === "Pressable" && node.props.children?.props?.children === label);
    assert.ok(button, label);
    button.props.onPress();
    await setImmediate();
  };
  const time = timeEditor(screen);
  await press("Add schedule");
  assert.equal(time.input().placeholderTextColor, colors.muted);
  await press("Save schedule");
  assert.match(JSON.stringify(screen.read()), /24-hour HH:MM/);
  time.mode("wheel");
  time.wheel().onValueChange({ hour: 8, minute: 15 });
  time.mode("keyboard");
  assert.equal(time.input().value, "08:15");
  await press("Save schedule");
  assert.match(JSON.stringify(screen.read()), /Schedule created/);
  const edit = () => findNode(screen.read(), (node) => node.props?.accessibilityLabel?.startsWith("Edit Bowl"));
  edit().props.onPress();
  assert.deepEqual(time.wheel().value, { hour: 8, minute: 15 });
  time.mode("keyboard");
  time.input().onChangeText("09:40");
  time.mode("wheel");
  assert.deepEqual(time.wheel().value, { hour: 9, minute: 40 });
  await press("Save schedule");
  findNode(screen.read(), (node) => node.type === "Switch").props.onValueChange(false);
  await setImmediate();
  edit().props.onPress();
  await press("Delete schedule");
  assert.match(JSON.stringify(screen.read()), /No simulated schedules yet/);
  assert.deepEqual(calls.slice(1), [
    { method: "POST", path: "/simulator/schedules", body: { bowl_id: 1, time: "08:15", enabled: true } },
    { method: "PUT", path: "/simulator/schedules/1", body: { bowl_id: 1, time: "09:40", enabled: true } },
    { method: "PUT", path: "/simulator/schedules/1", body: { bowl_id: 1, time: "09:40", enabled: false } },
    { method: "DELETE", path: "/simulator/schedules/1", body: undefined },
  ]);
  assert.equal(await storage.getItem(scheduleKey), null);
});

test("next feeding follows simulator time, skips disabled or already-served schedules, and rolls into tomorrow", () => {
  const schedules = [
    { id: 1, bowl_id: 1, time: "12:00", enabled: false },
    { id: 2, bowl_id: 3, time: "13:00", enabled: true },
    { id: 3, bowl_id: 2, time: "14:30", enabled: true },
  ];
  const now = Date.parse("2026-12-20T17:30:00Z");
  const snapshot = { timezone: "America/Toronto", schedules, runs: [] };
  assert.deepEqual(nextFeeding(snapshot, now), { bowlId: 3, time: "1:00 PM", day: "Today" });
  snapshot.runs = [{ schedule_id: 2, day: "2026-12-20" }];
  assert.deepEqual(nextFeeding(snapshot, now), { bowlId: 2, time: "2:30 PM", day: "Today" });
  assert.deepEqual(nextFeeding(snapshot, now + 3 * 3600_000), { bowlId: 3, time: "1:00 PM", day: "Tomorrow" });
  assert.equal(nextFeeding({ ...snapshot, schedules: [schedules[0]] }, now), null);
  assert.equal(nextFeeding({ ...snapshot, timezone: "bad-zone" }, now), null);
});

test("Home uses API schedules, links to Bowls and Diagnostics, and leaves recovery on Diagnostics", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-20T17:00:00Z"));
  let status = { ...legacyStatus, scheduled_feeding: "simulator", hardware: freshHardware };
  mockPi(t, { status: () => {
    if (status instanceof Error) throw status;
    return status;
  }, schedules: async () => Response.json({
    timezone: "America/Toronto", runs: [], schedules: [{ id: 7, bowl_id: 3, time: "16:17", enabled: true }],
  }) });
  const app = await startApp();
  await app.read().refreshStatus();
  const home = mountScreen(HomeScreen, app.read);
  home.focus();
  t.after(() => { home.blur(); routes.length = 0; });
  await setImmediate();
  const text = screenText(home.read());
  assert(text.includes("4:17 PM"));
  assert(text.includes("Today · Bowl 3"));
  assert(!text.includes("Hardware · NTC"));
  const overview = findNode(home.read(), (node) => node.type?.name === "FeederOverview");
  const panel = overview.type(overview.props);
  findNode(panel, (node) => node.props?.accessibilityLabel?.startsWith("View all bowls")).props.onPress();
  findNode(home.read(), (node) => node.props?.accessibilityLabel === "View feeding schedule").props.onPress();
  findNode(panel, (node) => node.type === "Pressable" &&
    screenText(node).includes("Hardware diagnostics")).props.onPress();
  findNode(mountScreen(SettingsScreen, app.read).read(), (node) => node.type === "Pressable" &&
    screenText(node).includes("Hardware diagnostics")).props.onPress();
  assert.deepEqual(routes, ["/bowls", "/schedule", "/diagnostics", { pathname: "/diagnostics", params: { from: "settings" } }]);
  status = new Error("offline");
  await app.read().refreshStatus();
  assert(!screenText(home.read()).includes("4:17 PM"));
});

test("history displays server-side scheduled outcomes without duplicating device history", async (t) => {
  mockPi(t, { status: () => ({ ...legacyStatus, scheduled_feeding: "simulator" }), schedules: async () => Response.json({
    timezone: "UTC", schedules: [], runs: [{ schedule_id: 5, day: "2026-12-19", bowl_id: 2, status: "unconfirmed",
      detail: "Simulator did not confirm.", timestamp: new Date().toISOString() }],
  }) });
  const app = await startApp();
  await app.read().refreshStatus();
  const history = mountScreen(HistoryScreen, () => app.read());
  history.focus();
  await setImmediate();
  const node = findNode(history.read(), (entry) => entry.props?.event?.eventType === "scheduled_feeding");
  assert.equal(screenText(history.read()).filter((label) => label === "History").length, 1);
  assert.equal(node.props.event.status, "warning");
  assert.equal(node.props.event.feedOutcome, "unconfirmed");
  assert(screenText(node).includes("Feeding unconfirmed"));
  assert.equal(node.props.event.bowlId, 2);
  assert.deepEqual(await loadHistoryEvents(), []);
});

function simulatorDetection(bowl, id, fields = {}) {
  return detection({ bowl_id: bowl, detection_id: id, detection_source: "simulator", ...fields });
}

test("the Bowls screen restores simulator bowls and commits only successful batch scans", async (t) => {
  const bowl2 = simulatorDetection(2, "older-bowl-2", { captured_at: "2026-12-18T10:00:00Z" });
  const partial = {
    detections: [simulatorDetection(1, "new-bowl-1"), simulatorDetection(3, "new-bowl-3", {
      analysis: { food_class: "unclear", confidence: "low", uncertain: true },
    })],
    errors: { 2: "No valid bowl position confirmation from the simulator" },
  };
  let snapshots = [bowl2];
  mockPi(t, { status: () => ({ ...legacyStatus, manual_feeding: "simulator", food_detection: "simulator" }),
    simulatorDetections: async (path, init) => {
      if (path === "/simulator/detections") return Response.json(snapshots);
      assert.equal(init.method, "POST");
      snapshots = [bowl2, ...partial.detections];
      return Response.json(partial);
    },
  });
  const app = await startApp();
  await app.read().refreshStatus();
  const screen = mountScreen(BowlsScreen, () => app.read());
  screen.focus();
  await setImmediate();
  assert.equal(app.read().bowlResults[2].detectionId, "older-bowl-2");
  const button = findNode(screen.read(), (node) => node.type === "Pressable" && node.props.children.props.children === "Scan all bowls");
  assert.ok(button);
  button.props.onPress();
  await setImmediate();
  assert.deepEqual(Object.values(app.read().bowlResults).map((item) => item.detectionId), ["new-bowl-1", "older-bowl-2", "new-bowl-3"]);
  assert.match(app.read().bowlErrors[2], /position confirmation/);
  const events = await loadHistoryEvents();
  assert.deepEqual(events.map((event) => [event.bowlId, event.eventType, event.status]), [
    [3, "simulated_detection", "warning"], [1, "simulated_detection", "success"],
  ]);
  assert.equal(await storage.getItem(bowlKey), null);

  const fresh = await startApp();
  await fresh.read().refreshStatus();
  await fresh.read().refreshSimulatorDetections();
  assert.deepEqual(Object.values(fresh.read().bowlResults).map((item) => item.detectionId), ["new-bowl-1", "older-bowl-2", "new-bowl-3"]);
  assert.equal((await loadHistoryEvents()).length, 2);
});

test("a malformed simulator batch cannot overwrite bowl results or history", async (t) => {
  mockPi(t, { status: () => ({ ...legacyStatus, food_detection: "simulator" }), simulatorDetections: async (path) => {
    if (path === "/simulator/detections") return Response.json([simulatorDetection(2, "retained")]);
    return Response.json({ detections: [simulatorDetection(2, "wrong"), simulatorDetection(2, "duplicate")], errors: {} });
  } });
  const app = await startApp();
  await app.read().refreshStatus();
  await app.read().refreshSimulatorDetections();
  await app.read().scanAllSimulatorBowls();
  assert.equal(app.read().bowlResults[2].detectionId, "retained");
  assert.ok(app.read().bowlErrors[2]);
  assert.deepEqual(await loadHistoryEvents(), []);
});

test("refresh recovers a saved scan after a lost response and clears results after simulator restart", async (t) => {
  let snapshots = [];
  let postCount = 0;
  mockPi(t, { status: () => ({ ...legacyStatus, food_detection: "simulator" }), simulatorDetections: async (path) => {
    if (path === "/simulator/detections") return Response.json(snapshots);
    postCount++;
    snapshots = [simulatorDetection(3, "recovered")];
    throw new Error("connection lost after capture");
  } });
  const app = await startApp();
  await app.read().refreshStatus();
  const screen = mountScreen(BowlsScreen, () => app.read());
  await app.read().scanAllSimulatorBowls();
  const refresh = () => findNode(screen.read(), (node) =>
    node.type === "Pressable" && node.props.children.props.children === "Refresh results").props.onPress();
  await refresh();
  assert.equal(app.read().bowlResults[3].detectionId, "recovered");
  assert.equal(postCount, 1);
  snapshots = [];
  await refresh();
  assert.equal(app.read().bowlResults[3], null);
});

const legacyStatus = {
  device: "PawPlate",
  connected: true,
  raspberry_pi_ip: "192.0.2.14",
  bowl_id: 1,
  food_detected: false,
  food_level: "empty",
  timestamp: "2026-12-15T12:00:00Z",
};
const freshHardware = {
  board_link: "online",
  sample_age_ms: 140,
  temperatures: {
    heater_ntc: { celsius: 31, state: "fresh" },
    cooler_1_ntc: { celsius: null, state: "unavailable" },
    cooler_2_ntc: { celsius: 0, state: "fresh" },
  },
};

test("status preserves the legacy payload and rejects a malformed hardware envelope", async (t) => {
  let response = legacyStatus;
  mockPi(t, { status: () => response });
  assert.deepEqual(await getPawPlateStatus(), legacyStatus);

  response = { ...legacyStatus, hardware: { ...freshHardware, sample_age_ms: -1 } };
  assert.deepEqual(await getPawPlateStatus(), legacyStatus);
});

test("status preserves valid NTC values and isolates malformed readings", async (t) => {
  const hardware = {
    ...freshHardware,
    temperatures: { ...freshHardware.temperatures, cooler_1_ntc: { celsius: "6", state: "fresh" } },
  };
  mockPi(t, { status: () => ({ ...legacyStatus, hardware }) });
  assert.deepEqual((await getPawPlateStatus()).hardware, freshHardware);
});

function screenText(node) {
  if (Array.isArray(node)) return node.flatMap(screenText);
  if (typeof node === "string") return [node];
  if (!node?.props) return [];
  return screenText(typeof node.type === "function" ? node.type(node.props) : node.props.children);
}

test("Diagnostics consolidates active simulator faults and confirms guarded recovery without starting a feed", async (t) => {
  let status = { ...legacyStatus, fault_monitor: { active: ["actuator_jammed", "sensor_missing"], observed: true, can_recover: true } };
  let attempts = 0;
  const http = mockPi(t, { status: () => status, recovery: async (init) => {
    assert.equal(init.method, "POST");
    attempts++;
    if (attempts === 1) return Response.json({ detail: "The simulated heater must cool before recovery." }, { status: 409 });
    status = { ...legacyStatus, fault_monitor: { active: [], observed: true, can_recover: false } };
    return Response.json({ outcome: "recovered" });
  } });
  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  await app.read().refreshStatus();
  const home = mountScreen(HomeScreen, app.read);
  assert(screenText(home.read()).some((label) => label.includes("lift jammed")));
  assert(!screenText(home.read()).includes("Recover simulated feeder"));
  const recover = () => findNode(diagnostics.read(), (node) => node.type === "Pressable" &&
    node.props.children.props.children === "Recover simulated feeder");
  assert(screenText(diagnostics.read()).includes("A temperature sensor is unavailable"));
  assert(screenText(diagnostics.read()).some((label) => label.includes("lift jammed")));
  recover().props.onPress();
  await setImmediate();
  assert(screenText(diagnostics.read()).includes("The simulated heater must cool before recovery."));
  recover().props.onPress();
  await setImmediate();
  assert(screenText(diagnostics.read()).includes("No active faults"));
  assert(screenText(diagnostics.read()).some((label) => label.includes("Recovery confirmed")));
  assert.equal(recover(), undefined);
  assert.equal(attempts, 2);
  assert(!http.mock.calls.some(({ arguments: [url] }) => new URL(url).pathname.includes("manual-feed")));
});

test("Diagnostics labels cached faults as last reported and hides recovery when the Pi is unreachable", async (t) => {
  let response = { ...legacyStatus, fault_monitor: { active: ["overheat"], last_reported: [], observed: true, can_recover: true } };
  mockPi(t, { status: () => {
    if (response instanceof Error) throw response;
    return response;
  } });
  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  await app.read().refreshStatus();
  assert(screenText(diagnostics.read()).includes("Recover simulated feeder"));
  response = { ...legacyStatus, fault_monitor: { active: ["communication_lost"], last_reported: ["overheat"],
    observed: false, can_recover: false } };
  await app.read().refreshStatus();
  let labels = screenText(diagnostics.read());
  assert(labels.includes("Some controller diagnostics are unavailable."));
  assert(labels.join("").includes("Last reported: Simulated surface overheat. Heating cut off."));
  assert(!labels.includes("Recover simulated feeder"));
  response = new Error("offline");
  await app.read().refreshStatus();
  labels = screenText(diagnostics.read());
  assert(labels.includes("Current fault status is unavailable"));
  assert(labels.join("").includes("Last reported: Simulated surface overheat. Heating cut off."));
  assert(!labels.includes("Recover simulated feeder"));
});

test("Diagnostics reports wall charging, battery backup and depletion, then restored power", async (t) => {
  let hardware = freshHardware;
  mockPi(t, { status: () => ({ ...legacyStatus, hardware }) });
  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  const show = async (fields, boardLink = "online") => {
    hardware = { ...freshHardware, board_link: boardLink, power: {
      source: "simulator", state: "fresh", sample_age_ms: 0, ...fields,
    } };
    await app.read().refreshStatus();
    return screenText(diagnostics.read());
  };

  await app.read().refreshStatus();
  assert(!screenText(diagnostics.read()).includes("Simulated power monitoring"));
  let labels = await show({ power_source: "wall", battery_percent: 80, charge_state: "charging" });
  assert(labels.includes("Wall adapter · 80% · Charging"));
  labels = await show({ power_source: "battery", battery_percent: 19, charge_state: "discharging" });
  assert(labels.includes("Backup battery · 19% · Discharging") && labels.includes("Backup battery is low."));
  labels = await show({ power_source: "offline", battery_percent: 0, charge_state: "depleted" }, "unreachable");
  assert(labels.includes("No feeder power · 0% · Depleted"));
  assert(labels.includes("Reachable") && labels.includes("Unreachable"));
  labels = await show({ power_source: "wall", battery_percent: 100, charge_state: "full" });
  assert(labels.includes("Wall adapter · 100% · Full") && labels.includes("Online"));
  labels = await show({ power_source: "wall", battery_percent: null, charge_state: "unknown" });
  assert(labels.includes("Wall adapter · Not available · Unknown") && labels.includes("Battery monitor unavailable."));
  labels = await show({ power_source: "battery", battery_percent: 18, charge_state: "discharging", sample_age_ms: 6000 });
  assert(labels.includes("Unknown · 18% (stale) · Unknown") && !labels.includes("Backup battery is low."));
  labels = await show({ power_source: "battery", battery_percent: 101, charge_state: "discharging" });
  assert(!labels.includes("101%") && !labels.includes("Simulated power monitoring"));
});

test("Diagnostics distinguishes simulated surface temperatures, sensor loss, cutoff, and stale data", async (t) => {
  let now = 1000;
  let interval;
  const temperatures = {
    serving_food_ir: { celsius: 38, state: "fresh" },
    cooling_1_food_ir: { celsius: 4, state: "fresh" },
    cooling_2_food_ir: { celsius: null, state: "unavailable" },
    heatsink_1_ntc: { celsius: 37, state: "fresh" },
    heatsink_2_ntc: { celsius: 39, state: "fresh" },
    accessible_surface: { celsius: 40, state: "fresh" },
  };
  let thermal = { source: "simulator", temperatures, heater_state: "idle", cooling_state: "holding", fault: "sensor_missing" };
  let hardware = { ...freshHardware, thermal };
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "setInterval", (callback) => { interval = callback; return 1; });
  t.mock.method(globalThis, "clearInterval", () => { interval = undefined; });
  mockPi(t, { status: () => ({ ...legacyStatus, hardware }) });

  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  t.after(() => diagnostics.blur());
  diagnostics.focus();
  await setImmediate();
  let labels = screenText(diagnostics.read());
  const cooling2 = labels.indexOf("Cooling 2 food surface (IR)");
  assert.equal(labels[cooling2 + 1], "Not available");
  assert(labels.includes("31 °C (fresh)"));
  assert(labels.includes("38 °C (fresh)"));
  assert(labels.includes("A temperature sensor is unavailable"));

  thermal = { ...thermal, heater_state: "cutoff", fault: "overheat",
    temperatures: { ...temperatures, accessible_surface: { celsius: 43, state: "fresh" } } };
  hardware = { ...freshHardware, thermal };
  await app.read().refreshStatus();
  labels = screenText(diagnostics.read());
  assert(labels.includes("Simulated surface overheat. Heating cut off."));
  assert(labels.includes("Cut off / Holding"));
  assert(labels.includes("43 °C (fresh)"));

  hardware = { ...freshHardware, board_link: "unreachable", sample_age_ms: 6000, thermal };
  now += 6000;
  interval();
  await setImmediate();
  labels = screenText(diagnostics.read());
  assert(labels.includes("Reachable"));
  assert(labels.includes("Unreachable"));
  assert(labels.includes("Current thermal status unavailable"));
  assert(labels.includes("43 °C (stale)"));
  assert(!labels.includes("Simulated surface overheat. Heating cut off."));
});

test("malformed or non-simulator thermal metadata cannot replace legacy NTC readings", async (t) => {
  let thermal = { source: "other", temperatures: {} };
  mockPi(t, { status: () => ({ ...legacyStatus, hardware: { ...freshHardware, thermal } }) });
  assert.deepEqual((await getPawPlateStatus()).hardware, freshHardware);
  thermal = { source: "simulator", heater_state: "motor", fault: "missing", temperatures: {
    serving_food_ir: { celsius: "38", state: "fresh" },
    cooling_1_food_ir: { celsius: 4, state: "fresh" },
  } };
  const { hardware } = await getPawPlateStatus();
  assert.equal(hardware.thermal.heater_state, "unknown");
  assert.equal(hardware.thermal.fault, "unknown");
  assert.equal(hardware.thermal.temperatures.cooling_1_food_ir.celsius, 4);
  assert.equal(hardware.thermal.temperatures.serving_food_ir.state, "unavailable");
  assert.deepEqual(hardware.temperatures, freshHardware.temperatures);
});

test("Diagnostics polls while active, ages cached temperatures, and keeps the Pi and board states distinct", async (t) => {
  let now = 1000;
  let calls = 0;
  let interval;
  let response = { ...legacyStatus, connected: false, hardware: freshHardware };
  const pending = Promise.withResolvers();
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "setInterval", (callback, delay) => {
    assert.equal(delay, 2000);
    interval = callback;
    return 1;
  });
  t.mock.method(globalThis, "clearInterval", () => { interval = undefined; });
  mockPi(t, { status: () => {
    calls++;
    if (calls === 2) return pending.promise;
    if (response instanceof Error) throw response;
    return response;
  }});

  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  t.after(() => { diagnostics.blur(); AppState.change("active"); });
  assert.equal(calls, 0);
  diagnostics.focus();
  await setImmediate();
  let labels = screenText(diagnostics.read());
  assert(labels.includes("31 °C (fresh)"));
  assert(labels.some((label) => label.includes("0 °C (fresh)")));
  assert(labels.includes("Reachable"));
  assert(labels.includes("Online"));

  now += 6000;
  interval();
  interval();
  await app.read().refreshStatus();
  assert.equal(calls, 2);
  assert.equal(app.read().isStatusLoading, true);
  assert(screenText(diagnostics.read()).includes("31 °C (stale)"));

  pending.resolve({ ...legacyStatus, hardware: { ...freshHardware, board_link: "unreachable" } });
  await setImmediate();
  assert.equal(app.read().isStatusLoading, false);
  labels = screenText(diagnostics.read());
  assert(labels.includes("Reachable"));
  assert(labels.includes("Unreachable"));
  assert(labels.includes("31 °C (stale)"));

  AppState.change("background");
  assert.equal(interval, undefined);
  response = new Error("Pi not reachable");
  now += 3000;
  AppState.change("active");
  await setImmediate();
  assert.equal(calls, 3);
  labels = screenText(diagnostics.read());
  assert(labels.includes("Unreachable"));
  assert(labels.includes("Unknown (API unreachable)"));
  assert(labels.includes("31 °C (stale)"));

  response = { ...legacyStatus, hardware: freshHardware };
  now += 2000;
  interval();
  await setImmediate();
  assert.equal(calls, 4);
  assert(screenText(diagnostics.read()).includes("31 °C (fresh)"));

  diagnostics.blur();
  assert.equal(interval, undefined);
  AppState.change("background");
  AppState.change("active");
  assert.equal(calls, 4);
});

test("Diagnostics keeps legacy sensors unavailable and treats a slow status response as stale", async (t) => {
  let now = 1000;
  let response = legacyStatus;
  t.mock.method(Date, "now", () => now);
  mockPi(t, { status: () => response });
  const app = await startApp();
  const diagnostics = mountScreen(DiagnosticsScreen, app.read);
  await app.read().refreshStatus();
  const legacyLabels = screenText(diagnostics.read());
  assert.equal(legacyLabels[legacyLabels.indexOf("Heater NTC temperature") + 1], "Not available");
  assert.equal(legacyLabels[legacyLabels.indexOf("Coolers 1 / 2") + 1], "Not available / Not available");

  const delayed = Promise.withResolvers();
  response = delayed.promise;
  const check = app.read().refreshStatus();
  now += 6000;
  delayed.resolve({ ...legacyStatus, hardware: freshHardware });
  await check;
  const delayedLabels = screenText(diagnostics.read());
  assert(delayedLabels.includes("Reachable"));
  assert(delayedLabels.includes("31 °C (stale)"));
  assert(!delayedLabels.includes("31 °C (fresh)"));
});

test("rejects a failed scan even when the Pi responds with HTTP 200", async (t) => {
  mockPi(t, { scan: detection({ success: false }) });
  await assert.rejects(detectFood(2), { kind: "backend" });
});

test("rejects a scan for a different bowl and leaves both stores untouched", async (t) => {
  mockPi(t, { scan: { data: detection({ bowl_id: 1 }) } });
  const app = await startApp();
  await app.read().scanBowl(2);

  assert.match(app.read().bowlErrors[2], /invalid detection response/i);
  assert.equal(app.read().bowlResults[2], null);
  assert.equal(await storage.getItem(bowlKey), null);
  assert.equal(await storage.getItem(historyKey), null);
});

test("uses the requested bowl for older scan responses that omit the bowl ID", async (t) => {
  mockPi(t, { scan: { data: detection({ success: undefined, bowl_id: undefined }) } });
  const app = await startApp();
  await app.read().scanBowl(2);

  assert.equal(app.read().bowlResults[2].bowlId, 2);
  assert.equal((await loadSavedBowlResults())[2].bowlId, 2);
  assert.equal((await loadHistoryEvents())[0].bowlId, 2);
});

test("restores the Pi's latest detection in its bowl on a fresh install", async (t) => {
  mockPi(t, { latest: detection({ bowl_id: 3 }) });
  const app = await startApp();

  assert.equal(app.read().bowlResults[3]?.detectionId, "pi-result");
  assert.equal(app.read().bowlResults[1], null);
  assert.equal(await storage.getItem(bowlKey), null);
  assert.deepEqual(app.read().historyEvents, []);
});

test("keeps a saved bowl scan when the Pi has an older result for that bowl", async (t) => {
  mockPi(t, { latest: detection({ captured_at: "2020-01-01T00:00:00Z" }) });
  const cached = { detectionId: "local-result", capturedAt: "2020-01-02T00:00:00Z", bowlId: 2 };
  await saveBowlResults({ 1: null, 2: cached, 3: null });

  const app = await startApp();
  assert.equal(app.read().bowlResults[2]?.detectionId, "local-result");
  assert.deepEqual((await loadSavedBowlResults())[2], cached);
});

test("reports a rejected bowl write without showing an unsaved scan or history", async (t) => {
  mockPi(t);
  rejectWrites(t, bowlKey);
  const app = await startApp();
  await app.read().scanBowl(2);

  assert.match(app.read().bowlErrors[2], /could not save the scan/i);
  assert.equal(app.read().bowlResults[2], null);
  assert.deepEqual(app.read().historyEvents, []);
  assert.equal(await storage.getItem(historyKey), null);
});

test("reports a rejected history write and displays the bowl result that was saved", async (t) => {
  mockPi(t);
  rejectWrites(t, historyKey);
  const app = await startApp();
  await app.read().scanBowl(2);

  assert.match(app.read().bowlErrors[2], /could not save its history/i);
  const savedResult = (await loadSavedBowlResults())[2];
  assert.equal(savedResult.detectionId, "pi-result");
  assert.equal(app.read().bowlResults[2].detectionId, savedResult.detectionId);
  assert.deepEqual(app.read().historyEvents, []);
});

test("keeps saved schedules visible if adding, toggling, or deleting fails", async (t) => {
  mockPi(t);
  await saveSchedules([existingSchedule]);
  rejectWrites(t, scheduleKey);
  const app = await startApp();

  for (const action of [
    () => app.read().addSchedule(),
    () => app.read().toggleSchedule(existingSchedule.id),
    () => app.read().deleteSchedule(existingSchedule.id),
  ]) {
    await action();
    assert.match(app.read().scheduleError, /could not save/i);
    assert.deepEqual(app.read().schedules, [existingSchedule]);
    assert.deepEqual(await loadSchedules(), [existingSchedule]);
  }
});

test("a late Pi fallback does not replace a scan just saved by the app", async (t) => {
  const latest = Promise.withResolvers();
  mockPi(t, { latest: latest.promise, scan: detection({ detection_id: "new-scan" }) });
  const app = await startApp();
  await app.read().scanBowl(2);
  latest.resolve(detection({ captured_at: "2020-01-01T00:00:00Z" }));
  await setImmediate();

  assert.equal(app.read().bowlResults[2].detectionId, "new-scan");
  assert.equal((await loadHistoryEvents()).length, 1);
});

test("queued schedule edits use the last saved values and can retry after a failure", async (t) => {
  mockPi(t);
  t.mock.method(Date, "now", () => 123456);
  const setItem = storage.setItem;
  let fail = true;
  t.mock.method(storage, "setItem", async (key, value) => {
    if (fail) {
      fail = false;
      throw new Error("Storage unavailable");
    }
    return setItem(key, value);
  });
  const app = await startApp();
  const { addSchedule } = app.read();

  await addSchedule();
  assert.match(app.read().scheduleError, /could not save/i);
  await Promise.all([addSchedule(), addSchedule()]);

  const { schedules, scheduleError } = app.read();
  assert.equal(scheduleError, null);
  assert.deepEqual(schedules.map((schedule) => schedule.bowlId), [1, 2]);
  assert.equal(new Set(schedules.map((schedule) => schedule.id)).size, 2);
  assert.deepEqual(await loadSchedules(), schedules);
});
