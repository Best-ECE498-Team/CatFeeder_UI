import { useCloudStatus } from "../../state/useFeederDiagnostics";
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

import { FeederIcon, foodLabel, formatTime, ScreenHeading, type FeederTheme, useFeederStyles } from "../../components/feederDesign";
import { FeederCard } from "../../components/feederPrimitives";
import { CloudBowls } from "../../components/CloudTelemetry";
import { BowlAnalysis } from "../../components/BowlAnalysis";
import { useClassification } from "../../components/Classification";
import { useCloudWorkspace } from "../../state/CloudWorkspace";
import { ConfirmFeed, FeederSheet } from "../../components/FeederSheet";
import { CloudFeed } from "../../components/CloudCommands";
import { loadCloudCommands } from "../../services/cloudCommands";
import { isCloudStatusFresh, loadCloudBowls } from "../../services/cloudTelemetry";
import { useCloudTelemetry } from "../../state/useCloudTelemetry";
import type { BowlId } from "../../services/bowlStorageService";
import { FEED_OUTCOME_LABELS } from "../../services/historyStorageService";
import {
  getConfidenceDisplayName,
  isSimulatorStatus,
  type FoodDetectionResponse,
} from "../../services/pawplateApi";
import { usePawPlate } from "../../state/PawPlateContext";

import { FeederSelector } from "../../components/FeederSelector";

const BOWL_IDS: BowlId[] = [1, 2, 3];

export default function BowlsScreen() {
  const { local } = useCloudWorkspace();
  return local ? <LocalBowls /> : <RemoteBowls />;
}

function RemoteBowls() {
  const { session, selected } = useCloudWorkspace();
  const { design } = useFeederStyles(makeStyles);
  const cloudBowls = useCloudTelemetry(loadCloudBowls);
  const cloudCommands = useCloudTelemetry(loadCloudCommands);
  const cloudStatus = useCloudStatus();
  const row = cloudStatus?.data?.[0];
  const fresh = isCloudStatusFresh(row, cloudStatus?.failed) && row?.details?.hardware?.board_link === "online";
  const feeder = cloudCommands?.data?.[0];
  return <ScrollView style={design.page} contentContainerStyle={design.cloudPage} contentInsetAdjustmentBehavior="automatic">
    <ScreenHeading title="Bowls" />
    <FeederSelector status={cloudStatus} />
    {feeder && cloudCommands
      ? <CloudFeed key={`${cloudCommands.userId}:${feeder.id}`} feeder={feeder}
          userId={cloudCommands.userId} reportedAt={row?.occurred_at} stale={!fresh || cloudCommands.failed} bowls={cloudBowls?.data ?? []} />
      : <CloudBowls snapshot={cloudBowls} />}
    {cloudBowls?.failed && feeder ? <Text accessibilityRole="alert" style={design.error}>Cloud refresh failed. Any shown scans are saved results.</Text> : null}
    {session && selected ? <BowlAnalysis key={`analysis:${session.user.id}:${selected.id}`}
      feederId={selected.id} token={session.access_token} /> : null}
    <View style={design.callout}><Text style={design.detail}>Use local development mode to scan bowls and see classifier details.</Text></View>
    {!cloudBowls?.data && !cloudBowls?.failed ? <Text style={design.muted}>Loading bowl results...</Text> : null}
  </ScrollView>;
}

export function LocalBowls() {
  const { design, styles } = useFeederStyles(makeStyles);
  const {
    bowlResults, bowlErrors, scanningBowlId, scanBowl, status, connectionState, refreshStatus, isStatusLoading,
    manualFeed, isFeeding, runManualFeed,
    scanAllSimulatorBowls, isScanningAll, refreshSimulatorDetections,
  } = usePawPlate();
  const simulator = status?.manual_feeding === "simulator";
  const integratedDetection = status?.food_detection === "simulator";
  const scanBusy = scanningBowlId !== null || isScanningAll || isFeeding;
  const feedBusy = scanBusy || manualFeed?.pending || connectionState !== "connected";
  const [target, setTarget] = useState<BowlId>();
  const [showResult, setShowResult] = useState(false);
  const analysis = target && bowlResults[target]?.analysis;
  const blocked = Boolean(!simulator || feedBusy || (analysis?.foodClass === "empty_bowl" && !analysis.uncertain));
  const close = () => { setTarget(undefined); setShowResult(false); };
  const [refreshMessage, setRefreshMessage] = useState("");

  const classification = useClassification(true);
  const needsRefresh = () => !integratedDetection && (connectionState !== "connected" ||
    (!!status?.food_detection && !isCloudStatusFresh({ occurred_at: status.timestamp })));
  useFocusEffect(useCallback(() => {
    if (integratedDetection) void refreshSimulatorDetections();
  }, [integratedDetection, refreshSimulatorDetections]));

  return (
    <ScrollView style={design.page} contentContainerStyle={design.cloudPage} contentInsetAdjustmentBehavior="automatic">
      <ScreenHeading title="Bowls" simulator={isSimulatorStatus(status)} />
      <FeederSheet title={target ? "Confirm feeding" : "Feeding request"} open={!!target || showResult}
        onClose={close}>
        {target ? <ConfirmFeed position={target} disabled={blocked} onCancel={close}
          detail={analysis ? analysis.uncertain ? "Unclear result" : foodLabel(analysis.foodClass) : "No saved scan"}
          onConfirm={() => {
            if (blocked) return;
            setTarget(undefined);
            setShowResult(true);
            void runManualFeed(target);
          }} /> : manualFeed ? <>
          <Text accessibilityLiveRegion="polite" style={design.value}>Bowl {manualFeed.bowlId} · {manualFeed.phase === "feeding"
            ? "Feeding in progress…" : manualFeed.phase === "checking" ? "Checking…" : manualFeed.phase === "pending"
              ? "Feed result pending" : FEED_OUTCOME_LABELS[manualFeed.phase]}</Text>
          {manualFeed.message ? <Text style={design.text}>{manualFeed.message}</Text> : null}
          {manualFeed.pending && !isFeeding ? <Pressable accessibilityRole="button" disabled={scanBusy}
            style={styles.retryButton} onPress={() => void runManualFeed()}>
            <Text style={styles.retryButtonText}>Check feed result</Text>
          </Pressable> : null}
        </> : null}
      </FeederSheet>
      <View style={styles.stack}>
        <View style={design.callout}>
          <View style={design.row}>
            <FeederIcon name="history-scan" />
            <Text style={[design.label, design.flexible]} accessibilityRole="header">Bowl classification</Text>
          </View>
          <Text style={design.text} accessibilityLiveRegion="polite">{classification}</Text>
          {needsRefresh() || status?.food_detection === "unavailable" ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Refresh scan mode"
              disabled={isStatusLoading} style={design.button} onPress={() => void refreshStatus()}>
              <Text style={design.buttonText}>{isStatusLoading ? "Refreshing…" : "Refresh scan mode"}</Text>
            </Pressable>
          ) : null}
          {!integratedDetection ? <Text style={design.detail}>
            {simulator ? "Choose a bowl to simulate feeding." : "Position each bowl under the camera before scanning."}
          </Text> : null}
        </View>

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
            {bowlFeed.message ? <Text style={design.text}>{bowlFeed.message}</Text> : null}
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
              onPress={() => setTarget(bowlId)} style={[styles.scanButton, styles.action, feedDisabled && styles.buttonDisabled]}>
              <Text style={[styles.scanButtonText, feedDisabled && design.disabledText]}>
                {isFeeding && bowlFeed?.phase === "feeding" ? "Feeding…" : "Feed"}
              </Text>
            </Pressable>
          ) : null;
          if (!simulator || integratedDetection) return (
            <BowlScanCard key={bowlId} bowlId={bowlId} detection={bowlResults[bowlId]} errorMessage={bowlErrors[bowlId]}
              scanDisabled={scanBusy || needsRefresh() || status?.food_detection === "unavailable"} isScanning={scanningBowlId === bowlId}
              onScan={id => needsRefresh() ? refreshStatus() : scanBowl(id)} feed={feed} feedStatus={feedStatus} />
          );
          return (
            <View key={bowlId} style={[design.card, design.inset]}>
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
  scanDisabled,
  isScanning,
  onScan,
  feed,
  feedStatus,
}: {
  bowlId: BowlId;
  detection: FoodDetectionResponse | null;
  errorMessage: string | null;
  scanDisabled: boolean;
  isScanning: boolean;
  onScan: (bowlId: BowlId) => void;
  feed?: ReactNode;
  feedStatus?: ReactNode;
}) {
  const { colors, design, styles } = useFeederStyles(makeStyles);
  return (
    <FeederCard style={[design.card, design.inset]}>
      <View style={[design.row, { flexWrap: "wrap" }]}>
        <View style={[design.iconTile, styles.bowlTile, bowlId === 1 && styles.warm, bowlId === 3 && styles.neutral]}>
          <FeederIcon name={`bowl-${bowlId}`} size={27} />
        </View>
        <Text accessibilityRole="header" style={[styles.cardTitle, styles.action]}>Bowl {bowlId}</Text>
        {detection ? <Text style={[design.badge, styles.contentBadge]}>{detection.analysis.uncertain ? "Unclear" : foodLabel(detection.analysis.foodClass)}</Text> : null}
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
              scanDisabled ? styles.buttonDisabled : null,
            ]}
            onPress={() => onScan(bowlId)}
            disabled={scanDisabled}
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
            scanDisabled ? styles.buttonDisabled : null,
          ]}
          onPress={() => onScan(bowlId)}
          disabled={scanDisabled}
        >
          <Text style={styles.retryButtonText}>
            {isScanning ? "Scanning…" : "Scan"}
          </Text>
        </Pressable>
        {feed}
      </View>
      {feedStatus}
    </FeederCard>
  );
}

const sources = { legacy: "Legacy cloud", shadow: "Shadow", local: "Local", cloud: "Cloud fallback", simulator: "Simulator" };

function FoodDetectionResult({
  detection,
}: {
  detection: FoodDetectionResponse;
}) {
  const { design, styles } = useFeederStyles(makeStyles);
  const source = detection.detectionSource && sources[detection.detectionSource];
  const provenance = [source, detection.analysis.modelUsed].filter(Boolean).join(" · ");
  const captured = new Date(detection.capturedAt);
  return (
    <View style={styles.result}>
      <View style={design.split}>
        <Text style={[design.label, design.secondaryText]}>{getConfidenceDisplayName(detection.analysis.confidence)}</Text>
        {Number.isFinite(captured.getTime()) ? <Text style={[design.caption, design.numeric]}>
          {captured.toLocaleDateString()} · {formatTime(detection.capturedAt)}
        </Text> : null}
      </View>
      {provenance ? <Text selectable style={design.detail}>{provenance}</Text> : null}
      {detection.analysis.uncertain && detection.detectionSource !== "shadow" ? (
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

const makeStyles = ({ colors, design }: FeederTheme) => StyleSheet.create({
  stack: { gap: 12 },
  cardTitle: { ...design.groupTitle, fontSize: 16 },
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
