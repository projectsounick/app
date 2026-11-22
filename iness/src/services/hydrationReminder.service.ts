import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { dailyGoalsService, DEFAULT_DAILY_GOALS } from "./dailyGoals.service";

const HYDRATION_SETTINGS_KEY = "@iness_hydration_reminder_settings";

export interface HydrationReminderSettings {
  enabled: boolean;
  intervalHours: number; // e.g. 2, 2.5, 3
  startHour: number; // e.g. 9 (9 AM)
  endHour: number; // e.g. 21 (9 PM)
}

export const DEFAULT_HYDRATION_SETTINGS: HydrationReminderSettings = {
  enabled: true,
  intervalHours: 2.5,
  startHour: 9,
  endHour: 21,
};

export const hydrationReminderService = {
  // Retrieve saved settings
  getSettings: async (): Promise<HydrationReminderSettings> => {
    try {
      const raw = await AsyncStorage.getItem(HYDRATION_SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_HYDRATION_SETTINGS, ...JSON.parse(raw) };
      }
    } catch (e) {
      console.warn("hydrationReminderService.getSettings error:", e);
    }
    return DEFAULT_HYDRATION_SETTINGS;
  },

  // Update and save settings
  updateSettings: async (
    partial: Partial<HydrationReminderSettings>
  ): Promise<HydrationReminderSettings> => {
    try {
      const current = await hydrationReminderService.getSettings();
      const updated = { ...current, ...partial };
      await AsyncStorage.setItem(HYDRATION_SETTINGS_KEY, JSON.stringify(updated));
      await hydrationReminderService.syncSmartReminders();
      return updated;
    } catch (e) {
      console.warn("hydrationReminderService.updateSettings error:", e);
      return DEFAULT_HYDRATION_SETTINGS;
    }
  },

  // Cancel any existing hydration notifications
  cancelAllReminders: async (): Promise<void> => {
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const n of scheduled) {
        if (n.content?.data?.type === "water_reminder") {
          await Notifications.cancelScheduledNotificationAsync(n.identifier);
        }
      }
    } catch (e) {
      console.warn("hydrationReminderService.cancelAllReminders error:", e);
    }
  },

  // Schedule smart contextual hydration notifications
  syncSmartReminders: async (
    currentIntakeGlasses?: number,
    goalGlasses?: number
  ): Promise<boolean> => {
    try {
      const settings = await hydrationReminderService.getSettings();
      if (!settings.enabled) {
        await hydrationReminderService.cancelAllReminders();
        return false;
      }

      // Check Notification Permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== "granted") {
        return false;
      }

      // Ensure Android Notification Channel is created
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("hydration_reminders", {
          name: "Hydration Reminders",
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#38BDF8",
          sound: "default",
        });
      }

      // Get target goals
      let targetGoal = goalGlasses;
      if (targetGoal === undefined) {
        const goals = await dailyGoalsService.getDailyGoals();
        targetGoal = goals.waterGoal || DEFAULT_DAILY_GOALS.waterGoal;
      }

      const intake = currentIntakeGlasses ?? 0;
      const remaining = Math.max(0, targetGoal - intake);

      // Cancel previous scheduled water reminders
      await hydrationReminderService.cancelAllReminders();

      // Schedule contextual reminders across active waking hours
      const reminderSlots = [
        {
          hour: 10,
          minute: 0,
          title: "Morning Hydration Kickstart 💧",
          body: `Start your day strong! Drink 2 tall glasses to fuel your morning metabolism and hit your ${targetGoal}-glass goal.`,
        },
        {
          hour: 13,
          minute: 30,
          title: "Midday Water Check-in 💧",
          body:
            remaining > 0
              ? `It's 1:30 PM — you're ${remaining} glasses away from your ${targetGoal}-glass goal. Drink a cool glass with lunch!`
              : `Great job! You've already reached your ${targetGoal}-glass hydration goal today 🎉`,
        },
        {
          hour: 16,
          minute: 30,
          title: "Afternoon Energy Boost ⚡",
          body: "Feeling sluggish? Dehydration is the #1 cause of afternoon fatigue. Drink a glass now to stay sharp!",
        },
        {
          hour: 19,
          minute: 0,
          title: "Evening Hydration Wrap-up 💧",
          body:
            remaining > 0
              ? `You've got ${remaining} glasses left to complete today's target. Drink one before dinner!`
              : `Hydration goal mastered for the day! Keep up the great streak 🌟`,
        },
      ];

      const now = new Date();

      for (const slot of reminderSlots) {
        const triggerDate = new Date();
        triggerDate.setHours(slot.hour, slot.minute, 0, 0);

        // If time has already passed today, schedule for tomorrow
        if (triggerDate.getTime() <= now.getTime()) {
          triggerDate.setDate(triggerDate.getDate() + 1);
        }

        const secondsFromNow = Math.max(
          10,
          Math.floor((triggerDate.getTime() - now.getTime()) / 1000)
        );

        await Notifications.scheduleNotificationAsync({
          content: {
            title: slot.title,
            body: slot.body,
            sound: "default",
            data: {
              type: "water_reminder",
              targetGoal,
              remaining,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: secondsFromNow,
            repeats: false,
          },
        });
      }

      return true;
    } catch (e) {
      console.warn("hydrationReminderService.syncSmartReminders error:", e);
      return false;
    }
  },
};

