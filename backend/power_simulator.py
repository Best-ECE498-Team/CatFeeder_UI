"""Time-compressed wall adapter, backup battery, and BMS for the simulator."""

from time import monotonic

WALL_LOSS = 3
BATTERY_EMPTY = 13
WALL_RECOVERY = 20


class PowerSimulator:
    def __init__(self, scenario, clock=monotonic):
        self.scenario = scenario
        self.clock = clock
        self.started = clock()

    def snapshot(self, now):
        elapsed = max(0, now - self.started)
        if self.scenario == "bms-fault":
            return "wall", None, "unknown"
        if self.scenario == "outage" and WALL_LOSS <= elapsed < WALL_RECOVERY:
            if elapsed >= BATTERY_EMPTY:
                return "offline", 0, "depleted"
            return "battery", max(1, 100 - int((elapsed - WALL_LOSS) * 10)), "discharging"
        level = (int((elapsed - WALL_RECOVERY) * 12.5)
                 if self.scenario == "outage" and elapsed >= WALL_RECOVERY else 80 + int(elapsed * 8))
        return "wall", min(level, 100), "full" if level >= 100 else "charging"

    def depletion_since(self, previous, now):
        if (self.scenario == "outage" and previous < self.started + WALL_RECOVERY and
                now >= self.started + BATTERY_EMPTY):
            return self.started + BATTERY_EMPTY
