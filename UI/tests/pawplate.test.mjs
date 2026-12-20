import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import ts from "typescript";

import { AppState, mountProvider, mountScreen, storage } from "./providerHarness.mjs";

const appRoot = new URL("../", import.meta.url).href;
const harness = new URL("./providerHarness.mjs", import.meta.url).href;
const nativeComponents = ["ActivityIndicator", "Pressable", "ScrollView", "Text", "TextInput", "View"];
const mockModules = {
  react: `export * from '${harness}';`,
  "@react-native-async-storage/async-storage": `export { storage as default } from '${harness}';`,
  "expo-router": `export { useFocusEffect } from '${harness}';`,
  "react-native": `export { AppState } from '${harness}'; export const Alert = { alert() {} }; export const StyleSheet = { create: styles => styles }; ${nativeComponents.map((name) => `export const ${name} = '${name}';`).join("\n")}`,
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(appRoot) && /\.tsx?$/.test(context.parentURL)) {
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
      return { format: "module", shortCircuit: true, source };
    }
    return nextLoad(url, context);
  },
});

const { PawPlateProvider } = await import("../state/PawPlateContext.tsx");
const { default: HomeScreen } = await import("../app/(tabs)/index.tsx");
const { default: BowlsScreen } = await import("../app/(tabs)/bowls.tsx");
const { default: ScheduleScreen, SimulatorScheduleScreen } = await import("../app/(tabs)/schedule.tsx");
const { default: HistoryScreen } = await import("../app/(tabs)/history.tsx");
const { detectFood, getPawPlateStatus } = await import("../services/pawplateApi.ts");
const { loadSavedBowlResults, saveBowlResults } = await import("../services/bowlStorageService.ts");
const { loadHistoryEvents } = await import("../services/historyStorageService.ts");
const { loadSchedules, saveSchedules } = await import("../services/scheduleStorageService.ts");

const bowlKey = "pawplate:bowl-results:v1";
const historyKey = "pawplate:history:v1";
const scheduleKey = "pawplate:schedules:v1";
const existingSchedule = { id: "existing", bowlId: 1, time: "8:00 AM", enabled: true };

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
  await Promise.all([app.read().runManualFeed(3), app.read().runManualFeed(3)]);
  assert.equal(starts, 1);
  assert.equal(app.read().manualFeed.pending, false);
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
  assert.deepEqual(await loadHistoryEvents(), []);
  await app.read().runManualFeed(1);
  await app.read().runManualFeed();
  assert.equal(starts, 1);
  assert.equal(lookups, 1);
  assert.equal(app.read().manualFeed.pending, false);
  const [event] = await loadHistoryEvents();
  assert.deepEqual([event.bowlId, event.status], [2, "warning"]);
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
  assert.deepEqual(screenText(actions), ["Scan Bowl 1", "Feed Bowl 1"]);
  assert(!screenText(bowls.read()).includes("Bowls"));
  const home = mountScreen(HomeScreen, app.read);
  const labels = screenText(home.read());
  assert(labels.includes("Simulator API"));
  assert(labels.includes("Simulated controller link"));
  assert(!labels.includes("Raspberry Pi"));
  status = legacyStatus;
  await app.read().refreshStatus();
  assert(screenText(home.read()).includes("STM32 board link"));
  assert(screenText(home.read()).includes("Raspberry Pi"));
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

  const screen = mountScreen(SimulatorScheduleScreen);
  screen.focus();
  await setImmediate();
  assert.match(JSON.stringify(screen.read()), /America\/Toronto/);
  const timeField = findNode(screen.read(), (node) => node.type === "TextInput");
  assert.equal(timeField.props.placeholderTextColor, "#4b5563");
  assert(!screenText(screen.read()).includes("Schedule"));
  const press = async (label) => {
    const button = findNode(screen.read(), (node) => node.type === "Pressable" && node.props.children.props.children === label);
    assert.ok(button, label);
    button.props.onPress();
    await setImmediate();
  };
  const typeTime = (text) => findNode(screen.read(), (node) => node.type === "TextInput").props.onChangeText(text);
  await press("Save schedule");
  assert.match(JSON.stringify(screen.read()), /24-hour HH:MM/);
  typeTime("08:15");
  await press("Save schedule");
  assert.match(JSON.stringify(screen.read()), /Schedule created/);
  await press("Edit");
  typeTime("09:40");
  await press("Save schedule");
  await press("Disable");
  await press("Delete");
  assert.match(JSON.stringify(screen.read()), /No simulated schedules yet/);
  assert.deepEqual(calls.slice(1), [
    { method: "POST", path: "/simulator/schedules", body: { bowl_id: 1, time: "08:15", enabled: true } },
    { method: "PUT", path: "/simulator/schedules/1", body: { bowl_id: 1, time: "09:40", enabled: true } },
    { method: "PUT", path: "/simulator/schedules/1", body: { bowl_id: 1, time: "09:40", enabled: false } },
    { method: "DELETE", path: "/simulator/schedules/1", body: undefined },
  ]);
  assert.equal(await storage.getItem(scheduleKey), null);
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
  assert(!screenText(history.read()).includes("History"));
  assert.equal(node.props.event.status, "warning");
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
    node.type === "Pressable" && node.props.children.props.children === "Refresh saved results").props.onPress();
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

test("Home consolidates active simulator faults and confirms guarded recovery without starting a feed", async (t) => {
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
  const home = mountScreen(HomeScreen, app.read);
  await app.read().refreshStatus();
  const recover = () => findNode(home.read(), (node) => node.type === "Pressable" &&
    node.props.children.props.children === "Recover simulated feeder");
  assert(screenText(home.read()).includes("A temperature sensor is unavailable"));
  assert(screenText(home.read()).some((label) => label.includes("lift jammed")));
  recover().props.onPress();
  await setImmediate();
  assert(screenText(home.read()).includes("The simulated heater must cool before recovery."));
  recover().props.onPress();
  await setImmediate();
  assert(screenText(home.read()).includes("No active simulator faults."));
  assert(screenText(home.read()).some((label) => label.includes("Recovery confirmed")));
  assert.equal(recover(), undefined);
  assert.equal(attempts, 2);
  assert(!http.mock.calls.some(({ arguments: [url] }) => new URL(url).pathname.includes("manual-feed")));
});

test("Home labels cached faults as last reported and hides recovery when the Pi is unreachable", async (t) => {
  let response = { ...legacyStatus, fault_monitor: { active: ["overheat"], last_reported: [], observed: true, can_recover: true } };
  mockPi(t, { status: () => {
    if (response instanceof Error) throw response;
    return response;
  } });
  const app = await startApp();
  const home = mountScreen(HomeScreen, app.read);
  await app.read().refreshStatus();
  assert(screenText(home.read()).includes("Recover simulated feeder"));
  response = { ...legacyStatus, fault_monitor: { active: ["communication_lost"], last_reported: ["overheat"],
    observed: false, can_recover: false } };
  await app.read().refreshStatus();
  let labels = screenText(home.read());
  assert(labels.includes("Some controller diagnostics are unavailable."));
  assert(labels.includes("Last reported: "));
  assert(labels.includes("Simulated surface overheat. Heating cut off."));
  assert(!labels.includes("Recover simulated feeder"));
  response = new Error("offline");
  await app.read().refreshStatus();
  labels = screenText(home.read());
  assert(labels.includes("Current fault status is unavailable. Showing last reported faults."));
  assert(labels.includes("Simulated surface overheat. Heating cut off."));
  assert(!labels.includes("Recover simulated feeder"));
});

test("Home reports wall charging, battery backup and depletion, then restored power", async (t) => {
  let hardware = freshHardware;
  mockPi(t, { status: () => ({ ...legacyStatus, hardware }) });
  const app = await startApp();
  const home = mountScreen(HomeScreen, app.read);
  const show = async (fields, boardLink = "online") => {
    hardware = { ...freshHardware, board_link: boardLink, power: {
      source: "simulator", state: "fresh", sample_age_ms: 0, ...fields,
    } };
    await app.read().refreshStatus();
    return screenText(home.read());
  };

  await app.read().refreshStatus();
  assert(!screenText(home.read()).includes("Simulated power monitoring"));
  let labels = await show({ power_source: "wall", battery_percent: 80, charge_state: "charging" });
  assert(labels.includes("Wall adapter") && labels.includes("80%") && labels.includes("Charging"));
  labels = await show({ power_source: "battery", battery_percent: 19, charge_state: "discharging" });
  assert(labels.includes("Backup battery") && labels.includes("Discharging") && labels.includes("Backup battery is low."));
  labels = await show({ power_source: "offline", battery_percent: 0, charge_state: "depleted" }, "unreachable");
  assert(labels.includes("0%") && labels.includes("No feeder power") && labels.includes("Depleted"));
  assert(labels.includes("Reachable") && labels.includes("Unreachable"));
  labels = await show({ power_source: "wall", battery_percent: 100, charge_state: "full" });
  assert(labels.includes("Wall adapter") && labels.includes("100%") && labels.includes("Full") && labels.includes("Online"));
  labels = await show({ power_source: "wall", battery_percent: null, charge_state: "unknown" });
  assert(labels.includes("Wall adapter") && labels.includes("Battery monitor unavailable."));
  labels = await show({ power_source: "battery", battery_percent: 18, charge_state: "discharging", sample_age_ms: 6000 });
  assert(labels.includes("18% (stale)") && !labels.includes("Backup battery is low."));
  labels = await show({ power_source: "battery", battery_percent: 101, charge_state: "discharging" });
  assert(!labels.includes("101%") && !labels.includes("Simulated power monitoring"));
});

test("Home distinguishes simulated surface temperatures, sensor loss, cutoff, and stale data", async (t) => {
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
  const home = mountScreen(HomeScreen, app.read);
  t.after(() => home.blur());
  home.focus();
  await setImmediate();
  let labels = screenText(home.read());
  const cooling2 = labels.indexOf("Cooling 2 food surface (IR)");
  assert.equal(labels[cooling2 + 1], "Not available");
  assert(labels.includes("31 °C (fresh)"));
  assert(labels.includes("38 °C (fresh)"));
  assert(labels.includes("A temperature sensor is unavailable"));

  thermal = { ...thermal, heater_state: "cutoff", fault: "overheat",
    temperatures: { ...temperatures, accessible_surface: { celsius: 43, state: "fresh" } } };
  hardware = { ...freshHardware, thermal };
  await app.read().refreshStatus();
  labels = screenText(home.read());
  assert(labels.includes("Simulated surface overheat. Heating cut off."));
  assert(labels.includes("Cut off"));
  assert(labels.includes("43 °C (fresh)"));

  hardware = { ...freshHardware, board_link: "unreachable", sample_age_ms: 6000, thermal };
  now += 6000;
  interval();
  await setImmediate();
  labels = screenText(home.read());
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

test("Home polls while active, ages cached temperatures, and keeps the Pi and board states distinct", async (t) => {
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
  const home = mountScreen(HomeScreen, app.read);
  t.after(() => { home.blur(); AppState.change("active"); });
  assert.equal(calls, 0);
  home.focus();
  await setImmediate();
  let labels = screenText(home.read());
  assert(labels.includes("31 °C (fresh)"));
  assert(labels.includes("0 °C (fresh)"));
  assert(labels.includes("Reachable"));
  assert(labels.includes("Online"));

  now += 6000;
  interval();
  interval();
  await app.read().refreshStatus();
  assert.equal(calls, 2);
  assert.equal(app.read().isStatusLoading, true);
  assert(screenText(home.read()).includes("31 °C (stale)"));

  pending.resolve({ ...legacyStatus, hardware: { ...freshHardware, board_link: "unreachable" } });
  await setImmediate();
  assert.equal(app.read().isStatusLoading, false);
  labels = screenText(home.read());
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
  labels = screenText(home.read());
  assert(labels.includes("Unreachable"));
  assert(labels.includes("Unknown (API unreachable)"));
  assert(labels.includes("31 °C (stale)"));

  response = { ...legacyStatus, hardware: freshHardware };
  now += 2000;
  interval();
  await setImmediate();
  assert.equal(calls, 4);
  assert(screenText(home.read()).includes("31 °C (fresh)"));

  home.blur();
  assert.equal(interval, undefined);
  AppState.change("background");
  AppState.change("active");
  assert.equal(calls, 4);
});

test("Home keeps legacy sensors unavailable and treats a slow status response as stale", async (t) => {
  let now = 1000;
  let response = legacyStatus;
  t.mock.method(Date, "now", () => now);
  mockPi(t, { status: () => response });
  const app = await startApp();
  const home = mountScreen(HomeScreen, app.read);
  await app.read().refreshStatus();
  const legacyLabels = screenText(home.read());
  for (const channel of ["Heater", "Cooler 1", "Cooler 2"]) {
    const labelIndex = legacyLabels.indexOf(`${channel} NTC temperature`);
    assert(labelIndex >= 0);
    assert.equal(legacyLabels[labelIndex + 1], "Not available");
  }

  const delayed = Promise.withResolvers();
  response = delayed.promise;
  const check = app.read().refreshStatus();
  now += 6000;
  delayed.resolve({ ...legacyStatus, hardware: freshHardware });
  await check;
  const delayedLabels = screenText(home.read());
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
