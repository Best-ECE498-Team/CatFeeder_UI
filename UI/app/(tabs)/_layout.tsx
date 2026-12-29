import { Tabs, useGlobalSearchParams, useIsFocused, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { FeederIcon, type FeederTheme, useFeederStyles } from "../../components/feederDesign";

import { CloudEntry } from "../../components/CloudEntry";
import { useCloudWorkspace } from "../../state/CloudWorkspace";

const tabs = [
  ["index", "Home", "home", 6],
  ["bowls", "Bowls", "bowls", 6],
  ["schedule", "Schedule", "schedule", 9],
  ["history", "History", "history", 7],
  ["settings", "Settings", "settings", 8],
] as const;

function AccessibleScene({ children }: { children: ReactNode }) {
  const active = useIsFocused();
  return (
    <View style={sceneStyle} aria-hidden={!active} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

export default function TabsLayout() {
  const { colors, styles } = useFeederStyles(makeStyles);
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { from } = useGlobalSearchParams<{ from?: string }>();
  const cloud = useCloudWorkspace();
  if (cloud.configured && !cloud.local && !cloud.selected) return <CloudEntry />;
  const diagnostics = pathname === "/diagnostics";

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <Tabs screenLayout={({ children }) => <AccessibleScene>{children}</AccessibleScene>} screenOptions={{
        headerShown: false, sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.teal, tabBarInactiveTintColor: colors.muted,
        tabBarStyle: [styles.tabBar, { height: 62 + bottom, paddingBottom: 4 + bottom }],
        tabBarLabelStyle: styles.label, tabBarLabelPosition: "below-icon",
      }} backBehavior="history">
        {tabs.map(([name, title, icon, compactWidth]) => {
          const selected = pathname === "/notifications" ? name === "settings" : diagnostics && name === (from === "settings" ? "settings" : "index");
          return (
            <Tabs.Screen key={name} name={name} options={{
              title, tabBarAccessibilityLabel: title,
              tabBarItemStyle: width / fontScale < 360 ? { flex: compactWidth } : undefined,
              tabBarLabelStyle: [styles.label, selected && { color: colors.teal }],
              tabBarIcon: ({ focused }) => (
                <View style={[styles.icon, (focused || selected) && styles.activeIcon]}>
                  <FeederIcon name={focused || selected ? `${icon}-active` : icon} size={22} />
                </View>
              ),
            }} />
          );
        })}
        <Tabs.Screen name="notifications" options={{
          title: "Notifications", tabBarButton: () => null, tabBarItemStyle: { display: "none" },
        }} />
        <Tabs.Screen name="diagnostics" options={{
          title: "Diagnostics", tabBarButton: () => null, tabBarItemStyle: { display: "none" },
        }} />
      </Tabs>
    </SafeAreaView>
  );
}

const sceneStyle = { flex: 1 };
const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  tabBar: { paddingTop: 5, backgroundColor: colors.panel, borderTopColor: colors.border },
  label: { fontSize: 11, fontFamily: "Inter_500Medium" },
  icon: { width: 48, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15 },
  activeIcon: { backgroundColor: colors.mint },
});
