import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Calendar, DateData } from "react-native-calendars";
import {
  AntDesign,
  Entypo,
  FontAwesome5,
  MaterialIcons,
  Ionicons,
  MaterialCommunityIcons,
} from "@expo/vector-icons";
import { safeRouter } from "@/src/utils/safeRouter";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { Session } from "@/src/interfaces/sessionInterface";

const { height } = Dimensions.get("window");

export interface SessionCalendarContentProps {
  /** Session list from API (active only is filtered inside) */
  sessionData: any[] | null | undefined;
  loading: boolean;
  loadingMore?: boolean;
  error?: string | null;
  /** When set, open directly to this day's sessions (YYYY-MM-DD) */
  initialDate: string | null;
  /** Currently visible calendar month (YYYY-MM-DD) */
  visibleMonth?: string;
  onMonthChange?: (date: DateData) => void;
  onClose: () => void;
  onRetry?: () => void;
  setCurrentSession: (session: Session | null) => void;
  setShowFeedbackModal: (value: boolean) => void;
}

/**
 * Modular session calendar content: calendar grid + session list for selected day.
 * Use inside a bottom sheet or modal. When initialDate is set, shows that day's sessions immediately.
 */
function SessionCalendarContent({
  sessionData,
  loading,
  loadingMore = false,
  error,
  initialDate,
  visibleMonth,
  onMonthChange,
  onClose,
  onRetry,
  setCurrentSession,
  setShowFeedbackModal,
}: SessionCalendarContentProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Open directly to initial day when provided (e.g. from session card "View")
  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  const sessions = Array.isArray(sessionData)
    ? sessionData.filter(
        (session): session is Record<string, any> =>
          session !== null && typeof session === "object"
      )
    : [];

  const activeSessions = sessions.filter(
    (s: any) =>
      s.isActive && s.sessionStatus?.toLowerCase?.()?.trim() !== "cancelled"
  );

  const markedDates: Record<string, any> = {};
  activeSessions.forEach((s: any) => {
    const dateString = new Date(s.sessionDate).toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });
    const hasWorkout = Array.isArray(s.workouts) && s.workouts.length > 0;
    markedDates[dateString] = {
      customStyles: {
        container: { backgroundColor: s.color || "#9747FF", borderRadius: 8 },
        text: { color: "#fff", fontWeight: "600" },
      },
      hasWorkout: markedDates[dateString]?.hasWorkout || hasWorkout,
      workoutCount: (markedDates[dateString]?.workoutCount || 0) + (hasWorkout ? s.workouts.length : 0),
    };
  });

  const onDayPress = (day: DateData) => {
    setSelectedDate(day.dateString);
  };

  const selectedSessions = activeSessions.filter((s: any) => {
    const sessionDate = new Date(s.sessionDate).toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });
    return sessionDate === selectedDate;
  });

  const renderSessionCard = (session: any) => {
    const planTitle =
      session?.activeServiceDetails?.service?.title ||
      session?.activePlanDetails?.plan?.title;

    return (
      <View key={session._id} style={styles.card}>
        {planTitle && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: isDark
                  ? theme.colors.backgroundCard
                  : theme.colors.backgroundCardLight,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 12,
              }}
            >
              <Ionicons
                name="calendar"
                size={18}
                color={theme.colors.secondPrimary}
              />
            </View>
            <Text style={styles.planTitle}>{planTitle}</Text>
          </View>
        )}

        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: session.color || "#9747FF",
                marginRight: 10,
              }}
            />
            <Text style={styles.sessionType}>
              {session.sessionType?.toUpperCase?.() ?? "SESSION"} Session
            </Text>
          </View>
          <View
            style={{
              backgroundColor: session.color
                ? `${session.color}20`
                : isDark
                  ? theme.colors.backgroundCard
                  : theme.colors.backgroundCardLight,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 12,
            }}
          >
            <Text
              style={[
                styles.sessionStatus,
                {
                  color: session.color || theme.colors.secondPrimary,
                },
              ]}
            >
              {session.sessionStatus}
            </Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: isDark
                ? theme.colors.backgroundCard
                : theme.colors.backgroundCardLight,
              alignItems: "center",
              justifyContent: "center",
              marginRight: 10,
            }}
          >
            <MaterialIcons
              name="date-range"
              size={16}
              color={theme.colors.secondPrimary}
            />
          </View>
          <Text style={styles.infoText}>
            {new Date(session.sessionDate).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: "#F3EDFF",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 10,
            }}
          >
            <Entypo name="clock" size={16} color={theme.colors.secondPrimary} />
          </View>
          <Text style={styles.infoText}>
            {session.sessionTime} ({session.sessionDuration})
          </Text>
        </View>

        {session.sessionAddress && (
          <View style={styles.infoRow}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: "#F3EDFF",
                alignItems: "center",
                justifyContent: "center",
                marginRight: 10,
              }}
            >
              <FontAwesome5
                name="map-marker-alt"
                size={14}
                color={theme.colors.secondPrimary}
              />
            </View>
            <Text style={styles.infoText}>{session.sessionAddress}</Text>
          </View>
        )}

        {session.trainer && (
          <View style={styles.trainerRow}>
            {session.trainer.profilePic ? (
              <Image
                source={{ uri: session.trainer.profilePic }}
                style={styles.trainerImage}
              />
            ) : (
              <View
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 25,
                  backgroundColor: isDark
                    ? theme.colors.backgroundCard
                    : theme.colors.backgroundCardLight,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 12,
                }}
              >
                <Ionicons
                  name="person"
                  size={24}
                  color={theme.colors.secondPrimary}
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.trainerName}>{session.trainer.name}</Text>
              <Text style={styles.trainerEmail}>{session.trainer.email}</Text>
            </View>
          </View>
        )}

        {/* Workout Assigned Section */}
        {Array.isArray(session.workouts) && session.workouts.length > 0 && (() => {
          const workoutCount = session.workouts.length;
          const completedExercisesInWorkouts = session.workouts.filter((w: any) => Boolean(w.isComplete)).length;
          const isAllWorkoutsMarked = workoutCount > 0 && completedExercisesInWorkouts === workoutCount;

          const progressRecord = session.workoutProgress;
          const progressPercent = typeof progressRecord?.completionPercentage === "number"
            ? progressRecord.completionPercentage
            : (workoutCount > 0 ? Math.round((completedExercisesInWorkouts / workoutCount) * 100) : 0);

          const isWorkoutCompleted = Boolean(
            progressRecord?.isFullyCompleted ||
            progressPercent === 100 ||
            isAllWorkoutsMarked ||
            session.sessionStatus === "completed"
          );

          const isWorkoutPartial = !isWorkoutCompleted && (
            (progressRecord?.completionPercentage && progressRecord.completionPercentage > 0) ||
            completedExercisesInWorkouts > 0
          );

          return (
            <View
              style={{
                backgroundColor: isDark
                  ? theme.colors.backgroundCard
                  : "#F8F5FF",
                borderRadius: 14,
                padding: 12,
                marginBottom: 12,
                borderWidth: 1,
                borderColor: isDark ? theme.colors.border : "#EAE0FF",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: theme.colors.secondPrimary,
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 8,
                    }}
                  >
                    <MaterialCommunityIcons
                      name="dumbbell"
                      size={16}
                      color="#FFFFFF"
                    />
                  </View>
                  <Text
                    style={{
                      fontSize: theme.fontSizes.regularSmall,
                      fontWeight: "700",
                      color: theme.colors.text,
                      fontFamily: theme.fonts.bold,
                      flex: 1,
                    }}
                    numberOfLines={1}
                  >
                    Assigned Workout ({workoutCount} exercises)
                  </Text>
                </View>

                {isWorkoutCompleted ? (
                  <View
                    style={{
                      backgroundColor: "#E8F5E9",
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 10,
                    }}
                  >
                    <Text
                      style={{
                        color: "#2E7D32",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      ✓ Completed
                    </Text>
                  </View>
                ) : isWorkoutPartial ? (
                  <View
                    style={{
                      backgroundColor: "#FFF3E0",
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 10,
                    }}
                  >
                    <Text
                      style={{
                        color: "#E65100",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      {progressPercent}% Done
                    </Text>
                  </View>
                ) : (
                  <View
                    style={{
                      backgroundColor: "#EDE7F6",
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 10,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.secondPrimary,
                        fontSize: 11,
                        fontWeight: "600",
                      }}
                    >
                      Pending
                    </Text>
                  </View>
                )}
              </View>

              {isWorkoutCompleted ? (
                <TouchableOpacity
                  onPress={() => {
                    onClose();
                    const rawTId = (session as any).trainerId?._id || session.trainerId || (session as any).trainer?._id || "";
                    const safeTId = typeof rawTId === "object" ? String((rawTId as any)._id || rawTId) : String(rawTId);
                    safeRouter.navigate({
                      pathname: "/dashboard/sessionWorkoutTracking" as any,
                      params: {
                        sessionId: session._id,
                        sessionDate: session.sessionDate,
                        trainerName: session.trainer?.name || "",
                        trainerId: safeTId,
                      },
                    });
                  }}
                  activeOpacity={0.85}
                  style={{
                    backgroundColor: isDark ? "rgba(46, 125, 50, 0.2)" : "#E8F5E9",
                    borderColor: isDark ? "#2E7D32" : "#A5D6A7",
                    borderWidth: 1.5,
                    borderRadius: 12,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    marginTop: 6,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Workout Completed banner"
                >
                  <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "#2E7D32",
                        alignItems: "center",
                        justifyContent: "center",
                        marginRight: 10,
                      }}
                    >
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: isDark ? "#81C784" : "#1B5E20",
                          fontSize: theme.fontSizes.regularSmall,
                          fontFamily: theme.fonts.bold,
                          fontWeight: "700",
                        }}
                      >
                        Workout Completed 🎉
                      </Text>
                      <Text
                        style={{
                          color: isDark ? theme.colors.textSecondary : "#2E7D32",
                          fontSize: 11,
                          fontFamily: theme.fonts.regular,
                          marginTop: 1,
                        }}
                      >
                        {session.workoutProgress?.totalExercises || workoutCount} exercises finished • Tap to review
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={isDark ? "#81C784" : "#2E7D32"}
                  />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    onClose();
                    const rawTId = (session as any).trainerId?._id || session.trainerId || (session as any).trainer?._id || "";
                    const safeTId = typeof rawTId === "object" ? String((rawTId as any)._id || rawTId) : String(rawTId);
                    safeRouter.navigate({
                      pathname: "/dashboard/sessionWorkoutTracking" as any,
                      params: {
                        sessionId: session._id,
                        sessionDate: session.sessionDate,
                        trainerName: session.trainer?.name || "",
                        trainerId: safeTId,
                      },
                    });
                  }}
                  style={{
                    backgroundColor: theme.colors.secondPrimary,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingVertical: 10,
                    borderRadius: 10,
                    marginTop: 4,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Track Workout"
                >
                  <MaterialCommunityIcons
                    name="clipboard-check-outline"
                    size={18}
                    color="#FFFFFF"
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontWeight: "700",
                      fontSize: theme.fontSizes.regularSmall,
                    }}
                  >
                    Track Workout
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })()}

        <TouchableOpacity
          onPress={() => {
            setCurrentSession(session);
            onClose();
            setShowFeedbackModal(true);
          }}
          style={styles.feedbackButton}
        >
          <Ionicons
            name="chatbubble-ellipses"
            size={18}
            color="#FFFFFF"
            style={{ marginRight: 8 }}
          />
          <Text style={styles.feedbackButtonText}>
            {session.sessionFeedback ? "Edit Feedback" : "Add Feedback"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.dragHandle} />

      <View style={styles.modalHeader}>
        {selectedDate ? (
          <TouchableOpacity
            onPress={() => setSelectedDate(null)}
            style={{
              marginRight: 16,
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: isDark
                ? theme.colors.backgroundCard
                : theme.colors.backgroundSecondary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AntDesign name="arrow-left" size={18} color={theme.colors.text} />
          </TouchableOpacity>
        ) : null}
        <Text style={styles.modalTitle}>
          {selectedDate ? "Session Details" : "Your Sessions"}
        </Text>
        <TouchableOpacity
          onPress={onClose}
          style={{
            marginLeft: "auto",
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: isDark
              ? theme.colors.backgroundCard
              : theme.colors.backgroundSecondary,
            justifyContent: "center",
            alignItems: "center",
            ...(isDark
              ? {}
              : {
                  shadowColor: theme.colors.black,
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.1,
                  shadowRadius: 2,
                  elevation: 2,
                }),
          }}
        >
          <Ionicons name="close" size={18} color={theme.colors.text} />
        </TouchableOpacity>
      </View>

      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator
            size="large"
            color={theme.colors.secondPrimary}
          />
          <Text
            style={{
              marginTop: 10,
              color: theme.colors.textSecondary,
              fontSize: theme.fontSizes.regularSmall,
              fontWeight: theme.fontWeights.medium as "500",
            }}
          >
            Loading sessions...
          </Text>
        </View>
      )}

      {!loading && error ? (
        <View style={styles.loader}>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.fontSizes.regularSmall,
              fontWeight: theme.fontWeights.medium as "500",
              textAlign: "center",
            }}
          >
            {error}
          </Text>
          {onRetry ? (
            <TouchableOpacity onPress={onRetry} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {!loading && !error && !selectedDate && sessionData && (
        <>
          {loadingMore ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 6,
              }}
            >
              <ActivityIndicator
                size="small"
                color={theme.colors.secondPrimary}
                style={{ marginRight: 8 }}
              />
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: 12,
                  fontWeight: "500",
                }}
              >
                Loading sessions...
              </Text>
            </View>
          ) : null}
          <Calendar
            current={visibleMonth || initialDate || new Date().toISOString().slice(0, 10)}
            markingType="custom"
            markedDates={markedDates}
            onDayPress={onDayPress}
            onMonthChange={onMonthChange}
          dayComponent={({ date, state, marking }: any) => {
            if (!date) return null;
            const isSelected = date.dateString === selectedDate;
            const hasMarking = !!marking?.customStyles;
            const hasWorkout = !!marking?.hasWorkout;
            const isToday = state === "today";
            const isDisabled = state === "disabled";

            return (
              <TouchableOpacity
                onPress={() => onDayPress(date)}
                disabled={isDisabled}
                activeOpacity={0.7}
                style={{
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 44,
                  width: 36,
                  borderRadius: 8,
                  paddingVertical: 2,
                  backgroundColor: isSelected
                    ? theme.colors.secondPrimary
                    : hasMarking
                    ? marking.customStyles?.container?.backgroundColor || "#9747FF"
                    : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight:
                      hasMarking || isSelected || isToday ? "700" : "500",
                    color:
                      isSelected || hasMarking
                        ? "#FFFFFF"
                        : isToday
                        ? theme.colors.secondPrimary
                        : isDisabled
                        ? theme.colors.textMuted
                        : theme.colors.text,
                  }}
                >
                  {date.day}
                </Text>
                {hasWorkout ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      marginTop: 2,
                    }}
                  >
                    <MaterialCommunityIcons
                      name="dumbbell"
                      size={11}
                      color={
                        isSelected || hasMarking
                          ? "#FFFFFF"
                          : theme.colors.secondPrimary
                      }
                    />
                  </View>
                ) : hasMarking ? (
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: "#FFFFFF",
                      marginTop: 3,
                    }}
                  />
                ) : null}
              </TouchableOpacity>
            );
          }}
          theme={{
            todayTextColor: theme.colors.secondPrimary,
            arrowColor: theme.colors.secondPrimary,
            monthTextColor: theme.colors.text,
            textDayFontWeight: "500",
            textMonthFontWeight: "700",
            textDayHeaderFontWeight: "600",
            selectedDayBackgroundColor: theme.colors.secondPrimary,
            selectedDayTextColor: theme.colors.textWhite,
            textDisabledColor: theme.colors.textMuted,
            textSectionTitleColor: theme.colors.text,
            backgroundColor: theme.colors.background,
            calendarBackground: theme.colors.background,
            dayTextColor: theme.colors.text,
          }}
          style={{ marginBottom: 10 }}
        />
        </>
      )}

      {!loading && !error && selectedDate && selectedSessions && (
        <ScrollView showsVerticalScrollIndicator={false}>
          {selectedSessions.map((session: any) => renderSessionCard(session))}
        </ScrollView>
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    container: {
      maxHeight: height * 0.85,
      padding: 20,
      paddingTop: 12,
    },
    dragHandle: {
      width: 40,
      height: 4,
      backgroundColor: theme.colors.border,
      borderRadius: 2,
      alignSelf: "center",
      marginBottom: 12,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    modalTitle: {
      fontSize: theme.fontSizes.large,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      flex: 1,
    },
    loader: {
      minHeight: 120,
      justifyContent: "center",
      alignItems: "center",
    },
    retryButton: {
      marginTop: 16,
      borderRadius: 18,
      paddingHorizontal: 20,
      paddingVertical: 10,
      backgroundColor: theme.colors.success,
    },
    retryButtonText: {
      color: theme.colors.textWhite,
      fontWeight: theme.fontWeights.bold as "700",
    },
    card: {
      width: "100%",
      backgroundColor: isDark
        ? theme.colors.backgroundCard
        : theme.colors.background,
      padding: 20,
      borderRadius: 20,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...(isDark
        ? {}
        : {
            shadowColor: theme.colors.black,
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 4,
            elevation: 2,
          }),
    },
    planTitle: {
      fontSize: theme.fontSizes.medium,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      flex: 1,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    headerLeft: { flexDirection: "row", alignItems: "center" },
    sessionType: {
      fontSize: theme.fontSizes.regularSmall,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
    },
    sessionStatus: {
      fontSize: theme.fontSizes.small,
      fontWeight: theme.fontWeights.bold as "700",
      textTransform: "uppercase",
    },
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 12,
    },
    infoText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textSecondary,
      flex: 1,
      lineHeight: 20,
    },
    trainerRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    trainerImage: {
      width: 50,
      height: 50,
      borderRadius: 25,
      marginRight: 12,
      borderWidth: 2,
      borderColor: theme.colors.border,
    },
    trainerName: {
      fontSize: theme.fontSizes.regular,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      marginBottom: 2,
    },
    trainerEmail: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textSecondary,
    },
    feedbackButton: {
      marginTop: 16,
      backgroundColor: theme.colors.success,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 16,
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "center",
      shadowColor: theme.colors.success,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 4,
      elevation: 3,
    },
    feedbackButtonText: {
      color: theme.colors.textWhite,
      fontWeight: theme.fontWeights.bold as "700",
      fontSize: theme.fontSizes.regular,
    },
  });

export default SessionCalendarContent;
