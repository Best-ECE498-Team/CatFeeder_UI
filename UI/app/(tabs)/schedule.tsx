import { Switch } from "panelui-native/components/switch";
import { loadCloudBowls } from "../../services/cloudTelemetry";
import { useCloudStatus } from "../../state/useFeederDiagnostics";
import { useFocusEffect } from "expo-router";
import { ScheduleTimeField, type TimeMode } from "../../components/ScheduleTimeField";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  deleteSimulatorSchedule, getSimulatorSchedules, isSimulatorStatus, saveSimulatorSchedule, SCHEDULE_TIME,
  type ScheduleDraft, type SimulatorSchedule, type SimulatorSchedules,
} from "../../services/pawplateApi";
import { FeederIcon, foodLabel, ScreenHeading, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederSheet } from "../../components/FeederSheet";
import { FeederButton, FeederCard } from "../../components/feederPrimitives";
import { formatScheduleTime, nextFeeding } from "../../services/upcomingFeeding";
import { usePawPlate } from "../../state/PawPlateContext";
import { FeederSelector } from "../../components/FeederSelector";
import { CloudSchedules } from "../../components/CloudCommands";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { loadCloudCommands } from "../../services/cloudCommands";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";

export default function ScheduleScreen() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { local } = useCloudWorkspace();
  const cloud = useCloudTelemetry(loadCloudCommands);
  const scans = useCloudTelemetry(loadCloudBowls);
  const cloudStatus = useCloudStatus();
  const { schedules, scheduleError, addSchedule, toggleSchedule, deleteSchedule, status, refreshStatus } =
    usePawPlate();
  useFocusEffect(useCallback(() => { void refreshStatus("poll"); }, [refreshStatus]));

  const remoteSchedules = cloud?.data?.map((feeder) => <CloudSchedules key={`${cloud.userId}:${feeder.id}`}
    feeder={feeder} bowls={scans?.failed ? undefined : scans?.data} userId={cloud.userId} stale={cloud.failed} onChange={cloud.refresh} />);
  if (!local) return (
    <ScrollView style={design.page} contentContainerStyle={styles.container}
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Schedule" />
      <FeederSelector status={cloudStatus} />
      {cloud?.failed && !cloud.data ? <Text style={design.error}>Cloud schedules unavailable.</Text> : null}
      {!cloud?.data && !cloud?.failed ? <Text style={design.muted}>Loading schedules...</Text> : null}
      {cloud?.data?.length === 0 ? <Text style={design.muted}>Remote scheduling is unavailable for this feeder.</Text> : null}
      {remoteSchedules}
    </ScrollView>
  );
  if (status?.scheduled_feeding === "simulator") return <SimulatorScheduleScreen />;


  return (
    <ScrollView style={design.page} contentContainerStyle={styles.container}
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Schedule" simulator={isSimulatorStatus(status)} />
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
              <FeederButton
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => toggleSchedule(schedule.id)}
              >
                <Text style={styles.secondaryButtonText}>
                  {schedule.enabled ? "Disable" : "Enable"}
                </Text>
              </FeederButton>
              <FeederButton
                accessibilityRole="button"
                style={styles.deleteButton}
                onPress={() => deleteSchedule(schedule.id)}
              >
                <Text style={styles.deleteButtonText}>Delete</Text>
              </FeederButton>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const emptyDraft: ScheduleDraft = { bowl_id: 1, time: "", enabled: true };
const bowls = [1, 2, 3] as const;

export function SimulatorScheduleScreen({ children }: { children?: ReactNode } = {}) {
  const { design, styles } = useFeederStyles(makeStyles);
  const { bowlResults } = usePawPlate();
  const [editorOpen, setEditorOpen] = useState(false);
  const [timeMode, setTimeMode] = useState<TimeMode>("keyboard");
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
    }
    setMessage("Schedule deleted.");
  });

  const upcoming = error ? null : nextFeeding(snapshot, Date.now());
  const nextBowl = upcoming ? bowlResults[upcoming.bowlId] : null;
  const openEditor = (item?: SimulatorSchedule) => {
    setEditing(item?.id);
    setDraft(item ?? emptyDraft);
    setEditorOpen(true);
    setTimeMode(item ? "wheel" : "keyboard");
    setError("");
  };

  return (
    <ScrollView style={design.page} contentContainerStyle={design.cloudPage}
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Schedule" simulator />
      {children}
      {snapshot ? <Text style={design.detail}>Time zone · {snapshot.timezone}</Text> : null}
      <View style={[design.row, styles.upcoming]}>
        <FeederIcon name="calendar-check" size={22} />
        <View style={{ flex: 1 }}>
          <Text style={design.label}>Next feeding · {upcoming ? `${upcoming.day}, ${upcoming.time}` : error ? "Unavailable" :
            snapshot ? "No enabled schedules" : "Loading…"}</Text>
          {upcoming ? <Text style={design.caption}>Bowl {upcoming.bowlId}{nextBowl ? ` · ${foodLabel(nextBowl.analysis.foodClass)}` : ""}</Text> : null}
        </View>
      </View>

      <FeederSheet open={editorOpen} busy={busy} wheelTouch={timeMode === "scrolling"} title={editing === undefined ? "New schedule" : "Edit schedule"}
        onClose={() => setEditorOpen(false)}>
        {editorOpen ? <>
          <View style={styles.actions}>
            {bowls.map((bowl) => (
              <FeederButton key={bowl} accessibilityRole="button" accessibilityState={{ selected: draft.bowl_id === bowl }}
                variant={draft.bowl_id === bowl ? "primary" : "outline"} style={styles.bowlOption} disabled={busy} onPress={() => setDraft({ ...draft, bowl_id: bowl })}>
                <Text style={draft.bowl_id === bowl ? design.buttonText : styles.secondaryButtonText}>Bowl {bowl}</Text>
              </FeederButton>
            ))}
          </View>
          <ScheduleTimeField value={draft.time} mode={timeMode} disabled={busy}
            onModeChange={setTimeMode} onInvalid={setError}
            onChange={(time) => {
              setError("");
              setDraft((current) => ({ ...current, time }));
            }} />
          {snapshot ? <View style={styles.zone}>
            <Text style={design.detail}>Time zone</Text>
            <Text selectable style={[design.card, design.text, styles.zoneValue]}>{snapshot.timezone}</Text>
          </View> : null}
          <View style={[design.row, styles.enabled]}>
            <Text style={design.label}>Daily schedule enabled</Text>
            <Switch thumbClassName="bg-primary-foreground" className="bg-muted" accessibilityLabel="Daily schedule enabled" value={draft.enabled} disabled={busy}
              onValueChange={(enabled) => setDraft({ ...draft, enabled })} />
          </View>
          <FeederButton variant="primary" accessibilityRole="button" disabled={busy} style={design.primary} onPress={() => save(draft, editing, true)}>
            <Text style={design.buttonText}>Save schedule</Text>
          </FeederButton>
          {editing !== undefined ? (
            <FeederButton accessibilityRole="button" disabled={busy} style={styles.sheetAction}
              onPress={() => void remove({ ...draft, id: editing })}>
              <Text style={styles.secondaryButtonText}>Delete schedule</Text>
            </FeederButton>
          ) : null}
          <FeederButton variant="ghost" accessibilityRole="button" disabled={busy} style={styles.sheetAction}
            onPress={() => { setEditing(undefined); setDraft(emptyDraft); setEditorOpen(false); }}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </FeederButton>
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
        </> : null}
      </FeederSheet>
      {!editorOpen && error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.statusText}>{message}</Text> : null}

      <Text accessibilityRole="header" style={design.groupTitle}>Daily feeding schedules</Text>
      {snapshot?.schedules.length === 0 ? <Text style={styles.emptyText}>No simulated schedules yet.</Text> : null}
      {snapshot?.schedules.length ? <FeederCard style={design.group}>
        {[...snapshot.schedules].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id).map((item, index) => (
          <View key={item.id} style={[styles.scheduleRow, index < snapshot.schedules.length - 1 && design.divider]}>
            <FeederIcon name="bowls" size={24} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit Bowl ${item.bowl_id} at ${formatScheduleTime(item.time)}`}
              disabled={busy} style={styles.scheduleInfo} onPress={() => openEditor(item)}>
              <Text style={styles.cardValue}>{formatScheduleTime(item.time)}</Text>
              <Text style={design.detail}>Bowl {item.bowl_id} · Daily</Text>
            </Pressable>
            <Switch thumbClassName="bg-primary-foreground" className="bg-muted" accessibilityLabel={`Enable Bowl ${item.bowl_id} schedule at ${formatScheduleTime(item.time)}`}
              disabled={busy} value={item.enabled}
              onValueChange={(enabled) => save({ ...item, enabled }, item.id)} />
            <Pressable accessible={false} disabled={busy} onPress={() => openEditor(item)} style={{ minHeight: 48, justifyContent: "center" }}>
              <FeederIcon name="chevron-right" size={16} />
            </Pressable>
          </View>
        ))}
      </FeederCard> : null}
      {snapshot ? <FeederButton accessibilityRole="button" disabled={busy} style={[styles.primaryButton, styles.add]}
        onPress={() => openEditor()}>
        <Text style={styles.primaryButtonText}>Add schedule</Text>
      </FeederButton> : null}
      <Pressable accessibilityRole="button" disabled={busy} style={styles.refresh} onPress={() => void refresh()}>
        <Text style={styles.secondaryButtonText}>{busy ? "Updating schedules…" : "Refresh schedules"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = ({ colors, design }: FeederTheme) => StyleSheet.create({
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
  cardValue: { ...design.groupTitle, fontSize: 21, lineHeight: 27 },
  bowlOption: { flex: 1 },
  zone: { gap: 6 },
  zoneValue: { padding: 12, borderRadius: 12 },
  sheetAction: { minHeight: 48 },
  statusText: { ...design.muted, marginVertical: 5 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  deleteButton: { ...design.button, backgroundColor: colors.peach },
  deleteButtonText: { ...design.buttonText, color: colors.amber },
  errorText: { ...design.error, marginTop: 8 },
  emptyText: design.muted,
  upcoming: { minHeight: 62, backgroundColor: colors.hero, borderRadius: 18, padding: 12 },
  enabled: { paddingRight: 26, justifyContent: "space-between", flexWrap: "wrap", minHeight: 44 },
  scheduleRow: { flexDirection: "row", alignItems: "center", minHeight: 73, gap: 12, paddingHorizontal: 12 },
  scheduleInfo: { flex: 1, minHeight: 58, paddingVertical: 4, justifyContent: "center", gap: 6 },
  add: { minHeight: 48 },
  refresh: { minHeight: 44, alignSelf: "center", justifyContent: "center", marginTop: 5 },
});
