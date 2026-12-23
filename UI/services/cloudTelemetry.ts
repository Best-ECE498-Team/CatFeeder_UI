import type { SupabaseClient } from "@supabase/supabase-js";

type FeederName = { name: string };
type CloudStatusDetails = { hardware?: { board_link?: string; power?: { battery_percent?: number | null } } };
type CloudScanDetails = { source_detection_id?: string; food_class?: string; confidence?: string };
export type CloudStatusRow = {
  id: string;
  occurred_at: string;
  feeders: FeederName | null;
  details: CloudStatusDetails | null;
};
export type CloudBowlRow = {
  id: string;
  position: number;
  feeders: FeederName | null;
  food_detections: { captured_at: string; food_class: string; confidence: string }[];
};
type CloudHistoryRow = {
  id: string;
  occurred_at: string;
  status: string;
  feeders: FeederName | null;
  bowls: { position: number } | null;
  details: CloudScanDetails | null;
};

function parseDetails<T>(details: string | null): T | null {
  if (!details) return null;
  try {
    const value = JSON.parse(details);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export async function loadCloudStatus(client: SupabaseClient, signal: AbortSignal) {
  const { data, error } = await client.from("feeder_events")
    .select("id, occurred_at, details, feeders(name)")
    .eq("event_type", "simulator_status").order("occurred_at", { ascending: false })
    .abortSignal(signal).overrideTypes<(Omit<CloudStatusRow, "details"> & { details: string | null })[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => ({ ...row, details: parseDetails<CloudStatusDetails>(row.details) }));
}

export async function loadCloudBowls(client: SupabaseClient, signal: AbortSignal) {
  const { data, error } = await client.from("bowls")
    .select("id, position, feeders(name), food_detections(captured_at, food_class, confidence)")
    .order("position").order("captured_at", { ascending: false, referencedTable: "food_detections" })
    .not("food_detections.source_detection_id", "is", null)
    .limit(1, { referencedTable: "food_detections" }).abortSignal(signal)
    .overrideTypes<CloudBowlRow[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function loadCloudHistory(client: SupabaseClient, signal: AbortSignal) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await client.from("feeder_events")
    .select("id, occurred_at, details, status, bowls(position), feeders(name)")
    .eq("event_type", "simulator_detection").gte("occurred_at", since)
    .order("occurred_at", { ascending: false }).order("id").limit(100).abortSignal(signal)
    .overrideTypes<(Omit<CloudHistoryRow, "details"> & { details: string | null })[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => ({ ...row, details: parseDetails<CloudScanDetails>(row.details) }));
}
