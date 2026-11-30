import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  Platform,
  Alert,
  Linking,
  AppState,
  AppStateStatus,
} from "react-native";
import * as Device from "expo-device";

export async function registerForPushNotificationsAsync(): Promise<
  string | undefined
> {
  let token: string | undefined;

  try {
    if (!Device.isDevice) {
      Alert.alert("Push notifications require a physical device.");
      return;
    }

    // Get existing permission status
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    // Request permission if not granted
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    // Handle permission denied
    if (finalStatus !== "granted") {
      return new Promise((resolve) => {
        const handleAppStateChange = async (nextAppState: AppStateStatus) => {
          if (nextAppState === "active") {
            subscription.remove();
            const { status } = await Notifications.getPermissionsAsync();
            if (status === "granted") {
              const projectId =
                Constants?.expoConfig?.extra?.eas?.projectId ??
                Constants?.easConfig?.projectId;

              const pushTokenResponse = projectId
                ? await Notifications.getExpoPushTokenAsync({ projectId })
                : await Notifications.getExpoPushTokenAsync();

              token = pushTokenResponse.data;

              if (Platform.OS === "android") {
                await Notifications.setNotificationChannelAsync("default", {
                  name: "default",
                  importance: Notifications.AndroidImportance.MAX,
                  vibrationPattern: [0, 250, 250, 250],
                  lightColor: "#FF231F7C",
                });
              }

              resolve(token);
            } else {
              resolve(undefined);
            }
          }
        };

        const subscription = AppState.addEventListener(
          "change",
          handleAppStateChange
        );

        Alert.alert(
          "Enable Notifications",
          "Please enable push notifications in settings to get updates.",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => resolve(undefined),
            },
            {
              text: "Open Settings",
              onPress: () => {
                Linking.openSettings();
              },
            },
          ]
        );
      });
    }

    // Already granted or Android <13
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const pushTokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    token = pushTokenResponse.data;

    // Android channel setup
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FF231F7C",
      });
    }
  } catch (error) {
    console.error("Error getting push toke:", error);
  }

  return token;
}
//// Funciton for storing the coming notificaiton in asyncstorage -------------/
// utils/storeNotification.ts

const STORAGE_KEY = "notifications";

export const storeNotification = async (notification: {
  title: string | null;
  body: string | null;
  data: any;
}) => {
  try {
    const existing = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = existing ? JSON.parse(existing) : [];

    const newNotification = {
      ...notification,
      receivedAt: new Date().toISOString(),
    };

    const updated = [newNotification, ...parsed].slice(0, 10); // Keep only 10 latest

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (error) {
    console.error("❌ Failed to store notification:", error);
  }
};

/// Function for getting the notificaitons -----------------------------------/
export const getStoredNotifications = async (): Promise<
  {
    title: string | null;
    body: string | null;
    data: any;
    receivedAt: string;
  }[]
> => {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored);
  } catch (error) {
    console.error("❌ Failed to load notifications:", error);
    return [];
  }
};
export const deleteNotificationByIndex = async (indexToDelete: number) => {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (!stored) return;

    const notifications = JSON.parse(stored);
    notifications.splice(indexToDelete, 1); // remove by index

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  } catch (error) {
    console.error("❌ Failed to delete notification:", error);
  }
};

export const clearStoredNotifications = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("❌ Failed to clear stored notifications:", error);
  }
};

/// Function for storing pending navigation from notification tap (when app is closed)
const PENDING_NAVIGATION_KEY = "pending_notification_navigation";
const NAVIGATION_PROCESSING_KEY = "navigation_processing"; // Flag to prevent multiple navigations

export const storePendingNavigation = async (notificationData: any) => {
  try {
    await AsyncStorage.setItem(
      PENDING_NAVIGATION_KEY,
      JSON.stringify({
        data: notificationData,
        timestamp: new Date().toISOString(),
      })
    );
    // Clear processing flag when storing new navigation
    await AsyncStorage.removeItem(NAVIGATION_PROCESSING_KEY);
  } catch (error) {
    console.error("❌ Failed to store pending navigation:", error);
  }
};

/// Check if navigation is already being processed
export const isNavigationProcessing = async (): Promise<boolean> => {
  try {
    const processing = await AsyncStorage.getItem(NAVIGATION_PROCESSING_KEY);
    return processing === "true";
  } catch (error) {
    return false;
  }
};

/// Mark navigation as processing
export const setNavigationProcessing = async (value: boolean) => {
  try {
    if (value) {
      await AsyncStorage.setItem(NAVIGATION_PROCESSING_KEY, "true");
    } else {
      await AsyncStorage.removeItem(NAVIGATION_PROCESSING_KEY);
    }
  } catch (error) {
    console.error("❌ Failed to set navigation processing flag:", error);
  }
};

/// Function for getting pending navigation
export const getPendingNavigation = async (): Promise<{
  data: any;
  timestamp: string;
} | null> => {
  try {
    const stored = await AsyncStorage.getItem(PENDING_NAVIGATION_KEY);
    if (!stored) return null;
    return JSON.parse(stored);
  } catch (error) {
    console.error("❌ Failed to get pending navigation:", error);
    return null;
  }
};

/// Function for clearing pending navigation
export const clearPendingNavigation = async () => {
  try {
    await AsyncStorage.removeItem(PENDING_NAVIGATION_KEY);
  } catch (error) {
    console.error("❌ Failed to clear pending navigation:", error);
  }
};
