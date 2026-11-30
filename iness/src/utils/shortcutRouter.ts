import { safeRouter } from "@/src/utils/safeRouter";
import eventBus from "@/event";

export function handleAppShortcut(urlOrType?: string | null): boolean {
  if (!urlOrType) return false;

  const clean = urlOrType.toLowerCase().trim();

  // Water shortcut
  if (clean.includes("water") || clean === "log_water") {
    try {
      safeRouter.navigate("/dashboard/tabs");
      setTimeout(() => {
        eventBus.emit("openTrackerModal", "water");
      }, 500);
      return true;
    } catch (e) {
      console.warn("Failed to navigate to water tracker:", e);
    }
  }

  // Meal Logging (Camera Snap & AI Macro Tracker) shortcut
  if (
    clean.includes("meal") ||
    clean.includes("food") ||
    clean.includes("snap") ||
    clean.includes("camera") ||
    clean === "snap_meal" ||
    clean === "log_meal"
  ) {
    try {
      safeRouter.navigate("/dashboard/tabs");
      setTimeout(() => {
        eventBus.emit("open-meal-logging");
      }, 600);
      return true;
    } catch (e) {
      console.warn("Failed to trigger meal camera logging:", e);
    }
  }

  // Workout shortcut
  if (clean.includes("workout") || clean === "start_workout") {
    try {
      safeRouter.push("/dashboard/activeManualPlan" as any);
      return true;
    } catch (e) {
      console.warn("Failed to navigate to active workout:", e);
    }
  }

  // Steps shortcut
  if (clean.includes("step") || clean === "log_steps") {
    try {
      safeRouter.navigate("/dashboard/tabs");
      setTimeout(() => {
        eventBus.emit("openTrackerModal", "steps");
      }, 500);
      return true;
    } catch (e) {
      console.warn("Failed to navigate to steps tracker:", e);
    }
  }

  // Sleep shortcut
  if (clean.includes("sleep") || clean === "log_sleep") {
    try {
      safeRouter.navigate("/dashboard/tabs");
      setTimeout(() => {
        eventBus.emit("openTrackerModal", "sleep");
      }, 500);
      return true;
    } catch (e) {
      console.warn("Failed to navigate to sleep tracker:", e);
    }
  }

  // AI Coach shortcut
  if (clean.includes("ai") || clean === "ask_ai") {
    try {
      safeRouter.navigate("/dashboard/tabs/ai" as any);
      return true;
    } catch (e) {
      console.warn("Failed to navigate to AI Coach:", e);
    }
  }

  return false;
}

