import { useCloudStatus } from "../state/useFeederDiagnostics";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { loadCloudFeedHistory, loadCloudHistory } from "../services/cloudTelemetry";
import { getConfidenceDisplayName, normalizeFoodClass } from "../services/pawplateApi";
import { useCloudTelemetry } from "../state/useCloudTelemetry";
import { FeederIcon, foodLabel, formatTime, ScreenHeading, useFeederTheme } from "./feederDesign";
import { FeederCard } from "./feederPrimitives";

import { FeederSelector } from "./FeederSelector";
import { useCloudWorkspace } from "../state/CloudWorkspace";
import { FeedingInsights } from "./FeedingInsights";
import { FeederAssistant } from "./FeederAssistant";
import { aiOrigin } from "../services/aiGateway";

const categories = ["All", "Feeding", "Scans", "Alerts", "Schedules"] as const;
const periods = [1, 7, 30] as const;
type Category = typeof categories[number];
type Activity = { id: string; type: Exclude<Category, "All">; at: string; title: string; detail?: string };
const readable = (value: string) => value.replaceAll("_", " ");

export function CloudHistory() {
  const { session, selected } = useCloudWorkspace();
  const { design } = useFeederTheme();
  const events = useCloudTelemetry(loadCloudHistory);
  const cloudStatus = useCloudStatus();
  const feeds = useCloudTelemetry(loadCloudFeedHistory);
  const { filters, category, days } = useHistoryFilters(false);
  const activities: Activity[] = (feeds?.data ?? []).map((run) => ({
    id: `feed:${run.id}`, type: "Feeding", at: run.finished_at ?? run.created_at,
    title: run.bowls?.position ? `Bowl ${run.bowls.position} feeding ${run.status === "completed" ? "complete" : readable(run.status)}` :
      `${run.schedule_id ? "Scheduled feeding" : "Manual feeding"} · ${readable(run.status)}`,
    detail: [run.bowls?.position ? (run.schedule_id ? "Scheduled feed" : "Manual feed") : "", run.detail].filter(Boolean).join(" · "),
  }));
  for (const event of events?.data ?? []) {
    const bowl = event.bowls?.position;
    switch (event.event_type) {
      case "simulator_detection":
        activities.push({ id: `scan:${event.details?.source_detection_id ?? event.id}`, type: "Scans", at: event.occurred_at,
          title: `${bowl ? `Bowl ${bowl}` : "Bowl"} ${event.status === "warning" ? "scan needs attention" : "scanned"}`,
          detail: [event.details?.food_class ? foodLabel(normalizeFoodClass(event.details.food_class)) : "",
            event.details?.confidence ? getConfidenceDisplayName(event.details.confidence).replace(" Confidence", " confidence") : ""].filter(Boolean).join(" · ") });
        break;
      case "schedule_change":
        activities.push({ id: event.id, type: "Schedules", at: event.occurred_at,
          title: `Schedule ${readable(event.details?.action ?? "updated")}`, detail: bowl ? `Bowl ${bowl}` : undefined });
        break;
      case "simulator_fault":
        activities.push({ id: event.id, type: "Alerts", at: event.occurred_at,
          title: event.details?.fault === "communication_lost" ? "Feeder connection lost" :
            event.details?.fault ? readable(event.details.fault) : "Feeder fault",
          detail: readable(event.status) });
        break;
    }
  }
  const cutoff = Date.now() - days * 86_400_000;
  const seen = new Set<string>();
  const visible = activities.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).filter((row) => {
    if ((category !== "All" && category !== row.type) || !(Date.parse(row.at) >= cutoff) || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  const groups = new Map<string, Activity[]>();
  for (const item of visible) {
    const day = historyDay(item.at);
    const items = groups.get(day) ?? [];
    items.push(item);
    groups.set(day, items);
  }
  const failed = events?.failed || feeds?.failed;
  const loading = !failed && (!events?.data || !feeds?.data);
  return <ScrollView style={design.page} contentContainerStyle={design.cloudPage} contentInsetAdjustmentBehavior="automatic"
    automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
    <ScreenHeading title="History" />
    <FeederSelector status={cloudStatus} />
    {filters}
    {session?.access_token && selected ? <FeederCard accessibilityLabel="History tools" style={[design.group, styles.tools]}>
      {aiOrigin() ? <>
        <FeedingInsights key={`${session.user.id}:${selected.id}:${days}`}
          feederId={selected.id} token={session.access_token} days={days} />
        <FeederAssistant key={`assistant:${session.user.id}:${selected.id}:${days}`}
          feederId={selected.id} token={session.access_token} days={days} />
      </> : <View style={design.toolRow}>
        <FeederIcon name="paw" />
        <Text style={[design.detail, design.flexible]}>Insights and assistant unavailable for this connection.</Text>
      </View>}
    </FeederCard> : null}
    {failed ? <Text accessibilityRole="alert" style={design.error}>Some cloud activity is unavailable. Showing any saved activity.</Text> : null}
    {loading ? <Text style={design.muted}>Loading activity...</Text> : null}
    {!visible.length && !failed && !loading ? <Text style={design.muted}>No matching activity.</Text> : null}
    {[...groups].map(([day, items]) => <View key={day} style={styles.page}>
      <Text accessibilityRole="header" style={design.groupTitle}>{day}</Text>
      <FeederCard style={design.group}>
        {items.map((item, index) => <HistoryRow key={item.id} type={item.type} warning={item.type === "Alerts"}
          at={item.at} title={item.title} detail={item.detail} last={index === items.length - 1} />)}
      </FeederCard>
    </View>)}
  </ScrollView>;
}

export function historyDay(at: string) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  const day = new Date();
  if (date.toDateString() === day.toDateString()) return "Today";
  day.setDate(day.getDate() - 1);
  return date.toDateString() === day.toDateString() ? "Yesterday" : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function useHistoryFilters(local: boolean) {
  const { design, colors } = useFeederTheme();
  const [category, setCategory] = useState<Category>("All");
  const [days, setDays] = useState(local ? Infinity : 30);
  const [expanded, setExpanded] = useState(false);
  const period = (n: number) => n === Infinity ? "All dates" : n === 1 ? "Past 24 hours" : `Past ${n} days`;
  const filters = <>
    <Pressable accessibilityRole="button" accessibilityLabel={period(days)} accessibilityHint={local ? "Choose a date range" : "Choose a date range or show only schedule changes"} accessibilityState={{ expanded }}
      onPress={() => setExpanded(!expanded)} style={[design.card, design.row, styles.period]}>
      <FeederIcon name="calendar-check" />
      <Text style={[design.label, styles.grow]}>{period(days)}{category === "Schedules" ? " · Schedules" : ""}</Text>
      <FeederIcon name="chevron-right" size={16} />
    </Pressable>
    {expanded ? <FeederCard style={design.group}>
      {(local ? [...periods, Infinity] : periods).map(n => <Pressable key={n} accessibilityRole="button"
        accessibilityLabel={period(n)} accessibilityState={{ selected: days === n }}
        style={[design.row, styles.period, design.divider]} onPress={() => { setDays(n); setExpanded(false); }}>
        <Text style={[design.label, styles.grow]}>{period(n)}</Text>
        {days === n ? <FeederIcon name="connection-check" /> : null}
      </Pressable>)}
      {!local ? <Pressable accessibilityRole="button" accessibilityLabel="Schedules" style={styles.period}
        onPress={() => { setCategory("Schedules"); setExpanded(false); }}>
        <Text style={design.label}>Schedule changes only</Text>
      </Pressable> : null}
    </FeederCard> : null}
    <FeederCard style={[design.card, styles.filters]}>
      {categories.slice(0, 4).map(item => <Pressable key={item} accessibilityRole="button" accessibilityLabel={item}
        accessibilityState={{ selected: item === category }} onPress={() => { setCategory(item); setExpanded(false); }}
        style={styles.tab}>
        <View style={[design.card, styles.option, category === item && { backgroundColor: colors.teal, borderColor: colors.teal }]}>
          <Text style={[design.label, category === item ? design.buttonText : design.secondaryText]}>{item}</Text>
        </View>
      </Pressable>)}
    </FeederCard>
  </>;
  return { category, days, filters };
}

export function HistoryRow({ type, warning, at, title, detail, last }: {
  type: Activity["type"]; warning: boolean; at: string; title: string; detail?: string | string[]; last: boolean;
}) {
  const { design, colors } = useFeederTheme();
  return <View style={[styles.item, warning && { backgroundColor: colors.peach }]}>
    <View style={[design.row, styles.content, !last && design.divider]}>
      <FeederIcon name={type === "Feeding" ? "history-feed" : type === "Scans" ? "history-scan" :
        type === "Schedules" ? "schedule" : "wifi"} />
      <Text style={[design.caption, warning && design.error, styles.clock]}>{formatTime(at)}</Text>
      <View style={styles.event}>
        <Text style={[design.label, warning && design.error]}>{title}</Text>
        {Array.isArray(detail) ? detail.map((line, i) => <Text key={i} style={design.caption}>{line}</Text>) :
          detail ? <Text style={design.caption}>{detail}</Text> : null}
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  tools: { paddingHorizontal: 12, gap: 0 },
  page: { gap: 12 },
  period: { paddingHorizontal: 12, minHeight: 44, justifyContent: "center" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 4, paddingHorizontal: 4 },
  tab: { flexGrow: 1, flexBasis: 64, minHeight: 42, justifyContent: "center" },
  option: { minHeight: 34, justifyContent: "center", alignItems: "center", borderRadius: 12 },
  item: { paddingHorizontal: 12 },
  content: { minHeight: 60, paddingVertical: 8, gap: 8, flexWrap: "wrap" },
  clock: { minWidth: 60, fontSize: 11 },
  event: { flexBasis: "60%", flexGrow: 1, gap: 4 },
  grow: { flex: 1, gap: 4 },
});
