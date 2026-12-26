import type { CommandFeeder } from "./cloudCommands";
import { SCHEDULE_TIME } from "./pawplateApi";
import { formatScheduleTime } from "./upcomingFeeding";

const dayMs = 86_400_000;

function zonedClock(timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  return (instant: number) => {
    const fields = Object.fromEntries(formatter.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute);
  };
}

export function nextCloudFeeding(feeder: CommandFeeder | undefined, now: number) {
  let next: { at: number; bowlId: string; time: string; timezone: string } | undefined;
  for (const schedule of feeder?.feeding_schedules ?? []) {
    const time = schedule.local_time.slice(0, 5);
    if (!schedule.enabled || !SCHEDULE_TIME.test(time)) continue;
    let wallClock: ReturnType<typeof zonedClock>;
    try {
      wallClock = zonedClock(schedule.timezone);
    } catch {
      continue;
    }
    const wallDay = Math.floor(wallClock(now) / dayMs) * dayMs;
    const [hour, minute] = time.split(":").map(Number);
    for (let day = 0; day <= 7; day++) {
      const date = new Date(wallDay + day * dayMs);
      const weekday = date.getUTCDay() || 7;
      if (schedule.recurring_days && !schedule.recurring_days.includes(weekday)) continue;
      const dateKey = date.toISOString().slice(0, 10);
      if (feeder?.simulator_feed_requests.some((run) => run.schedule_id === schedule.id && run.schedule_day === dateKey)) continue;
      const slot = date.getTime() + (hour * 60 + minute) * 60_000;
      // Sample both sides of a possible clock change, then verify each candidate against the named time zone.
      let found = false;
      for (const sample of [slot - dayMs, slot, slot + dayMs]) {
        const at = slot - (wallClock(sample) - sample);
        if (at <= now || wallClock(at) !== slot) continue;
        found = true;
        if (next && at >= next.at) continue;
        next = { at, bowlId: schedule.bowl_id, time: formatScheduleTime(time), timezone: schedule.timezone };
      }
      if (found) break;
    }
  }
  return next;
}
