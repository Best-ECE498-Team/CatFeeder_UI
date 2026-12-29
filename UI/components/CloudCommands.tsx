import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScheduleTimeField, type TimeMode } from "./ScheduleTimeField";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { BowlIcon, ConfirmFeed, FeederSheet } from "./FeederSheet";
import { Switch } from "panelui-native/components/switch";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { cloudClient } from "../services/cloudSession";
import { removeRemoteSchedule, resolveRemoteFeed, saveRemoteSchedule, toggleRemoteSchedule, type CommandFeeder, type RemoteAttempt } from "../services/cloudCommands";
import { formatScheduleTime } from "../services/upcomingFeeding";
import { nextCloudFeeding } from "../services/upcomingCloudFeeding";
import { isCloudStatusFresh, type CloudBowlRow } from "../services/cloudTelemetry";
import { getConfidenceDisplayName, normalizeFoodClass, SCHEDULE_TIME } from "../services/pawplateApi";
import { FeederIcon, foodLabel, formatTime, type FeederTheme, useFeederStyles } from "./feederDesign";
import { FeederCard, FeederInput, FeederButton } from "./feederPrimitives";

const active = (status: string) => status === "pending" || status === "running";
const label = (status: string) => status === "pending" ? "Waiting for simulator" :
  status === "running" ? "Accepted · feeding" : status.charAt(0).toUpperCase() + status.slice(1);

function scanLabel(scan?: CloudBowlRow["food_detections"][number]) {
  if (!scan) return "No saved scan";
  if (scan.success === false) return "Scan failed";
  return scan.uncertain ? "Unclear result" : foodLabel(normalizeFoodClass(scan.food_class));
}

export function CloudFeed({ feeder, userId, stale, bowls, reportedAt }: {
  feeder: CommandFeeder; userId: string; stale: boolean; bowls: CloudBowlRow[]; reportedAt?: string;
}) {
  const { design, styles } = useFeederStyles(makeStyles);
  const storageKey = `pawplate:remote-feed:${userId}:${feeder.id}`;
  const [target, setTarget] = useState<string>();
  const [showResult, setShowResult] = useState(false);
  const mounted = useRef(true);
  const [response, setResponse] = useState<CommandFeeder["simulator_feed_requests"][number]>();
  const [attempt, setAttempt] = useState<RemoteAttempt | null>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const positionOf = (id: string) => feeder.bowls.find((item) => item.id === id)?.position ?? "unknown";
  const runs = feeder.simulator_feed_requests.filter((run) => run.schedule_id === null);
  const current = runs.find((run) => run.id === attempt?.id);
  const pending = feeder.simulator_feed_requests.some((run) => active(run.status));
  const selected = feeder.bowls.find((bowl) => bowl.id === target);
  const scanFor = (id: string) => bowls.find((bowl) => bowl.id === id)?.food_detections[0];
  const confidence = (id: string) => {
    const scan = scanFor(id);
    return scan ? getConfidenceDisplayName(scan.confidence).replace("Confidence", "confidence") : "";
  };
  const empty = (id: string) => {
    const scan = scanFor(id);
    return scan?.food_class === "empty_bowl" && !scan.uncertain && scan.success !== false;
  };
  const selectedScan = selected && scanFor(selected.id);
  const blocked = busy || pending || stale || attempt !== null;
  const reported = attempt ? current ?? (response?.id === attempt.id ? response : undefined) : message ? undefined : runs[0];
  const validReport = () => isCloudStatusFresh({ occurred_at: reportedAt ?? "" });
  const allowedTarget = useRef<string | undefined>(undefined);
  allowedTarget.current = selected && !blocked && !empty(selected.id) ? selected.id : undefined;
  const close = () => { setTarget(undefined); setShowResult(false); };

  useEffect(() => {
    mounted.current = true;
    void AsyncStorage.getItem(storageKey).then((encoded) => {
      if (mounted.current) {
        setAttempt(encoded ? JSON.parse(encoded) : null);
        setShowResult(!!encoded);
      }
    }).catch(() => {
      if (mounted.current) setMessage("Could not restore the previous request. Reopen Bowls before sending a feed.");
    });
    return () => { mounted.current = false; };
  }, [storageKey]);

  async function send(bowl?: string) {
    if (!cloudClient || !mounted.current || inFlight.current || attempt === undefined) return;
    if (bowl && (allowedTarget.current !== bowl || !validReport())) return;
    if (!bowl && !attempt) return;
    allowedTarget.current = undefined;
    inFlight.current = true;
    setTarget(undefined);
    setShowResult(true);
    setBusy(true);
    setMessage("");
    try {
      const draft = attempt ?? { id: randomUUID(), bowl_id: bowl!, issuedAt: Date.now() };
      if (!attempt) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(draft));
        setAttempt(draft);
      }
      const result = await resolveRemoteFeed(cloudClient, feeder.id, userId, draft, {
        checkOnly: stale || !validReport() || !!current || empty(draft.bowl_id) || pending,
      });
      setResponse(result ?? undefined);
      if (!result && Date.now() - draft.issuedAt < 120_000) {
        setMessage("Request not found yet. Check again when the simulator is online.");
        return;
      }
      if (!result || !active(result.status)) {
        await AsyncStorage.removeItem(storageKey);
        setAttempt(null);
      }
      setMessage(result && active(result.status) ? "" : result ? `${label(result.status)} · Bowl ${positionOf(draft.bowl_id)}${result.detail ? ` · ${result.detail}` : ""}`
        : "The previous request expired before it could be submitted.");
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : "";
      if (code === "23505") {
        try {
          await AsyncStorage.removeItem(storageKey);
          setAttempt(null);
          setMessage("This simulator already has a feed request.");
        } catch {
          setMessage("Could not clear the local request. Check its status before starting another feed.");
        }
      } else {
        setMessage("Could not confirm the request. Check the same request before starting another feed.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.row}>
      {!showResult && (reported || message || attempt) ? <Action title="Feeding request" disabled={busy} onPress={() => setShowResult(true)} /> : null}
      <FeederSheet title={target ? "Confirm feeding" : "Feeding request"} open={!!target || showResult}
        busy={busy} onClose={close}>
        {target ? selected ? <ConfirmFeed position={selected.position}
          food={scanLabel(selectedScan)} detail={selectedScan && selected ? `${confidence(selected.id)} · ${formatTime(selectedScan.captured_at)}` : feeder.name}
          disabled={blocked || empty(selected.id)} onCancel={close} onConfirm={() => void send(selected.id)} />
          : <Text accessibilityRole="alert" style={design.error}>This bowl is no longer available.</Text> : <>
          {busy ? <Text accessibilityLiveRegion="polite" style={design.value}>Checking feeding request…</Text> : null}
          {reported ? <FeederCard style={[design.group, design.secondary, styles.pending]} accessibilityLiveRegion="polite">
            <View style={design.row}><FeederIcon name="calendar-check" size={24} />
              <Text style={[design.groupTitle, design.secondaryText, styles.switchLabel]}>{label(reported.status)}</Text>
            </View>
            <Text style={design.label}>{`Bowl ${positionOf(reported.bowl_id)} · Manual feed`}</Text>
            {reported.detail ? <Text style={design.text}>{reported.detail}</Text> : null}
            {active(reported.status) ? <Text style={design.detail}>Request submitted. The feeder has not confirmed the outcome yet.</Text> : null}
          </FeederCard> : null}
          {attempt && !reported && !message && !busy ? <Text style={design.value}>Awaiting confirmation · Bowl {positionOf(attempt.bowl_id)}</Text> : null}
          {message ? <Text accessibilityLiveRegion="polite" style={design.text}>{message}</Text> : null}
          {attempt ? <>
            <Action title={current && !active(current.status) ? "Clear finished request" : "Check feed result"}
              disabled={busy} onPress={() => void send()} />
            <Text style={design.detail}>You can return to this request from Bowls. Check History for the confirmed outcome.</Text>
          </> : null}
        </>}
      </FeederSheet>
      {feeder.bowls.map((bowl) => {
        const scan = scanFor(bowl.id);
        return <FeederCard key={bowl.id} style={[design.card, styles.bowl]}>
          <BowlIcon position={bowl.position} />
          <View style={styles.scan}>
            <Text style={[design.groupTitle, styles.bowlTitle]}>Bowl {bowl.position}</Text>
            <Text style={design.label}>{scanLabel(scan)}</Text>
            {scan ? <>
              <Text style={[design.caption, !empty(bowl.id) && design.secondaryText]}>{empty(bowl.id) ? "Empty bowl" : confidence(bowl.id)}</Text>
              <Text style={[design.caption, styles.stamp]}>Scanned {formatTime(scan.captured_at)}</Text>
            </> : null}
          </View>
          <FeederButton accessibilityRole="button" accessibilityLabel={`Feed bowl ${bowl.position}`} variant="primary"
            className="min-h-11 shadow-none border-0 opacity-100" style={[styles.feed, (blocked || empty(bowl.id)) && design.disabled]} disabled={blocked || empty(bowl.id)}
            onPress={() => setTarget(bowl.id)}>
            <Text style={[design.buttonText, (blocked || empty(bowl.id)) && design.disabledText]}>Feed now</Text>
          </FeederButton>
        </FeederCard>;
      })}
      {stale ? <Text style={design.muted}>Feeding unavailable while the simulator or cloud connection is offline.</Text> : null}
    </View>
  );
}

export function CloudSchedules({ feeder, userId, stale, onChange, bowls }: { feeder: CommandFeeder; bowls?: CloudBowlRow[]; userId: string; stale: boolean; onChange?: () => void }) {
  const { design, styles } = useFeederStyles(makeStyles);
  const [draft, setDraft] = useState<{ id?: string; bowl_id: string; local_time: string; timezone: string; enabled: boolean }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const [timeMode, setTimeMode] = useState<TimeMode>("keyboard");
  const upcoming = nextCloudFeeding(feeder, Date.now());

  const schedules = [...feeder.feeding_schedules].sort((a, b) => a.local_time.localeCompare(b.local_time));
  const zones = [...new Set(schedules.map((item) => item.timezone))];
  const position = (id: string) => feeder.bowls.find((bowl) => bowl.id === id)?.position;
  const scan = bowls?.find((bowl) => bowl.id === upcoming?.bowlId)?.food_detections[0];
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: upcoming?.timezone });
  const day = upcoming && (date.format(upcoming.at) === date.format(Date.now()) ? "Today" : date.format(upcoming.at));

  async function change(operation: "save" | "delete" | "toggle", input = draft) {
    if (!input || inFlight.current || stale || (operation !== "save" && !input.id)) return;
    const { id, ...schedule } = input;
    const localTime = schedule.local_time.trim().replace(/^(\d):/, "0$1:");
    const timezone = schedule.timezone.trim();
    if (operation === "save" && !SCHEDULE_TIME.test(localTime)) {
      setMessage("Enter a 24-hour time, such as 09:30 or 17:45.");
      return;
    }
    if (operation === "save" && !timezone) {
      setMessage("Enter a time zone, such as America/Toronto or UTC.");
      return;
    }
    if (!cloudClient) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(operation === "delete" ? "Deleting remote schedule..." : "Saving remote schedule...");
    try {
      if (operation === "delete" && id) await removeRemoteSchedule(cloudClient, feeder.id, id);
      else if (operation === "toggle" && id) await toggleRemoteSchedule(cloudClient, feeder.id, id, schedule.enabled);
      else await saveRemoteSchedule(cloudClient, feeder.id, userId, { ...schedule, local_time: localTime, timezone }, id);
      setDraft(undefined);
      onChange?.();
      setMessage(operation === "delete" ? "Remote schedule deleted." : "Remote schedule saved.");
    } catch {
      setMessage("Could not save the change. Check the time zone, existing schedules, and connection.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.row}>
      {zones.length ? <Text style={design.detail}>Time zone · {zones.join(", ")}</Text> : null}
      <View style={[design.row, styles.upcoming]}>
        <FeederIcon name="calendar-check" size={22} />
        <View style={styles.switchLabel}>
          <Text style={design.label}>{upcoming ? `${stale ? "Last reported" : "Next feeding"} · ${day}, ${upcoming.time}` : "No upcoming feeding"}</Text>
          {upcoming ? <Text style={design.caption}>Bowl {position(upcoming.bowlId) ?? "unknown"}
            {scan ? ` · ${scanLabel(scan)}` : ""}{zones.length > 1 ? ` · ${upcoming.timezone}` : ""}</Text> : null}
        </View>
      </View>
      <Text accessibilityRole="header" style={design.groupTitle}>Daily feeding schedules</Text>
      {schedules.length ? <FeederCard style={[design.group, styles.card]}>
        {schedules.map((schedule, index) => {
          const latest = feeder.simulator_feed_requests.find((run) => run.schedule_id === schedule.id);
          const time = formatScheduleTime(schedule.local_time.slice(0, 5));
          const bowl = position(schedule.bowl_id) ?? "unknown";
          const days = schedule.recurring_days;
          const repeat = days && days.length < 7 ? days.map(d => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]).join(", ") || "No days" : "Daily";
          const edit = () => { setMessage(""); setTimeMode("wheel"); setDraft({ ...schedule, local_time: schedule.local_time.slice(0, 5) }); };
          return (
            <View key={schedule.id} style={[design.row, styles.schedule, index > 0 && styles.separator]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit schedule, Bowl ${bowl} at ${time}, ${repeat}`}
                disabled={busy || stale} onPress={edit} style={[design.row, styles.edit]}>
                <FeederIcon name="bowls" size={24} />
                <View style={styles.switchLabel}>
                  <Text style={[design.groupTitle, styles.time]}>{time}</Text>
                  <Text style={design.detail}>Bowl {bowl} · {repeat}{zones.length > 1 ? ` · ${schedule.timezone}` : ""}</Text>
                  {latest ? <Text style={design.caption}>{label(latest.status)}{latest.detail ? ` · ${latest.detail}` : ""}</Text> : null}
                </View>
              </Pressable>
              <Switch thumbClassName="bg-primary-foreground" className="bg-muted" accessibilityLabel={`Enable Bowl ${bowl} schedule at ${time}`} value={schedule.enabled}
                disabled={busy || stale} onValueChange={enabled => void change("toggle", { ...schedule, enabled })} />
              <Pressable accessible={false} disabled={busy || stale} onPress={edit} style={styles.chevron}>
                <FeederIcon name="chevron-right" size={16} />
              </Pressable>
            </View>
          );
        })}
      </FeederCard> : null}
      <FeederSheet title={draft?.id ? "Edit schedule" : "New schedule"} open={!!draft} busy={busy} wheelTouch={timeMode === "scrolling"}
        onClose={() => { setDraft(undefined); setMessage(""); }}>
        {draft ? <>
          {draft.id ? <Text style={design.label}>{`Bowl ${position(draft.bowl_id) ?? "unknown"}`}</Text> : <View style={styles.actions}>
            {feeder.bowls.map((bowl) => (
              <Action key={bowl.id} title={`Bowl ${bowl.position}`} selected={draft.bowl_id === bowl.id} disabled={busy}
                onPress={() => setDraft({ ...draft, bowl_id: bowl.id })} />
            ))}
          </View>}
          <ScheduleTimeField value={draft.local_time} mode={timeMode} disabled={busy}
            onModeChange={setTimeMode} onInvalid={setMessage}
            onChange={(local_time) => {
              setMessage("");
              setDraft((current) => current && { ...current, local_time });
            }} />
          <Text style={design.muted}>Time zone</Text>
          <FeederInput accessibilityLabel="Remote feeding time zone" style={styles.input} placeholder="UTC"
            autoCapitalize="none" autoCorrect={false} value={draft.timezone}
            onChangeText={(timezone) => setDraft({ ...draft, timezone })} editable={!busy} />
          <View style={[design.row, styles.switchRow]}>
            <Text style={[design.label, styles.switchLabel]}>Daily schedule enabled</Text>
            <Switch thumbClassName="bg-primary-foreground" className="bg-muted" accessibilityLabel="Daily schedule enabled" value={draft.enabled} disabled={busy || stale}
              onValueChange={(enabled) => setDraft({ ...draft, enabled })} />
          </View>
          <Action title="Save schedule" primary disabled={busy || stale}
            onPress={() => void change("save")} />
          {draft.id ? <Action title="Delete schedule" disabled={busy || stale} onPress={() => void change("delete")} /> : null}
          <Action title="Cancel" disabled={busy} onPress={() => { setDraft(undefined); setMessage(""); }} />
          {message ? <Text accessibilityLiveRegion="polite" style={design.muted}>{message}</Text> : null}
          {stale ? <Text accessibilityRole="alert" style={design.error}>Cloud connection unavailable.</Text> : null}
        </> : null}
      </FeederSheet>
      {!draft ? (
        <Action title="Add schedule" primary disabled={busy || stale || !feeder.bowls.length}
          onPress={() => { setMessage(""); setTimeMode("keyboard"); setDraft({ bowl_id: feeder.bowls[0].id, local_time: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", enabled: false }); }} />
      ) : null}
      {!draft && message ? <Text accessibilityLiveRegion="polite" style={design.muted}>{message}</Text> : null}
      {stale ? <Text style={design.muted}>Last cloud read. Refresh is temporarily unavailable.</Text> : null}
    </View>
  );
}

function Action({ title, disabled, onPress, primary, selected }: {
  title: string; disabled: boolean; onPress: () => void; primary?: boolean; selected?: boolean;
}) {
  const { design, styles } = useFeederStyles(makeStyles);
  const emphasized = primary || selected;
  return <FeederButton variant={emphasized ? "primary" : selected === false ? "outline" : title === "Cancel" ? "ghost" : "secondary"}
    style={[selected != null ? styles.switchLabel : styles.action, primary && design.primary]}
    accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}>
    <Text style={[design.buttonText, !emphasized && design.secondaryText]}>{title}</Text>
  </FeederButton>;
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  card: { paddingHorizontal: 12 },
  pending: { padding: 17, gap: 12 },
  bowlTitle: { fontSize: 16, lineHeight: 20 },
  stamp: { fontSize: 11 },
  feed: { minWidth: 104, borderRadius: 13 },
  bowl: { padding: 12, minHeight: 105, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  scan: { flexGrow: 1, flexBasis: 122, gap: 3 },
  row: { gap: 12 },
  upcoming: { borderRadius: 18, borderCurve: "continuous", padding: 12, minHeight: 62, backgroundColor: colors.hero },
  schedule: { minHeight: 73, gap: 6 },
  edit: { flex: 1, minHeight: 72, paddingVertical: 8, gap: 12 },
  time: { fontSize: 21, lineHeight: 27, marginBottom: 3 },
  chevron: { width: 28, minHeight: 48, alignItems: "center", justifyContent: "center" },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  switchRow: { minHeight: 44, paddingRight: 26 },
  switchLabel: { flex: 1 },
  action: { minHeight: 48 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { backgroundColor: colors.panel, fontFamily: "Inter_400Regular", minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, color: colors.ink, paddingHorizontal: 12 },
});
