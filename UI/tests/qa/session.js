import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { kitchen, office } from "./gateway";

const now = () => new Date().toISOString();
const reportTime = feeder => feeder.id === office ? new Date(Date.now() - 86_400_000).toISOString() : now();
const feeders = [{ id: kitchen, name: "QA Kitchen" }, { id: office, name: "QA Office" }];
const user = { id: "qa-owner", email: "owner@qa.invalid" };
const session = { user, access_token: "qa-only" };

// Exercise the real PostgREST query builder and PawPlate's response parsers.
const client = createClient("https://account.qa.invalid", "qa-only", {
  accessToken: async () => session.access_token,
  global: {
    fetch: async (url, init) => {
      const { pathname, searchParams: q } = new URL(url);
      const respond = data => new Response(JSON.stringify(data), { status: 200 });
      if (init.method !== "GET") return new Response(null, { status: 403 });
      if (pathname.endsWith("/feeders")) {
        if (q.get("select") === "id") {
          const found = feeders.find(row => q.get("id") === "eq." + row.id);
          return respond(found ? { id: found.id } : null);
        }
        if (q.has("is_development")) return respond(feeders.filter(row => q.get("id") === "eq." + row.id)
          .map(row => ({ ...row, bowls: [1, 2, 3].map(position => ({ id: String(position), position })),
            simulator_feed_requests: [], feeding_schedules: [] })));
        return respond(q.get("owner_id") === "eq." + user.id
          ? feeders.map(row => ({ ...row, feeder_events: [{ occurred_at: reportTime(row) }] })) : []);
      }
      const feeder = feeders.find(row => q.get("feeder_id") === "eq." + row.id);
      if (!feeder) return respond([]);
      const row = { id: "scan", occurred_at: now(), feeders: feeder };
      if (pathname.endsWith("/feeder_events") && q.get("event_type") === "eq.simulator_status") {
        return respond([{ ...row, occurred_at: reportTime(feeder),
          details: JSON.stringify({ hardware: { board_link: "unreachable", sample_age_ms: null, temperatures: {} } }) }]);
      }
      if (feeder.id === office) return respond([]);
      if (pathname.endsWith("/bowls")) return respond(["stew_wet_food_bowl", "pate_wet_food_bowl", "empty_bowl"]
        .map((food_class, i) => ({ id: String(i + 1), position: i + 1, feeders: feeder,
          food_detections: [{ food_class, captured_at: now(), confidence: "high", success: true }] })));
      if (pathname.endsWith("/feeder_events")) return respond([{ ...row, event_type: "simulator_detection",
        bowls: { position: 2 }, details: JSON.stringify({ food_class: "pate_wet_food_bowl", confidence: "high" }) }]);
      return respond([]);
    },
  },
});

export const cloudClient = {
  from: client.from.bind(client),
  auth: {
    onAuthStateChange(notify) {
      notify("INITIAL_SESSION", session);
      return { data: { subscription: { unsubscribe() {} } } };
    },
    // Stay in a synthetic session. Never present a login form for real credentials.
    async signOut() { throw Error("Reload to reset the QA session."); },
  },
};
export function useCloudSessionRefresh() {}
