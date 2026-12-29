import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { CLOUD_STATUS_MAX_AGE, isCloudStatusFresh } from "../services/cloudTelemetry";
import { usePawPlate } from "../state/PawPlateContext";

const modes = {
  legacy: "Legacy cloud",
  shadow: "Shadow",
  local_only: "Local only",
  hybrid: "Hybrid",
  simulator: "Simulator",
};

export function useClassification(local: boolean) {
  const { status, connectionState, refreshStatus } = usePawPlate();
  const [, updateAge] = useState(0);
  useFocusEffect(useCallback(() => {
    if (local) void refreshStatus("poll");
  }, [local, refreshStatus]));
  const timestamp = status?.timestamp;
  useFocusEffect(useCallback(() => {
    if (!local || !timestamp) return;
    const remaining = Date.parse(timestamp) + CLOUD_STATUS_MAX_AGE - Date.now();
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > CLOUD_STATUS_MAX_AGE + 5000) return;
    const timer = setTimeout(() => updateAge(age => age + 1), remaining + 1);
    return () => clearTimeout(timer);
  }, [local, timestamp]));

  if (!local) return "Mode unavailable in cloud telemetry.";
  if (connectionState === "disconnected") return "Offline · Mode unavailable. Saved scans may be out of date. Scans may send images to the cloud.";
  const mode = status?.food_detection;
  if (!mode || connectionState !== "connected") return "Mode unavailable. Scans may send images to the cloud.";
  if (!timestamp || !isCloudStatusFresh({ occurred_at: timestamp })) return "Feeder status is stale. Scans may send images to the cloud. Check the current mode first.";
  if (mode === "unavailable") {
    const requested = status.requested_food_detection;
    return requested ? `${modes[requested]} requested · Unavailable. Check feeder setup and commissioning.` : "Mode unavailable.";
  }
  if (mode === "shadow") return "Shadow · Test scans always show Unclear.";
  if (mode === "legacy") return "Legacy cloud · Scans send images to the cloud.";
  if (mode === "hybrid") return "Hybrid · Local first. An authorized fallback may send a crop to the cloud.";
  return modes[mode];
}
