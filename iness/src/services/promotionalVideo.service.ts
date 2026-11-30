import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchJsonWithTimeout } from "@/utils/fetchJsonWithTimeout";
import { apiCache, CacheTTL } from "@/utils/apiCache";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { userService } from "./user.service";

export interface PromotionalVideoItem {
  url: string;
  active: boolean;
  number?: number;
}

const STORAGE_KEY = "promotionalVideo";
const DISMISSED_STORAGE_KEY = "@iness_dismissed_promo_video_number";
const JSON_URL = "https://inessstorage.blob.core.windows.net/iness-public/promotionVideos.json";

export const DEFAULT_PROMOTIONAL_VIDEOS: PromotionalVideoItem[] = [
  {
    url: "https://inessstorage.blob.core.windows.net/manual/IMG_9178.MP4",
    active: false,
    number: 1,
  },
];

/**
 * Fetch promotional videos from the JSON file (with edge CDN caching)
 */
export async function fetchPromotionalVideos(): Promise<PromotionalVideoItem[]> {
  try {
    const data = await apiCache.get(
      "promotional-videos",
      () => fetchJsonWithTimeout<PromotionalVideoItem[]>(JSON_URL),
      { ttl: CacheTTL.THIRTY_MINUTES, staleWhileRevalidate: true, key: "promo" }
    );
    if (Array.isArray(data) && data.length > 0) {
      return data;
    }
    return DEFAULT_PROMOTIONAL_VIDEOS;
  } catch (error) {
    console.error("Error fetching promotional videos:", error);
    return DEFAULT_PROMOTIONAL_VIDEOS;
  }
}

/**
 * Get the stored promotional video from AsyncStorage (legacy compatibility)
 */
export async function getStoredPromotionalVideo(): Promise<PromotionalVideoItem | null> {
  try {
    const storedData = await AsyncStorage.getItem(STORAGE_KEY);
    if (storedData) {
      return JSON.parse(storedData);
    }
    return null;
  } catch (error) {
    console.error("Error getting stored promotional video:", error);
    return null;
  }
}

/**
 * Store promotional video object in AsyncStorage (legacy compatibility)
 */
export async function storePromotionalVideo(video: PromotionalVideoItem): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(video));
  } catch (error) {
    console.error("Error storing promotional video:", error);
  }
}

/**
 * Get the highest promotional video number that the user has explicitly dismissed/stopped.
 * Checks both local AsyncStorage and the user record from MongoDB.
 */
export async function getDismissedPromoVideoNumber(): Promise<number> {
  try {
    let userDismissed = 0;
    const userResponse = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage<any>("user");
    if (userResponse.exists && userResponse.data) {
      userDismissed =
        userResponse.data.dismissedPromoVideoNumber ??
        userResponse.data.userDetails?.dismissedPromoVideoNumber ??
        0;
    }

    let localDismissed = 0;
    const localVal = await AsyncStorage.getItem(DISMISSED_STORAGE_KEY);
    if (localVal) {
      localDismissed = parseInt(localVal, 10) || 0;
    }

    return Math.max(userDismissed, localDismissed);
  } catch (error) {
    console.error("Error getting dismissed promo video number:", error);
    return 0;
  }
}

/**
 * Dismiss a promotional video: persists to local storage AND User DB in MongoDB.
 * Once marked, this video (and any with a lower/equal number) will never play again.
 */
export async function dismissPromotionalVideo(videoNumber: number): Promise<void> {
  try {
    // 1. Immediately store in local AsyncStorage for instant response
    await AsyncStorage.setItem(DISMISSED_STORAGE_KEY, String(videoNumber));

    // 2. Persist to MongoDB UserDetails via userService.updateUser
    const response = await userService.updateUser({
      dismissedPromoVideoNumber: videoNumber,
    });

    if (response?.success && response.user) {
      await asyncStorageUtils.updateUserDataInAsyncStorage(response.user);
    }
  } catch (error) {
    console.error("Error dismissing promotional video:", error);
  }
}

/**
 * Check if the active promotional video should be shown on app open:
 * - Plays every time the app opens unless the user marked it to stop playing.
 * - If dismissed in User DB or local storage, returns null.
 * - If a newer promotional video with a higher number is published, it plays until dismissed.
 */
export async function checkForPromotionalVideo(): Promise<PromotionalVideoItem | null> {
  try {
    // Fetch videos from JSON file
    const videos = await fetchPromotionalVideos();

    // Get active videos only - inactive videos are completely ignored
    const activeVideos = videos.filter((video) => video.active === true);
    if (activeVideos.length === 0) {
      return null;
    }

    // Get the active video with the highest number (or first active video)
    const activeVideo = activeVideos.reduce((prev, current) => {
      const prevNumber = prev.number || 0;
      const currentNumber = current.number || 0;
      return currentNumber > prevNumber ? current : prev;
    });

    const activeVideoNumber = activeVideo.number || 1;

    // Check if user has explicitly dismissed this video
    const dismissedNumber = await getDismissedPromoVideoNumber();
    if (dismissedNumber >= activeVideoNumber) {
      // User has explicitly marked "don't show again" for this video number
      return null;
    }

    // Not dismissed -> show and play every time opening
    return activeVideo;
  } catch (error) {
    console.error("Error checking for promotional video:", error);
    return null;
  }
}

/**
 * Alias for backward compatibility
 */
export const checkForNewPromotionalVideo = checkForPromotionalVideo;

/**
 * Export service object
 */
export const promotionalVideoService = {
  fetchPromotionalVideos,
  getStoredPromotionalVideo,
  storePromotionalVideo,
  getDismissedPromoVideoNumber,
  dismissPromotionalVideo,
  checkForPromotionalVideo,
  checkForNewPromotionalVideo,
};
