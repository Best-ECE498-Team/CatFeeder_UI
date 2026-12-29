import { useMemo, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { PanelUITheme } from "panelui-native/theme";
import { Badge } from "panelui-native/components/badge";
import { Uniwind, useUniwind } from "uniwind";
import { getFoodClassDisplayName, type FoodClass } from "../services/pawplateApi";

export const colors = {
  background: "#f5f9f8", panel: "#ffffff", ink: "#163d3c", muted: "#526c6b",
  border: "#dce8e5", teal: "#08776f", mint: "#e1f5ef", hero: "#c9f2e6",
  amber: "#a34c16", peach: "#ffedda", disabled: "#e2eeec",
  onTeal: "#ffffff", danger: "#a73d38",
};

export const darkColors: typeof colors = {
  background: "#102321", panel: "#19302d", ink: "#e5f4ee", muted: "#acc9c0",
  border: "#36524c", teal: "#83dcca", mint: "#23443e", hero: "#285149",
  amber: "#fac296", peach: "#422c21", disabled: "#2b403c", onTeal: "#102321", danger: "#ffb4ab",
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

// react-native-svg forwards native accessibility props to the DOM on web.
export const decorativeSvg = Platform.OS === "web" ? { "aria-hidden": true } : { accessible: false };

export function FeederIcon({ name, size = 20 }: { name: FeederIconName; size?: number }) {
  const { colors, dark } = useFeederTheme();
  return <Image source={icons[name]} style={{ width: size, height: size }} tintColor={dark ? colors.teal : undefined}
    accessible={false} contentFit="contain" />;
}

export function PawPlateCat({ compact = false }: { compact?: boolean } = {}) {
  return (
    <View pointerEvents="none" style={compact && cat.compact}>
      <View style={[cat.canvas, compact && cat.small]}>
        <Image source={icons["cat-head"]} style={cat.head} accessible={false} />
        <Image source={icons["cat-bowl"]} style={cat.bowl} accessible={false} />
        <Image source={icons["cat-left-paw"]} style={cat.leftPaw} accessible={false} />
        <Image source={icons["cat-right-paw"]} style={cat.rightPaw} accessible={false} />
      </View>
    </View>
  );
}

const cat = StyleSheet.create({
  compact: { width: 68, height: 70, alignItems: "center", justifyContent: "center" },
  small: { transform: [{ scale: 0.66 }] },
  canvas: { width: 103, height: 105, justifyContent: "center" },
  head: { position: "absolute", top: 0, left: 1, width: 100, height: 76.6665 },
  bowl: { position: "absolute", top: 58.2, left: 0, width: 101, height: 44 },
  leftPaw: { position: "absolute", top: 58.4, left: 12.5, width: 23.0252, height: 24.1428 },
  rightPaw: { position: "absolute", top: 58.4, left: 68.5, width: 23.0252, height: 24.1428 },
});

export function ScreenHeading({ title, simulator, leading, large }: { large?: boolean; title: string; simulator?: boolean; leading?: ReactNode }) {
  const { colors, dark, design } = useFeederTheme();
  return (
    <View style={design.heading}>
      <View style={design.headingContent}>
        <View style={design.headingTitle}>
          {leading}
          <Text accessibilityRole="header" style={[design.screenTitle, large && { fontSize: 29 }]}>{title}</Text>
        </View>
        {simulator ? <Badge variant="secondary" className="self-center rounded-full px-3 py-1">Simulator</Badge> : null}
      </View>
      <Pressable accessibilityRole="switch" accessibilityLabel="Dark mode" accessibilityState={{ checked: dark }}
        onPress={() => {
          const theme = dark ? "light" : "dark";
          PanelUITheme.setTheme(dark ? "grass" : "grass-dark");
          void AsyncStorage.setItem(themeKey, theme).catch(() => {});
        }} style={({ pressed }) => [design.themeSwitch, pressed && design.themeSwitchPressed]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" {...decorativeSvg} fill="none"
          stroke={colors.teal} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          {dark ? <Path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z" /> : <>
            <Circle cx={12} cy={12} r={4} />
            <Path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42" />
          </>}
        </Svg>
      </Pressable>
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

function makeDesign(colors: typeof darkColors) {
  return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24 },
  cloudPage: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24, gap: 12 },
  back: { width: 24, minHeight: 44, alignItems: "center", justifyContent: "center" },
  heading: { minHeight: 44, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  headingContent: { flex: 1, minHeight: 44, flexDirection: "row", flexWrap: "wrap", alignItems: "center", alignContent: "center", gap: 8 },
  headingTitle: { flexGrow: 1, flexShrink: 1, minWidth: 148, flexDirection: "row", alignItems: "center", gap: 8 },
  screenTitle: { flexShrink: 1, fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: -0.4, color: colors.ink },
  badge: { backgroundColor: colors.disabled, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 5, color: colors.ink, fontSize: 12, fontWeight: "600" },
  themeSwitch: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.mint },
  themeSwitchPressed: { backgroundColor: colors.hero },
  section: { marginTop: 20, marginBottom: 12 },
  sectionTitle: { fontSize: 20, color: colors.ink, fontWeight: "700", letterSpacing: -0.4 },
  groupTitle: { fontSize: 18, lineHeight: 23, color: colors.ink, fontFamily: "Inter_700Bold", letterSpacing: -0.25 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  toolRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingVertical: 8 },
  inset: { padding: 12, gap: 12 },
  callout: { padding: 12, gap: 4, borderRadius: 13, borderCurve: "continuous", backgroundColor: colors.mint },
  split: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" },
  flexible: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  numeric: { fontVariant: ["tabular-nums"] },
  card: { backgroundColor: colors.panel, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: 18, borderCurve: "continuous" },
  group: { overflow: "hidden", backgroundColor: colors.panel, borderRadius: 18, borderWidth: 0, borderCurve: "continuous" },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  text: { fontFamily: "Inter_400Regular", color: colors.ink, fontSize: 14, lineHeight: 18 },
  label: { fontFamily: "Inter_600SemiBold", color: colors.ink, fontSize: 14, lineHeight: 18 },
  caption: { fontFamily: "Inter_400Regular", color: colors.muted, fontSize: 12, lineHeight: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  detail: { fontFamily: "Inter_400Regular", color: colors.muted, fontSize: 13, lineHeight: 17 },
  value: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  error: { color: colors.amber, fontSize: 14 },
  iconTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.mint, justifyContent: "center", alignItems: "center" },
  primary: { minHeight: 48, borderRadius: 13, backgroundColor: colors.teal },
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, borderCurve: "continuous", justifyContent: "center", alignItems: "center", backgroundColor: colors.teal },
  secondary: { backgroundColor: colors.mint },
  disabled: { backgroundColor: colors.disabled },
  buttonText: { color: colors.onTeal, textAlign: "center", fontFamily: "Inter_700Bold", fontSize: 14 },
  secondaryText: { color: colors.teal },
  disabledText: { color: colors.muted },
  });
}

export const design = makeDesign(colors);
const light = { colors, design, dark: false };
const dark = { colors: darkColors, design: makeDesign(darkColors), dark: true };
export type FeederTheme = typeof light;

const themeKey = "pawplate:appearance:v1";

export async function restoreFeederTheme() {
  const saved = await AsyncStorage.getItem(themeKey).catch(() => null);
  if (Uniwind.hasAdaptiveThemes && (saved === "dark" || saved === "light")) {
    PanelUITheme.setTheme(saved === "dark" ? "grass-dark" : "grass");
  }
}

export function useFeederTheme(): FeederTheme {
  const { theme } = useUniwind();
  return theme === "dark" || theme === "grass-dark" ? dark : light;
}

export function useFeederStyles<T>(makeStyles: (theme: FeederTheme) => T) {
  const theme = useFeederTheme();
  const styles = useMemo(() => makeStyles(theme), [makeStyles, theme]);
  return { ...theme, styles };
}
