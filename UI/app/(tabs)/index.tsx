import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ConnectionStatus } from "../../components/ConnectionStatus";
import { PI_API_BASE_URL } from "../../constants/api";
import { usePawPlate } from "../../state/PawPlateContext";
import {
  getConfidenceDisplayName,
  getFoodClassDisplayName,
  isSimulatorStatus,
  requestSimulatorRecovery,
  THERMAL_CHANNELS,
  type FoodDetectionResponse,
  type TemperatureReading,
} from "../../services/pawplateApi";
import type { BowlId } from "../../services/bowlStorageService";

const BOWL_IDS: BowlId[] = [1, 2, 3];
const STATUS_INTERVAL_MS = 2000;
const TEMPERATURE_FRESHNESS_MS = 5000;
const BOARD_LINK_LABELS = {
  online: "Online",
  unreachable: "Unreachable",
  unknown: "Unknown",
};
const HEATER_STATE = { idle: "Idle", heating: "Heating", cutoff: "Cut off", unknown: "Unknown" };
const COOLING_STATE = { cooling: "Cooling", holding: "Holding", unknown: "Unknown" };
const THERMAL_FAULT = {
  none: "No thermal faults reported",
  sensor_missing: "A temperature sensor is unavailable",
  overheat: "Simulated surface overheat. Heating cut off.",
  heat_failed: "Simulated serving temperature was not reached",
  unknown: "Current thermal status unavailable",
};
const FAULT_MESSAGES = {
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
const POWER_SOURCE = { wall: "Wall adapter", battery: "Backup battery", offline: "No feeder power", unknown: "Unknown" };
const CHARGE_STATE = { charging: "Charging", full: "Full", discharging: "Discharging", depleted: "Depleted", unknown: "Unknown" };

export default function HomeScreen() {
  const {
    bowlResults,
    connectionState,
    isStatusLoading,
    refreshStatus,
    status,
    statusError,
    statusTiming,
  } = usePawPlate();
  const [now, setNow] = useState(Date.now());
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");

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

  const recover = async () => {
    if (isRecovering) return;
    setIsRecovering(true);
    setRecoveryMessage("");
    try {
      const outcome = await requestSimulatorRecovery();
      setRecoveryMessage(outcome === "recovered" ? "Recovery confirmed. Interrupted feeds were not restarted." : "No fault required a reset.");
      await refreshStatus("poll");
    } catch (error) {
      setRecoveryMessage(error instanceof Error ? error.message : "Could not confirm recovery.");
    } finally {
      setIsRecovering(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <View style={styles.panelTitleContainer}>
            <Text style={styles.panelTitle}>{simulator ? "Simulator API" : "Feeder API"}</Text>
            <Text style={styles.caption}>{PI_API_BASE_URL}</Text>
          </View>
          <ConnectionStatus state={connectionState} isLoading={isStatusLoading} />
        </View>

        {statusError ? <Text style={styles.errorText}>{statusError}</Text> : null}

        {status ? (
          <View style={styles.statusRows}>
            <StatusRow label="Device" value={status.device} />
            {!simulator ? <StatusRow label="Raspberry Pi" value={status.raspberry_pi_ip || "Not available"} /> : null}
            <StatusRow
              label="Last updated"
              value={formatTimestamp(status.timestamp)}
            />
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryButton,
            pressed ? styles.buttonPressed : null,
            isStatusLoading ? styles.buttonDisabled : null,
          ]}
          onPress={() => void refreshStatus()}
          disabled={isStatusLoading}
        >
          <Text style={styles.primaryButtonText}>
            {isStatusLoading ? "Checking..." : "Refresh Connection"}
          </Text>
        </Pressable>
      </View>

      {faults ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Simulator faults</Text>
          <View accessibilityLiveRegion="polite">
            {faultStatusIsStale ? <Text style={styles.caption}>Current fault status is unavailable. Showing last reported faults.</Text> : null}
            {!faultStatusIsStale && faults.active.map((fault) => <Text key={fault} style={styles.errorText}>{FAULT_MESSAGES[fault]}</Text>)}
            {lastReportedFaults.map((fault) => <Text key={fault} style={styles.errorText}>Last reported: {FAULT_MESSAGES[fault]}</Text>)}
            {!faultStatusIsStale && faults.active.length > 0 && !faults.observed ? (
              <Text style={styles.caption}>Some controller diagnostics are unavailable.</Text>
            ) : null}
            {!faultStatusIsStale && !faults.active.length ? (
              <Text style={styles.caption}>{faults.observed ? "No active simulator faults." : "Waiting for controller diagnostics."}</Text>
            ) : null}
          </View>
          {!faultStatusIsStale && faults.can_recover ? (
            <Pressable accessibilityRole="button" style={styles.primaryButton} disabled={isRecovering} onPress={() => void recover()}>
              <Text style={styles.primaryButtonText}>{isRecovering ? "Recovering…" : "Recover simulated feeder"}</Text>
            </Pressable>
          ) : null}
          {recoveryMessage ? <Text accessibilityLiveRegion="polite" style={styles.caption}>{recoveryMessage}</Text> : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Bowl Overview</Text>
        {BOWL_IDS.map((bowlId) => (
          <BowlSummary
            key={bowlId}
            bowlId={bowlId}
            detection={bowlResults[bowlId]}
          />
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Feeder Hardware</Text>
        <View style={styles.hardwareGrid}>
          <HardwareRow label="API status" value={apiLink} />
          <HardwareRow label={simulator ? "Simulated controller link" : "STM32 board link"} value={boardLink} />
          <HardwareRow
            label="Heater NTC temperature"
            value={formatTemperature(hardware?.temperatures.heater_ntc, temperaturesAreStale)}
          />
          <HardwareRow
            label="Cooler 1 NTC temperature"
            value={formatTemperature(hardware?.temperatures.cooler_1_ntc, temperaturesAreStale)}
          />
          <HardwareRow
            label="Cooler 2 NTC temperature"
            value={formatTemperature(hardware?.temperatures.cooler_2_ntc, temperaturesAreStale)}
          />
          <HardwareRow label="Tray position" value="Not available" />
          {!power ? <HardwareRow label="Battery level" value="Not available" /> : null}
          <HardwareRow label="Heater state"
            value={thermal ? HEATER_STATE[temperaturesAreStale ? "unknown" : thermal.heater_state] : "Awaiting integration"} />
          <HardwareRow label="Cooler state"
            value={thermal ? COOLING_STATE[temperaturesAreStale ? "unknown" : thermal.cooling_state] : "Awaiting integration"} />
          <HardwareRow label="Door position" value="Not available" />
          <HardwareRow label="Bowl-lift state" value="Not available" />
        </View>
      </View>
      {power ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Simulated power monitoring</Text>
          {!faults && powerWarning ? <Text accessibilityLiveRegion="polite" style={styles.caption}>{powerWarning}</Text> : null}
          <View style={styles.hardwareGrid}>
            <HardwareRow label="Power source" value={POWER_SOURCE[powerIsFresh ? power.power_source : "unknown"]} />
            <HardwareRow label="Battery level" value={batteryLevel} />
            <HardwareRow label="Battery state" value={CHARGE_STATE[powerIsFresh ? power.charge_state : "unknown"]} />
          </View>
        </View>
      ) : null}
      {thermal ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Simulated thermal monitoring</Text>
          {!faults ? <Text accessibilityLiveRegion="polite" style={styles.caption}>
            {THERMAL_FAULT[temperaturesAreStale ? "unknown" : thermal.fault]}
          </Text> : null}
          <View style={styles.hardwareGrid}>
            {THERMAL_CHANNELS.map(([name, label]) => (
              <HardwareRow key={name} label={label} value={formatTemperature(thermal.temperatures[name], temperaturesAreStale)} />
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function BowlSummary({
  bowlId,
  detection,
}: {
  bowlId: BowlId;
  detection: FoodDetectionResponse | null;
}) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryTitle}>Bowl {bowlId}</Text>
      {detection ? (
        <>
          <Text style={styles.summaryValue}>
            {getFoodClassDisplayName(detection.analysis.foodClass)}
          </Text>
          <Text style={styles.caption}>
            {getConfidenceDisplayName(detection.analysis.confidence)}
          </Text>
          <Text style={styles.caption}>
            Last scan: {formatTimestamp(detection.capturedAt)}
          </Text>
        </>
      ) : (
        <Text style={styles.caption}>No scan saved yet.</Text>
      )}
    </View>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={styles.statusValue}>{value}</Text>
    </View>
  );
}

function HardwareRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.hardwareRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={styles.statusValue}>{value}</Text>
    </View>
  );
}

function formatTemperature(reading: TemperatureReading | undefined, stale: boolean) {
  if (!reading || reading.state === "unavailable") return "Not available";
  const state = stale ? "stale" : reading.state;
  return `${reading.celsius} °C (${state})`;
}

function formatTimestamp(timestamp: string) {
  const date = new Date(timestamp);

  if (!timestamp || Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: "#ffffff",
    gap: 24,
  },
  panel: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#f9fafb",
    gap: 16,
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  panelTitleContainer: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  panelTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f2937",
  },
  caption: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: "#6b7280",
    flexShrink: 1,
  },
  errorText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#b91c1c",
  },
  statusRows: {
    gap: 10,
  },
  statusRow: {
    gap: 4,
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6b7280",
  },
  statusValue: {
    fontSize: 16,
    color: "#1f2937",
  },
  primaryButton: {
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "#4aa9a3",
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  buttonPressed: {
    opacity: 0.75,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1f2937",
  },
  summaryCard: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#ffffff",
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1f2937",
  },
  summaryValue: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: "800",
    color: "#2f7f79",
  },
  hardwareGrid: {
    gap: 10,
  },
  hardwareRow: {
    padding: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#f9fafb",
    gap: 4,
  },
});
