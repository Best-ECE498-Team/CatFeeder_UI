import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, design, FeederIcon, formatTime, ScreenHeading } from "../../components/feederDesign";
import { usePawPlate } from "../../state/PawPlateContext";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";
import { loadCloudHistory } from "../../services/cloudTelemetry";
import { FEED_OUTCOME_LABELS, type HistoryEvent } from "../../services/historyStorageService";
import { getConfidenceDisplayName, getFoodClassDisplayName, getSimulatorSchedules, isSimulatorStatus } from "../../services/pawplateApi";

type DisplayEvent = HistoryEvent & { cloudFeeder?: string };

export default function HistoryScreen() {
  const { historyEvents, clearHistory, status, refreshStatus } = usePawPlate();
  const simulator = status?.scheduled_feeding === "simulator";
  const [scheduledHistory, setScheduledHistory] = useState<HistoryEvent[]>([]);
  const [historyError, setHistoryError] = useState("");
  const cloud = useCloudTelemetry(loadCloudHistory);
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
  const cloudEvents = (cloud?.data ?? []).flatMap((row): DisplayEvent[] => {
    const bowlId = row.bowls?.position;
    const sourceId = row.details?.source_detection_id;
    if ((bowlId !== 1 && bowlId !== 2 && bowlId !== 3) || typeof sourceId !== "string" ||
        typeof row.details?.food_class !== "string") return [];
    const local = historyEvents.some((event) => event.eventType === "simulated_detection" &&
      (event.sourceDetectionId ? event.sourceDetectionId === sourceId
        : Date.parse(event.timestamp) === Date.parse(row.occurred_at) && event.bowlId === bowlId));
    if (local) return [];
    return [{
      id: row.id, sourceDetectionId: sourceId, cloudFeeder: row.feeders?.name,
      bowlId, eventType: "simulated_detection", timestamp: row.occurred_at,
      detectedContent: getFoodClassDisplayName(row.details.food_class),
      confidence: getConfidenceDisplayName(row.details.confidence ?? "unknown"),
      status: row.status === "warning" ? "warning" : "success",
    }];
  });
  const events = [...historyEvents, ...(simulator ? scheduledHistory : []), ...cloudEvents].sort(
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

  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = new Map<string, DisplayEvent[]>();
  for (const event of events) {
    const date = new Date(event.timestamp);
    const key = date.toDateString();
    const label = key === today.toDateString() ? "Today" : key === yesterday.toDateString() ? "Yesterday" :
      Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleDateString(undefined, { dateStyle: "medium" });
    const rows = groups.get(label) ?? [];
    rows.push(event);
    groups.set(label, rows);
  }

  return (
    <ScrollView style={design.page} contentContainerStyle={design.container}>
      <ScreenHeading title="History" simulator={isSimulatorStatus(status)} />
      {cloud?.failed ? <Text accessibilityRole="alert" style={design.error}>{cloud.data?.length
        ? "Cloud refresh failed. Showing saved activity." : "Cloud history unavailable."}</Text> : null}
      {simulator && historyError ? <Text accessibilityRole="alert" style={design.error}>{historyError}</Text> : null}
      {!groups.size ? <Text style={design.muted}>No feeder activity yet.</Text> : null}
      {[...groups].map(([label, rows]) => (
        <View key={label}>
          <Text accessibilityRole="header" style={[design.sectionTitle, styles.date]}>{label}</Text>
          <View style={[design.card, styles.group]}>
            {rows.map((event, index) => <HistoryCard key={event.id} event={event} last={index === rows.length - 1} />)}
          </View>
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
  return (
    <View style={[styles.row, !last && design.divider]}>
      <View style={[design.iconTile, warning && styles.warning]}>
        {warning ? <Text style={styles.warningIcon}>!</Text> : <FeederIcon name={feed ? "history-feed" : "history-scan"} size={22} />}
      </View>
      <View style={styles.body}>
        <View style={styles.eventHeader}>
          <Text style={[design.value, styles.eventTitle]}>{eventTitle}</Text>
          <Text style={styles.time}>{formatTime(event.timestamp)}</Text>
        </View>
        <Text style={styles.eventSummary}>
          Bowl {event.bowlId} · {event.eventType === "scheduled_feeding" ? "Scheduled" : feed ? "Manual" : event.detectedContent}
        </Text>
        {event.cloudFeeder ? <Text style={design.muted}>{event.cloudFeeder} · Cloud</Text> : null}
        {event.confidence ? <Text style={design.muted}>{event.confidence}</Text> : null}
        {details ? <Text style={styles.eventDetail}>{details}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  date: { marginTop: 20, marginBottom: 15 },
  group: { paddingHorizontal: 15, marginBottom: 7 },
  row: { flexDirection: "row", alignItems: "flex-start", minHeight: 75, paddingVertical: 16, gap: 11 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  eventHeader: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 4 },
  eventTitle: { flexGrow: 1, flexShrink: 1 },
  eventSummary: { color: colors.muted, fontSize: 14 },
  eventDetail: { color: colors.ink, fontSize: 13 },
  warning: { backgroundColor: colors.peach },
  warningIcon: { color: colors.amber, fontSize: 18, fontWeight: "800" },
  time: { color: colors.muted, fontSize: 12 },
  clear: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8, marginTop: 15 },
});
