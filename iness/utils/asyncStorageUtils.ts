import { AsyncStorageCheckResult } from "@/src/interfaces/otherInterfaces";
import { UserData } from "@/src/interfaces/UserInterface";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Isolated backup keys for auth tokens — never wiped by profile updates
const BACKUP_ACCESS_TOKEN_KEY = "@iness_access_token";
const BACKUP_REFRESH_TOKEN_KEY = "@iness_refresh_token";

/// Exporting the Utility functions for AsyncStorage --------------------------------------/
export const asyncStorageUtils = {
  storeUserInAsyncStorage,
  checkIfKeyExistsInAsyncStorage,
  storeScreenName,
  updateUserDataInAsyncStorage,
  updateUserAccessToken,
  storeDataInAsyncStorage,
  removeKeyFromAsyncStorage,
  hasAuthenticatedUserSession,
};

async function storeUserInAsyncStorage(userData: any) {
  try {
    const jsonValue = JSON.stringify(userData);
    await AsyncStorage.setItem("user", jsonValue);
    // Mirror auth tokens to isolated backup keys
    const token = userData?.jwtToken || userData?.accessToken;
    if (token) {
      AsyncStorage.setItem(BACKUP_ACCESS_TOKEN_KEY, token).catch(() => {});
    }
    if (userData?.refreshToken) {
      AsyncStorage.setItem(BACKUP_REFRESH_TOKEN_KEY, userData.refreshToken).catch(() => {});
    }
  } catch {
    console.error("Failed to save user data to AsyncStorage");
  }
}
//// Store data in async storage ------------------------------------------/
async function storeDataInAsyncStorage(data: any, key: string) {
  try {
    const jsonValue = JSON.stringify(data);
    await AsyncStorage.setItem(key, jsonValue);
  } catch {
    console.error("Failed to save data to AsyncStorage");
  }
}

async function removeKeyFromAsyncStorage(key: string) {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    console.error("Failed to remove data from AsyncStorage");
  }
}
async function updateUserAccessToken(
  newAccessToken: string,
  refreshToken?: string,
  refreshTokenExpiresAt?: string
) {
  try {
    const storedUser = await AsyncStorage.getItem("user");
    if (!storedUser) return;

    const userObj = JSON.parse(storedUser);

    // Update the token in the user object
    userObj.jwtToken = newAccessToken;
    userObj.accessToken = newAccessToken;
    if (refreshToken) {
      userObj.refreshToken = refreshToken;
    }
    if (refreshTokenExpiresAt) {
      userObj.refreshTokenExpiresAt = refreshTokenExpiresAt;
    }

    // Save the updated object back to AsyncStorage
    await AsyncStorage.setItem("user", JSON.stringify(userObj));

    // Also mirror tokens to isolated backup keys so profile updates can never wipe them
    AsyncStorage.setItem(BACKUP_ACCESS_TOKEN_KEY, newAccessToken).catch(() => {});
    if (refreshToken) {
      AsyncStorage.setItem(BACKUP_REFRESH_TOKEN_KEY, refreshToken).catch(() => {});
    }
  } catch {
    console.error("Failed to update access token");
  }
}
/// Function to check if a key exists in AsyncStorage and return its value
async function checkIfKeyExistsInAsyncStorage<T = any>(
  key: string
): Promise<AsyncStorageCheckResult<T>> {
  try {
    const jsonValue = await AsyncStorage.getItem(key);
    if (jsonValue !== null) {
      const parsed: T = JSON.parse(jsonValue);
      return { data: parsed, exists: true };
    } else {
      return { data: null, exists: false };
    }
  } catch {
    console.error("Failed to read data from AsyncStorage");
    return { data: null, exists: false };
  }
}

async function hasAuthenticatedUserSession(): Promise<boolean> {
  try {
    const userResponse =
      await checkIfKeyExistsInAsyncStorage<Record<string, any>>("user");

    if (userResponse.exists && userResponse.data) {
      const token =
        userResponse.data.jwtToken || userResponse.data.accessToken;
      if (token) return true;
    }

    // Fallback: check isolated backup token key before declaring session dead.
    // This prevents accidental logouts caused by profile update race conditions
    // that temporarily wipe jwtToken from the main "user" JSON object.
    const backupToken = await AsyncStorage.getItem(BACKUP_ACCESS_TOKEN_KEY);
    if (backupToken) {
      // Auto-heal the user object so subsequent reads don't hit this path again
      if (userResponse.exists && userResponse.data) {
        userResponse.data.jwtToken = backupToken;
        userResponse.data.accessToken = backupToken;
        // Also restore backup refresh token if available
        const backupRefresh = await AsyncStorage.getItem(BACKUP_REFRESH_TOKEN_KEY);
        if (backupRefresh) {
          userResponse.data.refreshToken = backupRefresh;
        }
        await AsyncStorage.setItem("user", JSON.stringify(userResponse.data));
      }
      return true;
    }

    return false;
  } catch {
    console.error("Failed to check authenticated session");
    return false;
  }
}

/// Function to store screen name in AsyncStorage
async function storeScreenName(
  screenName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await AsyncStorage.setItem("screenName", JSON.stringify(screenName));
    return { success: true };
  } catch (error: any) {
    console.error("Error storing screen name:", error);
    return {
      success: false,
      error: error.message || "Unknown error occurred",
    };
  }
}

/// Function to update user data in AsyncStorage
/// IMPORTANT: This function is called by profile edits, dark mode, promo video dismiss etc.
/// It must NEVER wipe auth tokens (jwtToken, accessToken, refreshToken) even if the
/// backend response (which only contains profile fields) does not include them.
async function updateUserDataInAsyncStorage(updates: Partial<UserData>) {
  try {
    const existing = await AsyncStorage.getItem("user");
    const user: any = existing ? JSON.parse(existing) : {};
    
    // Preserve the original _id from stored user data
    // Backend might return userDetails._id which should not overwrite user._id
    // userDetails has userId field that references user._id, not its own _id
    const originalUserId = user._id;

    // Preserve auth tokens — backend profile responses never include these,
    // so a naive merge would erase them, causing an instant forced logout.
    const preservedJwt = user.jwtToken || user.accessToken;
    const preservedRefresh = user.refreshToken;
    const preservedRefreshExpiry = user.refreshTokenExpiresAt;
    
    // Merge updates with existing user data
    const updated = { ...user, ...updates };
    
    // Always preserve the original user._id unless it's explicitly being updated
    // This prevents userDetails._id (if present in backend response) from overwriting user._id
    // For theme changes and other updates, we should never change the _id
    if (originalUserId) {
      updated._id = originalUserId;
    }

    // Restore auth tokens if the update payload didn't explicitly include them
    if (preservedJwt && !updated.jwtToken) {
      updated.jwtToken = preservedJwt;
      updated.accessToken = preservedJwt;
    }
    if (preservedRefresh && !updated.refreshToken) {
      updated.refreshToken = preservedRefresh;
    }
    if (preservedRefreshExpiry && !updated.refreshTokenExpiresAt) {
      updated.refreshTokenExpiresAt = preservedRefreshExpiry;
    }

    await AsyncStorage.setItem("user", JSON.stringify(updated));
  } catch (error) {
    throw new Error("some error has occurred , try again later");
  }
}
