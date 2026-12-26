import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import "../global.css";
import { useEffect, useRef, useState } from "react";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { PanelUIProvider } from "panelui-native/provider";
import { VideoView, useVideoPlayer } from "expo-video";
import { Animated, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { useCloudSessionRefresh } from "../services/cloudSession";
import { CloudWorkspaceProvider } from "../state/CloudWorkspace";
import { PawPlateProvider } from "../state/PawPlateContext";
import { restoreFeederTheme, useFeederTheme } from "../components/feederDesign";

const loadingVideo = require("../assets/images/pawplate_loading_screen.mp4");

export default function RootLayout() {
  useCloudSessionRefresh();
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const { colors, dark } = useFeederTheme();
  const reduceMotion = useReducedMotion();
  const [isLoading, setIsLoading] = useState(!reduceMotion);
  const opacity = useRef(new Animated.Value(0)).current;
  const hasHiddenLoading = useRef(false);
  const player = useVideoPlayer(loadingVideo, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.muted = true;
    if (!reduceMotion) videoPlayer.play();
  });

  useEffect(() => { void restoreFeederTheme(); }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const hideLoading = () => {
      if (hasHiddenLoading.current) {
        return;
      }

      hasHiddenLoading.current = true;
      Animated.timing(opacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(() => setIsLoading(false));
    };

    Animated.timing(opacity, {
      toValue: 1,
      duration: 250,
      useNativeDriver: true,
    }).start();

    const playbackSubscription = player.addListener("playToEnd", hideLoading);
    const fallbackTimer = setTimeout(hideLoading, 4500);

    return () => {
      playbackSubscription.remove();
      clearTimeout(fallbackTimer);
    };
  }, [opacity, player, reduceMotion]);

  if (!fontsLoaded && !fontError) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <PanelUIProvider>
      <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: colors.teal,
        background: colors.background, card: colors.panel, text: colors.ink, border: colors.border } }}>
        <View style={styles.container}>
          <StatusBar style={dark ? "light" : "dark"} />
          <CloudWorkspaceProvider>
            <PawPlateProvider>
              <Stack>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="local" options={{ headerShown: false }} />
              </Stack>
            </PawPlateProvider>
          </CloudWorkspaceProvider>
          {isLoading && !reduceMotion ? (
            <Animated.View style={[styles.loadingScreen, { opacity }]}>
              <VideoView player={player} style={styles.loadingVideo} contentFit="cover" nativeControls={false} />
            </Animated.View>
          ) : null}
        </View>
      </ThemeProvider>
    </PanelUIProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingScreen: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    backgroundColor: "#fbf7ef",
  },
  loadingVideo: {
    width: "100%",
    height: "100%",
  },
});
