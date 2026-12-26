import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FeederIcon, ScreenHeading, useFeederTheme } from "../components/feederDesign";
import { FeederButton, FeederCard } from "../components/feederPrimitives";
import { PI_API_BASE_URL } from "../constants/api";
import { getPawPlateStatus } from "../services/pawplateApi";
import { useCloudWorkspace } from "../state/CloudWorkspace";

export default function LocalDevelopment() {
  const { colors, design } = useFeederTheme();
  const { session, setLocal } = useCloudWorkspace();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState("");
  const back = () => router.canGoBack() ? router.back() : router.replace("/");
  async function test() {
    setTesting(true);
    setResult("");
    try {
      await getPawPlateStatus();
      setResult("Local API reachable.");
    } catch {
      setResult("Could not reach the local API.");
    } finally {
      setTesting(false);
    }
  }
  return <SafeAreaView style={design.page}>
    <ScrollView contentContainerStyle={[design.cloudPage, styles.page]}>
      <ScreenHeading title="Local development" leading={<Pressable accessibilityRole="button" accessibilityLabel="Back"
        style={design.back} hitSlop={10} onPress={back}><FeederIcon name="chevron-left" size={24} /></Pressable>} />
      <FeederCard style={[design.group, styles.warning, { backgroundColor: colors.peach }]}>
        <Text style={[design.value, { color: colors.amber }]}>Development mode</Text>
        <Text style={[design.text, { color: colors.amber }]}>Connect directly to a test API. Cloud account data and remote commands stay separate.</Text>
      </FeederCard>
      <Text accessibilityRole="header" style={design.groupTitle}>API connection</Text>
      <Text style={design.label}>Configured API address</Text>
      <Text selectable style={[design.card, styles.address, design.text, { color: colors.muted }]}>{PI_API_BASE_URL}</Text>
      <FeederButton disabled={testing} onPress={test} style={styles.button}>
        <Text style={[design.buttonText, design.secondaryText]}>{testing ? "Testing…" : "Test connection"}</Text>
      </FeederButton>
      {result ? <Text accessibilityLiveRegion="polite" style={design.detail}>{result}</Text> : null}
      <FeederButton variant="primary" style={design.primary} onPress={() => { setLocal(true); router.replace("/"); }}>
        <Text style={design.buttonText}>Continue locally</Text>
      </FeederButton>
      <FeederButton variant="ghost" onPress={back}>
        <Text style={[design.label, design.secondaryText]}>{session ? "Return to cloud" : "Return to cloud sign-in"}</Text>
      </FeederButton>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { paddingTop: 26 },
  warning: { padding: 13, gap: 6 },
  address: { padding: 13, minHeight: 48, borderRadius: 13 },
  button: { minHeight: 48, borderRadius: 13 },
});
