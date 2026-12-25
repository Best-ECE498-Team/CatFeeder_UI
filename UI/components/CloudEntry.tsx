import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { removeInstallationNotifications } from "../services/feederNotifications";
import { cloudClient } from "../services/cloudSession";
import { useCloudWorkspace } from "../state/CloudWorkspace";
import { CloudAccountCard } from "./CloudAccountCard";
import { FeederIcon, PawPlateCat, ScreenHeading, type FeederTheme, useFeederStyles } from "./feederDesign";
import { FeederButton, FeederCard } from "./feederPrimitives";

export function CloudEntry() {
  const { design, styles } = useFeederStyles(makeStyles);
  const workspace = useCloudWorkspace();
  return (
    <SafeAreaView style={design.page}>
      <ScrollView style={design.page} contentContainerStyle={[design.container, styles.body]} contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
        {workspace.session === undefined ? (
          <>
            <ScreenHeading title="PawPlate" large leading={<FeederIcon name="paw" size={31} />} />
            <Text style={design.text} accessibilityLiveRegion="polite">Restoring session...</Text>
          </>
        ) : workspace.session ? (
          <FeederChooser key={workspace.session.user.id} />
        ) : (
          <>
            <View style={styles.brand}>
              <ScreenHeading title="PawPlate" large leading={<FeederIcon name="paw" size={31} />} />
              <View style={styles.illustration}><View style={{ transform: [{ scale: 1.2 }] }}><PawPlateCat /></View></View>
            </View>
            <Text accessibilityRole="header" style={[design.screenTitle, styles.welcome]}>Welcome back</Text>
            <Text style={styles.intro}>Sign in or create a PawPlate account.</Text>
            <CloudAccountCard hideHeading />
            <FeederButton accessibilityRole="button" variant="ghost"
              onPress={() => router.push("/local")}>
              <Text style={[design.buttonText, design.secondaryText]}>Local development mode</Text>
            </FeederButton>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FeederChooser() {
  const { design, styles } = useFeederStyles(makeStyles);
  const { session, feeders, listFailed, listFeeders, selectFeeder } = useCloudWorkspace();
  const [candidate, setCandidate] = useState<string>();
  const [error, setError] = useState("");
  const picked = feeders?.find((feeder) => feeder.id === candidate) ?? feeders?.[0];
  const unassigned = !listFailed && feeders?.length === 0;
  return (
    <>
      <ScreenHeading title={unassigned ? "No feeder assigned" : "Choose your feeder"} />
      {feeders?.length ? <Text style={styles.description}>Choose a feeder to view its bowls and schedule.</Text> : null}
      {feeders?.map((feeder) => (
        <Pressable key={feeder.id} accessibilityRole="radio" accessibilityState={{ checked: picked?.id === feeder.id }}
          style={[design.card, design.row, styles.feeder, picked?.id === feeder.id && styles.selected]} onPress={() => setCandidate(feeder.id)}>
          <View style={[design.iconTile, styles.feederIcon]}><FeederIcon name="diagnostics" size={30} /></View>
          <View style={styles.feederName}><Text style={design.groupTitle}>{feeder.name}</Text>
            <Text style={[design.detail, design.secondaryText]}>{listFailed ? "Saved feeder" : "Cloud connected"}</Text>
            <Text style={design.caption}>{feeder.feeder_events?.[0] ?
              `Last update ${new Date(feeder.feeder_events[0].occurred_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}` :
              "No status report"}</Text>
          </View>
          {picked?.id === feeder.id ? <FeederIcon name="connection-check" size={22} /> : null}
        </Pressable>
      ))}
      {!listFailed && !feeders ? <Text style={design.muted} accessibilityLiveRegion="polite">Loading assigned feeders...</Text> : null}
      {unassigned ? <FeederCard style={[design.card, styles.empty]}>
        <FeederIcon name="diagnostics" size={48} />
        <Text accessibilityRole="header" style={design.groupTitle}>Your account is ready</Text>
        <Text style={styles.intro}>Ask your PawPlate administrator to assign a feeder, then check again.</Text>
      </FeederCard> : null}
      {listFailed ? <Text style={design.error}>Could not load your assigned feeders.</Text> : null}
      {listFailed || unassigned ? (
        <FeederButton accessibilityRole="button" variant="primary" style={design.primary} onPress={listFeeders}>
          <Text style={[design.buttonText]}>Check again</Text>
        </FeederButton>
      ) : null}
      <View style={picked && styles.actions}>
        {picked ? <FeederButton accessibilityRole="button" variant="primary" style={design.primary} onPress={() => selectFeeder(picked.id)}>
          <Text style={design.buttonText}>Continue</Text>
        </FeederButton> : null}
        {error ? <Text style={design.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        <FeederButton accessibilityRole="button" style={[design.button, styles.signOut]} onPress={() => {
          if (!session || !cloudClient) return;
          const client = cloudClient;
          void removeInstallationNotifications(session.user.id).then(() => client.auth.signOut({ scope: "local" }))
            .then(({ error: failure }) => { if (failure) throw failure; })
            .catch(() => setError("Could not sign out. Try again."));
        }}>
          <Text style={[design.buttonText, design.secondaryText]}>Sign out of PawPlate</Text>
        </FeederButton>
      </View>
    </>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  body: { flexGrow: 1, paddingTop: 29, paddingBottom: 6, gap: 14 },
  brand: { gap: 12 },
  welcome: { textAlign: "center", fontSize: 29 },
  intro: { color: colors.muted, fontSize: 15, textAlign: "center", fontFamily: "Inter_400Regular" },
  description: { color: colors.muted, fontSize: 15, fontFamily: "Inter_400Regular" },
  illustration: { width: "100%", backgroundColor: colors.hero, borderRadius: 28, borderCurve: "continuous", alignItems: "center", justifyContent: "center", minHeight: 178 },
  feeder: { padding: 16, gap: 12 },
  selected: { borderColor: colors.teal, borderWidth: 1.5 },
  empty: { padding: 20, gap: 12, alignItems: "center" },
  feederIcon: { width: 64, height: 64, borderRadius: 17 },
  feederName: { flex: 1, gap: 6 },
  actions: { marginTop: "auto", paddingTop: 14, gap: 8 },
  signOut: { backgroundColor: "transparent" },
});
