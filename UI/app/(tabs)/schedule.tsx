import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import {
  deleteSimulatorSchedule, getSimulatorSchedules, saveSimulatorSchedule, SCHEDULE_TIME,
  type ScheduleDraft, type SimulatorSchedule, type SimulatorSchedules,
} from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";

export default function ScheduleScreen() {
  const { schedules, scheduleError, addSchedule, toggleSchedule, deleteSchedule, status, refreshStatus } =
    usePawPlate();
  useFocusEffect(useCallback(() => { void refreshStatus("poll"); }, [refreshStatus]));

  if (status?.scheduled_feeding === "simulator") return <SimulatorScheduleScreen />;


  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.badge}>Prototype</Text>
      <Text style={styles.notice}>
        Schedules are currently stored in the app for interface demonstration
        only. They are not sent to the feeder until STM32 integration is
        completed.
      </Text>

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.primaryButton,
          pressed ? styles.buttonPressed : null,
        ]}
        onPress={addSchedule}
      >
        <Text style={styles.primaryButtonText}>Add Demo Feeding Time</Text>
      </Pressable>

      {scheduleError ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>
          {scheduleError}
        </Text>
      ) : null}

      {schedules.length === 0 ? (
        <Text style={styles.emptyText}>No local demo schedules yet.</Text>
      ) : (
        schedules.map((schedule) => (
          <View key={schedule.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardTitle}>Bowl {schedule.bowlId}</Text>
                <Text style={styles.cardValue}>{schedule.time}</Text>
              </View>
              <Text style={styles.statusText}>
                {schedule.enabled ? "Enabled" : "Disabled"}
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => toggleSchedule(schedule.id)}
              >
                <Text style={styles.secondaryButtonText}>
                  {schedule.enabled ? "Disable" : "Enable"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.deleteButton}
                onPress={() => deleteSchedule(schedule.id)}
              >
                <Text style={styles.deleteButtonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const emptyDraft: ScheduleDraft = { bowl_id: 1, time: "", enabled: true };
const bowls = [1, 2, 3] as const;

export function SimulatorScheduleScreen() {
  const [snapshot, setSnapshot] = useState<SimulatorSchedules | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [editing, setEditing] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  const perform = useCallback(async (operation: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await operation();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not reach the schedule service.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  const refresh = useCallback(() => perform(async () => {
    setSnapshot(await getSimulatorSchedules());
  }), [perform]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const save = (values: ScheduleDraft, id?: number, resetEditor = false) => {
    if (!SCHEDULE_TIME.test(values.time)) {
      setError("Enter a time in 24-hour HH:MM format.");
      return;
    }
    void perform(async () => {
      const saved = await saveSimulatorSchedule(values, id);
      setSnapshot((current) => current && ({ ...current, schedules: [
        ...current.schedules.filter((item) => item.id !== saved.id), saved,
      ].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id) }));
      if (resetEditor) {
        setEditing(undefined);
        setDraft(emptyDraft);
      } else if (editing === id) {
        setDraft((current) => ({ ...current, enabled: saved.enabled }));
      }
      setMessage(id === undefined ? "Schedule created." : "Schedule updated.");
    });
  };

  const remove = (item: SimulatorSchedule) => perform(async () => {
    await deleteSimulatorSchedule(item.id);
    setSnapshot((current) => current && ({ ...current, schedules: current.schedules.filter((row) => row.id !== item.id) }));
    if (editing === item.id) {
      setEditing(undefined);
      setDraft(emptyDraft);
    }
    setMessage("Schedule deleted.");
  });

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
      <Text style={styles.notice}>Daily simulated feeding · {snapshot?.timezone ?? "Loading time zone…"}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={() => void refresh()}>
        <Text style={styles.secondaryButtonText}>Refresh schedules</Text>
      </Pressable>
      {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.statusText}>{message}</Text> : null}
      {snapshot ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{editing === undefined ? "New schedule" : "Edit schedule"}</Text>
          <View style={styles.actions}>
            {bowls.map((bowl) => (
              <Pressable key={bowl} accessibilityRole="button" accessibilityState={{ selected: draft.bowl_id === bowl }}
                style={styles.secondaryButton} disabled={busy} onPress={() => setDraft({ ...draft, bowl_id: bowl })}>
                <Text style={styles.secondaryButtonText}>Bowl {bowl}{draft.bowl_id === bowl ? " ✓" : ""}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput accessibilityLabel="Daily time in 24-hour HH:MM format" placeholder="HH:MM" placeholderTextColor="#4b5563" style={styles.timeInput}
            maxLength={5} editable={!busy} value={draft.time} onChangeText={(time) => setDraft({ ...draft, time })} />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.primaryButton} onPress={() => save(draft, editing, true)}>
              <Text style={styles.primaryButtonText}>Save schedule</Text>
            </Pressable>
            {editing !== undefined ? (
              <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton}
                onPress={() => { setEditing(undefined); setDraft(emptyDraft); }}>
                <Text style={styles.secondaryButtonText}>Cancel edit</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {snapshot?.schedules.length === 0 ? <Text style={styles.emptyText}>No simulated schedules yet.</Text> : null}
      {snapshot?.schedules.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.cardTitle}>Bowl {item.bowl_id} · {item.time}</Text>
          <Text style={styles.statusText}>{item.enabled ? "Enabled" : "Disabled"}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton}
              onPress={() => { setEditing(item.id); setDraft(item); }}>
              <Text style={styles.secondaryButtonText}>Edit</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton}
              onPress={() => save({ ...item, enabled: !item.enabled }, item.id)}>
              <Text style={styles.secondaryButtonText}>{item.enabled ? "Disable" : "Enable"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.deleteButton} onPress={() => void remove(item)}>
              <Text style={styles.deleteButtonText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: "#ffffff",
    gap: 16,
  },
  badge: {
    alignSelf: "flex-start",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "#ecfdf5",
    fontSize: 13,
    fontWeight: "800",
    color: "#2f7f79",
  },
  notice: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#fef3c7",
    fontSize: 15,
    lineHeight: 22,
    color: "#92400e",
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
  emptyText: {
    fontSize: 15,
    color: "#6b7280",
  },
  errorText: {
    color: "#991b1b",
    fontSize: 14,
  },
  card: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#f9fafb",
    gap: 14,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1f2937",
  },
  cardValue: {
    marginTop: 4,
    fontSize: 16,
    color: "#4b5563",
  },
  statusText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2f7f79",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  timeInput: {
    borderWidth: 1,
    borderColor: "#9ca3af",
    borderRadius: 8,
    padding: 10,
    color: "#1f2937",
  },
  secondaryButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#4aa9a3",
    backgroundColor: "#ffffff",
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4aa9a3",
  },
  deleteButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#fecaca",
    backgroundColor: "#ffffff",
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#b91c1c",
  },
});
