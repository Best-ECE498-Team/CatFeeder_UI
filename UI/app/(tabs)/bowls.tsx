import { useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, design, FeederIcon, foodLabel, formatTime, ScreenHeading } from "../../components/feederDesign";
import { CloudBowls } from "../../components/CloudTelemetry";
import { CloudFeed } from "../../components/CloudCommands";
import { loadCloudCommands } from "../../services/cloudCommands";
import { loadCloudBowls } from "../../services/cloudTelemetry";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";
import type { BowlId } from "../../services/bowlStorageService";
import { FEED_OUTCOME_LABELS } from "../../services/historyStorageService";
import {
  getConfidenceDisplayName,
  isSimulatorStatus,
  type FoodDetectionResponse,
} from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";

const BOWL_IDS: BowlId[] = [1, 2, 3];

export default function BowlsScreen() {
  const cloudBowls = useCloudTelemetry(loadCloudBowls);
  const cloudCommands = useCloudTelemetry(loadCloudCommands);
  const {
    bowlResults, bowlErrors, scanningBowlId, scanBowl, status, connectionState,
    refreshStatus, manualFeed, isFeeding, runManualFeed,
    scanAllSimulatorBowls, isScanningAll, refreshSimulatorDetections,
  } = usePawPlate();
  const simulator = status?.manual_feeding === "simulator";
  const integratedDetection = status?.food_detection === "simulator";
  const scanBusy = scanningBowlId !== null || isScanningAll || isFeeding;
  const feedBusy = scanBusy || manualFeed?.pending || connectionState !== "connected";
  const [refreshMessage, setRefreshMessage] = useState("");

  useFocusEffect(useCallback(() => { void refreshStatus("poll"); }, [refreshStatus]));
  useFocusEffect(useCallback(() => {
    if (integratedDetection) void refreshSimulatorDetections();
  }, [integratedDetection, refreshSimulatorDetections]));

  return (
    <ScrollView style={design.page} contentContainerStyle={styles.container}>
      <ScreenHeading title="Bowls" simulator={isSimulatorStatus(status)} />
      <CloudBowls snapshot={cloudBowls} />
      {cloudCommands?.data?.map((feeder) => <CloudFeed key={`${cloudCommands.userId}:${feeder.id}`}
        feeder={feeder} userId={cloudCommands.userId} stale={cloudCommands.failed} />)}
      <View style={styles.stack}>
        {!integratedDetection ? <Text style={styles.text}>
          {simulator ? "Choose a bowl to run a simulated feeding cycle." : "Scan each manually positioned bowl with the PawPlate camera."}
        </Text> : null}

        {integratedDetection ? (
          <>
            <View style={styles.bowlActions}>
              <Pressable accessibilityRole="button" style={[styles.scanButton, styles.wideAction, scanBusy && styles.buttonDisabled]}
                disabled={scanBusy} onPress={() => { setRefreshMessage(""); void scanAllSimulatorBowls(); }}>
                <Text accessibilityLiveRegion="polite" style={[styles.scanButtonText, scanBusy && design.disabledText]}>
                  {isScanningAll ? "Scanning all bowls…" : "Scan all bowls"}
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={[styles.retryButton, styles.wideAction]} onPress={async () => {
                setRefreshMessage(await refreshSimulatorDetections() ? "Saved bowl results refreshed." : "Could not refresh saved bowl results.");
              }}>
                <Text style={styles.retryButtonText}>Refresh results</Text>
              </Pressable>
            </View>
            {refreshMessage ? <Text accessibilityLiveRegion="polite" style={styles.mutedText}>{refreshMessage}</Text> : null}
          </>
        ) : null}

        {BOWL_IDS.map((bowlId) => {
          const detection = bowlResults[bowlId];
          const empty = detection?.analysis.foodClass === "empty_bowl" && !detection.analysis.uncertain;
          const feedDisabled = Boolean(feedBusy || empty);
          const bowlFeed = manualFeed?.bowlId === bowlId ? manualFeed : null;
          const feedTitle = bowlFeed ? (
            bowlFeed.phase === "feeding" ? "Feeding in progress…" :
              bowlFeed.phase === "checking" ? "Checking feed result…" :
                bowlFeed.phase === "pending" ? "Feed result pending" : FEED_OUTCOME_LABELS[bowlFeed.phase]
          ) : "";
          const feedStatus = bowlFeed ? (
            <View style={[styles.feedStatus, ["failed", "skipped", "unconfirmed"].includes(bowlFeed.phase) && styles.warm]}>
              <Text accessibilityLiveRegion="polite" style={design.value}>{feedTitle}</Text>
              {bowlFeed.message ? <Text style={styles.text}>{bowlFeed.message}</Text> : null}
              {bowlFeed.pending && !isFeeding ? (
                <Pressable accessibilityRole="button" disabled={scanBusy} onPress={() => void runManualFeed()}
                  style={[styles.retryButton, scanBusy && styles.buttonDisabled]}>
                  <Text style={[styles.retryButtonText, scanBusy && design.disabledText]}>Check feed result</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null;
          const feed = simulator ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Simulate feeding from Bowl ${bowlId}${empty ? ", last scan was empty. Rescan after refilling." : ""}`}
              accessibilityState={{ disabled: Boolean(feedDisabled) }} disabled={feedDisabled}
              onPress={() => void runManualFeed(bowlId)} style={[styles.scanButton, styles.action, feedDisabled && styles.buttonDisabled]}>
              <Text style={[styles.scanButtonText, feedDisabled && design.disabledText]}>
                {isFeeding && bowlFeed?.phase === "feeding" ? "Feeding…" : "Feed"}
              </Text>
            </Pressable>
          ) : null;
          if (!simulator || integratedDetection) return (
            <BowlScanCard key={bowlId} bowlId={bowlId} detection={bowlResults[bowlId]} errorMessage={bowlErrors[bowlId]}
              isAnyScanRunning={scanBusy} isScanning={scanningBowlId === bowlId} onScan={scanBowl} feed={feed} feedStatus={feedStatus} />
          );
          return (
            <View key={bowlId} style={styles.card}>
              <Text style={styles.cardTitle}>Bowl {bowlId}</Text>
              <View style={styles.bowlActions}>{feed}</View>
              {feedStatus}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function BowlScanCard({
  bowlId,
  detection,
  errorMessage,
  isAnyScanRunning,
  isScanning,
  onScan,
  feed,
  feedStatus,
}: {
  bowlId: BowlId;
  detection: FoodDetectionResponse | null;
  errorMessage: string | null;
  isAnyScanRunning: boolean;
  isScanning: boolean;
  onScan: (bowlId: BowlId) => void;
  feed?: ReactNode;
  feedStatus?: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={design.row}>
        <View style={[design.iconTile, styles.bowlTile, bowlId === 1 && styles.warm, bowlId === 3 && styles.neutral]}>
          <FeederIcon name={`bowl-${bowlId}`} size={27} />
        </View>
        <Text style={[styles.cardTitle, styles.action]}>Bowl {bowlId}</Text>
        {detection ? <Text style={[design.badge, styles.contentBadge]}>{foodLabel(detection.analysis.foodClass)}</Text> : null}
      </View>
      {isScanning ? (
        <View style={styles.inlineLoading}>
          <ActivityIndicator color={colors.teal} />
          <Text style={styles.mutedText}>Scanning Bowl {bowlId}...</Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View style={styles.errorPanel}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.retryButton,
              pressed ? styles.buttonPressed : null,
              isAnyScanRunning ? styles.buttonDisabled : null,
            ]}
            onPress={() => onScan(bowlId)}
            disabled={isAnyScanRunning}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </Pressable>
        </View>
      ) : null}

      {detection ? (
        <FoodDetectionResult detection={detection} />
      ) : !isScanning && !errorMessage ? (
        <Text style={styles.mutedText}>No bowl analysis is available yet.</Text>
      ) : null}
      <View style={styles.bowlActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Scan Bowl ${bowlId}`}
          style={({ pressed }) => [
            styles.retryButton,
            styles.action,
            pressed ? styles.buttonPressed : null,
            isAnyScanRunning ? styles.buttonDisabled : null,
          ]}
          onPress={() => onScan(bowlId)}
          disabled={isAnyScanRunning}
        >
          <Text style={styles.retryButtonText}>
            {isScanning ? "Scanning…" : "Scan"}
          </Text>
        </Pressable>
        {feed}
      </View>
      {feedStatus}
    </View>
  );
}

function FoodDetectionResult({
  detection,
}: {
  detection: FoodDetectionResponse;
}) {
  return (
    <View style={styles.result}>
      <Text style={styles.mutedText}>
        {`Scanned at ${formatTime(detection.capturedAt)} · ${getConfidenceDisplayName(detection.analysis.confidence)}`}
      </Text>
      {detection.analysis.uncertain ? (
        <Text style={styles.warningText}>
          The image was unclear. Check the bowl position and try again.
        </Text>
      ) : null}

      {detection.analysis.notes ? (
        <Text style={styles.notesText}>{detection.analysis.notes}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: design.container,
  stack: { gap: 15 },
  text: design.text,
  card: { ...design.card, padding: 15, gap: 15 },
  cardTitle: { ...design.value, fontSize: 17 },
  bowlTile: { width: 45, height: 45, borderRadius: 14 },
  warm: { backgroundColor: colors.peach },
  neutral: { backgroundColor: colors.background },
  contentBadge: { backgroundColor: colors.mint, color: colors.teal, flexShrink: 1 },
  bowlActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flex: 1, minWidth: 92 },
  wideAction: { flex: 1, minWidth: 122 },
  scanButton: design.button,
  scanButtonText: design.buttonText,
  retryButton: { ...design.button, ...design.secondary },
  retryButtonText: { ...design.buttonText, ...design.secondaryText },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: design.disabled,
  result: { gap: 6 },
  warningText: design.error,
  notesText: design.text,
  mutedText: design.muted,
  inlineLoading: design.row,
  errorPanel: { padding: 10, borderRadius: 12, gap: 7, backgroundColor: colors.peach },
  errorText: design.error,
  feedStatus: { padding: 10, borderRadius: 12, gap: 6, backgroundColor: colors.mint },
});
