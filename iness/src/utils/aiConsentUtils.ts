import AsyncStorage from "@react-native-async-storage/async-storage";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { userService } from "@/src/services/user.service";
import eventBus from "@/event";

export const AI_CONSENT_STORAGE_KEY = "@iness_ai_data_consent_status_v1";

export type AiConsentStatus = "granted" | "declined" | "undetermined";

export const aiConsentUtils = {
  getConsentStatus: async (): Promise<AiConsentStatus> => {
    try {
      // 1. Check local storage first
      const val = await AsyncStorage.getItem(AI_CONSENT_STORAGE_KEY);
      if (val === "granted" || val === "declined") {
        return val;
      }

      // 2. Fall back to user object from AsyncStorage/DB
      const userRes = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage<Record<string, any>>("user");
      if (userRes.exists && userRes.data) {
        if (userRes.data.aiConsent === true) {
          await AsyncStorage.setItem(AI_CONSENT_STORAGE_KEY, "granted");
          return "granted";
        }
      }
      return "undetermined";
    } catch {
      return "undetermined";
    }
  },

  setConsentStatus: async (status: "granted" | "declined"): Promise<void> => {
    try {
      // 1. Save to local storage
      await AsyncStorage.setItem(AI_CONSENT_STORAGE_KEY, status);

      // 2. Emit global event so all screens sync instantly
      const isGranted = status === "granted";
      eventBus.emit("ai-consent-changed", { status, isGranted });

      // 3. Also persist to User record in Database so it's remembered across devices/reinstalls
      await userService.updateUser({ aiConsent: isGranted });
    } catch (error) {
      console.error("Failed to set AI consent status:", error);
    }
  },

  hasConsented: async (): Promise<boolean> => {
    try {
      // 1. Check local storage
      const status = await AsyncStorage.getItem(AI_CONSENT_STORAGE_KEY);
      if (status === "granted") {
        return true;
      }
      if (status === "declined") {
        return false;
      }

      // 2. Check user DB record stored in session
      const userRes = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage<Record<string, any>>("user");
      if (userRes.exists && userRes.data && userRes.data.aiConsent === true) {
        // Cache locally for fast future reads
        await AsyncStorage.setItem(AI_CONSENT_STORAGE_KEY, "granted");
        return true;
      }

      return false;
    } catch {
      return false;
    }
  },

  revokeConsent: async (): Promise<void> => {
    try {
      await AsyncStorage.setItem(AI_CONSENT_STORAGE_KEY, "declined");
      eventBus.emit("ai-consent-changed", { status: "declined", isGranted: false });
      await userService.updateUser({ aiConsent: false });
    } catch (error) {
      console.error("Failed to revoke AI consent:", error);
    }
  },
};
