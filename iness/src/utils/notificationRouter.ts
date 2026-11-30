import eventBus from "@/event";
import { handleAppShortcut } from "./shortcutRouter";

type NotificationRouter = {
  push: (href: any) => void;
};

const ALLOWED_NOTIFICATION_ROUTES = new Set([
  "/dashboard/tabs",
  "/dashboard/tabs/feed",
  "/dashboard/tabs/ai",
  "/dashboard/supportchat",
  "/dashboard/trainerchat",
  "/dashboard/trainers",
  "/dashboard/notification",
  "/dashboard/media",
  "/dashboard/activeManualPlan",
  "/dashboard/plan",
  "/dashboard/blogdetails",
  "/dashboard/track",
  "/dashboard/mealHistory",
]);

export function normalizeNotificationRoute(screen: unknown): string | null {
  if (typeof screen !== "string") return null;

  const trimmed = screen.trim();
  if (!trimmed) return null;

  const normalized = `/${trimmed.replace(/^\/+/, "")}`.replace(/\/+$/, "");
  return ALLOWED_NOTIFICATION_ROUTES.has(normalized) ? normalized : null;
}

/**
 * Notification Router Utility
 * 
 * This utility handles routing based on notification type and navigation data.
 * It's designed to be easily extensible for adding new notification types.
 */

export interface NotificationNavigationData {
  screen: string;
  params?: Record<string, any>;
}

export interface NotificationData {
  type?:
    | "video"
    | "post_like"
    | "session"
    | "support_message"
    | "comment"
    | "post_deleted"
    | "blog"
    | "podcast"
    | "trainer_chat"
    | "meal_reminder"
    | "session_feedback"
    | "snap_meal"
    | string;
  navigationData?: NotificationNavigationData;
  chatId?: string;
  trainerId?: string;
  trainerName?: string;
  [key: string]: any; // Allow other data fields
}

/**
 * Routes to the appropriate screen based on notification data
 * @param router - Expo Router instance
 * @param notificationData - Notification data object containing type and navigationData
 */
export function handleNotificationNavigation(
  router: NotificationRouter,
  notificationData: NotificationData | null | undefined
): void {
  // If no data provided, do nothing
  if (!notificationData) {
    return;
  }

  try {
    // Special handling for trainer_chat - check for chatId and trainerId even if navigationData exists
    if (notificationData.type === "trainer_chat") {
      if (notificationData.chatId && notificationData.trainerId) {
        router.push({
          pathname: "/dashboard/trainerchat" as any,
          params: {
            chatId: notificationData.chatId,
            trainerId: notificationData.trainerId,
            trainerName: notificationData.trainerName || "Trainer",
          },
        } as any);
        return;
      }
    }

    // If navigationData is provided, use it directly
    if (notificationData.navigationData) {
      const { screen, params } = notificationData.navigationData;
      
      // Meal reminder: snap photo of meal with AI
      if (notificationData.type === "meal_reminder" || notificationData.type === "snap_meal") {
        handleAppShortcut("log_meal");
        return;
      }

      // Session feedback notification: open feedback modal
      if (notificationData.type === "session_feedback") {
        router.push("/dashboard/tabs" as any);
        setTimeout(() => {
          try {
            eventBus.emit("open-session-feedback", {
              sessionId: notificationData.sessionId || params?.sessionId,
            });
          } catch (error) {
            console.error("Error emitting session feedback event:", error);
          }
        }, 1200);
        return;
      }

      // Special handling for session notifications - open calendar
      // Only treat as session if type is explicitly "session", not if screen includes "tabs"
      if (notificationData.type === "session") {
        // Navigate to dashboard first
        router.push("/dashboard/tabs" as any);
        // Emit event to open calendar after a delay to ensure dashboard is ready
        setTimeout(() => {
          try {
            eventBus.emit("open-session-calendar");
          } catch (error) {
            console.error("Error emitting calendar event:", error);
          }
        }, 1500);
        return;
      }

      const safeScreen = normalizeNotificationRoute(screen);
      if (!safeScreen) {
        router.push("/dashboard/tabs" as any);
        return;
      }

      // Navigate to the validated screen
      // Use push (not replace) to maintain navigation stack for back button
      if (params && Object.keys(params).length > 0) {
        router.push({
          pathname: safeScreen as any,
          params: params,
        } as any);
      } else {
        router.push(safeScreen as any);
      }
      return;
    }

    // Fallback: Route based on notification type if navigationData is not provided
    switch (notificationData.type) {
      case "post_like":
      case "comment":
      case "post_deleted":
      case "story_reply":
      case "story_reaction":
        // Use push to maintain navigation stack
        router.push("/dashboard/tabs/feed" as any);
        break;

      case "meal_reminder":
      case "snap_meal":
      case "meal":
        handleAppShortcut("log_meal");
        break;

      case "water_reminder":
      case "water":
        handleAppShortcut("log_water");
        break;

      case "steps_reminder":
      case "steps":
        handleAppShortcut("log_steps");
        break;

      case "workout_reminder":
      case "workout":
        router.push("/dashboard/activeManualPlan" as any);
        break;

      case "plan":
      case "plan_assign":
      case "plan_expire":
        router.push("/dashboard/activeManualPlan" as any);
        break;

      case "session_feedback":
        router.push("/dashboard/tabs" as any);
        setTimeout(() => {
          try {
            eventBus.emit("open-session-feedback", {
              sessionId: notificationData.sessionId,
            });
          } catch (error) {
            console.error("Error emitting session feedback event:", error);
          }
        }, 1200);
        break;

      case "session":
        router.push("/dashboard/tabs" as any);
        // Emit event to open calendar after a delay
        setTimeout(() => {
          try {
            eventBus.emit("open-session-calendar");
          } catch (error) {
            console.error("Error emitting calendar event:", error);
          }
        }, 1500);
        break;

      case "support_message":
        // Use push to maintain navigation stack for back button
        router.push("/dashboard/supportchat" as any);
        break;

      case "video":
        // Video calls navigate to notification screen
        router.push("/dashboard/notification" as any);
        break;

      case "blog":
        if (notificationData.blogId || notificationData.id) {
          router.push({
            pathname: "/dashboard/blogdetails" as any,
            params: { blogId: notificationData.blogId || notificationData.id },
          } as any);
        } else {
          router.push("/dashboard/tabs" as any);
        }
        break;

      case "podcast":
        // Podcast notifications navigate to media/podcast screen
        router.push("/dashboard/media" as any);
        break;

      case "trainer_chat":
        // Trainer chat notifications navigate to trainer chat screen
        if (notificationData.chatId && notificationData.trainerId) {
          router.push({
            pathname: "/dashboard/trainerchat" as any,
            params: {
              chatId: notificationData.chatId,
              trainerId: notificationData.trainerId,
              trainerName: notificationData.trainerName || "Trainer",
            },
          } as any);
        } else {
          // Fallback: navigate to trainers screen if chatId is missing
          router.push("/dashboard/trainers" as any);
        }
        break;

      default:
        // Default: navigate to dashboard
        router.push("/dashboard/tabs" as any);
        break;
    }
  } catch (error) {
    console.error("Error in handleNotificationNavigation:", error);
    // Fallback: just go to dashboard if navigation fails
    try {
      router.push("/dashboard/tabs" as any);
    } catch (fallbackError) {
      console.error("Error in fallback navigation:", fallbackError);
    }
  }
}

/**
 * Get the display icon and color based on notification type
 * @param notificationData - Notification data object
 * @returns Object with icon name and color
 */
export function getNotificationIcon(
  notificationData: NotificationData | null | undefined
): { icon: string; color: string; bgColor: string } {
  if (!notificationData) {
    return {
      icon: "notifications-outline",
      color: "#67C694",
      bgColor: "#E8F5E9",
    };
  }

  switch (notificationData.type) {
    case "post_like":
    case "comment":
      return {
        icon: "heart-outline",
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    case "session":
      return {
        icon: "calendar-outline",
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    case "support_message":
      return {
        icon: "chatbubble-ellipses-outline",
        color: "#67C694",
        bgColor: "#E8F5E9",
      };

    case "video":
      return {
        icon: "videocam-outline",
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    case "blog":
      return {
        icon: "document-text-outline",
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    case "podcast":
      return {
        icon: "podcast", // MaterialCommunityIcons icon name
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    case "trainer_chat":
      return {
        icon: "chatbubble-ellipses-outline",
        color: "#9747FF",
        bgColor: "#F3EDFF",
      };

    default:
      return {
        icon: "notifications-outline",
        color: "#67C694",
        bgColor: "#E8F5E9",
      };
  }
}
