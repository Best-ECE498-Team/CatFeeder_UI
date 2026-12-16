import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import ts from "typescript";

import { AppState, mountProvider, mountScreen, storage } from "./providerHarness.mjs";

const appRoot = new URL("../", import.meta.url).href;
const harness = new URL("./providerHarness.mjs", import.meta.url).href;
const nativeComponents = ["ActivityIndicator", "Pressable", "ScrollView", "Text", "View"];
const mockModules = {
  react: `export * from '${harness}';`,
  "@react-native-async-storage/async-storage": `export { storage as default } from '${harness}';`,
  "expo-router": `export { useFocusEffect } from '${harness}';`,
  "react-native": `export { AppState } from '${harness}'; export const StyleSheet = { create: styles => styles }; ${nativeComponents.map((name) => `export const ${name} = '${name}';`).join("\n")}`,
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

function mockPi(t, { latest, scan = detection(), status } = {}) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    switch (new URL(url).pathname) {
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
  assert(labels.includes("Unknown (Pi unreachable)"));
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
