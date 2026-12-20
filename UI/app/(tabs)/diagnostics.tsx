import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, design, FeederIcon, ScreenHeading } from "../../components/feederDesign";
import { requestSimulatorRecovery } from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";
import { CHARGE_STATE, COOLING_STATE, FAULT_MESSAGES, formatTemperature, HEATER_STATE, POWER_SOURCE,
  THERMAL_FAULT, useFeederDiagnostics } from "../../state/useFeederDiagnostics";

export default function DiagnosticsScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { refreshStatus, status } = usePawPlate();
  const { simulator, hardware, thermal, power, faults, apiLink, boardLink, temperaturesAreStale,
    powerIsFresh, batteryLevel, powerWarning, faultStatusIsStale, lastReportedFaults } = useFeederDiagnostics();
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const recovering = useRef(false);

  const recover = async () => {
    if (recovering.current || faultStatusIsStale || !faults?.can_recover) return;
    recovering.current = true;
    setIsRecovering(true);
    setRecoveryMessage("");
    try {
      const outcome = await requestSimulatorRecovery();
      setRecoveryMessage(outcome === "recovered"
        ? "Recovery confirmed. Interrupted feeds were not restarted." : "No fault required a reset.");
      await refreshStatus("poll");
    } catch (error) {
      setRecoveryMessage(error instanceof Error ? error.message : "Could not confirm recovery.");
    } finally {
      recovering.current = false;
      setIsRecovering(false);
    }
  };

  const active = faultStatusIsStale ? [] : faults?.active ?? [];
  const healthy = !faultStatusIsStale && faults?.observed && !active.length && !lastReportedFaults.length;
  const healthLabel = faultStatusIsStale ? "Current fault status is unavailable" : active.length ? "Active simulator faults" :
    healthy ? "No active faults" : faults ? "Waiting for controller diagnostics" : "Fault monitor unavailable";
  const heater = thermal ? HEATER_STATE[temperaturesAreStale ? "unknown" : thermal.heater_state] : "Not available";
  const cooler = thermal ? COOLING_STATE[temperaturesAreStale ? "unknown" : thermal.cooling_state] : "Not available";

  return (
    <ScrollView style={design.page} contentContainerStyle={design.container}>
      <ScreenHeading title="Diagnostics" simulator={simulator} leading={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" style={styles.back}
          onPress={() => router.navigate(from === "settings" ? "/settings" : "/")}>
          <FeederIcon name="chevron-left" size={24} />
        </Pressable>
      } />
      <View style={[design.row, styles.health, !healthy && styles.warning]} accessibilityLiveRegion="polite">
        {healthy ? <FeederIcon name="health" /> : null}
        <Text style={[design.text, styles.grow]}>{healthLabel}</Text>
        <Text style={design.value}>{boardLink}</Text>
      </View>
      {active.length || lastReportedFaults.length || recoveryMessage || faults?.can_recover || (!faults && (powerWarning || thermal)) ? (
        <View style={styles.faults} accessibilityLiveRegion="polite">
          {active.map((fault) => <Text key={fault} style={design.error}>{FAULT_MESSAGES[fault]}</Text>)}
          {[...new Set(lastReportedFaults)].filter((fault) => !active.includes(fault)).map((fault) =>
            <Text key={fault} style={design.error}>Last reported: {FAULT_MESSAGES[fault]}</Text>)}
          {active.length > 0 && !faults?.observed ? <Text style={design.muted}>Some controller diagnostics are unavailable.</Text> : null}
          {!faults && thermal ? <Text style={design.muted}>{THERMAL_FAULT[temperaturesAreStale ? "unknown" : thermal.fault]}</Text> : null}
          {!faults && powerWarning ? <Text style={design.error}>{powerWarning}</Text> : null}
          {!faultStatusIsStale && faults?.can_recover ? (
            <Pressable accessibilityRole="button" style={design.button} disabled={isRecovering} onPress={() => void recover()}>
              <Text style={design.buttonText}>{isRecovering ? "Recovering…" : "Recover simulated feeder"}</Text>
            </Pressable>
          ) : null}
          {recoveryMessage ? <Text style={design.muted}>{recoveryMessage}</Text> : null}
        </View>
      ) : null}

      <Readings title="Food surface · IR">
        <Reading label="Serving food surface (IR)" value={formatTemperature(thermal?.temperatures.serving_food_ir, temperaturesAreStale)} />
        <Reading label="Cooling 1 food surface (IR)" value={formatTemperature(thermal?.temperatures.cooling_1_food_ir, temperaturesAreStale)} />
        <Reading label="Cooling 2 food surface (IR)" value={formatTemperature(thermal?.temperatures.cooling_2_food_ir, temperaturesAreStale)} last />
      </Readings>
      <Readings title="Hardware · NTC">
        <Reading label="Heater NTC temperature" value={formatTemperature(hardware?.temperatures.heater_ntc, temperaturesAreStale)} />
        <Reading label="Coolers 1 / 2" value={`${formatTemperature(hardware?.temperatures.cooler_1_ntc, temperaturesAreStale)} / ${formatTemperature(hardware?.temperatures.cooler_2_ntc, temperaturesAreStale)}`} />
        <Reading label="Heatsinks 1 / 2" value={`${formatTemperature(thermal?.temperatures.heatsink_1_ntc, temperaturesAreStale)} / ${formatTemperature(thermal?.temperatures.heatsink_2_ntc, temperaturesAreStale)}`} last />
      </Readings>
      <Readings title="Feeder state">
        <Reading label="Heater / Cooler" value={`${heater} / ${cooler}`} />
        <Reading label="Modeled accessible surface" value={formatTemperature(thermal?.temperatures.accessible_surface, temperaturesAreStale)} />
        <Reading label="Power" value={power ? `${POWER_SOURCE[powerIsFresh ? power.power_source : "unknown"]} · ${batteryLevel} · ${CHARGE_STATE[powerIsFresh ? power.charge_state : "unknown"]}` : "Not available"} last />
      </Readings>
      <Readings title="Connection">
        <Reading label="API status" value={apiLink} />
        <Reading label={simulator ? "Simulated controller link" : "STM32 board link"} value={boardLink} last={!status} />
        {status ? <Reading label="Device" value={status.device} last={simulator} /> : null}
        {status && !simulator ? <Reading label="Raspberry Pi" value={status.raspberry_pi_ip || "Not available"} last /> : null}
      </Readings>
    </ScrollView>
  );
}

function Readings({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <View style={[design.card, styles.card]}>{children}</View>
    </View>
  );
}

function Reading({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[design.row, styles.reading, !last && design.divider]}>
      <Text style={[design.muted, styles.grow]}>{label}</Text>
      <Text style={styles.readingValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { width: 44, minHeight: 44, marginLeft: -10, marginRight: -12, alignItems: "center", justifyContent: "center" },
  health: { minHeight: 53, borderRadius: 16, backgroundColor: colors.mint, paddingHorizontal: 16, paddingVertical: 10 },
  warning: { backgroundColor: colors.peach },
  grow: { flex: 1 },
  faults: { gap: 8, padding: 12 },
  group: { marginTop: 25, gap: 10 },
  title: { color: colors.ink, fontWeight: "700", fontSize: 17 },
  card: { paddingHorizontal: 15 },
  reading: { minHeight: 42, paddingVertical: 7 },
  readingValue: { maxWidth: "56%", color: colors.ink, fontSize: 14, fontWeight: "600", textAlign: "right" },
});
