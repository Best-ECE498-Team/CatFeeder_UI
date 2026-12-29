import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import { Alert, Platform } from "react-native";
import { cloudClient } from "./cloudSession";

const installationKey = "pawplate:push-installation";
const table = "feeder_notification_devices";
export const notificationOptions = [
  ["feeding_completed", "Feeding completed"],
  ["feeding_failed", "Feeding failed"],
  ["temperature_faults", "Temperature and faults"],
  ["connection_power", "Connection and power"],
] as const;
type Preference = typeof notificationOptions[number][0];
export type NotificationPreferences = Record<Preference, boolean>;
export const noNotifications: NotificationPreferences = {
  feeding_completed: false, feeding_failed: false, temperature_faults: false, connection_power: false,
};

const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
export const pushAvailable = Platform.OS !== "web" && Constants.executionEnvironment !== "storeClient" &&
  typeof projectId === "string" && !!projectId;

export async function loadNotificationPreferences(userId: string, feederId: string) {
  const id = await AsyncStorage.getItem(installationKey);
  if (!cloudClient || !id) return noNotifications;
  const { data, error } = await cloudClient.from(table)
    .select("feeding_completed,feeding_failed,temperature_faults,connection_power")
    .eq("user_id", userId).eq("feeder_id", feederId).eq("installation_id", id)
    .maybeSingle().overrideTypes<NotificationPreferences, { merge: false }>();
  if (error) throw error;
  return data ?? noNotifications;
}

export async function saveNotificationPreferences(userId: string, feederId: string, preferences: NotificationPreferences) {
  if (!cloudClient || !pushAvailable) throw Error("Push notifications require a configured native development build.");
  let id = await AsyncStorage.getItem(installationKey);
  if (!Object.values(preferences).some(Boolean)) {
    if (!id) return;
    const { error } = await cloudClient.from(table).delete().eq("user_id", userId).eq("feeder_id", feederId).eq("installation_id", id);
    if (error) throw error;
    return;
  }
  const notifications = await import("expo-notifications");
  if (Platform.OS === "android") await notifications.setNotificationChannelAsync("pawplate", {
    name: "PawPlate activity",
    importance: notifications.AndroidImportance.DEFAULT,
  });
  const permission = await notifications.getPermissionsAsync();
  const status = permission.status === "granted" ? permission : await notifications.requestPermissionsAsync();
  if (status.status !== "granted") throw Error("Allow notifications in phone settings, then save your preferences again.");
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId });
  if (!id) {
    id = randomUUID();
    await AsyncStorage.setItem(installationKey, id);
  }
  const { error } = await cloudClient.from(table).upsert({
    ...preferences, user_id: userId, feeder_id: feederId, installation_id: id, expo_token: token,
  }, { onConflict: "user_id,feeder_id,installation_id" });
  if (error) throw error;
}

async function unregisterPhone(userId: string, signal: AbortSignal) {
  const id = await AsyncStorage.getItem(installationKey);
  if (!id || !cloudClient || signal.aborted) return;
  const { error } = await cloudClient.from(table).delete().eq("user_id", userId)
    .eq("installation_id", id).abortSignal(signal);
  if (error && error.code !== "PGRST205" && error.code !== "42P01") throw error;
}

export async function signOutOfPawPlate(userId: string) {
  if (!cloudClient) return;
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 5000);
  // Storage and session lookup can stall before the abortable DELETE starts.
  const deadline = new Promise<void>(resolve => request.signal.addEventListener("abort", () => resolve(), { once: true }));
  const cleanupFailed = await Promise.race([deadline, unregisterPhone(userId, request.signal)])
    .then(() => request.signal.aborted, () => true);
  clearTimeout(timeout);
  const { error } = await cloudClient.auth.signOut({ scope: "local" });
  if (cleanupFailed) Alert.alert("Check notification settings",
    "PawPlate could not confirm removal of this phone. Notifications may still arrive. You can disable them in phone settings.");
  if (error) throw error;
}
