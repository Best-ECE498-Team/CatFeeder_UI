import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FeederIcon, foodLabel, formatTime, PawPlateCat, ScreenHeading, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederOverview } from "../../components/FeederOverview";
import { CloudDashboard } from "../../components/CloudDashboard";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { getSimulatorSchedules, type SimulatorSchedules } from "../../services/pawplateApi";
import { nextFeeding } from "../../services/upcomingFeeding";
import { usePawPlate } from "../../state/PawPlateContext";
import { FAULT_MESSAGES, THERMAL_FAULT, useFeederDiagnostics } from "../../state/useFeederDiagnostics";

const bowls = [1, 2, 3] as const;

export default function HomeScreen() {
  return useCloudWorkspace().local ? <LocalDashboard /> : <CloudDashboard />;
}

export function LocalDashboard() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { bowlResults, manualFeed, isFeeding, scanningBowlId, isScanningAll, connectionState, status, statusError, refreshStatus, isStatusLoading, refreshSimulatorDetections } = usePawPlate();
  const { now, simulator, hardware, thermal, faults, temperaturesAreStale,
    powerWarning, powerIsFresh, faultStatusIsStale, lastReportedFaults } = useFeederDiagnostics();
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
  const food = upcoming ? bowlResults[upcoming.bowlId] : null;
  const operation = isFeeding ? "Feeding" : manualFeed?.pending ? "Unconfirmed" :
    scanningBowlId || isScanningAll || status?.detection_in_progress === true ? "Scanning" :
    status?.detection_in_progress === false ? "Idle" : undefined;
  const scans = bowls.map((id) => {
    const result = bowlResults[id]?.analysis;
    return !result ? "No scan" : result.uncertain ? "Unclear" : foodLabel(result.foodClass);
  });

  return (
    <ScrollView style={design.page} contentContainerStyle={[design.container, styles.content]} contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl refreshing={isStatusLoading} onRefresh={() => {
        setScheduleRefresh((current) => current + 1);
        void refreshStatus();
      }} />}>
      <ScreenHeading title="PawPlate" simulator={simulator} leading={<FeederIcon name="paw" size={29} />} />
      <View style={design.row}>
        <FeederIcon name={healthy ? "connection-check" : "wifi"} size={17} />
        <Text style={[design.muted, styles.grow]} accessibilityLiveRegion="polite">{headline}
          {healthy ? " · No faults" : activeFaults.length ? " · Faults active" : ""}
          {status?.timestamp && !statusError ? ` · ${formatTime(status.timestamp)}` : ""}
        </Text>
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
      <Pressable accessibilityRole="button" accessibilityLabel="View feeding schedule" style={styles.hero}
        onPress={() => router.navigate("/schedule")}>
        <View style={styles.grow}>
          <Text style={design.muted}>Next feeding</Text>
          <Text style={[styles.nextTime, !upcoming && styles.noMeal]}>{upcoming?.time ??
            (scheduleError || statusError ? "Unavailable" : snapshot && hasSchedules ? "No enabled schedules" :
              hasSchedules ? "Loading…" : "Unavailable")}</Text>
          {upcoming ? <Text style={design.text}>
            {`${upcoming.day} · Bowl ${upcoming.bowlId}${food ? " · " + foodLabel(food.analysis.foodClass) : ""}`}
          </Text> : null}
        </View>
        {width >= 350 && fontScale <= 1.3 ? <PawPlateCat /> : null}
      </Pressable>
      <FeederOverview hardware={hardware} faults={faults} operation={operation}
        stale={faultStatusIsStale || connectionState !== "connected"} temperaturesAreStale={temperaturesAreStale}
        powerIsFresh={powerIsFresh} bowls={scans} saved={connectionState !== "connected"} />
    </ScrollView>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  content: { gap: 10 },
  grow: { flex: 1 },
  hero: { backgroundColor: colors.hero, borderRadius: 19, borderCurve: "continuous", minHeight: 115, padding: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  nextTime: { fontSize: 30, fontWeight: "700", fontVariant: ["tabular-nums"], letterSpacing: -0.7, marginVertical: 4, color: colors.ink },
  noMeal: { fontSize: 23 },
  alerts: { gap: 5, backgroundColor: colors.peach, borderRadius: 14, padding: 12 },
});
