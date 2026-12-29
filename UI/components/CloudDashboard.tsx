import { router } from "expo-router";
import { FeederOverview } from "./FeederOverview";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { loadCloudCommands } from "../services/cloudCommands";
import { loadCloudBowls } from "../services/cloudTelemetry";
import { normalizeFoodClass } from "../services/pawplateApi";
import { nextCloudFeeding } from "../services/upcomingCloudFeeding";
import { useCloudTelemetry } from "../state/useCloudTelemetry";
import { FeederSelector } from "./FeederSelector";
import { cloudHealth, useCloudStatus, FAULT_MESSAGES } from "../state/useFeederDiagnostics";
import { FeederIcon, foodLabel, formatTime, PawPlateCat, ScreenHeading, type FeederTheme, useFeederStyles } from "./feederDesign";
import { FeederCard, FeederButton } from "./feederPrimitives";

export function CloudDashboard() {
  const { design, styles } = useFeederStyles(makeStyles);
  const status = useCloudStatus();
  const bowls = useCloudTelemetry(loadCloudBowls);
  const commands = useCloudTelemetry(loadCloudCommands);
  const { width, fontScale } = useWindowDimensions();
  const row = status?.data?.[0];
  const { stale, powerIsFresh, temperaturesAreStale } = cloudHealth(row, status?.failed);
  const recent = !stale;
  const offline = !recent && Boolean(status?.failed || row);
  const hardware = row?.details?.hardware;
  const meal = nextCloudFeeding(commands?.data?.[0], Date.now());
  const mealBowl = bowls?.data?.find((bowl) => bowl.id === meal?.bowlId);
  const scheduleStale = offline || commands?.failed;
  const compact = width / fontScale < 360;
  const faults = row?.details?.faults;
  const runs = commands?.failed ? undefined : commands?.data?.[0]?.simulator_feed_requests;
  const activity = row?.details?.scanning;
  const operation = runs?.some((run) => run.status === "running") ? "Feeding" :
    activity === true ? "Scanning" : runs?.some((run) => run.status === "pending") ? "Feed pending" :
    activity === false && hardware?.board_link === "online" && runs ? "Idle" : undefined;
  const scans = [1, 2, 3].map((position) => {
    const bowl = bowls?.data?.find((item) => item.position === position);
    const scan = bowl?.food_detections[0];
    if (!scan) return bowl ? "No scan" : "Unavailable";
    if (scan.success === false) return "Scan failed";
    return scan.uncertain ? "Unclear" : foodLabel(normalizeFoodClass(scan.food_class));
  });
  return (
    <ScrollView style={design.page} contentContainerStyle={[design.cloudPage, offline && styles.content]} contentInsetAdjustmentBehavior="automatic">
      <ScreenHeading title="PawPlate" leading={<FeederIcon name="paw" size={29} />} />
      <FeederSelector status={status} />
      {offline ? <FeederCard style={[design.card, styles.warning, styles.retry]} accessibilityLiveRegion="polite">
        <View style={styles.warningText}>
          <Text accessibilityRole="header" style={design.error}>
            {status?.failed ? "Cloud connection unavailable" : "Feeder status is out of date"}
          </Text>
          <Text style={design.muted}>{row && Number.isFinite(Date.parse(row.occurred_at))
            ? `Last reported · ${new Date(row.occurred_at).toLocaleDateString()} ${formatTime(row.occurred_at)}`
            : "No cloud readings are available."}</Text>
        </View>
        <FeederButton accessibilityRole="button" variant="secondary" accessibilityLabel="Retry connection" style={styles.retryButton} onPress={() => {
          status?.refresh(); bowls?.refresh(); commands?.refresh();
        }}>
          <Text style={[design.buttonText, design.secondaryText]}>Retry</Text>
        </FeederButton>
      </FeederCard> : null}
      {faults?.active.length ? <FeederCard style={[design.card, styles.warning]} accessibilityLiveRegion="polite">
        {[...new Set(faults.active)].map((fault) => <Text key={fault} style={design.error}>
          {recent ? "" : "Last reported: "}{FAULT_MESSAGES[fault]}
        </Text>)}
      </FeederCard> : null}
      <Pressable accessibilityRole="button" accessibilityHint="View feeding schedule" style={scheduleStale ? [design.card, styles.savedMeal] : styles.hero}
        onPress={() => router.navigate("/schedule")}>
        <View style={styles.grow}>
          <Text style={design.detail}>{scheduleStale && commands?.data ? "Last reported schedule" : "Next feeding"}</Text>
          <Text style={[design.screenTitle, styles.meal, (scheduleStale || compact) && styles.compactMeal]}>
            {meal?.time ?? (commands?.data ? "No upcoming schedule" : "Not available")}
            {scheduleStale && mealBowl ? ` · Bowl ${mealBowl.position}` : ""}
          </Text>
          {scheduleStale ? <Text style={design.error}>Feeding status is unconfirmed while offline</Text> :
            meal ? <Text style={design.label}>
              {mealBowl ? `Bowl ${mealBowl.position} · ${scans[mealBowl.position - 1]}` : meal.timezone}
              {mealBowl && meal.timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone ? ` · ${meal.timezone}` : ""}
            </Text> : null}
        </View>
        {scheduleStale || compact ? <PawPlateCat compact /> :
          <View style={styles.cat}><PawPlateCat /></View>}
      </Pressable>
      <FeederOverview hardware={hardware} faults={faults} operation={operation} stale={stale}
        temperaturesAreStale={temperaturesAreStale} powerIsFresh={powerIsFresh}
        bowls={scans} saved={!!bowls?.failed || stale} />
    </ScrollView>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  content: { gap: 8 },
  cat: { marginRight: 20, transform: [{ scale: 0.88 }] },
  savedMeal: { padding: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  compactMeal: { fontSize: 23 },
  retryButton: { minWidth: 96, minHeight: 48 },
  grow: { flex: 1 },
  hero: { backgroundColor: colors.hero, borderRadius: 19, borderCurve: "continuous", minHeight: 139, padding: 14, flexDirection: "row", alignItems: "center", gap: 8 },
  meal: { marginVertical: 4, fontSize: 32, fontVariant: ["tabular-nums"] },
  warningText: { flexGrow: 1, flexBasis: 170, gap: 4 },
  retry: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  warning: { backgroundColor: colors.peach, padding: 12, gap: 8 },
});
