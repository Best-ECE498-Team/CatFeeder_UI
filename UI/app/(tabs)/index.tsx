import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { colors, design, FeederIcon, foodLabel, formatTime, PawPlateCat, ScreenHeading } from "../../components/feederDesign";
import { CloudStatus } from "../../components/CloudTelemetry";
import { loadCloudStatus } from "../../services/cloudTelemetry";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";
import { getSimulatorSchedules, type SimulatorSchedules } from "../../services/pawplateApi";
import { nextFeeding } from "../../services/upcomingFeeding";
import { usePawPlate } from "../../state/PawPlateContext";
import { FAULT_MESSAGES, formatTemperature, THERMAL_FAULT, useFeederDiagnostics } from "../../state/useFeederDiagnostics";

const bowls = [1, 2, 3] as const;

export default function HomeScreen() {
  const cloudStatus = useCloudTelemetry(loadCloudStatus);
  const { bowlResults, connectionState, status, statusError, refreshStatus, isStatusLoading, refreshSimulatorDetections } = usePawPlate();
  const { now, simulator, hardware, thermal, faults, temperaturesAreStale, batteryLevel,
    powerIsFresh, powerWarning, faultStatusIsStale, lastReportedFaults } = useFeederDiagnostics();
  const [snapshot, setSnapshot] = useState<SimulatorSchedules | null>(null);
  const [scheduleError, setScheduleError] = useState(false);
  const [scheduleRefresh, setScheduleRefresh] = useState(0);
  const { width, fontScale } = useWindowDimensions();
  const hasSchedules = status?.scheduled_feeding === "simulator";
  const hasBowlResults = status?.food_detection === "simulator";
  useFocusEffect(useCallback(() => {
    if (hasBowlResults) void refreshSimulatorDetections();
  }, [hasBowlResults, refreshSimulatorDetections, scheduleRefresh]));

  useFocusEffect(useCallback(() => {
    let current = true;
    if (hasSchedules) {
      setSnapshot(null);
      setScheduleError(false);
      void getSimulatorSchedules().then((value) => {
        if (current) setSnapshot(value);
      }, () => {
        if (current) setScheduleError(true);
      });
    }
    return () => { current = false; };
  }, [hasSchedules, scheduleRefresh]));

  const upcoming = hasSchedules && !statusError ? nextFeeding(snapshot, now) : null;
  const activeFaults = faultStatusIsStale ? [] : faults?.active ?? [];
  const thermalWarning = !faults && !temperaturesAreStale && thermal &&
    thermal.fault !== "unknown" && thermal.fault !== "none" ? THERMAL_FAULT[thermal.fault] : "";
  const healthy = connectionState === "connected" && !statusError && !faultStatusIsStale &&
    hardware?.board_link === "online" && faults?.observed && !activeFaults.length && !lastReportedFaults.length;
  const headline = statusError ? "API unreachable" : connectionState === "connected" ? "Connected" :
    connectionState === "connecting" ? "Connecting" : status ? "Feeder disconnected" : "Connection unknown";
  const cooling1 = formatTemperature(thermal?.temperatures.cooling_1_food_ir ?? hardware?.temperatures.cooler_1_ntc, temperaturesAreStale, true);
  const cooling2 = formatTemperature(thermal?.temperatures.cooling_2_food_ir ?? hardware?.temperatures.cooler_2_ntc, temperaturesAreStale, true);
  const food = upcoming ? bowlResults[upcoming.bowlId] : null;

  return (
    <ScrollView style={design.page} contentContainerStyle={design.container}
      refreshControl={<RefreshControl refreshing={isStatusLoading} onRefresh={() => {
        setScheduleRefresh((current) => current + 1);
        void refreshStatus();
      }} />}>
      <ScreenHeading title="PawPlate" simulator={simulator} leading={<FeederIcon name="paw" size={29} />} />
      <View style={styles.hero}>
        <View style={styles.heroCopy}>
          <View style={design.row}>
            {healthy ? <FeederIcon name="connection-check" size={17} /> : null}
            <Text style={styles.health} accessibilityLiveRegion="polite">
              {headline}{healthy ? " · No faults" : activeFaults.length ? " · Faults active" : ""}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="View feeding schedule"
            onPress={() => router.navigate("/schedule")} style={[design.row, styles.nextLink]}>
            <Text style={styles.health}>Next feeding</Text>
            <FeederIcon name="view-bowls" size={18} />
          </Pressable>
          <Text style={[styles.nextTime, !upcoming && styles.noMeal]}>{upcoming?.time ??
            (scheduleError || statusError ? "Unavailable" : snapshot && hasSchedules ? "No enabled schedules" :
              hasSchedules ? "Loading…" : "Unavailable")}</Text>
          {upcoming ? <Text style={design.text}>
            {`${upcoming.day} · Bowl ${upcoming.bowlId}${food ? " · " + foodLabel(food.analysis.foodClass) : ""}`}
          </Text> : null}
        </View>
        {width >= 350 && fontScale <= 1.3 ? <PawPlateCat /> : null}
      </View>
      {statusError || activeFaults.length || lastReportedFaults.length || thermalWarning || (!faults && powerWarning) ? (
        <View style={styles.alerts} accessibilityLiveRegion="polite">
          {statusError ? <Text style={design.error}>{statusError}</Text> : null}
          {activeFaults.map((fault) => <Text key={fault} style={design.error}>{FAULT_MESSAGES[fault]}</Text>)}
          {[...new Set(lastReportedFaults)].filter((fault) => !activeFaults.includes(fault)).map((fault) =>
            <Text key={fault} style={design.error}>Last reported: {FAULT_MESSAGES[fault]}</Text>)}
          {!faults && powerWarning ? <Text style={design.error}>{powerWarning}</Text> : null}
          {thermalWarning ? <Text style={design.error}>{thermalWarning}</Text> : null}
        </View>
      ) : null}
      <CloudStatus snapshot={cloudStatus} />
      <View style={[design.card, styles.metrics]}>
        <View style={styles.metric}>
          <FeederIcon name="snowflake" />
          <Text style={styles.metricValue} accessibilityLabel={cooling1 === "—" ? "Not available" : undefined}>{cooling1}</Text>
          <Text style={design.muted}>Cooling 1{thermal ? "" : " NTC"}</Text>
        </View>
        <View style={[styles.metric, styles.metricDivider]}>
          <FeederIcon name="snowflake" />
          <Text style={styles.metricValue} accessibilityLabel={cooling2 === "—" ? "Not available" : undefined}>{cooling2}</Text>
          <Text style={design.muted}>Cooling 2{thermal ? "" : " NTC"}</Text>
        </View>
        <View style={[styles.metric, styles.metricDivider]}>
          <FeederIcon name="battery" />
          <Text style={styles.metricValue} accessibilityLabel={batteryLevel === "Not available" ? "Not available" : undefined}>
            {batteryLevel === "Not available" ? "—" : powerIsFresh ? batteryLevel : "Stale"}
          </Text>
          <Text style={design.muted}>Battery</Text>
        </View>
      </View>
      <View style={[design.section, design.row, styles.spread]}>
        <Text style={design.sectionTitle}>Bowls</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="View all bowls" style={[design.row, styles.viewAll]}
          onPress={() => router.navigate("/bowls")}>
          <Text style={styles.health}>View all</Text>
          <FeederIcon name="view-bowls" size={18} />
        </Pressable>
      </View>
      <View style={[design.card, styles.bowlList]}>
        {bowls.map((bowlId) => {
          const detection = bowlResults[bowlId];
          return (
            <View key={bowlId} style={[styles.bowlRow, bowlId < 3 && design.divider]}>
              <View style={[design.iconTile, styles.tile, bowlId === 1 && styles.warm, bowlId === 3 && styles.neutral]}>
                <FeederIcon name={`overview-bowl-${bowlId}`} size={23} />
              </View>
              <View style={styles.bowlLabel}>
                <Text style={design.value}>Bowl {bowlId}</Text>
                <Text style={design.muted}>{detection ? `Scanned ${formatTime(detection.capturedAt)}` : "No saved scan"}</Text>
              </View>
              {detection ? <Text style={design.value}>{foodLabel(detection.analysis.foodClass)}</Text> : null}
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" style={[design.card, design.row, styles.diagnostics]}
        onPress={() => router.push("/diagnostics")}>
        <FeederIcon name="diagnostics" />
        <Text style={[design.text, styles.bowlLabel]}>Hardware diagnostics</Text>
        <FeederIcon name="chevron-right" size={18} />
      </Pressable>
      {status?.timestamp && !statusError ? <Text style={styles.footer}>Last updated at {formatTime(status.timestamp)}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.hero, borderRadius: 23, minHeight: 159, padding: 18, flexDirection: "row", alignItems: "center", gap: 8 },
  heroCopy: { flex: 1, alignSelf: "stretch", justifyContent: "center" },
  health: { color: colors.teal, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  nextLink: { alignSelf: "flex-start", minHeight: 44, gap: 3 },
  nextTime: { fontSize: 33, fontWeight: "700", letterSpacing: -0.9, marginBottom: 7, color: colors.ink },
  noMeal: { fontSize: 23 },
  alerts: { gap: 5, backgroundColor: colors.peach, borderRadius: 14, padding: 12, marginTop: 14 },
  metrics: { flexDirection: "row", paddingVertical: 16, marginTop: 14 },
  metric: { flex: 1, alignItems: "center", paddingHorizontal: 5, rowGap: 3 },
  metricValue: { color: colors.ink, fontSize: 21, fontWeight: "700", textAlign: "center" },
  metricDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  spread: { justifyContent: "space-between", marginTop: 17, marginBottom: 4 },
  viewAll: { minHeight: 44, gap: 3 },
  bowlList: { paddingHorizontal: 15 },
  bowlRow: { flexDirection: "row", alignItems: "center", minHeight: 59, paddingVertical: 7, gap: 11 },
  bowlLabel: { flex: 1 },
  tile: { width: 37, height: 37 },
  warm: { backgroundColor: colors.peach },
  neutral: { backgroundColor: colors.background },
  diagnostics: { marginTop: 17, minHeight: 60, padding: 15 },
  footer: { marginTop: 15, textAlign: "center", color: colors.muted, fontSize: 12 },
});
