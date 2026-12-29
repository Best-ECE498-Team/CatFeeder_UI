import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, AppState, Platform } from "react-native";

// Android uses accessibilityLiveRegion on the visible status text.
export function useStatusAnnouncement(message: string) {
  const focused = useIsFocused();
  const previous = useRef(message);
  useEffect(() => {
    const changed = previous.current !== message;
    previous.current = message;
    if (Platform.OS === "ios" && focused && changed && message && AppState.currentState === "active") {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [focused, message]);
}
