import { router } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";

import { CloudAccountCard } from "../../components/CloudAccountCard";
import { ConnectionStatus } from "../../components/ConnectionStatus";
import { colors, design, FeederIcon, ScreenHeading } from "../../components/feederDesign";
import { PI_API_BASE_URL } from "../../constants/api";
import { FOOD_DETECTION_TIMEOUT_MS, isSimulatorStatus } from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";

export default function SettingsScreen() {
  const { clearBowlResults, clearHistory, connectionState, isStatusLoading, refreshStatus, status, statusError } = usePawPlate();
  const simulator = isSimulatorStatus(status);

  const confirmClearBowlResults = () => Alert.alert(
    "Clear local bowl results?",
    "This removes scans saved on this device. The simulator keeps its saved results.",
    [{ text: "Cancel", style: "cancel" }, { text: "Clear", style: "destructive", onPress: clearBowlResults }]
  );
  const confirmClearHistory = () => Alert.alert(
    "Clear history?",
    "This removes local feeder activity. The simulator keeps its scheduled run records.",
    [{ text: "Cancel", style: "cancel" }, { text: "Clear", style: "destructive", onPress: clearHistory }]
  );

  return (
    <ScrollView
      style={design.page}
      contentContainerStyle={design.container}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeading title="Settings" simulator={simulator} />
      <View style={[design.card, styles.connection]}>
        <View style={design.row}>
          <FeederIcon name="wifi" />
          <Text style={[design.text, styles.grow]}>{simulator ? "Simulator API" : "Feeder API"}</Text>
          <ConnectionStatus state={connectionState} isLoading={isStatusLoading} />
        </View>
        <Text selectable style={styles.endpoint}>{PI_API_BASE_URL}</Text>
        {statusError ? <Text style={design.error} accessibilityLiveRegion="polite">{statusError}</Text> : null}
        <Pressable accessibilityRole="button" style={[design.button, design.secondary, styles.testButton]}
          onPress={() => void refreshStatus()} disabled={isStatusLoading}>
          <Text style={[design.buttonText, design.secondaryText]}>{isStatusLoading ? "Testing…" : "Test connection"}</Text>
        </Pressable>
      </View>

      <Text accessibilityRole="header" style={[design.sectionTitle, design.section]}>Feeder</Text>
      <View style={[design.card, styles.list]}>
        <Pressable accessibilityRole="button" style={[design.row, styles.row, design.divider]}
          onPress={() => router.push({ pathname: "/diagnostics", params: { from: "settings" } })}>
          <FeederIcon name="diagnostics" />
          <Text style={[design.text, styles.grow]}>Hardware diagnostics</Text>
          <FeederIcon name="chevron-right" size={18} />
        </Pressable>
        <View style={[design.row, styles.row]}>
          <FeederIcon name="timeout" />
          <Text style={[design.text, styles.grow]}>Detection timeout</Text>
          <Text style={design.muted}>{FOOD_DETECTION_TIMEOUT_MS / 1000} sec</Text>
        </View>
      </View>
      <Text accessibilityRole="header" style={[design.sectionTitle, design.section]}>Local data</Text>
      <View style={[design.card, styles.list]}>
        <Pressable accessibilityRole="button" style={[styles.row, design.divider]} onPress={confirmClearBowlResults}>
          <Text style={styles.clear}>Clear saved bowl results</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.row} onPress={confirmClearHistory}>
          <Text style={styles.clear}>Clear history</Text>
        </Pressable>
      </View>
      <CloudAccountCard />
      <Text style={styles.footer}>PawPlate {Constants.expoConfig?.version || "1.0.0"}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  connection: { padding: 16, gap: 16 },
  list: { paddingHorizontal: 16 },
  grow: { flex: 1 },
  endpoint: { fontSize: 15, color: colors.muted },
  testButton: { marginTop: 16, marginBottom: 12 },
  row: { minHeight: 57, justifyContent: "center", paddingVertical: 9 },
  clear: { color: colors.amber, fontSize: 15, fontWeight: "600" },
  footer: { color: colors.muted, fontSize: 13, textAlign: "center", marginTop: 36 },
});
