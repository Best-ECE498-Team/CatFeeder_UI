import { Switch } from "panelui-native/components/switch";
import { useCloudStatus } from "../../state/useFeederDiagnostics";
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { loadNotificationPreferences, noNotifications, notificationOptions, pushAvailable,
  saveNotificationPreferences, type NotificationPreferences } from "../../services/feederNotifications";
import { FeederIcon, ScreenHeading, useFeederTheme } from "../../components/feederDesign";
import { FeederCard, FeederButton } from "../../components/feederPrimitives";
import { FeederSelector } from "../../components/FeederSelector";

export default function NotificationsScreen() {
  const { session, selected, local } = useCloudWorkspace();
  if (!session || !selected || local) return null;
  return <Preferences key={`${session.user.id}:${selected.id}`}
    userId={session.user.id} feederId={selected.id} />;
}

const descriptions: Record<keyof NotificationPreferences, string> = {
  feeding_completed: "Manual and scheduled feeding outcomes",
  feeding_failed: "Interrupted or unconfirmed feeds",
  temperature_faults: "Abnormal conditions and hardware warnings",
  connection_power: "Feeder outages and power warnings",
};

function Preferences({ userId, feederId }: { userId: string; feederId: string }) {
  const { design } = useFeederTheme();
  const cloudStatus = useCloudStatus();
  const [prefs, setPrefs] = useState<NotificationPreferences>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    if (!pushAvailable) return;
    let active = true;
    void loadNotificationPreferences(userId, feederId).then((value) => { if (active) setPrefs(value); })
      .catch(() => { if (active) setMessage("Could not load notification settings."); });
    return () => { active = false; };
  }, [userId, feederId]);

  async function save() {
    if (!prefs || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      await saveNotificationPreferences(userId, feederId, prefs);
      setMessage("Notification preferences saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Notification preferences could not be saved.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const disabled = !pushAvailable || !prefs || busy;
  return <ScrollView style={design.page} contentContainerStyle={[design.container, styles.page]} contentInsetAdjustmentBehavior="automatic">
    <ScreenHeading title="Notifications" leading={<Pressable accessibilityRole="button" accessibilityLabel="Back to Settings"
      style={design.back} hitSlop={10} onPress={() => router.canGoBack() ? router.back() : router.navigate("/settings")}>
      <FeederIcon name="chevron-left" size={24} />
    </Pressable>} />
    <FeederSelector status={cloudStatus} />
    <Text style={design.detail}>Choose which feeder events you want to receive on this phone.</Text>
    <FeederCard style={[design.group, design.secondary, styles.card]}>
      <Text accessibilityRole="header" style={design.value}>Device notification permissions</Text>
      {pushAvailable ? <Text style={design.detail}>Allow PawPlate notifications in your phone settings.</Text> : null}
      {pushAvailable ? <FeederButton accessibilityRole="button" style={[design.button, design.card]} onPress={() => void Linking.openSettings()}>
        <Text style={[design.buttonText, design.secondaryText]}>Open phone settings</Text>
      </FeederButton> : <Text style={design.muted}>Push notifications require a configured native development build.</Text>}
    </FeederCard>
    <FeederCard style={[design.group, styles.list]}>
      {notificationOptions.map(([key, label], index) => <View key={key} style={[design.row, styles.preference, index < notificationOptions.length - 1 && design.divider]}>
        <View style={styles.label}>
          <Text style={design.label}>{label}</Text>
          <Text style={design.caption}>{descriptions[key]}</Text>
        </View>
        <Switch thumbClassName="bg-primary-foreground" className="bg-muted" accessibilityLabel={label} disabled={disabled} value={(prefs ?? noNotifications)[key]}
          onValueChange={(enabled) => setPrefs((current) => current && ({ ...current, [key]: enabled }))} />
      </View>)}
    </FeederCard>
    {pushAvailable ? <FeederButton accessibilityRole="button" style={[design.button, disabled && design.disabled]}
      accessibilityState={{ disabled }} disabled={disabled} onPress={() => void save()}>
      <Text style={[design.buttonText, disabled && design.disabledText]}>{busy ? "Saving..." : "Save notification preferences"}</Text>
    </FeederButton> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={design.muted}>{message}</Text> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { gap: 12 }, card: { gap: 6, padding: 12 }, list: { paddingHorizontal: 12 },
  label: { flex: 1, gap: 4 }, preference: { minHeight: 62, paddingVertical: 8 },
});
