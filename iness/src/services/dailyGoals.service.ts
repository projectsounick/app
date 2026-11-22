import AsyncStorage from "@react-native-async-storage/async-storage";
import eventBus from "@/event";

export interface DailyGoals {
  stepsGoal: number;    // e.g. 10000 steps
  sleepGoal: number;    // e.g. 8 hours
  waterGoal: number;    // e.g. 10 glasses
  calorieGoal: number;  // e.g. 2000 kcal
}

export const DEFAULT_DAILY_GOALS: DailyGoals = {
  stepsGoal: 10000,
  sleepGoal: 8,
  waterGoal: 10,
  calorieGoal: 2000,
};

const STORAGE_KEY = "@iness_user_daily_goals";

export const dailyGoalsService = {
  /**
   * Retrieves user's customized daily goals from AsyncStorage.
   * Falls back gracefully to DEFAULT_DAILY_GOALS if not set or corrupted.
   */
  async getDailyGoals(): Promise<DailyGoals> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          stepsGoal: Number(parsed.stepsGoal) > 0 ? Number(parsed.stepsGoal) : DEFAULT_DAILY_GOALS.stepsGoal,
          sleepGoal: Number(parsed.sleepGoal) > 0 ? Number(parsed.sleepGoal) : DEFAULT_DAILY_GOALS.sleepGoal,
          waterGoal: Number(parsed.waterGoal) > 0 ? Number(parsed.waterGoal) : DEFAULT_DAILY_GOALS.waterGoal,
          calorieGoal: Number(parsed.calorieGoal) > 0 ? Number(parsed.calorieGoal) : DEFAULT_DAILY_GOALS.calorieGoal,
        };
      }
    } catch (error) {
      console.warn("Failed to read daily goals from storage, using defaults:", error);
    }
    return { ...DEFAULT_DAILY_GOALS };
  },

  /**
   * Saves updated daily goals to AsyncStorage and notifies the entire app via eventBus.
   */
  async saveDailyGoals(newGoals: Partial<DailyGoals>): Promise<DailyGoals> {
    try {
      const current = await this.getDailyGoals();
      const updated: DailyGoals = {
        stepsGoal: Number(newGoals.stepsGoal) > 0 ? Number(newGoals.stepsGoal) : current.stepsGoal,
        sleepGoal: Number(newGoals.sleepGoal) > 0 ? Number(newGoals.sleepGoal) : current.sleepGoal,
        waterGoal: Number(newGoals.waterGoal) > 0 ? Number(newGoals.waterGoal) : current.waterGoal,
        calorieGoal: Number(newGoals.calorieGoal) > 0 ? Number(newGoals.calorieGoal) : current.calorieGoal,
      };

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      eventBus.emit("dailyGoalsUpdated", updated);
      return updated;
    } catch (error) {
      console.error("Failed to save daily goals:", error);
      throw error;
    }
  },
};

