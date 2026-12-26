import { StyleSheet, Text, View } from "react-native";
import type { CloudBowlRow } from "../services/cloudTelemetry";
import { getConfidenceDisplayName, getFoodClassDisplayName } from "../services/pawplateApi";
import { formatTime, useFeederTheme } from "./feederDesign";
import { FeederCard } from "./feederPrimitives";

export function CloudBowls({ snapshot }: { snapshot?: { data?: CloudBowlRow[]; failed: boolean } }) {
  const { design } = useFeederTheme();
  const bowls = snapshot?.data?.filter((bowl) => bowl.food_detections.length);
  if (!bowls?.length && !snapshot?.failed) return null;

  return (
    <FeederCard style={[design.card, styles.card]}>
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
    </FeederCard>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14, marginBottom: 14, padding: 16, gap: 8 },
});
