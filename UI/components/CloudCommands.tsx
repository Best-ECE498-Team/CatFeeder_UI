import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { cloudClient } from "../services/cloudSession";
import { removeRemoteSchedule, resolveRemoteFeed, saveRemoteSchedule, type CommandFeeder, type RemoteAttempt } from "../services/cloudCommands";
import { SCHEDULE_TIME } from "../services/pawplateApi";
import { colors, design } from "./feederDesign";

const active = (status: string) => status === "pending" || status === "running";
const label = (status: string) => status === "pending" ? "Waiting for simulator" :
  status === "running" ? "Accepted · feeding" : status.charAt(0).toUpperCase() + status.slice(1);

export function CloudFeed({ feeder, userId, stale }: { feeder: CommandFeeder; userId: string; stale: boolean }) {
  const storageKey = `pawplate:remote-feed:${userId}:${feeder.id}`;
  const [attempt, setAttempt] = useState<RemoteAttempt | null>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const runs = feeder.simulator_feed_requests.filter((run) => run.schedule_id === null);
  const current = runs.find((run) => run.id === attempt?.id);
  const pending = runs.some((run) => active(run.status));

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(storageKey).then((encoded) => {
      if (mounted) setAttempt(encoded ? JSON.parse(encoded) : null);
    }).catch(() => {
      if (mounted) setMessage("Could not restore the previous request. Reload Settings before sending a feed.");
    });
    return () => { mounted = false; };
  }, [storageKey]);

  async function send(bowl?: string) {
    if (!cloudClient || inFlight.current || attempt === undefined) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const draft = attempt ?? { id: randomUUID(), bowl_id: bowl!, issuedAt: Date.now() };
      if (!attempt) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(draft));
        setAttempt(draft);
      }
      const result = await resolveRemoteFeed(cloudClient, feeder.id, userId, draft);
      if (!result || !active(result.status)) {
        await AsyncStorage.removeItem(storageKey);
        setAttempt(null);
      }
      setMessage(result ? `${label(result.status)}${result.detail ? ` · ${result.detail}` : ""}`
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
    <View style={[design.card, styles.card]}>
      <Text accessibilityRole="header" style={design.value}>Remote simulator feed · {feeder.name}</Text>
      {runs[0] ? <Text style={design.text}>{label(runs[0].status)} · Bowl {feeder.bowls.find((bowl) => bowl.id === runs[0].bowl_id)?.position}
        {runs[0].detail ? ` · ${runs[0].detail}` : ""}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={design.muted}>{message}</Text> : null}
      {attempt ? <Action title={current ? (active(current.status) ? "Check existing request" : "Clear finished request") : "Retry the same request"}
        disabled={busy} onPress={() => void send()} /> : (
        <View style={styles.actions}>
          {feeder.bowls.map((bowl) => <Action key={bowl.id} title={`Feed bowl ${bowl.position}`}
            disabled={busy || pending || stale || attempt === undefined} onPress={() => void send(bowl.id)} />)}
        </View>
      )}
      {stale ? <Text style={design.muted}>Last cloud read. Refresh is temporarily unavailable.</Text> : null}
    </View>
  );
}

export function CloudSchedules({ feeder, userId, stale }: { feeder: CommandFeeder; userId: string; stale: boolean }) {
  const [draft, setDraft] = useState<{ id?: string; bowl_id: string; local_time: string; timezone: string; enabled: boolean }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function change(operation: "save" | "delete") {
    if (!draft || inFlight.current || stale) return;
    const { id, ...schedule } = draft;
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
      else await saveRemoteSchedule(cloudClient, feeder.id, userId, { ...schedule, local_time: localTime, timezone }, id);
      setDraft(undefined);
      setMessage(operation === "delete" ? "Remote schedule deleted." : "Remote schedule saved.");
    } catch {
      setMessage("Could not save the change. Check the time zone, existing schedules, and connection.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={[design.card, styles.card]}>
      <Text accessibilityRole="header" style={design.value}>Remote simulator schedules · {feeder.name}</Text>
      {feeder.feeding_schedules.map((schedule) => {
        const latest = feeder.simulator_feed_requests.find((run) => run.schedule_id === schedule.id);
        return (
          <View key={schedule.id} style={styles.row}>
            <Text style={design.text}>Bowl {feeder.bowls.find((bowl) => bowl.id === schedule.bowl_id)?.position}
              { ` · ${schedule.local_time.slice(0, 5)} ${schedule.timezone} · ${schedule.enabled ? "Enabled" : "Disabled"}`}</Text>
            {latest ? <Text style={design.muted}>{label(latest.status)}{latest.detail ? ` · ${latest.detail}` : ""}</Text> : null}
            <Action title="Edit remote schedule" disabled={busy || stale}
              onPress={() => setDraft({ ...schedule, local_time: schedule.local_time.slice(0, 5) })} />
          </View>
        );
      })}
      {draft ? (
        <View style={styles.row}>
          <View style={styles.actions}>
            {feeder.bowls.map((bowl) => (
              <Action key={bowl.id} title={`Bowl ${bowl.position}${draft.bowl_id === bowl.id ? " selected" : ""}`} disabled={busy}
                onPress={() => setDraft({ ...draft, bowl_id: bowl.id })} />
            ))}
          </View>
          <Text style={design.muted}>Daily time (24-hour)</Text>
          <TextInput accessibilityLabel="Remote feeding time" style={styles.input} placeholder="HH:MM"
            value={draft.local_time} onChangeText={(local_time) => setDraft({ ...draft, local_time })} editable={!busy} />
          <Text style={design.muted}>Time zone</Text>
          <TextInput accessibilityLabel="Remote feeding time zone" style={styles.input} placeholder="UTC"
            autoCapitalize="none" autoCorrect={false} value={draft.timezone}
            onChangeText={(timezone) => setDraft({ ...draft, timezone })} editable={!busy} />
          <Action title={draft.enabled ? "Schedule enabled" : "Schedule disabled"} disabled={busy}
            onPress={() => setDraft({ ...draft, enabled: !draft.enabled })} />
          <Action title="Save remote schedule" disabled={busy || stale}
            onPress={() => void change("save")} />
          {draft.id ? <Action title="Delete remote schedule" disabled={busy || stale} onPress={() => void change("delete")} /> : null}
          <Action title="Cancel" disabled={busy} onPress={() => setDraft(undefined)} />
        </View>
      ) : (
        <Action title="Add remote daily schedule" disabled={busy || stale || !feeder.bowls.length}
          onPress={() => setDraft({ bowl_id: feeder.bowls[0].id, local_time: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", enabled: false })} />
      )}
      {message ? <Text accessibilityLiveRegion="polite" style={design.muted}>{message}</Text> : null}
      {stale ? <Text style={design.muted}>Last cloud read. Refresh is temporarily unavailable.</Text> : null}
    </View>
  );
}

function Action({ title, disabled, onPress }: { title: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[design.button, design.secondary, disabled && design.disabled]}>
    <Text style={[design.buttonText, disabled ? design.disabledText : design.secondaryText]}>{title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10, marginBottom: 12 },
  row: { gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, color: colors.ink, paddingHorizontal: 12 },
});
