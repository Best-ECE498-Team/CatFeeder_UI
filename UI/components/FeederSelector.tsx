import { Badge } from "panelui-native/components/badge";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isCloudStatusFresh, type CloudStatusRow } from "../services/cloudTelemetry";
import { useCloudWorkspace } from "../state/CloudWorkspace";
import { FeederIcon, useFeederTheme } from "./feederDesign";

type Status = { data?: CloudStatusRow[]; failed: boolean };

export function FeederSelector({ status }: { status?: Status }) {
  const { design, colors } = useFeederTheme();
  const { selected, chooseFeeder } = useCloudWorkspace();
  if (!selected) return null;
  const row = status?.data?.[0];
  const fresh = isCloudStatusFresh(row, status?.failed);
  const board = row?.details?.hardware?.board_link;
  const online = fresh && board === "online";
  const label = status?.failed ? "Offline" : !status?.data ? "Checking…" : !row ? "No report" :
    !fresh ? "Stale" : online ? "Online" : board === "unreachable" ? "Board offline" : "Board unknown";

  return <View style={[design.row, styles.header]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Choose feeder, current feeder ${selected.name}`}
      style={styles.target} onPress={chooseFeeder}>
      <View style={[design.row, design.secondary, styles.pill]}>
        <Text numberOfLines={1} style={[design.label, design.secondaryText, styles.name]}>{selected.name}</Text>
        <FeederIcon name="chevron-right" size={14} />
      </View>
    </Pressable>
    <Badge accessibilityLiveRegion="polite" variant={online ? "success" : "warning"}
      style={[styles.badge, { backgroundColor: online ? colors.mint : colors.peach }]}>
      <Text style={[design.caption, { fontFamily: "Inter_600SemiBold", color: online ? colors.teal : colors.amber }]}>{label}</Text>
    </Badge>
  </View>;
}

const styles = StyleSheet.create({
  header: { flexWrap: "wrap", gap: 8 },
  badge: { alignSelf: "center", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  target: { minHeight: 44, maxWidth: "100%", flexShrink: 1, justifyContent: "center" },
  pill: { paddingHorizontal: 19, paddingVertical: 8, borderRadius: 22, borderCurve: "continuous" },
  name: { flexShrink: 1, fontSize: 13 },
});
