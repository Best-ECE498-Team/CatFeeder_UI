"""Consolidated simulator diagnostics and recovery outcomes."""

from fastapi import HTTPException

from temperature_telemetry import parse_status_reply


def report_faults(hardware):
    thermal = hardware.get("thermal", {}).get("fault", "unknown")
    power = hardware.get("power", {})
    source = power.get("power_source", "unknown")
    actuator = hardware.get("actuator", "unknown")
    board = hardware["board_link"]
    faults = []
    if source == "offline":
        faults.append("power_lost")
    elif board == "unreachable":
        faults.append("communication_lost")
    elif board == "online" and actuator != "unknown" and thermal == "unknown" and hardware.get("sample_age_ms") is not None:
        faults.append("thermal_telemetry_lost")
    if actuator == "jammed":
        faults.append("actuator_jammed")
    if thermal not in ("none", "unknown"):
        faults.append(thermal)
    if (source == "battery" and power["battery_percent"] <= 20):
        faults.append("battery_low")
    elif source == "wall" and power["battery_percent"] is None:
        faults.append("battery_monitor_unavailable")
    return {
        "active": faults,
        "last_reported": [fault for fault in hardware.get("last_latched_faults", []) if fault not in faults],
        "observed": board == "online" and actuator != "unknown" and thermal != "unknown" and source != "unknown",
        "can_recover": board == "online" and (actuator == "jammed" or thermal == "overheat"),
    }


def recover_feeder(uart):
    def parse(line, rid):
        return parse_status_reply(line, rid, b"SIM_RECOVERY", (b"recovered", b"clear", b"busy", b"cooling"))

    exchange = uart.exchange("SIM_RECOVER", parse)
    if exchange is None:
        raise HTTPException(503, "Recovery could not be confirmed. Check the simulator connection.")
    outcome = exchange[0]
    if outcome == "busy":
        raise HTTPException(409, "Wait for the simulated operation to stop before recovering.")
    if outcome == "cooling":
        raise HTTPException(409, "The simulated heater must cool before recovery.")
    return {"outcome": outcome}
