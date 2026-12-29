// In-memory responses for visual QA only. No network fallback.
const kitchen = "12345678-1234-4567-8234-123456789012";
const office = "12345678-1234-4567-8234-123456789013";
const grants = new Map();

async function fetch(url, options) {
  const { origin, pathname, searchParams } = new URL(url);
  const body = options.body && JSON.parse(options.body);
  const feeder_id = body?.feeder_id ?? searchParams.get("feeder_id");
  if (origin !== "https://ai.qa.invalid" || options.headers.Authorization !== "Bearer qa-only"
      || ![kitchen, office].includes(feeder_id)) return { ok: false };
  if (options.signal) await new Promise(resolve => setTimeout(resolve, 350));
  const time = Date.now();
  const stamp = (ago = 0) => new Date(time - ago).toISOString();
  const days = body?.days ?? Number(searchParams.get("days"));
  const ok = data => ({ ok: true, json: async () => data });
  const empty = feeder_id === office;
  const grant = grants.get(feeder_id);
  const allowed = purpose => grant?.enabled && grant.permissions[purpose] === true;
  switch (pathname) {
    case "/ai-settings": {
      let current = grants.get(feeder_id) ?? { revision: 0, enabled: false, permissions: {} };
      if (body) {
        if (body.revision !== current.revision) return { ok: false };
        current = { ...body, revision: body.revision + 1 };
        grants.set(feeder_id, current);
      }
      const { revision, enabled, permissions } = current;
      return ok({ feeder_id, revision, enabled, global_limit_nano: 250000000, global_rpm: 5,
        minimum_reservation_nano: 5000000,
        purposes: ["routine_fallback", "bowl_analysis", "insights", "assistant"].map(purpose => ({
          purpose, allowed: !!permissions[purpose], status: enabled && permissions[purpose] ? "ready" : "disabled",
          limit_nano: 100000000, rpm: 2, requests: 0, held_nano: 0, reconciled_nano: 0,
        })) });
    }
    case "/bowl-analysis":
      if (empty) return { ok: false };
      if (!body) return ok({ feeder_id, bowl_id: 2, detection_id: kitchen, captured_at: stamp(5000) });
      return allowed("bowl_analysis") && body.image_consent && body.detection_id === kitchen
        ? ok({ appearance: "wet_food", texture: "smooth", remaining: "some", uncertain: true }) : { ok: false };
    case "/feeding-insights":
      if (body && (!allowed("insights") || !body.consent || empty)) return { ok: false };
      return ok({ feeder_id, days, start: stamp(days * 86400000), end: stamp(), latest: empty ? null : stamp(),
        scans: empty ? 0 : 1, requests: 0, completed: 0, scheduled: 0, changes: 0, first_half: 0, second_half: 0,
        stale: false, highlight: body ? "scans" : null });
    case "/feeder-question": {
      if (!allowed("assistant")) return { ok: false };
      const answer = {
        "What is in bowl 2?": "Bowl 2 was recorded as pâté.",
        "How many feeds were completed?": "No completed feeds were recorded.",
        "What schedules are enabled?": "No schedules are enabled.",
        "Is the feeder online?": "The test feeder is online.",
      }[body?.question];
      if (!body?.consent || typeof answer !== "string") return { status: 422 };
      return ok({ feeder_id, days, as_of: stamp(), stale: false, answer: empty ? "No records for this feeder." : answer });
    }
    default: return { ok: false };
  }
}

module.exports = { fetch, kitchen, office };
