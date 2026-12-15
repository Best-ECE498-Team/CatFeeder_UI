import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import ts from "typescript";

import { mountProvider, storage } from "./providerHarness.mjs";

const appRoot = new URL("../", import.meta.url).href;
const harness = new URL("./providerHarness.mjs", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(appRoot) && /\.tsx?$/.test(context.parentURL)) {
      if (specifier === "react") return { url: `${harness}?react`, shortCircuit: true };
      if (specifier === "@react-native-async-storage/async-storage") {
        return { url: `${harness}?storage`, shortCircuit: true };
      }
      if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === `${harness}?react` || url === `${harness}?storage`) {
      return { format: "module", shortCircuit: true, source: `export * from '${harness}'; export { storage as default } from '${harness}';` };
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
const { detectFood } = await import("../services/pawplateApi.ts");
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

function mockPi(t, { latest, scan = detection() } = {}) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    switch (new URL(url).pathname) {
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
