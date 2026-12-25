import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFaultMonitor, parseHardwareStatus } from "./pawplateApi";

type FeederName = { name: string };
type CloudStatusDetails = {
  hardware: ReturnType<typeof parseHardwareStatus>;
  faults: ReturnType<typeof parseFaultMonitor>;
  bowlPosition?: number;
  scanning?: boolean;
};
type CloudEventDetails = { source_detection_id?: string; food_class?: string; confidence?: string; action?: string; fault?: string };
export type CloudStatusRow = {
  id: string;
  occurred_at: string;
  feeders: FeederName | null;
  details: CloudStatusDetails | null;
};
export const CLOUD_STATUS_MAX_AGE = 20_000;

export function isCloudStatusFresh(row: Pick<CloudStatusRow, "occurred_at"> | undefined,
  failed = false, now = Date.now()) {
  const age = now - Date.parse(row?.occurred_at ?? "");
  return !failed && Number.isFinite(age) && age >= -5_000 && age <= CLOUD_STATUS_MAX_AGE;
}

export type CloudBowlRow = {
  id: string;
  position: number;
  feeders: FeederName | null;
  food_detections: { captured_at: string; food_class: string; confidence: string; uncertain?: boolean; success?: boolean }[];
};
type CloudHistoryRow = {
  id: string;
  occurred_at: string;
  status: string;
  event_type: string;
  feeders: FeederName | null;
  bowls: { position: number } | null;
  details: CloudEventDetails | null;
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

export async function loadCloudStatus(client: SupabaseClient, signal: AbortSignal, feederId?: string) {
  const query = client.from("feeder_events")
    .select("id, occurred_at, details, feeders(name)")
    .eq("event_type", "simulator_status").order("occurred_at", { ascending: false });
  if (feederId) query.eq("feeder_id", feederId);
  const { data, error } = await query.abortSignal(signal).overrideTypes<(Omit<CloudStatusRow, "details"> & { details: string | null })[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => {
    const details = parseDetails<Record<string, unknown>>(row.details);
    const position = details?.bowl_position;
    return { ...row, details: details && {
      hardware: parseHardwareStatus(details.hardware),
      faults: parseFaultMonitor(details.fault_monitor),
      bowlPosition: position === 1 || position === 2 || position === 3 ? position : undefined,
      scanning: typeof details.detection_in_progress === "boolean" ? details.detection_in_progress : undefined,
    } };
  });
}

export async function loadCloudBowls(client: SupabaseClient, signal: AbortSignal, feederId?: string) {
  const query = client.from("bowls")
    .select("id, position, feeders(name), food_detections(captured_at, food_class, confidence, uncertain, success)")
    .order("position").order("captured_at", { ascending: false, referencedTable: "food_detections" })
    .not("food_detections.source_detection_id", "is", null)
    .limit(1, { referencedTable: "food_detections" });
  if (feederId) query.eq("feeder_id", feederId);
  const { data, error } = await query.abortSignal(signal)
    .overrideTypes<CloudBowlRow[], { merge: false }>();
  if (error) throw error;
  return data;
}

async function loadPages<T>(page: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  const size = 200;
  for (let start = 0; ; start += size) {
    const { data, error } = await page(start, start + size - 1);
    if (error) throw error;
    if (!data) return rows;
    rows.push(...data);
    if (data.length < size) return rows;
  }
}

const sinceHistory = () => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

export async function loadCloudHistory(client: SupabaseClient, signal: AbortSignal, feederId?: string) {
  const since = sinceHistory();
  const rows = await loadPages((start, end) => {
    const query = client.from("feeder_events")
      .select("id, occurred_at, details, status, event_type, bowls(position), feeders(name)")
      .in("event_type", ["simulator_detection", "schedule_change", "simulator_fault"]).gte("occurred_at", since)
      .order("occurred_at", { ascending: false }).order("id");
    if (feederId) query.eq("feeder_id", feederId);
    return query.range(start, end).abortSignal(signal)
      .overrideTypes<(Omit<CloudHistoryRow, "details"> & { details: string | null })[], { merge: false }>();
  });
  return rows.map((row) => ({ ...row, details: parseDetails<CloudEventDetails>(row.details) }));
}

type CloudFeedHistoryRow = {
  id: string; status: string; detail: string | null; schedule_id: string | null;
  created_at: string; finished_at: string | null; bowls: { position: number } | null;
};

export async function loadCloudFeedHistory(client: SupabaseClient, signal: AbortSignal, feederId?: string) {
  const since = sinceHistory();
  return loadPages((start, end) => {
    const query = client.from("simulator_feed_requests")
      .select("id,status,detail,schedule_id,created_at,finished_at,bowls(position)")
      .gte("created_at", since).order("created_at", { ascending: false }).order("id");
    if (feederId) query.eq("feeder_id", feederId);
    return query.range(start, end).abortSignal(signal).overrideTypes<CloudFeedHistoryRow[], { merge: false }>();
  });
}
