import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

import { usePawPlate } from "./PawPlateContext";
import { isSimulatorStatus, type TemperatureReading } from "../services/pawplateApi";

const STATUS_INTERVAL_MS = 2000;
const TEMPERATURE_FRESHNESS_MS = 5000;
const BOARD_LINK_LABELS = {
  online: "Online",
  unreachable: "Unreachable",
  unknown: "Unknown",
};
export const HEATER_STATE = { idle: "Idle", heating: "Heating", cutoff: "Cut off", unknown: "Unknown" };
export const COOLING_STATE = { cooling: "Cooling", holding: "Holding", unknown: "Unknown" };
export const THERMAL_FAULT = {
  none: "No thermal faults reported",
  sensor_missing: "A temperature sensor is unavailable",
  overheat: "Simulated surface overheat. Heating cut off.",
  heat_failed: "Simulated serving temperature was not reached",
  unknown: "Current thermal status unavailable",
};
export const FAULT_MESSAGES = {
  communication_lost: "Controller connection lost. Unconfirmed operations will not restart automatically.",
  thermal_telemetry_lost: "Thermal readings are unavailable. Controller diagnostics are still reachable.",
  actuator_jammed: "Simulated lift jammed. Recover the feeder before scanning or feeding.",
  sensor_missing: THERMAL_FAULT.sensor_missing,
  overheat: THERMAL_FAULT.overheat,
  heat_failed: THERMAL_FAULT.heat_failed,
  power_lost: "Backup battery depleted. The simulated feeder is offline.",
  battery_low: "Backup battery is low.",
  battery_monitor_unavailable: "Battery monitor unavailable.",
};
export const POWER_SOURCE = { wall: "Wall adapter", battery: "Backup battery", offline: "No feeder power", unknown: "Unknown" };
export const CHARGE_STATE = { charging: "Charging", full: "Full", discharging: "Discharging", depleted: "Depleted", unknown: "Unknown" };

export function useFeederDiagnostics() {
  const { status, statusTiming, statusError, refreshStatus } = usePawPlate();
  const [now, setNow] = useState(Date.now());

  useFocusEffect(useCallback(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const poll = () => {
      setNow(Date.now());
      void refreshStatus("poll");
    };
    const updatePolling = (state: typeof AppState.currentState) => {
      clearInterval(interval);
      if (state === "active") {
        poll();
        interval = setInterval(poll, STATUS_INTERVAL_MS);
      }
    };
    const subscription = AppState.addEventListener("change", updatePolling);
    updatePolling(AppState.currentState);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [refreshStatus]));

  const hardware = status?.hardware;
  const simulator = isSimulatorStatus(status);
  const thermal = hardware?.thermal;
  const power = hardware?.power;
  const faults = status?.fault_monitor;
  const elapsed = statusTiming
    ? Math.max(0, now - statusTiming.startedAt, statusTiming.receivedAt - statusTiming.startedAt)
    : 0;
  const apiLink = statusError ? "Unreachable" : status ? "Reachable" : "Unknown";
  let boardLink = "Unknown";
  if (statusError) boardLink = "Unknown (API unreachable)";
  else if (hardware && elapsed <= TEMPERATURE_FRESHNESS_MS) {
    boardLink = BOARD_LINK_LABELS[hardware.board_link];
  }
  const temperaturesAreStale = Boolean(statusError) || hardware?.board_link !== "online" ||
    hardware.sample_age_ms === null || hardware.sample_age_ms + elapsed > TEMPERATURE_FRESHNESS_MS;
  const powerIsFresh = !statusError && power?.state === "fresh" && power.sample_age_ms !== null &&
    power.sample_age_ms + elapsed <= TEMPERATURE_FRESHNESS_MS;
  const batteryLevel = power?.battery_percent != null ? `${power.battery_percent}%${powerIsFresh ? "" : " (stale)"}` : "Not available";
  const powerWarning = powerIsFresh && power.power_source === "offline" ? "Backup battery depleted. The simulated feeder is offline."
    : powerIsFresh && power.power_source === "battery" && power.battery_percent !== null && power.battery_percent <= 20
      ? "Backup battery is low."
      : powerIsFresh && power.battery_percent === null ? "Battery monitor unavailable." : "";
  const faultStatusIsStale = Boolean(statusError) || elapsed > TEMPERATURE_FRESHNESS_MS;
  const lastReportedFaults = faultStatusIsStale
    ? [...(faults?.active ?? []), ...(faults?.last_reported ?? [])]
    : faults?.last_reported ?? [];

  return { now, simulator, hardware, thermal, power, faults, apiLink, boardLink, temperaturesAreStale,
    powerIsFresh, batteryLevel, powerWarning, faultStatusIsStale, lastReportedFaults };
}

export function formatTemperature(reading: TemperatureReading | undefined, stale: boolean, compact = false) {
  if (!reading || reading.state === "unavailable") return compact ? "—" : "Not available";
  const state = stale ? "stale" : reading.state;
  if (compact) return state === "fresh" ? `${reading.celsius}°C` : "Stale";
  return `${reading.celsius} °C (${state})`;
}
