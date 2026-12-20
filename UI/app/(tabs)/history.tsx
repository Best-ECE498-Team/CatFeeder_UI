import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { usePawPlate } from "../../state/PawPlateContext";
import type { HistoryEvent } from "../../services/historyStorageService";
import { getSimulatorSchedules } from "../../services/pawplateApi";

export default function HistoryScreen() {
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
          timestamp: run.timestamp, details: run.detail, status: run.status === "completed" ? "success" : "warning",
        })));
        setHistoryError("");
      }, () => {
        if (active) setHistoryError("Could not refresh scheduled feeding history.");
      });
    }
    return () => { active = false; };
  }, [refreshStatus, simulator]));
  const events = simulator ? [...historyEvents, ...scheduledHistory].sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
  ) : historyEvents;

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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.text}>Feeder activity from this app.</Text>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.clearButton,
            pressed ? styles.buttonPressed : null,
            historyEvents.length === 0 ? styles.buttonDisabled : null,
          ]}
          onPress={confirmClearHistory}
          disabled={historyEvents.length === 0}
        >
          <Text style={styles.clearButtonText}>Clear local</Text>
        </Pressable>
      </View>

      {simulator && historyError ? <Text accessibilityRole="alert" style={styles.caption}>{historyError}</Text> : null}
      {events.length === 0 ? (
        <Text style={styles.emptyText}>No feeder activity yet.</Text>
      ) : (
        events.map((event) => (
          <HistoryCard key={event.id} event={event} />
        ))
      )}
    </ScrollView>
  );
}

function HistoryCard({ event }: { event: HistoryEvent }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.icon}>{event.status === "warning" ? "!" : "OK"}</Text>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>
            Bowl {event.bowlId} {event.eventType === "scheduled_feeding" ? "scheduled simulated feed" :
              event.eventType === "simulated_feeding" ? "simulated feed" :
                event.eventType === "simulated_detection" ? "simulated scan" : "scan"}
          </Text>
          <Text style={styles.cardValue}>{event.detectedContent}</Text>
          {event.confidence ? (
            <Text style={styles.caption}>{event.confidence}</Text>
          ) : null}
          {event.details ? <Text style={styles.caption}>{event.details}</Text> : null}
          <Text style={styles.timestamp}>{formatTimestamp(event.timestamp)}</Text>
        </View>
      </View>
    </View>
  );
}

function formatTimestamp(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }

  return date.toLocaleString();
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: "#ffffff",
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  text: {
    flex: 1,
    fontSize: 16,
    lineHeight: 24,
    color: "#4b5563",
  },
  clearButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#fecaca",
    backgroundColor: "#ffffff",
  },
  clearButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#b91c1c",
  },
  buttonPressed: {
    opacity: 0.75,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  emptyText: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#f9fafb",
    fontSize: 15,
    color: "#6b7280",
  },
  card: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#f9fafb",
  },
  cardHeader: {
    flexDirection: "row",
    gap: 12,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#ecfdf5",
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 11,
    fontWeight: "800",
    color: "#2f7f79",
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1f2937",
  },
  cardValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#2f7f79",
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
    color: "#4b5563",
  },
  timestamp: {
    marginTop: 4,
    fontSize: 13,
    color: "#6b7280",
  },
});
