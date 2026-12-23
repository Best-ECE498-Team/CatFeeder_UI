import { useFocusEffect } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import {
  deleteSimulatorSchedule, getSimulatorSchedules, isSimulatorStatus, saveSimulatorSchedule, SCHEDULE_TIME,
  type ScheduleDraft, type SimulatorSchedule, type SimulatorSchedules,
} from "../../services/pawplateApi";
import { colors, design, FeederIcon, foodLabel, ScreenHeading } from "../../components/feederDesign";
import { formatScheduleTime, nextFeeding } from "../../services/upcomingFeeding";
import { usePawPlate } from "../../state/PawPlateContext";
import { CloudSchedules } from "../../components/CloudCommands";
import { loadCloudCommands } from "../../services/cloudCommands";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";

export default function ScheduleScreen() {
  const cloud = useCloudTelemetry(loadCloudCommands);
  const { schedules, scheduleError, addSchedule, toggleSchedule, deleteSchedule, status, refreshStatus } =
    usePawPlate();
  useFocusEffect(useCallback(() => { void refreshStatus("poll"); }, [refreshStatus]));

  const remoteSchedules = cloud?.data?.map((feeder) => <CloudSchedules key={`${cloud.userId}:${feeder.id}`}
    feeder={feeder} userId={cloud.userId} stale={cloud.failed} />);
  if (status?.scheduled_feeding === "simulator") return <SimulatorScheduleScreen>{remoteSchedules}</SimulatorScheduleScreen>;


  return (
    <ScrollView style={design.page} contentContainerStyle={styles.container}
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Schedule" simulator={isSimulatorStatus(status)} />
      {remoteSchedules}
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
const defaultPickerTime = "08:00";

export function SimulatorScheduleScreen({ children }: { children?: ReactNode } = {}) {
  const { bowlResults } = usePawPlate();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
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
        setEditorOpen(false);
        setPickerOpen(false);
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
      setEditorOpen(false);
      setPickerOpen(false);
    }
    setMessage("Schedule deleted.");
  });

  const upcoming = error ? null : nextFeeding(snapshot, Date.now());
  const nextBowl = upcoming ? bowlResults[upcoming.bowlId] : null;
  const [hour, minute] = (SCHEDULE_TIME.test(draft.time) ? draft.time : defaultPickerTime).split(":").map(Number);
  const openEditor = (item?: SimulatorSchedule) => {
    setEditing(item?.id);
    setDraft(item ?? emptyDraft);
    setEditorOpen(true);
    setPickerOpen(false);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <ScrollView ref={scroll} style={design.page} contentContainerStyle={design.container}
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Schedule" simulator />
      {children}
      <View style={styles.upcoming}>
        <View style={design.row}>
          <FeederIcon name="calendar-check" size={22} />
          <Text style={styles.secondaryButtonText}>Next feeding</Text>
        </View>
        <Text style={styles.mealTime}>
          {upcoming ? `${upcoming.day} at ${upcoming.time}` : error ? "Unavailable" :
            snapshot ? "No enabled schedules" : "Loading…"}
        </Text>
        {upcoming ? <Text style={design.text}>Bowl {upcoming.bowlId}{nextBowl ? ` · ${foodLabel(nextBowl.analysis.foodClass)}` : ""}</Text> : null}
      </View>

      {editorOpen ? (
        <View style={[styles.card, styles.editor]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>{editing === undefined ? "New schedule" : "Edit schedule"}</Text>
          <View style={styles.actions}>
            {bowls.map((bowl) => (
              <Pressable key={bowl} accessibilityRole="button" accessibilityState={{ selected: draft.bowl_id === bowl }}
                style={styles.secondaryButton} disabled={busy} onPress={() => setDraft({ ...draft, bowl_id: bowl })}>
                <Text style={styles.secondaryButtonText}>Bowl {bowl}{draft.bowl_id === bowl ? " ✓" : ""}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={design.muted}>Daily time · {snapshot?.timezone}</Text>
          <View style={styles.actions}>
            <TextInput accessibilityLabel="Daily time in 24-hour HH:MM format" placeholder="HH:MM" placeholderTextColor="#4b5563"
              style={styles.timeInput} maxLength={5} editable={!busy} value={draft.time}
              onChangeText={(time) => setDraft((current) => ({ ...current, time }))} />
            {Platform.OS !== "web" ? (
              <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={() => setPickerOpen(true)}>
                <Text style={styles.secondaryButtonText}>Pick time</Text>
              </Pressable>
            ) : null}
          </View>
          {pickerOpen ? (
            <DateTimePicker mode="time" display={Platform.OS === "ios" ? "spinner" : "default"} is24Hour
              timeZoneName="UTC" value={new Date(Date.UTC(2000, 0, 1, hour, minute))}
              onDismiss={() => setPickerOpen(false)}
              onValueChange={(_, date) => {
                const time = date.toISOString().slice(11, 16);
                setDraft((current) => ({ ...current, time }));
                if (Platform.OS === "android") setPickerOpen(false);
              }} />
          ) : null}
          {pickerOpen && Platform.OS === "ios" ? (
            <Pressable accessibilityRole="button" style={styles.secondaryButton}
              onPress={() => {
                setDraft((current) => SCHEDULE_TIME.test(current.time) ? current : { ...current, time: defaultPickerTime });
                setPickerOpen(false);
              }}>
              <Text style={styles.secondaryButtonText}>Done picking time</Text>
            </Pressable>
          ) : null}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.primaryButton} onPress={() => save(draft, editing, true)}>
              <Text style={styles.primaryButtonText}>Save schedule</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.secondaryButton}
              onPress={() => { setEditing(undefined); setDraft(emptyDraft); setEditorOpen(false); setPickerOpen(false); }}>
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>
            {editing !== undefined ? (
              <Pressable accessibilityRole="button" disabled={busy} style={styles.deleteButton}
                onPress={() => void remove({ ...draft, id: editing })}>
                <Text style={styles.deleteButtonText}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.statusText}>{message}</Text> : null}

      <View style={[design.section, styles.cardHeader]}>
        <Text accessibilityRole="header" style={design.sectionTitle}>Daily schedule</Text>
        {snapshot ? <Text style={design.muted}>{snapshot.timezone}</Text> : null}
      </View>
      {snapshot?.schedules.length === 0 ? <Text style={styles.emptyText}>No simulated schedules yet.</Text> : null}
      {[...(snapshot?.schedules ?? [])].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id).map((item) => (
        <View key={item.id} style={[styles.card, styles.scheduleRow]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Edit Bowl ${item.bowl_id} at ${formatScheduleTime(item.time)}`}
            disabled={busy} style={styles.scheduleInfo} onPress={() => openEditor(item)}>
            <Text style={styles.cardValue}>{formatScheduleTime(item.time)}</Text>
            <Text style={design.muted}>Bowl {item.bowl_id}{item.enabled ? "" : " · Disabled"}</Text>
          </Pressable>
          <Switch accessibilityLabel={`Enable Bowl ${item.bowl_id} schedule at ${formatScheduleTime(item.time)}`}
            disabled={busy} value={item.enabled} thumbColor={colors.panel}
            ios_backgroundColor="#acbcbb" trackColor={{ true: colors.teal, false: "#acbcbb" }}
            onValueChange={(enabled) => save({ ...item, enabled }, item.id)} />
        </View>
      ))}
      {snapshot ? <Pressable accessibilityRole="button" disabled={busy} style={[styles.primaryButton, styles.add]}
        onPress={() => openEditor()}>
        <Text style={styles.primaryButtonText}>＋ Add schedule</Text>
      </Pressable> : null}
      <Pressable accessibilityRole="button" disabled={busy} style={styles.refresh} onPress={() => void refresh()}>
        <Text style={styles.secondaryButtonText}>{busy ? "Updating schedules…" : "Refresh schedules"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { ...design.container, gap: 12 },
  badge: { ...design.badge, alignSelf: "flex-start" },
  notice: design.muted,
  primaryButton: design.button,
  primaryButtonText: design.buttonText,
  secondaryButton: { ...design.button, ...design.secondary },
  secondaryButtonText: { ...design.buttonText, ...design.secondaryText },
  buttonPressed: { opacity: 0.8 },
  card: { ...design.card, padding: 15, gap: 9 },
  cardHeader: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 },
  cardTitle: { ...design.value, fontSize: 17 },
  cardValue: { color: colors.ink, fontSize: 20, fontWeight: "700" },
  statusText: { ...design.muted, marginVertical: 5 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  deleteButton: { ...design.button, backgroundColor: colors.peach },
  deleteButtonText: { ...design.buttonText, color: colors.amber },
  errorText: { ...design.error, marginTop: 8 },
  emptyText: design.muted,
  timeInput: { ...design.text, flexGrow: 1, minWidth: 95, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, minHeight: 44 },
  upcoming: { minHeight: 128, backgroundColor: colors.hero, borderRadius: 20, padding: 18, justifyContent: "center", gap: 8 },
  mealTime: { color: colors.ink, fontSize: 26, fontWeight: "700", letterSpacing: -0.7 },
  editor: { marginTop: 15 },
  scheduleRow: { flexDirection: "row", alignItems: "center", minHeight: 87, paddingVertical: 6, marginBottom: 13 },
  scheduleInfo: { flex: 1, minHeight: 58, paddingVertical: 4, justifyContent: "center", gap: 6 },
  add: { marginTop: 18 },
  refresh: { minHeight: 44, alignSelf: "center", justifyContent: "center", marginTop: 5 },
});
