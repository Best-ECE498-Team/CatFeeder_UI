import { FeederSelector } from "../../components/FeederSelector";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FeederIcon, formatTime, ScreenHeading, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederButton, FeederCard } from "../../components/feederPrimitives";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { requestSimulatorRecovery, type TemperatureReading } from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";
import { cloudHealth, useCloudStatus, CHARGE_STATE, COOLING_STATE, FAULT_MESSAGES, formatTemperature, HEATER_STATE, POWER_SOURCE,
  THERMAL_FAULT, useFeederDiagnostics } from "../../state/useFeederDiagnostics";

export default function DiagnosticsScreen() {
  return useCloudWorkspace().local ? <LocalDiagnostics /> : <CloudDiagnostics />;
}

function CloudDiagnostics() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { from } = useLocalSearchParams<{ from?: string }>();
  const status = useCloudStatus();
  const row = status?.data?.[0];
  const { stale, temperaturesAreStale, powerIsFresh } = cloudHealth(row, status?.failed);
  const hardware = row?.details?.hardware;
  const thermal = hardware?.thermal;
  const power = hardware?.power;
  const monitor = row?.details?.faults;
  const reading = (sensor?: TemperatureReading) => sensor?.state === "fresh" && !temperaturesAreStale
    ? formatTemperature(sensor, false, true) : formatTemperature(sensor, temperaturesAreStale);
  const count = stale ? "Unconfirmed" : monitor?.active.length ? String(monitor.active.length) :
    monitor?.observed && hardware?.board_link === "online" ? "None" : "Not available";
  const board = hardware?.board_link;
  const faults = [...new Set([...(monitor?.active ?? []), ...(monitor?.last_reported ?? [])])];
  const [expanded, setExpanded] = useState(false);
  return <ScrollView style={design.page} contentContainerStyle={[design.container, styles.compact]} contentInsetAdjustmentBehavior="automatic">
    <ScreenHeading title="Diagnostics" leading={<Pressable accessibilityRole="button" accessibilityLabel="Back"
      style={styles.back} onPress={() => router.navigate(from === "settings" ? "/settings" : "/")}>
      <FeederIcon name="chevron-left" size={24} />
    </Pressable>} />
    <FeederSelector status={status} />
    {stale ? <Text style={design.error} accessibilityLiveRegion="polite">
      {row ? `Last reported ${formatTime(row.occurred_at)}` : status?.failed ? "Could not reach the cloud." : "No diagnostics reported."}
    </Text> : null}
    {faults.map((fault) => <Text key={fault} style={design.error}>{stale || !monitor?.active.includes(fault) ? "Last reported: " : ""}
      {FAULT_MESSAGES[fault]}</Text>)}
    <FeederCard style={[design.group, styles.card]}>
      <Reading status label="Feeder health" value={count === "None" && !faults.length ? "Normal" : faults.length ? "Check faults" : "Unconfirmed"} />
      <Reading status label="Board link" value={board ? `${board[0].toUpperCase() + board.slice(1)}${stale ? " (last reported)" : ""}` : "Not available"} last />
    </FeederCard>
    <FeederCard style={[design.card, styles.thermal]}>
      <View style={design.row}><FeederIcon name="snowflake" /><Text style={design.value}>Thermal</Text></View>
      <Reading compact label="Cooling 1 · Food surface" value={reading(thermal?.temperatures.cooling_1_food_ir)} />
      <Reading compact label="Cooling 2 · Food surface" value={reading(thermal?.temperatures.cooling_2_food_ir)} />
      <Reading compact label="Heating · Food surface" value={reading(thermal?.temperatures.serving_food_ir)} />
    </FeederCard>
    <Text accessibilityRole="header" style={design.groupTitle}>Hardware · NTC</Text>
    <FeederCard style={[design.card, styles.card]}>
      <Reading label="Heater" value={reading(hardware?.temperatures.heater_ntc)} />
      <Reading label="Coolers 1 / 2" value={`${reading(hardware?.temperatures.cooler_1_ntc)} / ${reading(hardware?.temperatures.cooler_2_ntc)}`} />
      <Reading label="Heatsinks 1 / 2" value={`${reading(thermal?.temperatures.heatsink_1_ntc)} / ${reading(thermal?.temperatures.heatsink_2_ntc)}`} last />
    </FeederCard>
    <FeederCard style={[design.group, styles.power]}>
      <View style={design.row}><FeederIcon name="battery" /><Text style={design.value}>Power</Text></View>
      <Reading compact label="Battery" value={power?.battery_percent == null ? "Not available" : `${power.battery_percent}%${powerIsFresh ? "" : " (stale)"}`} />
      <Reading compact label={powerIsFresh && power?.power_source === "wall" ? "Wall power" : "Power source"}
        value={power && powerIsFresh ? power.power_source === "wall" ? CHARGE_STATE[power.charge_state] : POWER_SOURCE[power.power_source] : "Not available"} />
      <View style={design.divider} />
      <Reading status label="Active faults" value={count} last />
    </FeederCard>
    <Text style={design.detail}>Recovery controls available locally.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
      style={[design.row, styles.reading]}>
      <Text style={[design.label, design.secondaryText, styles.grow]}>{expanded ? "Hide details" : "More diagnostics"}</Text>
      <FeederIcon name="chevron-right" size={16} />
    </Pressable>
    {expanded ? <FeederCard style={[design.card, styles.card]}>
      <Reading label="Last report" value={row ? formatTime(row.occurred_at) : "Not available"} />
      <Reading label="Modeled accessible surface" value={reading(thermal?.temperatures.accessible_surface)} />
      <Reading label="Bowl position" value={row?.details?.bowlPosition ? `Bowl ${row.details.bowlPosition}${stale ? " (last reported)" : ""}` : "Not available"} />
      <Reading label="Heater" value={thermal ? HEATER_STATE[temperaturesAreStale ? "unknown" : thermal.heater_state] : "Not available"} />
      <Reading label="Cooling" value={thermal ? COOLING_STATE[temperaturesAreStale ? "unknown" : thermal.cooling_state] : "Not available"} />
      <Reading label="Power source" value={power ? POWER_SOURCE[powerIsFresh ? power.power_source : "unknown"] : "Not available"} />
      <Reading label="Charge state" value={power && powerIsFresh ? CHARGE_STATE[power.charge_state] : "Not available"} last />
    </FeederCard> : null}
    <FeederButton accessibilityRole="button" variant="secondary" style={styles.group} onPress={status?.refresh}>
      <Text style={design.secondaryText}>Retry connection</Text>
    </FeederButton>
  </ScrollView>;
}

export function LocalDiagnostics() {
  const { design, styles } = useFeederStyles(makeStyles);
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
            <FeederButton accessibilityRole="button" style={design.button} disabled={isRecovering} onPress={() => void recover()}>
              <Text style={design.buttonText}>{isRecovering ? "Recovering…" : "Recover simulated feeder"}</Text>
            </FeederButton>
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
  const { design, styles } = useFeederStyles(makeStyles);
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <FeederCard style={[design.card, styles.card]}>{children}</FeederCard>
    </View>
  );
}

function Reading({ label, value, last, compact, status }: {
  label: string; value: string; last?: boolean; compact?: boolean; status?: boolean;
}) {
  const { design, styles } = useFeederStyles(makeStyles);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 360;
  return (
    <View style={[stacked ? styles.stack : design.row, !compact && styles.reading, !compact && !last && design.divider]}>
      <Text style={[status ? design.label : design.detail, !stacked && styles.grow]}>{label}</Text>
      <Text selectable style={[styles.readingValue, !stacked && styles.inlineValue,
        status && (["Online", "Normal", "None"].includes(value) ? design.secondaryText : design.error)]}>{value}</Text>
    </View>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  compact: { gap: 8 },
  thermal: { padding: 12, gap: 8 },
  power: { paddingTop: 12, paddingHorizontal: 12, gap: 7 },
  back: { width: 44, minHeight: 44, marginLeft: -10, marginRight: -12, alignItems: "center", justifyContent: "center" },
  health: { minHeight: 53, borderRadius: 16, backgroundColor: colors.mint, paddingHorizontal: 16, paddingVertical: 10 },
  warning: { backgroundColor: colors.peach },
  grow: { flex: 1 },
  faults: { gap: 8, padding: 12 },
  group: { marginTop: 10, gap: 6 },
  title: { color: colors.ink, fontWeight: "700", fontSize: 17 },
  card: { paddingHorizontal: 15 },
  reading: { minHeight: 42, paddingVertical: 7 },
  stack: { flexDirection: "column", gap: 2 },
  readingValue: { color: colors.ink, fontSize: 14, fontFamily: "Inter_600SemiBold" },
  inlineValue: { maxWidth: "56%", textAlign: "right" },
});
