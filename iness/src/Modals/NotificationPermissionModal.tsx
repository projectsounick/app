import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Platform,
  AppState,
  Linking,
  Alert,
  Animated,
  Dimensions,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { userService } from "../services/user.service";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import eventBus from "@/event";

const { height } = Dimensions.get("window");
const MODAL_DISMISSED_FLAG_KEY = "notificationModalDismissed";
const JUST_ONBOARDED_KEY = "@iness_just_finished_onboarding";

export default function NotificationPermissionBottomSheet() {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const slideAnim = useRef(new Animated.Value(height)).current;
  const flowFinishedEmittedRef = useRef(false);

  const emitFlowFinished = () => {
    if (!flowFinishedEmittedRef.current) {
      flowFinishedEmittedRef.current = true;
      eventBus.emit("home-notifications-flow-finished");
    }
  };

  useEffect(() => {
    // Check permission shortly after Home mounts (600ms for smooth layout paint)
    const timer = setTimeout(() => {
      checkAndShowModal();
    }, 600);

    return () => {
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (visible) {
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: height,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  const checkIfModalFlagActive = async (): Promise<boolean> => {
    try {
      // If user just finished or skipped onboarding, ALWAYS prompt (ignore any old dismissal flag)
      const justFinishedOnboarding = await AsyncStorage.getItem(JUST_ONBOARDED_KEY);
      if (justFinishedOnboarding === "true") {
        await AsyncStorage.removeItem(JUST_ONBOARDED_KEY);
        await AsyncStorage.removeItem(MODAL_DISMISSED_FLAG_KEY);
        return false;
      }

      const json = await AsyncStorage.getItem(MODAL_DISMISSED_FLAG_KEY);
      if (!json) return false;
      const { timestamp } = JSON.parse(json);
      return Date.now() - timestamp < 2 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  };

  const checkAndShowModal = async () => {
    try {
      let tokenCheck = false;
      const userCheck =
        await asyncStorageUtils.checkIfKeyExistsInAsyncStorage<any>("user");
      if (userCheck.exists && userCheck.data?.expoPushToken) {
        tokenCheck = true;
      }

      const permission = await Notifications.getPermissionsAsync();
      const modalFlag = await checkIfModalFlagActive();
      const isGranted = permission.status === "granted";

      // If user doesn't have token or permission is not granted, and not suppressed by 48h flag
      if ((!tokenCheck || !isGranted) && !modalFlag) {
        setVisible(true);
      } else {
        // Notification prompt not needed right now -> unblock promotional video
        emitFlowFinished();
      }
    } catch (e) {
      console.warn("Error checking notification permissions:", e);
      emitFlowFinished();
    }
  };

  const setModalFlag = async () => {
    try {
      await AsyncStorage.setItem(
        MODAL_DISMISSED_FLAG_KEY,
        JSON.stringify({ timestamp: Date.now() })
      );
    } catch {}
  };

  const handleTurnOn = async () => {
    try {
      setLoading(true);
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        setLoading(false);
        Alert.alert(
          "Enable Notifications",
          "Please enable notifications from settings to stay on track.",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: async () => {
                await setModalFlag();
                setVisible(false);
                emitFlowFinished();
              },
            },
            {
              text: "Open Settings",
              onPress: () => {
                Linking.openSettings();
                const subscription = AppState.addEventListener(
                  "change",
                  async (nextAppState) => {
                    if (nextAppState === "active") {
                      subscription.remove();
                      const check = await Notifications.getPermissionsAsync();
                      if (check.status === "granted") {
                        await registerPushToken();
                      } else {
                        await setModalFlag();
                        setVisible(false);
                        emitFlowFinished();
                      }
                    }
                  }
                );
              },
            },
          ]
        );
        return;
      }
      await registerPushToken();
    } catch (error) {
      console.error("Error enabling notifications:", error);
      setLoading(false);
      await setModalFlag();
      setVisible(false);
      emitFlowFinished();
    }
  };

  const registerPushToken = async () => {
    try {
      setLoading(true);
      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ??
        Constants?.easConfig?.projectId;

      const pushTokenResponse = projectId
        ? await Notifications.getExpoPushTokenAsync({ projectId })
        : await Notifications.getExpoPushTokenAsync();

      const token = pushTokenResponse.data;

      await asyncStorageUtils.updateUserDataInAsyncStorage({
        expoPushToken: token,
      });

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#FF231F7C",
        });
      }

      await userService.updateUser({
        expoPushToken: token,
        appPlatform: Platform.OS === "ios" ? "ios" : "android",
      });

      await setModalFlag();
      setVisible(false);
      emitFlowFinished();
    } catch (error) {
      console.error("Error registering push token:", error);
      await setModalFlag();
      setVisible(false);
      emitFlowFinished();
    } finally {
      setLoading(false);
    }
  };

  const handleClose = async () => {
    await setModalFlag();
    setVisible(false);
    emitFlowFinished();
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={handleClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={handleClose}
      />
      <Animated.View
        style={[
          styles.modalContainer,
          { transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View style={styles.handle} />

        <View style={styles.iconContainer}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: isDark ? "rgba(103,198,148,0.2)" : "#E8F5E9",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="notifications-outline" size={40} color="#67C694" />
          </View>
        </View>

        <Text style={styles.title}>Turn On Notifications</Text>
        <Text style={styles.message}>
          Enable notifications to receive important workout reminders, meal tracking tips, and coaching alerts.
        </Text>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#67C694"
            style={{ marginVertical: 20 }}
          />
        ) : (
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.turnOnButton}
              onPress={handleTurnOn}
              activeOpacity={0.8}
            >
              <Text style={styles.turnOnText}>Turn On</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.maybeLaterButton}
              onPress={handleClose}
              activeOpacity={0.7}
            >
              <Text style={styles.maybeLaterText}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>
    </Modal>
  );
}

const getStyles = (theme: any) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay || "rgba(0, 0, 0, 0.5)",
    },
    modalContainer: {
      position: "absolute",
      bottom: 0,
      width: "100%",
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 30,
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    },
    handle: {
      width: 50,
      height: 5,
      backgroundColor: theme.colors.border,
      borderRadius: 3,
      alignSelf: "center",
      marginBottom: 20,
    },
    iconContainer: {
      alignItems: "center",
      marginBottom: 20,
    },
    title: {
      fontSize: theme.fontSizes.large,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      textAlign: "center",
      marginBottom: 10,
    },
    message: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textSecondary,
      textAlign: "center",
      marginBottom: 25,
      lineHeight: 20,
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 12,
    },
    turnOnButton: {
      flex: 1,
      backgroundColor: theme.colors.secondPrimary || "#67C694",
      paddingVertical: 14,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    turnOnText: {
      color: "#FFFFFF",
      fontSize: theme.fontSizes.regular,
      fontWeight: theme.fontWeights.bold as "700",
    },
    maybeLaterButton: {
      flex: 1,
      backgroundColor: theme.colors.border || "rgba(0,0,0,0.05)",
      paddingVertical: 14,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    maybeLaterText: {
      color: theme.colors.textSecondary,
      fontSize: theme.fontSizes.regular,
      fontWeight: theme.fontWeights.medium as "500",
    },
  });
