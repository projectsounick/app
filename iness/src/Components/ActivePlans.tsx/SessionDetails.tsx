import { safeRouter } from "@/src/utils/safeRouter";
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  ImageBackground,
  Linking,
  Pressable,
} from "react-native";
import {
  MaterialIcons,
  FontAwesome5,
  FontAwesome,
  MaterialCommunityIcons,
  Ionicons,
  Feather,
} from "@expo/vector-icons";
import { Session } from "@/src/interfaces/sessionInterface";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { router } from "expo-router";
import FeedbackModal from "@/src/Modals/SessionFeedbackModal";
import useServiceWithSnackbar from "@/hooks/usePostDataHook";
import { sessionService } from "@/src/services/sessionService";
import { ActivityIndicator } from "react-native-paper";
import CustomSnackbar from "@/src/modules/Snackbar";
import SessionCardRow from "@/src/modules/SessionDetailsCard";
import WorkoutDetailModal from "@/src/Modals/WorkoutDetailModal";

interface TabbedSessionDetailsProps {
  selectedSession: Session | null;

  setSelectedSession: any;

  activeTab?: string;
}

const TabbedSessionDetails = ({
  selectedSession,

  setSelectedSession,

  activeTab = "info",
}: TabbedSessionDetailsProps) => {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const [showModal, setShowModal] = useState(false);
  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [selectedWorkout, setSelectedWorkout] = useState<any>(null);

  const {
    loading,
    snackbarVisible,
    snackbarMessage,
    setSnackbarVisible,
  } = useServiceWithSnackbar(sessionService.updateSession);
  const renderInfoTab = () => {
    if (!selectedSession)
      return (
        <View style={{ marginTop: 20, alignItems: "center" }}>
          <Text
            style={{
              textAlign: "center",
              color: theme.colors.textMuted,
              fontFamily: theme.fonts.bold,
            }}
          >
            No Session Available
          </Text>

          <TouchableOpacity
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: isDark ? theme.colors.background : theme.colors.background,
              borderRadius: 12,
              paddingVertical: 16,
              paddingHorizontal: 20,
              marginTop: 20,
              width: "90%",
              alignSelf: "center",
              ...(isDark ? {} : {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 4,
                elevation: 3,
              }),
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
            onPress={() => {
              safeRouter.navigate("/dashboard/supportchat");
            }}
          >
            <Text
              style={{
                color: isDark ? theme.colors.text : theme.colors.black,
                fontSize: theme.fontSizes.regular,
                fontWeight: "600",
                fontFamily: theme.fonts.bold,
              }}
            >
              Request a Session
            </Text>

            <Feather name="arrow-right" size={24} color={isDark ? theme.colors.text : "#000"} />
          </TouchableOpacity>
        </View>
      );

    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        {/* Session Details Card - Date/Status shown in parent, so start with time/duration */}
        <View
          style={{
            backgroundColor: isDark ? theme.colors.background : theme.colors.background,
            borderRadius: 20,
            padding: 20,
            marginHorizontal: 16,
            ...(isDark ? {} : {
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.08,
              shadowRadius: 6,
              elevation: 3,
            }),
            borderWidth: 1,
            borderColor: theme.colors.border,
            position: "relative",
          }}
        >
          {/* Time and Duration Row */}
          <View style={{ flexDirection: "row", marginBottom: 16, gap: 12 }}>
            <View
              style={{
                flex: 1,
                backgroundColor: theme.colors.backgroundSecondary,
                borderRadius: 12,
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <MaterialCommunityIcons
                name="clock-outline"
                size={18}
                color="#9747FF"
                style={{ marginRight: 8 }}
              />
              <View>
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.fontSizes.small,
                    fontFamily: theme.fonts.medium,
                    marginBottom: 2,
                  }}
                >
                  Time
                </Text>
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: theme.fontSizes.regularSmall,
                    fontFamily: theme.fonts.bold,
                  }}
                >
                  {selectedSession.sessionTime}
                </Text>
              </View>
            </View>
            <View
              style={{
                flex: 1,
                backgroundColor: theme.colors.backgroundSecondary,
                borderRadius: 12,
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <MaterialCommunityIcons
                name="timer-outline"
                size={18}
                color="#9747FF"
                style={{ marginRight: 8 }}
              />
              <View>
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.fontSizes.small,
                    fontFamily: theme.fonts.medium,
                    marginBottom: 2,
                  }}
                >
                  Duration
                </Text>
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: theme.fontSizes.regularSmall,
                    fontFamily: theme.fonts.bold,
                  }}
                >
                  {selectedSession.sessionDuration} minutes
                </Text>
              </View>
            </View>
          </View>

          {/* Type and Address Row */}
          <View style={{ flexDirection: "row", gap: 12, marginBottom: selectedSession.sessionStatus === "completed" ? 50 : 0 }}>
            <View
              style={{
                flex: 1,
                backgroundColor: theme.colors.backgroundSecondary,
                borderRadius: 12,
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <MaterialCommunityIcons
                name={selectedSession.sessionType === "online" ? "video-outline" : "map-marker-outline"}
                size={18}
                color="#9747FF"
                style={{ marginRight: 8 }}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.fontSizes.small,
                    fontFamily: theme.fonts.medium,
                    marginBottom: 2,
                  }}
                >
                  Session Type
                </Text>
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: theme.fontSizes.regularSmall,
                    fontFamily: theme.fonts.bold,
                    textTransform: "capitalize",
                  }}
                >
                  {selectedSession.sessionType === "online" ? "Online" : "Offline"}
                </Text>
              </View>
            </View>

            {/* Address (only for offline) */}
            {selectedSession.sessionType === "offline" && selectedSession.sessionAddress ? (
              <View
                style={{
                  flex: 1,
                  backgroundColor: theme.colors.backgroundSecondary,
                  borderRadius: 12,
                  padding: 12,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <MaterialCommunityIcons
                  name="map-marker-outline"
                  size={18}
                  color="#9747FF"
                  style={{ marginRight: 8 }}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: theme.fontSizes.small,
                      fontFamily: theme.fonts.medium,
                      marginBottom: 2,
                    }}
                  >
                    Location
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.text,
                      fontSize: theme.fontSizes.regularSmall,
                      fontFamily: theme.fonts.medium,
                      lineHeight: 18,
                    }}
                    numberOfLines={2}
                  >
                    {selectedSession.sessionAddress}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Feedback Button - Small, bottom left inside card */}
          {selectedSession.sessionStatus === "completed" && (
            <View
              style={{
                position: "absolute",
                bottom: 16,
                left: 16,
              }}
            >
              <TouchableOpacity
                onPress={() => setShowModal(true)}
                activeOpacity={0.8}
                style={{
                  backgroundColor: theme.colors.success,
                  borderRadius: 20,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  shadowColor: "#67C694",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.2,
                  shadowRadius: 4,
                  elevation: 3,
                }}
              >
                <Ionicons
                  name="chatbubble-ellipses"
                  size={14}
                  color="#FFFFFF"
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={{
                    color: theme.colors.textWhite,
                    fontSize: theme.fontSizes.small,
                    fontWeight: "600",
                    fontFamily: theme.fonts.medium,
                  }}
                >
                  {selectedSession.sessionFeedback ? "Edit" : "Feedback"}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
        <FeedbackModal
          visible={showModal}
          onClose={() => setShowModal(false)}
          currentSession={selectedSession}
          setCurrentSession={setSelectedSession}
        />
        <CustomSnackbar
          visible={snackbarVisible}
          message={snackbarMessage}
          bgColor={theme.colors.primary}
          onDismiss={() => setSnackbarVisible(false)}
        />
      </ScrollView>
    );
  };

  const renderTrainerTab = () => {
    if (!selectedSession?.trainer)
      return (
        <View
          style={{
            backgroundColor: isDark ? theme.colors.background : theme.colors.background,
            borderRadius: 20,
            padding: 20,
            marginHorizontal: 16,
            marginTop: 0,
            ...(isDark ? {} : {
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.08,
              shadowRadius: 6,
              elevation: 3,
            }),
            borderWidth: 1,
            borderColor: theme.colors.border,
            alignItems: "center",
          }}
        >
          <Text style={{ textAlign: "center", color: theme.colors.textMuted, fontSize: theme.fontSizes.regularSmall }}>
            No trainer data available
          </Text>
        </View>
      );

    const genderLabel = selectedSession.trainer.sex === "M" 
      ? "Male" 
      : selectedSession.trainer.sex === "F" 
      ? "Female" 
      : "Other";

    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            backgroundColor: isDark ? theme.colors.background : "#FFFFFF",
            borderRadius: 20,
            padding: 12,
            marginHorizontal: 16,
            marginTop: 0,
            ...(isDark ? {} : {
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.08,
              shadowRadius: 6,
              elevation: 3,
            }),
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
        {/* Trainer Profile Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 12,
            paddingBottom: 12,
          }}
        >
          <View
            style={{
              width: 50,
              height: 50,
              borderRadius: 25,
              backgroundColor: theme.colors.backgroundCardLight,
              alignItems: "center",
              justifyContent: "center",
              marginRight: 10,
              overflow: "hidden",
              borderWidth: 2,
              borderColor: "#9747FF",
            }}
          >
            {selectedSession?.trainer?.profilePic ? (
              <Image
                source={{ uri: selectedSession.trainer.profilePic }}
                style={{
                  width: "100%",
                  height: "100%",
                }}
                resizeMode="cover"
              />
            ) : (
              <MaterialCommunityIcons
                name="account"
                size={24}
                color="#9747FF"
              />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: theme.fontSizes.regular,
                fontFamily: theme.fonts.bold,
                color: theme.colors.text,
                marginBottom: 4,
              }}
            >
              {selectedSession.trainer.name}
            </Text>
            <View
              style={{
                backgroundColor: theme.colors.greenLight,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
                alignSelf: "flex-start",
              }}
            >
              <Text
                style={{
                  color: theme.colors.success,
                  fontSize: theme.fontSizes.small,
                  fontFamily: theme.fonts.bold,
                  textTransform: "uppercase",
                }}
              >
                Trainer
              </Text>
            </View>
          </View>
        </View>

        {/* Stylish Divider */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <View
            style={{
              flex: 1,
              height: 1,
              backgroundColor: isDark ? theme.colors.border : "#E8E8E8",
            }}
          />
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: isDark ? theme.colors.secondPrimary : "#9747FF",
              marginHorizontal: 8,
            }}
          />
          <View
            style={{
              flex: 1,
              height: 1,
              backgroundColor: isDark ? theme.colors.border : "#E8E8E8",
            }}
          />
        </View>

        {/* Gender and DOB Row */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          {/* Gender */}
          <View
            style={{
              flex: 1,
              backgroundColor: isDark ? theme.colors.backgroundCard : "#F8F9FA",
              borderRadius: 12,
              padding: 10,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <View
              style={{
                backgroundColor: theme.colors.backgroundCardLight,
                borderRadius: 10,
                padding: 6,
                marginRight: 8,
              }}
            >
              <MaterialCommunityIcons
                name="gender-male-female"
                size={16}
                color="#9747FF"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.fontSizes.small,
                  fontFamily: theme.fonts.medium,
                  marginBottom: 2,
                }}
              >
                Gender
              </Text>
              <Text
                style={{
                  color: theme.colors.text,
                  fontSize: theme.fontSizes.regularSmall,
                  fontFamily: theme.fonts.bold,
                }}
              >
                {genderLabel}
              </Text>
            </View>
          </View>

          {/* Date of Birth */}
          {selectedSession.trainer.dob && (
            <View
              style={{
                flex: 1,
                backgroundColor: theme.colors.backgroundSecondary,
                borderRadius: 12,
                padding: 10,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <View
                style={{
                  backgroundColor: theme.colors.backgroundCardLight,
                  borderRadius: 10,
                  padding: 6,
                  marginRight: 8,
                }}
              >
                <MaterialCommunityIcons
                  name="calendar-outline"
                  size={16}
                  color="#9747FF"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.fontSizes.small,
                    fontFamily: theme.fonts.medium,
                    marginBottom: 2,
                  }}
                >
                  Date of Birth
                </Text>
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: theme.fontSizes.regularSmall,
                    fontFamily: theme.fonts.bold,
                  }}
                  numberOfLines={1}
                >
                  {new Date(selectedSession.trainer.dob).toLocaleDateString(
                    "en-US",
                    {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }
                  )}
                </Text>
              </View>
            </View>
          )}
        </View>
        </View>
      </ScrollView>
    );
  };

  // Do not auto-open modal when workout tab is selected.
  // Instead, render interactive workout summary and direct navigation to sessionWorkoutTracking screen.

  const renderWorkoutTab = () => {
    if (!selectedSession || !selectedSession.workouts?.length) {
      return (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <MaterialCommunityIcons
            name="dumbbell"
            size={48}
            color={isDark ? theme.colors.textMuted : "#BDBDBD"}
            style={{ marginBottom: 16 }}
          />
          <Text style={{ textAlign: "center", color: theme.colors.textMuted, fontSize: theme.fontSizes.regular, fontFamily: theme.fonts.medium }}>
            No workout routines assigned for this session
          </Text>
        </View>
      );
    }

    const workouts = selectedSession.workouts;
    const session = selectedSession;
    const totalWorkoutCount = workouts.length;
    const completedWorkoutsCount = workouts.filter((w: any) => Boolean(w.isComplete)).length;
    const isAllWorkoutsMarked = totalWorkoutCount > 0 && completedWorkoutsCount === totalWorkoutCount;

    const progressRecord = (session as any).workoutProgress;
    const progressPercent = typeof progressRecord?.completionPercentage === "number"
      ? progressRecord.completionPercentage
      : (totalWorkoutCount > 0 ? Math.round((completedWorkoutsCount / totalWorkoutCount) * 100) : 0);

    const isCompleted = Boolean(
      progressRecord?.isFullyCompleted ||
      progressPercent === 100 ||
      isAllWorkoutsMarked ||
      session.sessionStatus === "completed"
    );

    const isPartial = !isCompleted && (
      (progressRecord?.completionPercentage && progressRecord.completionPercentage > 0) ||
      completedWorkoutsCount > 0
    );

    return (
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View
          style={{
            backgroundColor: isDark ? theme.colors.background : "#FFFFFF",
            borderRadius: 16,
            padding: 20,
            borderWidth: 1,
            borderColor: isCompleted ? (isDark ? "#2E7D32" : "#A5D6A7") : theme.colors.border,
            ...(isDark
              ? {}
              : {
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.08,
                  shadowRadius: 6,
                  elevation: 2,
                }),
          }}
        >
          {/* Header Icon & Title */}
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                backgroundColor: isCompleted
                  ? isDark ? "rgba(46, 125, 50, 0.25)" : "#E8F5E9"
                  : isDark ? theme.colors.backgroundCard : "#F3EDFF",
                alignItems: "center",
                justifyContent: "center",
                marginRight: 14,
              }}
            >
              <MaterialCommunityIcons
                name="dumbbell"
                size={26}
                color={isCompleted ? "#2E7D32" : "#9747FF"}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: theme.colors.text,
                  fontSize: theme.fontSizes.regular,
                  fontFamily: theme.fonts.bold,
                  fontWeight: "700",
                }}
              >
                Session Workout Plan
              </Text>
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.fontSizes.small,
                  fontFamily: theme.fonts.regular,
                  marginTop: 2,
                }}
              >
                {workouts.length} exercise{workouts.length > 1 ? "s" : ""} assigned • {isCompleted ? "Completed" : isPartial ? `${progressPercent}% Done` : "Pending"}
              </Text>
            </View>
            {isCompleted ? (
              <View
                style={{
                  backgroundColor: "#E8F5E9",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: "#2E7D32", fontSize: 11, fontWeight: "700" }}>
                  ✓ Completed
                </Text>
              </View>
            ) : isPartial ? (
              <View
                style={{
                  backgroundColor: "#FFF3E0",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: "#E65100", fontSize: 11, fontWeight: "700" }}>
                  {progressPercent}% Done
                </Text>
              </View>
            ) : (
              <View
                style={{
                  backgroundColor: "#EDE7F6",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: theme.colors.secondPrimary, fontSize: 11, fontWeight: "600" }}>
                  Pending
                </Text>
              </View>
            )}
          </View>

          {/* Exercise items preview */}
          <View style={{ marginBottom: 20 }}>
            {workouts.slice(0, 4).map((w: any, idx: number) => {
              const exerciseProg = progressRecord?.exerciseProgress?.find(
                (p: any) => String(p.workoutId) === String(w._id)
              );
              const exerciseDone = Boolean(exerciseProg ? exerciseProg.isCompleted : w.isComplete || isCompleted);

              return (
                <View
                  key={w._id || idx}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 8,
                    borderBottomWidth: idx < Math.min(workouts.length, 4) - 1 ? 1 : 0,
                    borderBottomColor: isDark ? theme.colors.border : "#F0F0F0",
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: exerciseDone
                        ? isDark ? "rgba(46, 125, 50, 0.3)" : "#E8F5E9"
                        : isDark ? theme.colors.backgroundCard : "#EDE7F6",
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 10,
                    }}
                  >
                    {exerciseDone ? (
                      <Ionicons name="checkmark" size={13} color="#2E7D32" />
                    ) : (
                      <Text style={{ fontSize: 11, color: theme.colors.secondPrimary, fontWeight: "700" }}>
                        {idx + 1}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={{
                      flex: 1,
                      color: exerciseDone ? (isDark ? "#81C784" : "#2E7D32") : theme.colors.text,
                      fontSize: theme.fontSizes.small,
                      fontFamily: theme.fonts.medium,
                      textDecorationLine: exerciseDone ? "line-through" : "none",
                    }}
                    numberOfLines={1}
                  >
                    {w.exercise}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {(w.sets !== undefined || w.reps !== undefined) && (
                      <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>
                        {w.sets ? `${w.sets}s` : ""}{w.sets && w.reps ? " × " : ""}{w.reps ? `${w.reps}r` : ""}
                      </Text>
                    )}
                    <View
                      style={{
                        backgroundColor: exerciseDone ? "#E8F5E9" : isDark ? theme.colors.backgroundCard : "#F5F5F5",
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "600",
                          color: exerciseDone ? "#2E7D32" : theme.colors.textSecondary,
                        }}
                      >
                        {exerciseDone ? "Done" : "Pending"}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
            {workouts.length > 4 && (
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: 12,
                  marginTop: 6,
                  fontStyle: "italic",
                }}
              >
                +{workouts.length - 4} more exercise{workouts.length - 4 > 1 ? "s" : ""}
              </Text>
            )}
          </View>

          {/* Action button / banner navigating to same sessionWorkoutTracking screen */}
          <TouchableOpacity
            onPress={() => {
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
              backgroundColor: isCompleted ? "#2E7D32" : theme.colors.secondPrimary,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 14,
              borderRadius: 12,
            }}
            accessibilityRole="button"
            accessibilityLabel={isCompleted ? "View Completed Workout" : "Track Workout"}
          >
            <Ionicons
              name={isCompleted ? "checkmark-done-circle" : "clipboard-outline"}
              size={20}
              color="#FFFFFF"
              style={{ marginRight: 8 }}
            />
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: theme.fontSizes.regularSmall,
                fontFamily: theme.fonts.bold,
                fontWeight: "700",
              }}
            >
              {isCompleted ? "Workout Completed 🏆 • View Details" : "Track / Start Workout 🏋️‍♂️"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? theme.colors.background : theme.colors.backgroundSecondary }}>
      {/* Tab Content */}
      <View
        style={{
          flex: 1,
          marginTop: 32,
          ...(isDark ? {} : {
            shadowColor: "rgba(0,0,0,0.06)",
            shadowOffset: { width: 0, height: -1 },
            shadowOpacity: 0.6,
            shadowRadius: 4,
            elevation: 2,
          }),
        }}
      >
        {activeTab === "info" && renderInfoTab()}
        {activeTab === "trainer" && renderTrainerTab()}
        {activeTab === "workout" && renderWorkoutTab()}
      </View>

      {/* Workout Detail Modal */}
      <WorkoutDetailModal
        visible={workoutModalVisible}
        onClose={() => setWorkoutModalVisible(false)}
        workouts={selectedSession?.workouts || []}
      />
    </View>
  );
};

export default TabbedSessionDetails;
