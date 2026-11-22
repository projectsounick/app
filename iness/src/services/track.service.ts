import { ApiResponseInterface } from "../interfaces/otherInterfaces";
import { config } from "../shared/config";
import { fetchWrapper } from "../helpers/fetchWrapper";
const baseUrl = `${config.apiUrl}/api`;
///// Exporting userservice functions --------------------------------------/
export const trackService = {
  getTrackingData,
  updateTrackingData,
  getCurrentDayTrackData,
  syncHealthData,
  getHealthSyncStatus,
  disableHealthSync,
  getHealthAiAnalysis,
  getHealthAiQuota,
  getHealthAiHistory,
  saveHealthAiAnalysis,
};

//// Funciton for updating the user in using backend then storing in AsyncStorage----/
async function getTrackingData(
  type: string,
  startDate: string,
  endDate: string
): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/get-tracking/${type}?startDate=${startDate}&endDate=${endDate}`;
  return await fetchWrapper.get(url);
}
async function getCurrentDayTrackData(): Promise<ApiResponseInterface> {
  const today = new Date();
  const currentDate = today.toLocaleDateString("en-CA");
  // e.g. "2025-08-27"

  const url = `${baseUrl}/get-currentday-tracking?day=${currentDate}`;
  return await fetchWrapper.get(url);
}

async function updateTrackingData(
  value: any,
  date: any,
  type: string
): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/create-tracking/${type}`;
  return await fetchWrapper.post(url, { value, date });
}

/**
 * Sync health data from device (iOS/Android)
 * @param data - Steps and/or sleep data to sync
 * @param platform - "ios" or "android"
 * @param timezoneOffset - User's timezone offset in minutes (e.g., -300 for EST, +330 for IST)
 */
async function syncHealthData(
  data: { steps?: Array<{ date: string; value: number }>; sleep?: Array<{ date: string; value: number }> },
  platform: "ios" | "android" = "ios",
  timezoneOffset?: number
): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/sync-health-data`;
  return await fetchWrapper.post(url, { action: "sync", data, platform, timezoneOffset });
}

/**
 * Get user's health sync status
 * @param platform - "ios" or "android" to get platform-specific sync status
 */
async function getHealthSyncStatus(platform: "ios" | "android" = "ios"): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/sync-health-data`;
  return await fetchWrapper.post(url, { action: "status", platform });
}

/**
 * Disable health sync for a specific type
 * @param type - "steps" or "sleep"
 * @param platform - "ios" or "android" to disable platform-specific sync
 */
async function disableHealthSync(type: "steps" | "sleep", platform: "ios" | "android" = "ios"): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/sync-health-data`;
  return await fetchWrapper.post(url, { action: "disable", type, platform });
}

/**
 * Generate AI Health Analysis for steps, sleep, or meals (Max 2 per day per user)
 */
async function getHealthAiAnalysis(params: {
  type: "steps" | "sleep" | "meal" | string;
  month?: string;
}): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/health-ai-analysis`;
  return await fetchWrapper.post(url, { action: "analyze", ...params });
}

/**
 * Get remaining daily AI Health Analysis quota for user
 */
async function getHealthAiQuota(): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/health-ai-analysis`;
  return await fetchWrapper.post(url, { action: "get_quota" });
}

/**
 * Get AI Health Analysis history (date-wise)
 */
async function getHealthAiHistory(type?: string): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/health-ai-analysis`;
  return await fetchWrapper.post(url, { action: "get_history", type });
}

/**
 * Save an AI Health Analysis into user's DB table
 */
async function saveHealthAiAnalysis(params: {
  type: string;
  analysis: any;
  date?: string;
}): Promise<ApiResponseInterface> {
  const url = `${baseUrl}/health-ai-analysis`;
  return await fetchWrapper.post(url, { action: "save_analysis", ...params });
}
