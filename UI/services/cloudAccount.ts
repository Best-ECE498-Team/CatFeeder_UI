import { createClient, type SupabaseClient, type SupabaseClientOptions } from "@supabase/supabase-js";

export function createCloudClient(url: string, publishableKey: string, auth?: SupabaseClientOptions<"public">["auth"]) {
  return createClient(url, publishableKey, { auth: { ...auth, detectSessionInUrl: false } });
}

export async function loadCloudAccount(client: SupabaseClient) {
  const [feeders, events] = await Promise.all([
    client.from("feeders").select("id, name").order("name").order("id"),
    client.from("feeder_events").select("id, feeder_id, event_type, status, occurred_at")
      .neq("event_type", "simulator_status").order("occurred_at", { ascending: false }).order("id").limit(10),
  ]);
  if (feeders.error) throw feeders.error;
  if (events.error) throw events.error;
  return { feeders: feeders.data, events: events.data };
}
