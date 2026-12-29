import { router, useIsFocused } from "expo-router";
import {
  Battery, BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, CirclePause, CircleQuestionMark,
  Clock, Plug, ScanLine, ShieldCheck, Snowflake, Thermometer, TriangleAlert, Unplug, Utensils,
  Wifi, WifiOff, type LucideIcon,
} from "lucide-react-native";
import { Kpi } from "panelui-native/components/kpi";
import { Progress } from "panelui-native/components/progress";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import type { PawPlateStatus } from "../services/pawplateApi";
import { CHARGE_STATE, COOLING_STATE, POWER_SOURCE } from "../state/useFeederDiagnostics";
import { decorativeSvg, FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederCard } from "./feederPrimitives";

type OverviewProps = {
  hardware: PawPlateStatus["hardware"];
  faults: PawPlateStatus["fault_monitor"];
  operation?: "Idle" | "Scanning" | "Feeding" | "Feed pending" | "Unconfirmed";
  stale: boolean;
  temperaturesAreStale: boolean;
  powerIsFresh: boolean;
  bowls: string[];
  saved: boolean;
};

type Reading = {
  title: string;
  value: string;
  icon: LucideIcon;
  color: string;
  iconColor?: string;
  active?: boolean;
  percent?: number;
  detail?: string;
};

export function FeederOverview({ hardware, faults, operation, stale, temperaturesAreStale, powerIsFresh, bowls, saved }: OverviewProps) {
  const { colors, design } = useFeederTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const power = hardware?.power;
  const thermal = hardware?.thermal;
  const battery = power?.battery_percent;
  const link = hardware?.board_link;
  const freshPower = powerIsFresh && !stale;
  const source = power?.power_source;
  const charging = power?.charge_state === "charging";
  const lowBackup = source === "battery" && battery != null && battery <= 20;
  const running = operation === "Feeding" || operation === "Scanning";
  const cooling = thermal?.cooling_state;
  const count = faults?.active.length;
  const unknown = (title: string, value = "Unavailable"): Reading => ({
    title, value, icon: value === "Unavailable" ? CircleQuestionMark : Clock, color: colors.muted,
  });

  const values: Reading[] = [
    stale || operation === "Unconfirmed" ? unknown("Operation", "Unconfirmed") :
      !operation ? unknown("Operation") : {
        title: "Operation", value: operation, active: running,
        icon: operation === "Feeding" ? Utensils : operation === "Scanning" ? ScanLine : operation === "Feed pending" ? Clock : CirclePause,
        color: running ? colors.teal : operation === "Feed pending" ? colors.amber : colors.ink,
        iconColor: operation === "Idle" ? colors.muted : undefined,
      },
    stale ? unknown("Connectivity", "Unconfirmed") :
      link === "online" ? { title: "Connectivity", value: "Board online", icon: Wifi, color: colors.teal } :
      link === "unreachable" ? { title: "Connectivity", value: "Board offline", icon: WifiOff, color: colors.danger } :
      unknown("Connectivity"),
    battery == null ? unknown("Battery") : !freshPower ? unknown("Battery", `${battery}% (stale)`) : {
      title: "Battery", value: `${battery}%`, percent: battery, active: charging,
      detail: power && power.charge_state !== "unknown" ? CHARGE_STATE[power.charge_state] : undefined,
      icon: charging ? BatteryCharging : battery === 0 ? Battery : lowBackup ? BatteryLow :
        battery === 100 ? BatteryFull : BatteryMedium,
      color: source === "offline" ? colors.danger : lowBackup ? colors.amber : colors.ink,
      iconColor: source === "offline" || lowBackup ? undefined : colors.teal,
    },
    !source || source === "unknown" ? unknown("Power source") : !freshPower ? unknown("Power source", "Stale") : {
      title: "Power source", value: POWER_SOURCE[source],
      icon: source === "wall" ? Plug : source === "battery" ? Battery : Unplug,
      color: source === "offline" ? colors.danger : source === "battery" ? colors.amber : colors.ink,
      iconColor: source === "wall" ? colors.teal : undefined,
    },
    !cooling || cooling === "unknown" ? unknown("Cooling") :
      stale || temperaturesAreStale ? unknown("Cooling", "Stale") : {
        title: "Cooling", value: COOLING_STATE[cooling], active: cooling === "cooling",
        icon: cooling === "cooling" ? Snowflake : Thermometer, color: colors.teal,
      },
    stale || (link !== "online" && !count) ? unknown("Active faults", "Unconfirmed") :
      count ? { title: "Active faults", value: String(count), icon: TriangleAlert, color: colors.danger } :
      faults?.observed ? { title: "Active faults", value: "None", icon: ShieldCheck, color: colors.teal } :
      unknown("Active faults"),
  ];

  return <>
    <Text accessibilityRole="header" style={design.sectionTitle}>{stale ? "Last reported status" : "Feeder status"}</Text>
    <FeederCard style={[design.card, styles.group]}>
      {[0, 2, 4].map((start) => <View key={start} style={[design.row, design.divider, styles.pair, compact && styles.stack]}>
        {values.slice(start, start + 2).map(({ title, value, icon: Icon, color, iconColor, active, percent, detail }) => (
          <Kpi key={title} surface={false} className="flex-row items-center gap-2" style={compact ? styles.full : styles.stat}
            accessible accessibilityRole="text"
            accessibilityLabel={title === value ? `${title}, Active` : [title, value, detail].filter(Boolean).join(", ")}>
            <Animated.View style={active && focused && !reduceMotion ? pulse : undefined}>
              <Icon size={18} color={iconColor ?? color} {...decorativeSvg} />
            </Animated.View>
            <View style={styles.reading}>
              <Text style={design.muted}>{title}</Text>
              <View style={styles.line}>
                <Text selectable style={[design.value, styles.value, { color }]}>{value}</Text>
                {percent != null && <Progress value={percent} size="sm" style={styles.meter} className="bg-muted"
                  indicatorClassName={lowBackup ? "bg-warning-foreground" : "bg-primary"}
                  accessible={false} importantForAccessibility="no" />}
              </View>
            </View>
          </Kpi>
        ))}
      </View>)}
      <Pressable accessibilityRole="button" onPress={() => router.push("/diagnostics")} style={[design.row, styles.link]}>
        <FeederIcon name="diagnostics" />
        <Text style={[design.value, styles.grow]}>Hardware diagnostics</Text>
        <FeederIcon name="chevron-right" size={16} />
      </Pressable>
    </FeederCard>
    <Text accessibilityRole="header" style={design.sectionTitle}>{saved ? "Bowls · Saved scans" : "Bowls · Last scans"}</Text>
    <FeederCard style={design.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`View all bowls. ${bowls.map((label, i) => `Bowl ${i + 1}: ${label}`).join(". ")}`}
        onPress={() => router.navigate("/bowls")} style={styles.bowls}>
        {([1, 2, 3] as const).map((id) => <View key={id} style={styles.bowl}>
          <View style={[design.iconTile, id === 1 && { backgroundColor: colors.peach }, id === 3 && { backgroundColor: colors.background }]}><FeederIcon name={`overview-bowl-${id}`} size={26} /></View>
          <Text style={design.value}>{`Bowl ${id}`}</Text>
          <Text style={[design.muted, styles.center]}>{bowls[id - 1]}</Text>
        </View>)}
      </Pressable>
    </FeederCard>
  </>;
}

const pulse = {
  animationName: { from: { opacity: 1 }, "50%": { opacity: 0.8 }, to: { opacity: 1 } },
  animationDuration: 2000,
  animationIterationCount: "infinite",
  animationTimingFunction: "ease-in-out",
} as const;

const styles = StyleSheet.create({
  group: { paddingHorizontal: 16 },
  pair: { minHeight: 60, paddingVertical: 8, alignItems: "flex-start" },
  stack: { flexDirection: "column" },
  stat: { flex: 1, width: "auto" },
  full: { width: "100%" },
  grow: { flex: 1 },
  reading: { flex: 1, gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  value: { fontVariant: ["tabular-nums"], fontSize: 16, flexShrink: 1 },
  meter: { flex: 1, maxWidth: 64 },
  link: { minHeight: 48 },
  bowls: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 6 },
  bowl: { flex: 1, alignItems: "center", gap: 4 },
  center: { textAlign: "center" },
});
