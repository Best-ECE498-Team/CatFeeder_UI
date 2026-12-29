import type { SupabaseClient } from "@supabase/supabase-js";

type CloudRun = {
  id: string;
  bowl_id: string;
  schedule_id: string | null;
  schedule_day?: string | null;
  status: string;
  detail: string | null;
  created_at: string;
};
type CloudSchedule = { id: string; bowl_id: string; local_time: string; timezone: string; enabled: boolean; recurring_days?: number[] };
export type CommandFeeder = {
  id: string;
  name: string;
  bowls: { id: string; position: number }[];
  simulator_feed_requests: CloudRun[];
  feeding_schedules: CloudSchedule[];
};
export type RemoteAttempt = { id: string; bowl_id: string; issuedAt: number };

export async function loadCloudCommands(client: SupabaseClient, signal: AbortSignal, feederId?: string) {
  const query = client.from("feeders")
    .select("id,name,bowls(id,position),simulator_feed_requests(id,bowl_id,schedule_id,schedule_day,status,detail,created_at),feeding_schedules(id,bowl_id,local_time,timezone,enabled,recurring_days)")
    .eq("is_development", true).eq("feeding_schedules.execute_remotely", true)
    .order("position", { referencedTable: "bowls" })
    .order("created_at", { ascending: false, referencedTable: "simulator_feed_requests" })
    .limit(25, { referencedTable: "simulator_feed_requests" });
  if (feederId) query.eq("id", feederId);
  const { data, error } = await query.abortSignal(signal)
    .overrideTypes<CommandFeeder[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function resolveRemoteFeed(client: SupabaseClient, feederId: string, userId: string, attempt: RemoteAttempt,
  { checkOnly = false } = {}) {
  if (!checkOnly && Date.now() - attempt.issuedAt < 120000) {
    const { error } = await client.from("simulator_feed_requests").upsert({
      id: attempt.id, feeder_id: feederId, bowl_id: attempt.bowl_id, requested_by: userId,
    }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
  const { data, error } = await client.from("simulator_feed_requests")
    .select("id,bowl_id,schedule_id,status,detail,created_at").eq("id", attempt.id).eq("feeder_id", feederId)
    .maybeSingle().overrideTypes<CloudRun, { merge: false }>();
  if (error) throw error;
  if (data && data.bowl_id !== attempt.bowl_id) throw Error("The saved request belongs to a different bowl.");
  return data;
}

export async function saveRemoteSchedule(
  client: SupabaseClient, feederId: string, userId: string, schedule: Omit<CloudSchedule, "id">, id?: string,
) {
  const table = client.from("feeding_schedules");
  const { local_time, timezone, enabled } = schedule;
  const { error } = await (id
    ? table.update({ local_time, timezone, enabled }).eq("id", id).eq("feeder_id", feederId)
        .eq("bowl_id", schedule.bowl_id).eq("execute_remotely", true)
    : table.insert({ feeder_id: feederId, ...schedule, remote_owner: userId, execute_remotely: true }))
    .select("id").single();
  if (error) throw error;
}

export async function toggleRemoteSchedule(client: SupabaseClient, feederId: string, id: string, enabled: boolean) {
  const { error } = await client.from("feeding_schedules").update({ enabled })
    .eq("id", id).eq("feeder_id", feederId).eq("execute_remotely", true).select("id").single();
  if (error) throw error;
}

export async function removeRemoteSchedule(client: SupabaseClient, feederId: string, id: string) {
  const { error } = await client.from("feeding_schedules").delete()
    .eq("id", id).eq("feeder_id", feederId).eq("execute_remotely", true).select("id").single();
  if (error) throw error;
}
