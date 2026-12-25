import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenHeading, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederCard } from "../../components/feederPrimitives";
import { usePawPlate } from "../../state/PawPlateContext";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { CloudHistory, historyDay, HistoryRow, useHistoryFilters } from "../../components/CloudHistory";
import { FEED_OUTCOME_LABELS, type HistoryEvent } from "../../services/historyStorageService";
import { getSimulatorSchedules, isSimulatorStatus } from "../../services/pawplateApi";

type DisplayEvent = HistoryEvent;

export default function HistoryScreen() {
  return useCloudWorkspace().local ? <LocalHistory /> : <CloudHistory />;
}

export function LocalHistory() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { historyEvents, clearHistory, status, refreshStatus } = usePawPlate();
  const simulator = status?.scheduled_feeding === "simulator";
  const [scheduledHistory, setScheduledHistory] = useState<HistoryEvent[]>([]);
  const [historyError, setHistoryError] = useState("");
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!simulator) {
      void refreshStatus("poll");
    } else {
      void getSimulatorSchedules().then(({ runs }) => {
        if (!active) return;
        setScheduledHistory(runs.map((run) => ({
          id: `schedule-${run.schedule_id}-${run.day}`, bowlId: run.bowl_id, eventType: "scheduled_feeding",
          detectedContent: run.status[0].toUpperCase() + run.status.slice(1),
          timestamp: run.timestamp, details: run.detail, feedOutcome: run.status,
          status: run.status === "completed" ? "success" : "warning",
        })));
        setHistoryError("");
      }, () => {
        if (active) setHistoryError("Could not refresh scheduled feeding history.");
      });
    }
    return () => { active = false; };
  }, [refreshStatus, simulator]));
  const events = [...historyEvents, ...(simulator ? scheduledHistory : [])].sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
  );

  const confirmClearHistory = () => {
    Alert.alert(
      "Clear history?",
      "This removes local feeder activity. The simulator keeps its scheduled run records.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Clear", style: "destructive", onPress: clearHistory },
      ]
    );
  };

  const { filters, days, category } = useHistoryFilters(true);
  const groups = new Map<string, DisplayEvent[]>();
  for (const event of events) {
    const feed = event.eventType === "simulated_feeding" || event.eventType === "scheduled_feeding";
    if (category === "Feeding" && !feed || category === "Scans" && feed ||
        category === "Alerts" && event.status !== "warning" ||
        Date.parse(event.timestamp) < Date.now() - days * 86_400_000) continue;
    const label = historyDay(event.timestamp);
    const rows = groups.get(label) ?? [];
    rows.push(event);
    groups.set(label, rows);
  }

  return (
    <ScrollView style={design.page} contentContainerStyle={design.cloudPage}>
      <ScreenHeading title="History" simulator={isSimulatorStatus(status)} />
      {filters}
      {simulator && historyError ? <Text accessibilityRole="alert" style={design.error}>{historyError}</Text> : null}
      {!groups.size ? <Text style={design.muted}>{events.length ? "No matching activity." : "No feeder activity yet."}</Text> : null}
      {[...groups].map(([label, rows]) => (
        <View key={label}>
          <Text accessibilityRole="header" style={[design.groupTitle, styles.date]}>{label}</Text>
          <FeederCard style={design.group}>
            {rows.map((event, index) => <HistoryCard key={event.id} event={event} last={index === rows.length - 1} />)}
          </FeederCard>
        </View>
      ))}
      {historyEvents.length > 0 ? <Pressable accessibilityRole="button" style={styles.clear} onPress={confirmClearHistory}>
        <Text style={design.error}>Clear local history</Text>
      </Pressable> : null}
    </ScrollView>
  );
}

function HistoryCard({ event, last }: { event: DisplayEvent; last: boolean }) {
  const feed = event.eventType === "simulated_feeding" || event.eventType === "scheduled_feeding";
  const warning = event.status === "warning";
  const eventTitle = feed ? event.feedOutcome ? FEED_OUTCOME_LABELS[event.feedOutcome] :
    warning ? "Feeding needs attention" : FEED_OUTCOME_LABELS.completed :
    warning ? "Scan needs attention" : "Bowl scanned";
  const details = event.details || (event.eventType === "simulated_feeding" ? event.detectedContent : "");
  const source = event.eventType === "scheduled_feeding" ? "Scheduled" : feed ? "Manual" : event.detectedContent;
  return <HistoryRow type={feed ? "Feeding" : "Scans"} warning={warning} at={event.timestamp} title={eventTitle}
    detail={[[`Bowl ${event.bowlId}`, source, event.confidence].filter(Boolean).join(" · "), ...(details ? [details] : [])]} last={last} />;
}

const makeStyles = () => StyleSheet.create({
  date: { marginBottom: 12 },
  clear: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8, marginTop: 15 },
});
