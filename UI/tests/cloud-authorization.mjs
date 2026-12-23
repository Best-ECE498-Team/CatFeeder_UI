import assert from "node:assert/strict";
import { createCloudClient, loadCloudAccount } from "../services/cloudAccount.ts";

const {
  EXPO_PUBLIC_SUPABASE_URL: url,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  PAWPLATE_TEST_OWNER_EMAIL: ownerEmail,
  PAWPLATE_TEST_OWNER_PASSWORD: ownerPassword,
  PAWPLATE_TEST_OTHER_EMAIL: otherEmail,
  PAWPLATE_TEST_OTHER_PASSWORD: otherPassword,
  PAWPLATE_TEST_FEEDER_ID: feederId,
  PAWPLATE_TEST_BOWL_ID: bowlId,
  PAWPLATE_TEST_EVENT_ID: eventId,
} = process.env;

for (const value of [url, key, ownerEmail, ownerPassword, otherEmail, otherPassword, feederId, bowlId, eventId]) {
  assert.ok(value, "Set the Supabase and isolated fixture environment variables before running this check.");
}
assert.ok(key.startsWith("sb_publishable_"), "Use a publishable key.");
assert.notEqual(ownerEmail, otherEmail);

const persisted = new Map();
const auth = {
  autoRefreshToken: false,
  storage: {
    getItem: (name) => persisted.get(name) ?? null,
    setItem: (name, value) => persisted.set(name, value),
    removeItem: (name) => persisted.delete(name),
  },
};
const owner = createCloudClient(url, key, auth);
const other = createCloudClient(url, key, { autoRefreshToken: false, persistSession: false });
let scheduleId;

function data(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}

try {
  const ownerId = data(await owner.auth.signInWithPassword({ email: ownerEmail, password: ownerPassword })).user.id;
  const otherId = data(await other.auth.signInWithPassword({ email: otherEmail, password: otherPassword })).user.id;
  assert.notEqual(ownerId, otherId, "Sign in as two different users.");

  const restored = createCloudClient(url, key, auth);
  assert.equal(data(await restored.auth.getSession()).session?.user.id, ownerId);
  assert.equal(data(await restored.auth.getUser()).user.id, ownerId);

  const fixture = data(await owner.from("feeders").select("owner_id, is_development").eq("id", feederId).single());
  assert.deepEqual(fixture, { owner_id: ownerId, is_development: true });
  const ownerAccount = await loadCloudAccount(owner);
  assert.ok(ownerAccount.feeders.some(({ id }) => id === feederId));
  assert.ok(ownerAccount.events.some(({ id, feeder_id }) => id === eventId && feeder_id === feederId));
  assert.deepEqual(data(await owner.from("bowls").select("id").eq("feeder_id", feederId)), [{ id: bowlId }]);

  const draft = { feeder_id: feederId, bowl_id: bowlId, local_time: "12:34", enabled: false };
  const schedule = data(await owner.from("feeding_schedules").insert(draft).select("id, enabled, execution_status").single());
  scheduleId = schedule.id;
  assert.equal(schedule.enabled, false);
  assert.equal(schedule.execution_status, "local_only");
  assert.deepEqual(data(await owner.from("feeding_schedules").update({ local_time: "12:35" })
    .eq("id", scheduleId).select("local_time")), [{ local_time: "12:35:00" }]);

  const otherAccount = await loadCloudAccount(other);
  assert.ok(otherAccount.feeders.every(({ id }) => id !== feederId));
  assert.ok(otherAccount.events.every(({ feeder_id }) => feeder_id !== feederId));
  assert.deepEqual(data(await other.from("feeders").select("id").eq("id", feederId)), []);
  assert.deepEqual(data(await other.from("bowls").select("id").eq("feeder_id", feederId)), []);
  assert.deepEqual(data(await other.from("feeding_schedules").select("id").eq("id", scheduleId)), []);
  assert.equal((await other.from("feeding_schedules").insert({ ...draft, local_time: "12:36" })).error?.code, "42501");
  assert.deepEqual(data(await other.from("feeding_schedules").update({ local_time: "12:36" })
    .eq("id", scheduleId).select("id")), []);
  assert.deepEqual(data(await other.from("feeding_schedules").delete().eq("id", scheduleId).select("id")), []);
  assert.deepEqual(data(await owner.from("feeding_schedules").select("local_time, enabled").eq("id", scheduleId)),
    [{ local_time: "12:35:00", enabled: false }]);

  assert.deepEqual(data(await owner.from("feeding_schedules").delete().eq("id", scheduleId).select("id")),
    [{ id: scheduleId }]);
  scheduleId = undefined;
  data(await owner.auth.signOut({ scope: "local" }));
  assert.equal(data(await createCloudClient(url, key, auth).auth.getSession()).session, null);
  await assert.rejects(loadCloudAccount(owner), { code: "42501" });
  console.log("Passed live two-account feeder and activity isolation, schedule authorization, session restoration, and sign-out.");
} finally {
  try {
    if (scheduleId) data(await owner.from("feeding_schedules").delete().eq("id", scheduleId));
  } finally {
    await Promise.all([owner.auth.signOut({ scope: "local" }), other.auth.signOut({ scope: "local" })]);
  }
}
