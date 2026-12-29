import { fetch } from "expo/fetch";

export const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function aiOrigin() {
  const url = process.env.EXPO_PUBLIC_ANALYSIS_URL?.trim();
  if (url && /^https:\/\/[a-z0-9.-]+(:\d{1,5})?\/?$/i.test(url)) return url.replace(/\/$/, "");
}

export class UnsupportedQuestion extends Error {}

export async function gatewayRequest(path: "bowl-analysis" | "feeding-insights" | "feeder-question" | "ai-settings", feeder: string, token: string,
  signal: AbortSignal, options: { days?: number; body?: Record<string, unknown> } = {}) {
  const origin = aiOrigin();
  if (!origin || !token || !uuid.test(feeder)) return;
  const { days, body } = options;
  const query = body ? "" : "?feeder_id=" + feeder + (days === undefined ? "" : "&days=" + days);
  const response = await fetch(`${origin}/${path}${query}`, {
    signal, redirect: "error", credentials: "omit", method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: body ? JSON.stringify({ ...body, feeder_id: feeder }) : undefined,
  });
  if (path === "feeder-question" && response.status === 422) throw new UnsupportedQuestion();
  if (response.ok && !response.redirected) return response.json();
}
