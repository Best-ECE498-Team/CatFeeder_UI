import { Tabs, useGlobalSearchParams, useIsFocused, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, FeederIcon } from "../../components/feederDesign";

const tabs = [
  ["index", "Home", "home"],
  ["bowls", "Bowls", "bowls"],
  ["schedule", "Schedule", "schedule"],
  ["history", "History", "history"],
  ["settings", "Settings", "settings"],
] as const;

function AccessibleScene({ children }: { children: ReactNode }) {
  const active = useIsFocused();
  return (
    <View style={styles.scene} aria-hidden={!active} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

export default function TabsLayout() {
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { from } = useGlobalSearchParams<{ from?: string }>();
  const diagnostics = pathname === "/diagnostics";

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <StatusBar style="dark" />
      <Tabs screenLayout={({ children }) => <AccessibleScene>{children}</AccessibleScene>} screenOptions={{
        headerShown: false, sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.teal, tabBarInactiveTintColor: colors.muted,
        tabBarStyle: [styles.tabBar, { height: 62 + bottom, paddingBottom: 4 + bottom }],
        tabBarLabelStyle: styles.label, tabBarLabelPosition: "below-icon",
      }} backBehavior="history">
        {tabs.map(([name, title, icon]) => {
          const selected = diagnostics && name === (from === "settings" ? "settings" : "index");
          return (
            <Tabs.Screen key={name} name={name} options={{
              title,
              tabBarIcon: ({ focused }) => (
                <View style={[styles.icon, (focused || selected) && styles.activeIcon]}>
                  <FeederIcon name={focused || selected ? `${icon}-active` : icon} size={22} />
                </View>
              ),
            }} />
          );
        })}
        <Tabs.Screen name="diagnostics" options={{
          title: "Diagnostics", tabBarButton: () => null, tabBarItemStyle: { display: "none" },
        }} />
      </Tabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scene: { flex: 1 },
  tabBar: { paddingTop: 5, backgroundColor: colors.panel, borderTopColor: colors.border },
  label: { fontSize: 11, fontWeight: "600" },
  icon: { width: 48, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15 },
  activeIcon: { backgroundColor: colors.mint },
});
