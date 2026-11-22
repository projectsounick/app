import { ApiResponseInterface } from "../interfaces/otherInterfaces";
import { config } from "../shared/config";
import { fetchWrapper } from "../helpers/fetchWrapper";

const baseUrl = `${config.apiUrl}/api`;

export const sessionWorkoutService = {
  getSessionWorkoutProgress,
  updateWorkoutExerciseProgress,
  completeSessionWorkout,
};

async function getSessionWorkoutProgress(
  sessionId: string
): Promise<ApiResponseInterface> {
  try {
    const url = `${baseUrl}/session-workout-progress?sessionId=${encodeURIComponent(
      sessionId
    )}`;
    return await fetchWrapper.get(url);
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || "Failed to fetch workout progress",
      statusCode: 500,
      data: null,
    };
  }
}

async function updateWorkoutExerciseProgress(
  sessionId: string,
  workoutId: string,
  isCompleted: boolean
): Promise<ApiResponseInterface> {
  try {
    const url = `${baseUrl}/update-workout-exercise-progress`;
    return await fetchWrapper.post(url, {
      sessionId,
      workoutId,
      isCompleted,
    });
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || "Failed to update exercise progress",
      statusCode: 500,
      data: null,
    };
  }
}

async function completeSessionWorkout(
  sessionId: string,
  notes?: string
): Promise<ApiResponseInterface> {
  try {
    const url = `${baseUrl}/complete-session-workout`;
    return await fetchWrapper.post(url, {
      sessionId,
      notes,
    });
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || "Failed to complete workout",
      statusCode: 500,
      data: null,
    };
  }
}

