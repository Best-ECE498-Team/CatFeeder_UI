import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

import { CLOUD_STATUS_MAX_AGE, isCloudStatusFresh, loadCloudStatus, type CloudStatusRow } from "../services/cloudTelemetry";
import { useCloudTelemetry } from "./useCloudTelemetry";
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

// Expire cached readings even when the next poll is still in flight.
export function useCloudStatus() {
  const status = useCloudTelemetry(loadCloudStatus);
  const row = status?.data?.[0];
  const [, updateAge] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!row || !isCloudStatusFresh(row)) return;
    const hardware = row.details?.hardware;
    const ages = [CLOUD_STATUS_MAX_AGE];
    for (const age of [hardware?.sample_age_ms, hardware?.power?.sample_age_ms]) {
      if (age != null) ages.push(TEMPERATURE_FRESHNESS_MS - age);
    }
    const elapsed = Date.now() - Date.parse(row.occurred_at);
    const timers = [...new Set(ages)].filter((age) => age >= elapsed)
      .map((age) => setTimeout(() => updateAge((value) => value + 1), age - elapsed + 1));
    return () => timers.forEach(clearTimeout);
  }, [row]));
  return status;
}

export function cloudHealth(row?: CloudStatusRow, failed = false) {
  const stale = !isCloudStatusFresh(row, failed);
  const hardware = row?.details?.hardware;
  const power = hardware?.power;
  const elapsed = row ? Math.max(0, Date.now() - Date.parse(row.occurred_at)) : 0;
  const temperaturesAreStale = stale || hardware?.board_link !== "online" || hardware.sample_age_ms === null ||
    hardware.sample_age_ms + elapsed > TEMPERATURE_FRESHNESS_MS;
  const powerIsFresh = !stale && power?.state === "fresh" && power.sample_age_ms !== null &&
    power.sample_age_ms + elapsed <= TEMPERATURE_FRESHNESS_MS;
  return { stale, temperaturesAreStale, powerIsFresh };
}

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
