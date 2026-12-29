import { useStatusAnnouncement } from "./useStatusAnnouncement";
import { randomUUID } from "expo-crypto";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { gatewayRequest } from "../services/aiGateway";
import { FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederButton } from "./feederPrimitives";

const counts = ["scans", "completed", "requests", "scheduled", "changes", "first_half", "second_half"] as const;
type Summary = Record<typeof counts[number], number> & {
  feeder_id: string; days: number; start: string; end: string; latest: string | null;
  stale: boolean; highlight: "scans" | "completed" | "changes" | null;
};

function valid(summary: Summary, feeder: string, days: number, paid: boolean) {
  if (summary?.feeder_id !== feeder || summary.days !== days || typeof summary.stale !== "boolean" ||
    !counts.every(key => Number.isSafeInteger(summary[key]) && summary[key] >= 0) ||
    summary.first_half + summary.second_half !== summary.completed || summary.scheduled > summary.requests ||
    (summary.highlight !== null && (!paid || summary.stale ||
      !["scans", "completed", "changes"].includes(summary.highlight) || !summary[summary.highlight]))) return false;
  const utc = (value: string) => typeof value === "string" && /T.*(Z|\+00:00)$/.test(value) ? Date.parse(value) : NaN;
  const start = utc(summary.start);
  const end = utc(summary.end);
  return end - start === days * 86_400_000 && (summary.latest === null
    ? summary.scans + summary.requests + summary.completed + summary.changes === 0
    : utc(summary.latest) >= start && utc(summary.latest) <= end);
}

export function FeedingInsights({ feederId, days, token }: { feederId: string; days: number; token: string }) {
  const { design } = useFeederTheme();
  const [summary, setSummary] = useState<Summary>();
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  // The server marks records older than one day as stale. A visible summary also ages.
  const expiry = summary?.latest ? Date.parse(summary.latest) + 86_400_000 : 0;
  const [, updateAge] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!expiry) return;
    const expire = () => { setConfirm(false); updateAge(n => n + 1); };
    const delay = expiry - Date.now();
    if (delay < 0) return expire();
    const timer = setTimeout(expire, delay + 1);
    return () => clearTimeout(timer);
  }, [expiry]));
  const stale = summary?.stale || (expiry > 0 && Date.now() > expiry);
  useStatusAnnouncement(notice || (summary
    ? (!summary.latest ? "No records for this period." : stale ? "Insights ready. Records may be stale."
      : summary.highlight ? "Highlight available." : "Insights ready.")
    : ""));
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function load(paid = false) {
    if (active.current || (paid && (!confirm || stale || Date.now() > expiry))) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setConfirm(false);
    if (!paid) setSummary(undefined);
    setNotice("Loading…");
    try {
      const data = await gatewayRequest("feeding-insights", feederId, token, controller.signal, {
        days, body: paid ? { days, request_id: randomUUID(), consent: true } : undefined,
      });
      if (controller.signal.aborted || !valid(data, feederId, days, paid)) throw new Error();
      setSummary(data);
      setNotice(paid && data.highlight === null && !data.stale ? "No highlight selected." : "");
    } catch {
      setNotice(paid ? "AI highlight unavailable. Keeping the previous summary." : "Insights unavailable.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
    }
  }

  const busy = notice === "Loading…";
  const action = (label: string, onPress: () => void, primary = false) => <FeederButton accessibilityRole="button"
    disabled={busy} loading={busy && label === "AI highlight"} accessibilityLabel={label} onPress={onPress}
    style={[design.button, !primary && design.secondary, !confirm && design.flexible]}>
    <Text style={[design.buttonText, !primary && design.secondaryText, { flexShrink: 1 }]}>{label}</Text>
  </FeederButton>;
  const stamp = (at: string) => new Date(at).toLocaleString();
  const label = (n: number, name: string) => `${n} ${name}${n === 1 ? "" : "s"}`;
  const labels = summary && {
    scans: label(summary.scans, "scan"), completed: label(summary.completed, "completed feed"),
    changes: label(summary.changes, "schedule change"),
  };
  return <View style={design.divider}>
    <Pressable accessibilityRole="button" accessibilityState={{ busy, expanded: !!summary, disabled: busy || confirm }}
      accessibilityHint={summary ? "Close this summary" : "Summarize all activity in the selected period"}
      disabled={busy || confirm} style={design.toolRow}
      onPress={() => {
        if (!summary) return load();
        setSummary(undefined);
        setNotice("");
      }}>
      <FeederIcon name="diagnostics" />
      <Text style={[design.label, design.flexible]}>{summary ? "Hide insights" : "Show insights"}</Text>
      <View style={{ transform: [{ rotate: summary ? "-90deg" : "90deg" }] }}><FeederIcon name="chevron-right" size={16} /></View>
    </Pressable>
    {summary || notice ? <View style={{ gap: 12, paddingBottom: 12 }}>
      {summary && labels ? <>
        <Text style={design.detail}>All activity · {days === 1 ? "Past 24 hours" : `Past ${days} days`}</Text>
        <Text style={[design.caption, design.numeric]}>{`${stamp(summary.start)} – ${stamp(summary.end)}`}</Text>
        {stale && summary.latest ? <Text style={design.error}>Records may be stale.</Text> : null}
        {summary.highlight ? <Text style={[design.label, design.secondaryText]}>AI highlight · {labels[summary.highlight]}</Text> : null}
        {summary.latest ? <>
          <View style={design.callout} accessibilityLiveRegion="polite">
            <View style={design.split}>
              <Text style={[design.groupTitle, design.numeric]}>{labels.scans}</Text>
              <Text style={[design.groupTitle, design.numeric]}>{labels.completed}</Text>
            </View>
            <Text style={design.text}>{`${label(summary.requests, "request")} started · ${summary.scheduled} scheduled`}</Text>
            <Text style={design.text}>{labels.changes}</Text>
          </View>
          {summary.completed < 2 ? <Text style={design.detail}>Too few completed feeds to compare periods.</Text> : <>
            <Text style={design.label}>Completed feeds by period</Text>
            <View style={design.split}>
              <Text style={[design.text, design.numeric]}>{`First half · ${summary.first_half}`}</Text>
              <Text style={[design.text, design.numeric]}>{`Second half · ${summary.second_half}`}</Text>
            </View>
          </>}
          <Text style={design.caption}>Latest record · {stamp(summary.latest)}</Text>
        </> : <Text style={design.detail}>No records for this period.</Text>}
        <Text style={design.detail}>Records show feeder activity. Actual consumption is unknown.</Text>
      </> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={busy ? design.detail : design.error}>{notice}</Text> : null}
      {confirm ? <>
        <Text style={design.text}>Send activity counts only to OpenAI to select a highlight? This may incur a cost.</Text>
        {action("Decline", () => setConfirm(false))}
        {action("Send counts", () => load(true), true)}
      </> : summary ? <View style={design.split}>
        {action("Refresh insights", () => load())}
        {summary.latest && !summary.highlight && !stale && (summary.scans || summary.completed || summary.changes)
          ? action("AI highlight", () => setConfirm(true)) : null}
      </View> : null}
    </View> : null}
  </View>;
}
