import "react-native-url-polyfill/auto";

import * as SecureStore from "expo-secure-store";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { createCloudClient } from "./cloudAccount";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const cloudClient = url?.startsWith("https://") && key?.startsWith("sb_publishable_")
  ? createCloudClient(url, key, Platform.OS === "web" ? undefined : {
    autoRefreshToken: false,
    storage: {
      getItem: SecureStore.getItemAsync,
      setItem: SecureStore.setItemAsync,
      removeItem: SecureStore.deleteItemAsync,
    },
  })
  : null;

export function useCloudSessionRefresh() {
  useEffect(() => {
    if (!cloudClient || Platform.OS === "web") return;
    const auth = cloudClient.auth;
    const updateRefresh = (state: typeof AppState.currentState) => {
      if (state === "active") void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    };
    const subscription = AppState.addEventListener("change", updateRefresh);
    updateRefresh(AppState.currentState);
    return () => {
      subscription.remove();
      void auth.stopAutoRefresh();
    };
  }, []);
}
