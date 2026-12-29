import { cloudClient } from "../../services/cloudSession";
import { useCloudStatus } from "../../state/useFeederDiagnostics";
import { FeederSelector } from "../../components/FeederSelector";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";

import { CloudAccountCard } from "../../components/CloudAccountCard";
import { AISettings } from "../../components/AISettings";
import { useClassification } from "../../components/Classification";
import { ConnectionStatus } from "../../components/ConnectionStatus";
import { FeederIcon, ScreenHeading, type FeederIconName, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederCard, FeederButton } from "../../components/feederPrimitives";
import { PI_API_BASE_URL } from "../../constants/api";
import { FOOD_DETECTION_TIMEOUT_MS, isSimulatorStatus } from "../../services/pawplateApi";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { usePawPlate } from "../../state/PawPlateContext";

export default function SettingsScreen() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { clearBowlResults, clearHistory, connectionState, isStatusLoading, refreshStatus, status, statusError } = usePawPlate();
  const cloud = useCloudWorkspace();
  const cloudStatus = useCloudStatus();
  const classification = useClassification(cloud.local);
  const classificationCard = <FeederCard style={[design.group, design.inset, cloud.local && { marginTop: 12 }]}>
    <View style={design.row}>
      <FeederIcon name="history-scan" />
      <Text accessibilityRole="header" style={[design.label, styles.grow]}>Bowl classification</Text>
    </View>
    <Text accessibilityLiveRegion="polite" style={design.text}>{classification}</Text>
    <Text style={design.detail}>The feeder sets the mode. Confidence bands reflect model scores, not the probability of a correct scan.</Text>
  </FeederCard>;
  const simulator = isSimulatorStatus(status);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ id: string; message: string }>();
  const cloudLabel = cloudStatus?.failed ? "Cloud unavailable" : cloudStatus?.data ? "Cloud connected" : "Checking cloud…";
  const cloudActions: { title: string; icon: FeederIconName; press: () => void }[] = [
    { title: testing ? "Testing…" : "Test connection", icon: "wifi", press: async () => {
      if (testing || !cloudClient || !cloud.selected) return;
      const id = cloud.selected.id;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      setTesting(true);
      setTestResult(undefined);
      try {
        const { error } = await cloudClient.from("feeders").select("id").eq("id", id).abortSignal(controller.signal).single();
        if (error) throw error;
        setTestResult({ id, message: "Cloud connection confirmed." });
      } catch {
        setTestResult({ id, message: "Could not confirm the cloud connection." });
      } finally {
        clearTimeout(timeout);
        cloudStatus?.refresh();
        setTesting(false);
      }
    } },
    { title: "Notification preferences", icon: "calendar-check", press: () => router.push("/notifications") },
    { title: "Hardware diagnostics", icon: "diagnostics", press: () => router.push({ pathname: "/diagnostics", params: { from: "settings" } }) },
    { title: "About PawPlate", icon: "paw", press: () => Alert.alert("About PawPlate",
      `PawPlate ${Constants.expoConfig?.version || "1.0.0"}\nMonitor your feeder, review bowl scans and manage feeding schedules.`) },
    { title: "Local development mode", icon: "diagnostics", press: () => router.push("/local") },
  ];

  if (!cloud.local) return (
    <ScrollView style={design.page} contentContainerStyle={design.cloudPage}
      contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <ScreenHeading title="Settings" />
      <FeederSelector status={cloudStatus} />
      <CloudAccountCard />
      <Text accessibilityRole="header" style={design.groupTitle}>Connection</Text>
      <FeederCard style={[design.group, styles.list]}>
        <View style={[design.row, styles.compactRow, design.divider]}>
          <FeederIcon name={cloudStatus?.failed ? "wifi" : "connection-check"} />
          <Text style={[design.label, styles.grow]} accessibilityLiveRegion="polite">{cloudLabel}</Text>
        </View>
        <View style={[design.row, styles.compactRow, design.divider]}>
          <FeederIcon name="wifi" /><Text style={[design.label, styles.grow]}>Local connection · Not connected</Text>
        </View>
        {cloudActions.map(({ title, icon, press }, index) => <Pressable key={title} accessibilityRole="button"
          style={[design.row, styles.compactRow, index < cloudActions.length - 1 && design.divider]} onPress={press}>
          <FeederIcon name={icon} /><Text style={[design.label, styles.grow]}>{title}</Text><FeederIcon name="chevron-right" size={18} />
        </Pressable>)}
      </FeederCard>
      {testResult && testResult.id === cloud.selected?.id ? <Text accessibilityLiveRegion="polite" style={design.detail}>{testResult.message}</Text> : null}
      <Text accessibilityRole="header" style={design.groupTitle}>Food detection</Text>
      {classificationCard}
      {cloud.session?.access_token && cloud.selected ? <AISettings key={`${cloud.session.user.id}:${cloud.selected.id}`}
        feederId={cloud.selected.id} token={cloud.session.access_token} /> : null}
    </ScrollView>
  );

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
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeading title="Settings" simulator={simulator} />
      {cloud.configured ? <Text style={[design.detail, styles.mode]}>Local development mode · Direct API</Text> : null}
      <FeederCard style={[design.card, styles.connection]}>
        <View style={design.row}>
          <FeederIcon name="wifi" />
          <Text style={[design.text, styles.grow]}>{simulator ? "Simulator API" : "Feeder API"}</Text>
          <ConnectionStatus state={connectionState} isLoading={isStatusLoading} />
        </View>
        <View><Text style={design.muted}>Configured API address</Text><Text selectable style={styles.endpoint}>{PI_API_BASE_URL}</Text></View>
        {statusError ? <Text style={design.error} accessibilityLiveRegion="polite">{statusError}</Text> : null}
        <FeederButton accessibilityRole="button" style={[design.button, design.secondary, styles.testButton]}
          onPress={() => void refreshStatus()} disabled={isStatusLoading}>
          <Text style={[design.buttonText, design.secondaryText]}>{isStatusLoading ? "Testing…" : "Test connection"}</Text>
        </FeederButton>
      </FeederCard>

      <Text accessibilityRole="header" style={[design.sectionTitle, design.section]}>Feeder</Text>
      <FeederCard style={[design.card, styles.list]}>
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
      </FeederCard>
      {classificationCard}
      <Text accessibilityRole="header" style={[design.sectionTitle, design.section]}>Local data</Text>
      <FeederCard style={[design.card, styles.list]}>
        <Pressable accessibilityRole="button" style={[styles.row, design.divider]} onPress={confirmClearBowlResults}>
          <Text style={styles.clear}>Clear saved bowl results</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.row} onPress={confirmClearHistory}>
          <Text style={styles.clear}>Clear history</Text>
        </Pressable>
      </FeederCard>
      {cloud.configured ? <FeederButton accessibilityRole="button" style={[design.button, design.secondary, styles.testButton]}
        onPress={() => cloud.setLocal(false)}>
        <Text style={[design.buttonText, design.secondaryText]}>Use cloud mode</Text>
      </FeederButton> : null}
      <Text style={styles.footer}>PawPlate {Constants.expoConfig?.version || "1.0.0"}</Text>
    </ScrollView>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  mode: { marginVertical: 12 },
  connection: { padding: 12, gap: 10 },
  list: { paddingHorizontal: 12 },
  grow: { flex: 1 },
  endpoint: { fontSize: 15, color: colors.muted },
  testButton: { marginVertical: 6 },
  compactRow: { minHeight: 41, paddingVertical: 8 },
  row: { minHeight: 44, justifyContent: "center", paddingVertical: 9 },
  clear: { color: colors.amber, fontSize: 15, fontWeight: "600" },
  footer: { color: colors.muted, fontSize: 13, textAlign: "center", marginTop: 12 },
});
