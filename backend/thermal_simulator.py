"""Compressed thermal behavior for the simulator, with no physical outputs."""

from time import monotonic

SERVING_TARGET = 38
SURFACE_LIMIT = 42
HEAT_SECONDS = 3.25
RESET_COOLDOWN = 2
SENSOR_RECOVERY = 7


class ThermalSimulator:
    def __init__(self, scenario, clock=monotonic):
        self.scenario = scenario
        self.clock = clock
        self.started = clock()
        self.overheat = False
        self.overheat_at = None
        self.inject_overheat = scenario == "overheat"

    def finish_heating(self):
        if self.inject_overheat:
            self.inject_overheat = False
            self.overheat = True
            self.overheat_at = self.clock()
        return not self.overheat

    def serving_sensor_available(self):
        return self.scenario != "sensor-fault" or self.clock() - self.started >= SENSOR_RECOVERY

    def ready_to_reset(self):
        return not self.overheat or self.clock() - self.overheat_at >= RESET_COOLDOWN

    def reset(self):
        self.overheat = False

    def snapshot(self, cycle, poll):
        cooling_1 = max(4, 18 - int((self.clock() - self.started) * 4))
        cooling_2 = max(5, cooling_1 + 1)
        heating = cycle.phase == "heat"
        if heating:
            progress = min(1, max(0, 1 - (cycle.deadline - self.clock()) / HEAT_SECONDS))
            food = round(4 + (SERVING_TARGET - 4) * progress)
        elif cycle.phase in ("open", "lift", "dwell", "lower", "close", "complete"):
            food = cycle.food_celsius
        else:
            food = 4

        plate = food + 3
        surface = food + 2
        heater = "heating" if heating else "idle"
        fault = "none"
        if self.overheat:
            plate, surface = ((SURFACE_LIMIT + 1, SURFACE_LIMIT - 2) if self.ready_to_reset()
                              else (SURFACE_LIMIT + 4, SURFACE_LIMIT + 1))
            heater, fault = "cutoff", "overheat"
        elif cycle.phase == "heat_fault" and self.overheat_at is None:
            heater, fault = "cutoff", "heat_failed"

        cooling = "holding" if cooling_1 < 6 and cooling_2 < 6 else "cooling"
        missing = self.scenario == "faults" and poll == 2
        serving_missing = not self.serving_sensor_available()
        if (missing or serving_missing) and fault == "none":
            fault = "sensor_missing"
        return (plate, cooling_1 - 2, cooling_2 - 2, 37, 38, None if serving_missing else food, cooling_1,
                None if missing else cooling_2, surface), heater, cooling, fault
