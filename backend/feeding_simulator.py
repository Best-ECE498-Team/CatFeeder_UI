"""Software model of the §3.3.5 serving sequence used only by the PTY simulator."""

import re
from time import monotonic

from temperature_telemetry import frame
from thermal_simulator import HEAT_SECONDS, SERVING_TARGET

FEED_ID = r"[a-z0-9-]{8,32}"
FEED_PHASES = ("index", "heat", "open", "lift", "dwell", "lower", "close")
FEED_TERMINAL = ("complete", "heat_fault", "interlock", "power_lost", "actuator_fault", "sensor_fault")


class FeedingCycle:
    def __init__(self, scenario, clock=monotonic, thermal=None, *, inject_jam=False):
        self.scenario = scenario
        self.clock = clock
        self.thermal = thermal
        self.inject_jam = inject_jam
        self.jammed = False
        self.request_id = None
        self.bowl = None
        self.phase = None
        self.door_open = self.raised = False

    def can_index(self):
        return not self.jammed and not self.door_open and not self.raised and self.phase not in FEED_PHASES

    def interrupt_power(self):
        if self.phase in FEED_PHASES:
            self.phase = "power_lost"

    def rehome(self):
        if not self.jammed:
            self.raised = False
            self.door_open = False

    def recover(self):
        if self.phase in FEED_PHASES:
            return "busy"
        if self.thermal is not None and not self.thermal.ready_to_reset():
            return "cooling"
        if not self.jammed and (self.thermal is None or not self.thermal.overheat):
            return "clear"
        self.jammed = False
        self.rehome()
        if self.thermal is not None:
            self.thermal.reset()
        return "recovered"

    def start(self, request_id, bowl):
        self.advance()
        if self.request_id == request_id:
            return self.phase if self.bowl == bowl else "interlock"
        if self.jammed:
            return "actuator_fault"
        if not self.can_index():
            return "interlock"
        self.request_id, self.bowl = request_id, bowl
        self.food_celsius = 4
        self.phase = "index"
        self.deadline = self.clock() + 0.25
        return self.phase

    def advance(self, now=None):
        now = self.clock() if now is None else now
        while self.phase in FEED_PHASES and now >= self.deadline:
            phase = self.phase
            if phase in ("index", "heat") and (self.door_open or self.raised):
                self.phase = "interlock"
            elif phase in ("index", "heat") and self.thermal is not None and not self.thermal.serving_sensor_available():
                self.phase = "sensor_fault"
            elif phase == "index" and self.thermal is not None and self.thermal.overheat:
                self.phase = "heat_fault"
            elif phase == "heat" and (self.scenario == "heat-fault" or
                                      (self.thermal is not None and not self.thermal.finish_heating())):
                self.phase = "heat_fault"
            elif phase in ("lift", "lower") and not self.door_open:
                self.phase = "interlock"
            elif phase == "close" and self.raised:
                self.phase = "interlock"
            elif phase == "lower" and self.inject_jam:
                self.inject_jam = False
                self.jammed = True
                self.phase = "actuator_fault"
            elif phase == "close":
                self.door_open = False
                self.phase = "complete"
            else:
                if phase == "heat":
                    self.food_celsius = SERVING_TARGET
                if phase == "open":
                    self.door_open = True
                if phase in ("lift", "lower"):
                    self.raised = phase == "lift"
                self.phase = FEED_PHASES[FEED_PHASES.index(phase) + 1]
                self.deadline += {"heat": HEAT_SECONDS if self.thermal is not None else 0.75,
                                  "dwell": 1.0}.get(self.phase, 0.25)

    def reply(self, rid, token, bowl):
        if not re.fullmatch(FEED_ID, token):
            return b""
        if bowl is not None:
            phase = self.start(token, bowl)
        elif token == self.request_id:
            self.advance()
            bowl, phase = self.bowl, self.phase
        else:
            return b""
        return frame(f"1,SIM_FEED_STATE,{rid},{token},{bowl},{phase}")
