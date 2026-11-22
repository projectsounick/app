import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { safeRouter } from "@/src/utils/safeRouter";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { sessionWorkoutService } from "@/src/services/sessionWorkout.service";
import * as Haptics from "expo-haptics";
import { useDispatch } from "react-redux";
import { createStreak } from "@/src/services/streaks.service";
import { setStreakData } from "@/Slices/streakSlice";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";

interface ExerciseItem {
  _id: string;
  exercise: string;
  sets?: number;
  reps?: number;
  timer?: string;
}

interface ProgressRecord {
  _id: string;
  completionPercentage: number;
  completedCount: number;
  totalExercises: number;
  isFullyCompleted: boolean;
  fullyCompletedAt?: string;
  exerciseProgress: Array<{
    workoutId: string;
    exercise: string;
    isCompleted: boolean;
    completedAt?: string;
  }>;
}

export default function SessionWorkoutTrackingScreen() {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const dispatch = useDispatch();
  const params = useLocalSearchParams<{
    sessionId?: string;
    sessionDate?: string;
    trainerName?: string;
    trainerId?: string;
  }>();

  const sessionId = params.sessionId as string;
  const sessionDate = params.sessionDate as string;
  const initialTrainerName = params.trainerName as string;
  const initialTrainerId = params.trainerId as string;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [workoutItems, setWorkoutItems] = useState<ExerciseItem[]>([]);
  const [progress, setProgress] = useState<ProgressRecord | null>(null);
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [trainerIdState, setTrainerIdState] = useState<string>(initialTrainerId || "");
  const [trainerNameState, setTrainerNameState] = useState<string>(initialTrainerName || "");

  // Award daily streak for workout completion if not already awarded today
  const awardWorkoutStreak = useCallback(async () => {
    try {
      const streakResp = await createStreak();
      if (streakResp?.success && streakResp.data) {
        dispatch(setStreakData(streakResp.data));
      }
    } catch (e) {
      console.error("Failed to update streak after workout:", e);
    }
  }, [dispatch]);

  // Fetch session workout and user progress
  const fetchProgress = useCallback(async () => {
    if (!sessionId) {
      setError("No session specified");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await sessionWorkoutService.getSessionWorkoutProgress(sessionId);
      if (res?.success && res.data) {
        const items = res.data.workoutItems || [];
        const prog = res.data.progress;

        if (res.data.session?.trainerId) {
          setTrainerIdState(res.data.session.trainerId);
        } else if (res.data.session?.trainer?._id) {
          setTrainerIdState(res.data.session.trainer._id);
        }
        if (res.data.session?.trainer?.name) {
          setTrainerNameState(res.data.session.trainer.name);
        }

        setWorkoutItems(items);
        setProgress(prog);

        const initialMap: Record<string, boolean> = {};
        if (prog?.exerciseProgress && Array.isArray(prog.exerciseProgress)) {
          prog.exerciseProgress.forEach((p: any) => {
            initialMap[p.workoutId] = Boolean(p.isCompleted);
          });
        }
        setCompletedMap(initialMap);
      } else {
        setError(res?.message || "Failed to load workout details");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load workout details");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  // Toggle single exercise
  const handleToggleExercise = async (workoutId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const currentVal = Boolean(completedMap[workoutId]);
    const newVal = !currentVal;

    // Optimistic UI update
    const updatedMap = { ...completedMap, [workoutId]: newVal };
    setCompletedMap(updatedMap);

    const total = workoutItems.length;
    const completedCount = Object.values(updatedMap).filter(Boolean).length;
    const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
    const isNowAllDone = total > 0 && completedCount === total;

    setProgress((prev) =>
      prev
        ? {
            ...prev,
            completedCount,
            completionPercentage: pct,
            isFullyCompleted: isNowAllDone,
          }
        : null
    );

    // If all exercises are now completed, award daily streak
    if (isNowAllDone) {
      awardWorkoutStreak();
    }

    try {
      const res = await sessionWorkoutService.updateWorkoutExerciseProgress(
        sessionId,
        workoutId,
        newVal
      );
      if (res?.success && res.data) {
        setProgress(res.data);
      }
    } catch (err) {
      console.error("Failed to persist exercise completion:", err);
    }
  };

  // Mark all as completed
  const handleCompleteAll = async () => {
    if (submitting) return;

    try {
      setSubmitting(true);
      const res = await sessionWorkoutService.completeSessionWorkout(sessionId);
      if (res?.success && res.data) {
        setProgress(res.data);
        const allCompletedMap: Record<string, boolean> = {};
        workoutItems.forEach((w) => {
          allCompletedMap[w._id] = true;
        });
        setCompletedMap(allCompletedMap);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

        // Award streak for completing workout
        awardWorkoutStreak();

        Alert.alert(
          "Workout Completed! 🎉",
          "Awesome work! Your workout has been saved as 100% completed."
        );
      } else {
        Alert.alert("Error", res?.message || "Failed to complete workout");
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to complete workout");
    } finally {
      setSubmitting(false);
    }
  };

  // Inform Trainer via Trainer Chat with pre-defined message
  const handleInformTrainer = async () => {
    try {
      const loggedUser = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage("user");
      const userId = loggedUser.exists && loggedUser.data?._id ? loggedUser.data._id : "";
      const effectiveTrainerId = trainerIdState || initialTrainerId || "";
      const effectiveTrainerName = trainerNameState || initialTrainerName || "Coach";
      const chatId = userId && effectiveTrainerId ? `${userId}-${effectiveTrainerId}` : "";
      const preDefinedMessage = `Hi ${effectiveTrainerName}! I've completed today's session workout (${workoutItems.length} exercises). 💪`;

      safeRouter.navigate({
        pathname: "/(tabs)/dashboard/trainerchat" as any,
        params: {
          chatId,
          trainerId: effectiveTrainerId,
          trainerName: effectiveTrainerName,
          initialMessage: preDefinedMessage,
        },
      });
    } catch (err) {
      console.error("Error navigating to trainer chat:", err);
      Alert.alert("Error", "Could not open trainer chat");
    }
  };

  const totalExercises = workoutItems.length;
  const completedCount = Object.values(completedMap).filter(Boolean).length;
  const completionPercentage =
    totalExercises > 0
      ? Math.round((completedCount / totalExercises) * 100)
      : progress?.completionPercentage || 0;

  const isAllDone = totalExercises > 0 && completedCount === totalExercises;
  const isFullyCompleted = Boolean(progress?.isFullyCompleted || isAllDone);

  const formattedDate = useMemo(() => {
    if (!sessionDate) return null;
    try {
      return new Date(sessionDate).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    } catch {
      return null;
    }
  }, [sessionDate]);

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[
        styles.safeArea,
        {
          backgroundColor: isDark
            ? theme.colors.backgroundSecondary
            : theme.colors.background,
        },
      ]}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: theme.colors.border,
            backgroundColor: isDark
              ? theme.colors.backgroundSecondary
              : theme.colors.background,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => safeRouter.back()}
          style={[
            styles.backButton,
            {
              backgroundColor: isDark
                ? theme.colors.backgroundCard
                : theme.colors.backgroundCardLight,
            },
          ]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.text, fontFamily: theme.fonts.bold },
            ]}
          >
            Session Workout
          </Text>
          <Text
            style={[
              styles.headerSubtitle,
              { color: theme.colors.textSecondary },
            ]}
          >
            {formattedDate ? `${formattedDate} • ` : ""}
            {trainerNameState || initialTrainerName
              ? `Coach ${trainerNameState || initialTrainerName}`
              : "Personal Workout"}
          </Text>
        </View>

        <View
          style={[
            styles.workoutIconBadge,
            { backgroundColor: theme.colors.secondPrimary },
          ]}
        >
          <MaterialCommunityIcons name="dumbbell" size={20} color="#FFFFFF" />
        </View>
      </View>

      {/* Main Content */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.colors.secondPrimary} />
          <Text
            style={[styles.loadingText, { color: theme.colors.textSecondary }]}
          >
            Loading exercises...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={48}
            color={theme.colors.error}
          />
          <Text
            style={[
              styles.errorText,
              { color: theme.colors.text, marginTop: 12 },
            ]}
          >
            {error}
          </Text>
          <TouchableOpacity
            onPress={fetchProgress}
            style={[
              styles.retryButton,
              { backgroundColor: theme.colors.secondPrimary },
            ]}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : workoutItems.length === 0 ? (
        <View style={styles.centerContainer}>
          <MaterialCommunityIcons
            name="dumbbell"
            size={56}
            color={theme.colors.textMuted}
          />
          <Text
            style={[
              styles.emptyTitle,
              { color: theme.colors.text, fontFamily: theme.fonts.bold },
            ]}
          >
            No Exercises Assigned
          </Text>
          <Text
            style={[
              styles.emptySubtitle,
              { color: theme.colors.textSecondary },
            ]}
          >
            Your trainer has not added workout routines for this session yet.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Progress Card */}
          <View
            style={[
              styles.progressCard,
              {
                backgroundColor: isDark
                  ? theme.colors.backgroundCard
                  : "#FFFFFF",
                borderColor: isFullyCompleted
                  ? theme.colors.success
                  : theme.colors.border,
                shadowColor: isFullyCompleted
                  ? theme.colors.success
                  : theme.colors.black,
              },
            ]}
          >
            <View style={styles.progressTopRow}>
              <View>
                <Text
                  style={[
                    styles.progressLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Workout Progress
                </Text>
                <Text
                  style={[
                    styles.progressPercentage,
                    {
                      color: isFullyCompleted
                        ? theme.colors.success
                        : theme.colors.secondPrimary,
                      fontFamily: theme.fonts.bold,
                    },
                  ]}
                >
                  {completionPercentage}%
                </Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: isFullyCompleted
                      ? "#E8F5E9"
                      : completionPercentage > 0
                      ? "#FFF3E0"
                      : isDark
                      ? theme.colors.backgroundSecondary
                      : "#EDE7F6",
                  },
                ]}
              >
                <Ionicons
                  name={
                    isFullyCompleted
                      ? "checkmark-circle"
                      : completionPercentage > 0
                      ? "time"
                      : "ellipse-outline"
                  }
                  size={15}
                  color={
                    isFullyCompleted
                      ? "#2E7D32"
                      : completionPercentage > 0
                      ? "#E65100"
                      : theme.colors.secondPrimary
                  }
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.statusBadgeText,
                    {
                      color: isFullyCompleted
                        ? "#2E7D32"
                        : completionPercentage > 0
                        ? "#E65100"
                        : theme.colors.secondPrimary,
                    },
                  ]}
                >
                  {isFullyCompleted
                    ? "Completed"
                    : completionPercentage > 0
                    ? "In Progress"
                    : "Not Started"}
                </Text>
              </View>
            </View>

            {/* Progress Bar */}
            <View
              style={[
                styles.progressBarTrack,
                {
                  backgroundColor: isDark
                    ? theme.colors.backgroundSecondary
                    : "#EDE7F6",
                },
              ]}
            >
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(Math.max(completionPercentage, 0), 100)}%`,
                    backgroundColor: isFullyCompleted
                      ? theme.colors.success
                      : theme.colors.secondPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.progressBottomRow}>
              <Text
                style={[
                  styles.progressCounter,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {completedCount} of {totalExercises} exercises completed
              </Text>
              {isFullyCompleted && (
                <Text
                  style={[
                    styles.completedBadge,
                    { color: theme.colors.success },
                  ]}
                >
                  All Finished! 🏆
                </Text>
              )}
            </View>
          </View>

          {/* Section Heading */}
          <View style={styles.sectionHeadingRow}>
            <Text
              style={[
                styles.sectionHeading,
                { color: theme.colors.text, fontFamily: theme.fonts.bold },
              ]}
            >
              Exercise Checklist
            </Text>
            <Text
              style={[
                styles.sectionSubheading,
                { color: theme.colors.textSecondary },
              ]}
            >
              Tap checkbox to mark done
            </Text>
          </View>

          {/* Exercises List */}
          {workoutItems.map((item, index) => {
            const isItemCompleted = Boolean(completedMap[item._id]);

            return (
              <TouchableOpacity
                key={item._id}
                activeOpacity={0.85}
                onPress={() => handleToggleExercise(item._id)}
                style={[
                  styles.exerciseCard,
                  {
                    backgroundColor: isItemCompleted
                      ? isDark
                        ? "rgba(46, 125, 50, 0.15)"
                        : "#F1F8E9"
                      : isDark
                      ? theme.colors.backgroundCard
                      : "#FFFFFF",
                    borderColor: isItemCompleted
                      ? "#A5D6A7"
                      : isDark
                      ? theme.colors.border
                      : "#EDE7F6",
                  },
                ]}
              >
                {/* Checkbox */}
                <TouchableOpacity
                  onPress={() => handleToggleExercise(item._id)}
                  style={[
                    styles.checkbox,
                    {
                      borderColor: isItemCompleted
                        ? theme.colors.success
                        : theme.colors.textMuted,
                      backgroundColor: isItemCompleted
                        ? theme.colors.success
                        : "transparent",
                    },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isItemCompleted }}
                >
                  {isItemCompleted && (
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  )}
                </TouchableOpacity>

                {/* Details */}
                <View style={styles.exerciseInfo}>
                  <View style={styles.exerciseTitleRow}>
                    <Text
                      style={[
                        styles.exerciseIndex,
                        { color: theme.colors.secondPrimary },
                      ]}
                    >
                      #{index + 1}
                    </Text>
                    <Text
                      style={[
                        styles.exerciseName,
                        {
                          color: isItemCompleted
                            ? theme.colors.textSecondary
                            : theme.colors.text,
                          textDecorationLine: isItemCompleted
                            ? "line-through"
                            : "none",
                          fontFamily: theme.fonts.bold,
                        },
                      ]}
                    >
                      {item.exercise}
                    </Text>
                  </View>

                  {/* Chips: Sets, Reps, Timer */}
                  <View style={styles.chipsContainer}>
                    {item.sets !== undefined && item.sets !== null ? (
                      <View
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isDark
                              ? theme.colors.backgroundSecondary
                              : "#F3EDFF",
                          },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="repeat"
                          size={13}
                          color={theme.colors.secondPrimary}
                          style={{ marginRight: 4 }}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            { color: theme.colors.secondPrimary },
                          ]}
                        >
                          {item.sets} Sets
                        </Text>
                      </View>
                    ) : null}

                    {item.reps !== undefined && item.reps !== null ? (
                      <View
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isDark
                              ? theme.colors.backgroundSecondary
                              : "#E8F5E9",
                          },
                        ]}
                      >
                        <Ionicons
                          name="barbell-outline"
                          size={13}
                          color="#2E7D32"
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[styles.chipText, { color: "#2E7D32" }]}>
                          {item.reps} Reps
                        </Text>
                      </View>
                    ) : null}

                    {item.timer ? (
                      <View
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isDark
                              ? theme.colors.backgroundSecondary
                              : "#FFF3E0",
                          },
                        ]}
                      >
                        <Ionicons
                          name="time-outline"
                          size={13}
                          color="#E65100"
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[styles.chipText, { color: "#E65100" }]}>
                          {item.timer}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Status indicator on right */}
                {isItemCompleted && (
                  <View style={styles.doneCheckIcon}>
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={theme.colors.success}
                    />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Bottom Completion Action Bar */}
      {workoutItems.length > 0 && !loading && (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: isDark
                ? theme.colors.backgroundSecondary
                : theme.colors.background,
              borderTopColor: theme.colors.border,
            },
          ]}
        >
          <TouchableOpacity
            onPress={handleCompleteAll}
            disabled={submitting || isFullyCompleted}
            activeOpacity={0.85}
            style={[
              styles.completeButton,
              {
                backgroundColor: isFullyCompleted
                  ? theme.colors.success
                  : isAllDone
                  ? theme.colors.secondPrimary
                  : isDark
                  ? theme.colors.backgroundCard
                  : "#EDE7F6",
                opacity: submitting ? 0.6 : 1,
              },
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name={
                    isFullyCompleted
                      ? "checkmark-done-circle"
                      : "trophy-outline"
                  }
                  size={20}
                  color={
                    isFullyCompleted || isAllDone
                      ? "#FFFFFF"
                      : theme.colors.secondPrimary
                  }
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.completeButtonText,
                    {
                      color:
                        isFullyCompleted || isAllDone
                          ? "#FFFFFF"
                          : theme.colors.secondPrimary,
                      fontFamily: theme.fonts.bold,
                    },
                  ]}
                >
                  {isFullyCompleted
                    ? "Workout Completed 🏆"
                    : isAllDone
                    ? "Mark Workout Fully Completed!"
                    : `Mark All as Completed (${completedCount}/${totalExercises})`}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* Inform Trainer button below workout completed */}
          {isFullyCompleted && (
            <TouchableOpacity
              onPress={handleInformTrainer}
              activeOpacity={0.85}
              style={[
                styles.informTrainerButton,
                {
                  backgroundColor: theme.colors.secondPrimary,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Inform Trainer"
            >
              <Ionicons
                name="chatbubble-ellipses"
                size={18}
                color="#FFFFFF"
                style={{ marginRight: 8 }}
              />
              <Text
                style={[
                  styles.informTrainerButtonText,
                  {
                    color: "#FFFFFF",
                    fontFamily: theme.fonts.bold,
                  },
                ]}
              >
                Inform Trainer 💬
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  workoutIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  errorText: {
    fontSize: 15,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  progressCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  progressTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: "500",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  progressPercentage: {
    fontSize: 32,
    fontWeight: "800",
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  progressBarTrack: {
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    marginVertical: 12,
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 5,
  },
  progressBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressCounter: {
    fontSize: 12,
    fontWeight: "500",
  },
  completedBadge: {
    fontSize: 12,
    fontWeight: "700",
  },
  sectionHeadingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "700",
  },
  sectionSubheading: {
    fontSize: 12,
  },
  exerciseCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  exerciseIndex: {
    fontSize: 12,
    fontWeight: "700",
    marginRight: 6,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  chipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  doneCheckIcon: {
    marginLeft: 8,
  },
  bottomBar: {
    padding: 16,
    borderTopWidth: 1,
  },
  completeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
  },
  completeButtonText: {
    fontSize: 15,
    fontWeight: "700",
  },
  informTrainerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    marginTop: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  informTrainerButtonText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
