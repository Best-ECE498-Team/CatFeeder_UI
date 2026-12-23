import { StyleSheet, Text, View } from "react-native";
import type { CloudBowlRow, CloudStatusRow } from "../services/cloudTelemetry";
import { getConfidenceDisplayName, getFoodClassDisplayName } from "../services/pawplateApi";
import { design, formatTime } from "./feederDesign";

export function CloudStatus({ snapshot }: { snapshot?: { data?: CloudStatusRow[]; failed: boolean } }) {
  if (!snapshot?.data?.length && !snapshot?.failed) return null;

  return (
    <View style={[design.card, styles.card]}>
      <Text accessibilityRole="header" style={design.value}>Cloud simulator status</Text>
      {snapshot.failed ? <Text style={design.error}>{snapshot.data?.length
        ? "Cloud refresh failed. Showing saved status." : "Cloud status unavailable."}</Text> : null}
      {snapshot.data?.map((row) => {
        const time = Date.parse(row.occurred_at);
        const stale = snapshot.failed || !Number.isFinite(time) || Date.now() - time > 20000;
        const link = row.details?.hardware?.board_link;
        const battery = row.details?.hardware?.power?.battery_percent;
        return (
          <View key={row.id}>
            <Text style={design.text}>{row.feeders?.name}</Text>
            <Text style={design.muted}>
              {stale ? "Last reported" : "Synced"} {formatTime(row.occurred_at)}
              {link === "online" || link === "unreachable" ? ` · Board ${link}` : ""}
              {typeof battery === "number" ? ` · Battery ${battery}%` : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function CloudBowls({ snapshot }: { snapshot?: { data?: CloudBowlRow[]; failed: boolean } }) {
  const bowls = snapshot?.data?.filter((bowl) => bowl.food_detections.length);
  if (!bowls?.length && !snapshot?.failed) return null;

  return (
    <View style={[design.card, styles.card]}>
      <Text accessibilityRole="header" style={design.value}>Cloud bowl results</Text>
      {snapshot?.failed ? <Text style={design.error}>{bowls?.length
        ? "Cloud refresh failed. Showing saved results." : "Cloud bowl results unavailable."}</Text> : null}
      {bowls?.map((bowl) => {
        const result = bowl.food_detections[0];
        return (
          <View key={bowl.id}>
            <Text style={design.text}>{bowl.feeders?.name} · Bowl {bowl.position}</Text>
            <Text style={design.muted}>
              {getFoodClassDisplayName(result.food_class)} · {getConfidenceDisplayName(result.confidence)} · {formatTime(result.captured_at)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14, marginBottom: 14, padding: 16, gap: 8 },
});
