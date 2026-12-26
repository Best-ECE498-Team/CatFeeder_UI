import { ActivityIndicator, Text, View } from "react-native";

import type { ConnectionState } from "../state/PawPlateContext";
import { useFeederTheme } from "./feederDesign";

export function ConnectionStatus({
  state,
  isLoading,
}: {
  state: ConnectionState;
  isLoading?: boolean;
}) {
  const { colors, design } = useFeederTheme();
  const label = getConnectionLabel(state);

  return (
    <View style={design.row} accessibilityRole="text" accessibilityLiveRegion="polite">
      {isLoading ? <ActivityIndicator size="small" color={colors.teal} /> : null}
      <Text style={design.muted}>{label}</Text>
    </View>
  );
}

function getConnectionLabel(state: ConnectionState) {
  switch (state) {
    case "connected":
      return "Connected";
    case "connecting":
      return "Connecting";
    case "disconnected":
      return "Disconnected";
    default:
      return "Unknown";
  }
}
