import type { SimulatorSchedules } from "./pawplateApi";

export function formatScheduleTime(time: string) {
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
}

export function nextFeeding(snapshot: SimulatorSchedules | null, now: number) {
  if (!snapshot) return null;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: snapshot.timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    return null;
  }
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const day = `${date.year}-${date.month}-${date.day}`;
  const currentTime = `${date.hour}:${date.minute}`;
  const enabled = snapshot.schedules.filter((item) => item.enabled)
    .sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
  const today = enabled.find((item) => item.time > currentTime &&
    !snapshot.runs.some((run) => run.schedule_id === item.id && run.day === day));
  const upcoming = today ?? enabled[0];
  return upcoming ? { bowlId: upcoming.bowl_id, time: formatScheduleTime(upcoming.time), day: today ? "Today" : "Tomorrow" } : null;
}
