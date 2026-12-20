import type { ReactNode } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import { getFoodClassDisplayName, type FoodClass } from "../services/pawplateApi";

export const colors = {
  background: "#f5f9f8", panel: "#fff", ink: "#163d3c", muted: "#526c6b",
  border: "#dce8e5", teal: "#08776f", mint: "#e1f5ef", hero: "#c9f2e6",
  amber: "#a34c16", peach: "#ffedda", disabled: "#e2eeec",
};

const icons = {
  "paw": require("../assets/figma/paw.svg"),
  "home": require("../assets/figma/home.svg"),
  "home-active": require("../assets/figma/home-active.svg"),
  "bowls": require("../assets/figma/bowls.svg"),
  "bowls-active": require("../assets/figma/bowls-active.svg"),
  "schedule": require("../assets/figma/schedule.svg"),
  "schedule-active": require("../assets/figma/schedule-active.svg"),
  "history": require("../assets/figma/history.svg"),
  "history-active": require("../assets/figma/history-active.svg"),
  "settings": require("../assets/figma/settings.svg"),
  "settings-active": require("../assets/figma/settings-active.svg"),
  "cat-head": require("../assets/figma/cat-head.svg"),
  "cat-bowl": require("../assets/figma/cat-bowl.svg"),
  "cat-left-paw": require("../assets/figma/cat-left-paw.svg"),
  "cat-right-paw": require("../assets/figma/cat-right-paw.svg"),
  "connection-check": require("../assets/figma/connection-check.svg"),
  "snowflake": require("../assets/figma/snowflake.svg"),
  "battery": require("../assets/figma/battery.svg"),
  "view-bowls": require("../assets/figma/view-bowls.svg"),
  "overview-bowl-1": require("../assets/figma/overview-bowl-1.svg"),
  "overview-bowl-2": require("../assets/figma/overview-bowl-2.svg"),
  "overview-bowl-3": require("../assets/figma/overview-bowl-3.svg"),
  "diagnostics": require("../assets/figma/diagnostics.svg"),
  "chevron-right": require("../assets/figma/chevron-right.svg"),
  "bowl-1": require("../assets/figma/bowl-1.svg"),
  "bowl-2": require("../assets/figma/bowl-2.svg"),
  "bowl-3": require("../assets/figma/bowl-3.svg"),
  "calendar-check": require("../assets/figma/calendar-check.svg"),
  "history-scan": require("../assets/figma/history-scan.svg"),
  "history-feed": require("../assets/figma/history-feed.svg"),
  "wifi": require("../assets/figma/wifi.svg"),
  "timeout": require("../assets/figma/timeout.svg"),
  "chevron-left": require("../assets/figma/chevron-left.svg"),
  "health": require("../assets/figma/health.svg"),
};

export type FeederIconName = keyof typeof icons;

export function FeederIcon({ name, size = 20 }: { name: FeederIconName; size?: number }) {
  return <Image source={icons[name]} style={{ width: size, height: size }} accessible={false} contentFit="contain" />;
}

export function PawPlateCat() {
  return (
    <View pointerEvents="none" style={cat.canvas}>
      <Image source={icons["cat-head"]} style={cat.head} accessible={false} />
      <Image source={icons["cat-bowl"]} style={cat.bowl} accessible={false} />
      <Image source={icons["cat-left-paw"]} style={cat.leftPaw} accessible={false} />
      <Image source={icons["cat-right-paw"]} style={cat.rightPaw} accessible={false} />
    </View>
  );
}

const cat = StyleSheet.create({
  canvas: { width: 103, height: 105, justifyContent: "center" },
  head: { position: "absolute", top: 0, left: 1, width: 100, height: 76.6665 },
  bowl: { position: "absolute", top: 58.2, left: 0, width: 101, height: 44 },
  leftPaw: { position: "absolute", top: 58.4, left: 12.5, width: 23.0252, height: 24.1428 },
  rightPaw: { position: "absolute", top: 58.4, left: 68.5, width: 23.0252, height: 24.1428 },
});

export function ScreenHeading({ title, simulator, leading }: { title: string; simulator?: boolean; leading?: ReactNode }) {
  return (
    <View style={design.heading}>
      <View style={design.headingTitle}>
        {leading}
        <Text accessibilityRole="header" style={design.screenTitle}>{title}</Text>
      </View>
      {simulator ? <Text style={design.badge}>Simulator</Text> : null}
    </View>
  );
}

export function formatTime(timestamp: string) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function foodLabel(food: FoodClass) {
  switch (food) {
    case "empty_bowl": return "Empty";
    case "pate_wet_food_bowl": return "Pâté";
    case "stew_wet_food_bowl": return "Stew";
    default: return getFoodClassDisplayName(food);
  }
}

export const design = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24 },
  heading: { minHeight: 52, marginBottom: 9, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  headingTitle: { flexGrow: 1, flexShrink: 1, minWidth: 148, flexDirection: "row", alignItems: "center", gap: 8 },
  screenTitle: { flexShrink: 1, fontSize: 26, fontWeight: "700", letterSpacing: -0.7, color: colors.ink },
  badge: { backgroundColor: colors.disabled, borderRadius: 16, paddingHorizontal: 17, paddingVertical: 5, color: "#32615f", fontSize: 12, fontWeight: "600" },
  section: { marginTop: 27, marginBottom: 13 },
  sectionTitle: { fontSize: 20, color: colors.ink, fontWeight: "700", letterSpacing: -0.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  card: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: 19 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  text: { color: colors.ink, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  value: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  error: { color: colors.amber, fontSize: 14 },
  iconTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.mint, justifyContent: "center", alignItems: "center" },
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, justifyContent: "center", alignItems: "center", backgroundColor: colors.teal },
  secondary: { backgroundColor: colors.mint },
  disabled: { backgroundColor: colors.disabled },
  buttonText: { color: colors.panel, textAlign: "center", fontWeight: "700", fontSize: 14 },
  secondaryText: { color: colors.teal },
  disabledText: { color: colors.muted },
});
