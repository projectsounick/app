import React, { useState, useEffect, useCallback, memo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  UIManager,
  Alert,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { safeRouter } from "@/src/utils/safeRouter";
import {
  mealLogService,
  DailyMealsResponse,
} from "../../services/mealLog.service";
import MealLogFlowModal from "../../Modals/MealLogFlowModal";
import MealMaintenanceBottomSheet from "../../Modals/MealMaintenanceBottomSheet";
import HealthAiAnalysisModal, { HealthAiAnalysisData } from "../../Modals/HealthAiAnalysisModal";
import HealthAiHistoryModal from "../../Modals/HealthAiHistoryModal";
import { trackService } from "../../services/track.service";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import eventBus from "@/event";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

// Circular Progress Component using react-native-svg
const MacroCircleProgress = memo(function MacroCircleProgress({
  label,
  value,
  target,
  unit = "g",
  color,
  textColor,
  textMutedColor,
  bgCircleColor,
}: {
  label: string;
  value: number;
  target?: number;
  unit?: string;
  color: string;
  textColor: string;
  textMutedColor: string;
  bgCircleColor: string;
}) {
  const size = 68;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = target
    ? Math.min(Math.max(value / (target || 1), 0), 1)
    : value > 0
    ? 1
    : 0;
  const strokeDashoffset = circumference - progressRatio * circumference;

  return (
    <View style={styles.macroCircleItem}>
      <View style={{ width: size, height: size, justifyContent: "center", alignItems: "center" }}>
        <Svg width={size} height={size}>
          {/* Background circle */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={bgCircleColor}
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          {/* Progress circle */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        {/* Center Text */}
        <View style={styles.circleCenterText}>
          <Text style={[styles.circleValueText, { color: textColor }]}>
            {value}
            <Text style={{ fontSize: 9, fontWeight: "600" }}>{unit}</Text>
          </Text>
        </View>
      </View>

      <Text style={[styles.circleLabel, { color: textColor }]}>{label}</Text>
      <Text style={[styles.circleTarget, { color: textMutedColor }]}>
        {target ? `/${target}${unit}` : `total ${unit}`}
      </Text>
    </View>
  );
});

const MealTrackingCard = memo(function MealTrackingCard() {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();

  const [data, setData] = useState<DailyMealsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [maintenanceVisible, setMaintenanceVisible] = useState<boolean>(false);
  const [bgJobState, setBgJobState] = useState<"none" | "analyzing" | "ready">("none");
  const [isCollapsed, setIsCollapsed] = useState<boolean>(true);
  const pollingRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  // AI Meal Analysis States
  const [aiMealModalVisible, setAiMealModalVisible] = useState<boolean>(false);
  const [aiMealHistoryVisible, setAiMealHistoryVisible] = useState<boolean>(false);
  const [aiMealData, setAiMealData] = useState<HealthAiAnalysisData | null>(null);
  const [aiMealLoading, setAiMealLoading] = useState<boolean>(false);
  const mealCardStoryRef = useRef<View>(null);
  const [sharingMealStory, setSharingMealStory] = useState(false);

  const handleShareMealCardStory = useCallback(async () => {
    if (sharingMealStory) return;
    setSharingMealStory(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      if (!mealCardStoryRef.current) {
        Alert.alert("Share Error", "Unable to capture nutrition image.");
        return;
      }
      const uri = await captureRef(mealCardStoryRef, {
        format: "png",
        quality: 1.0,
        result: "tmpfile",
      });
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert("Sharing Unavailable", "Sharing is not supported on this device.");
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: "Share Nutrition Story",
        UTI: "public.png",
      });
    } catch (err: any) {
      console.warn("handleShareMealCardStory error:", err);
      Alert.alert("Share Failed", err?.message || "Could not share nutrition image.");
    } finally {
      setSharingMealStory(false);
    }
  }, [sharingMealStory]);

  const handleRequestMealAiAnalysis = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setAiMealLoading(true);
    try {
      const res = await trackService.getHealthAiAnalysis({ type: "meal" });
      if (res && res.success && res.data) {
        setAiMealData(res.data);
        setAiMealModalVisible(true);
      } else {
        Alert.alert(
          "AI Nutrition Analysis",
          res?.message || "Could not generate meal analysis. Please log some meals first!"
        );
      }
    } catch (err: any) {
      console.warn("handleRequestMealAiAnalysis error:", err);
      Alert.alert("Analysis Error", "Failed to analyze meals. Please try again.");
    } finally {
      setAiMealLoading(false);
    }
  }, []);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const toggleCollapse = useCallback(() => {
    if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsCollapsed((prev) => !prev);
  }, []);

  const checkBgJobStatus = useCallback(async () => {
    try {
      const activeJobId = await AsyncStorage.getItem("@iness_active_meal_job_id");
      if (activeJobId) {
        const res = await mealLogService.getMealAnalysisJobStatus(activeJobId);
        if (res.success && res.status === "completed") {
          setBgJobState("ready");
          setIsCollapsed(false);
          stopPolling();
        } else if (res.status === "pending" || res.status === "processing") {
          setBgJobState("analyzing");
          if (!pollingRef.current) {
            pollingRef.current = setInterval(() => {
              checkBgJobStatus();
            }, 4000);
          }
        } else {
          setBgJobState("none");
          stopPolling();
        }
      } else {
        stopPolling();
        // Check once on mount if any recent completed unreviewed job on backend exists
        const res = await mealLogService.getMealAnalysisJobStatus(undefined, true);
        if (res.success && res.status === "completed" && !res.isReviewed) {
          setBgJobState("ready");
          setIsCollapsed(false);
        } else {
          setBgJobState("none");
        }
      }
    } catch {
      setBgJobState("none");
      stopPolling();
    }
  }, [stopPolling]);

  const [pendingMealImage, setPendingMealImage] = useState<{
    uri: string;
    base64: string | null;
  } | null>(null);
  const isLaunchingCameraRef = React.useRef(false);

  const handleOpenMealLogging = useCallback(async () => {
    if (isLaunchingCameraRef.current) return;
    if (data?.isLocked) {
      setMaintenanceVisible(true);
      return;
    }
    isLaunchingCameraRef.current = true;
    try {
      if (Platform.OS === "android") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert(
            "Camera permission required",
            "Allow camera access to capture your meal plate or nutrition label."
          );
          setPendingMealImage(null);
          setModalVisible(true);
          return;
        }
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.65,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        setPendingMealImage({
          uri: asset.uri,
          base64: asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null,
        });
        setModalVisible(true);
      } else {
        setPendingMealImage(null);
        setModalVisible(true);
      }
    } catch {
      setPendingMealImage(null);
      setModalVisible(true);
    } finally {
      isLaunchingCameraRef.current = false;
    }
  }, [data?.isLocked]);

  const fetchDailyData = useCallback(async (bypassCache: boolean = false) => {
    try {
      const d = new Date();
      const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const res = await mealLogService.getDailyMeals(localDate, bypassCache);
      if (res && res.success) {
        setData(res);
      }
    } catch (error) {
      console.error("fetchDailyData error:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDailyData();
    checkBgJobStatus();

    // Listen to real-time meal logged events from modal or quick action
    const onMealLogged = () => {
      fetchDailyData(true);
      checkBgJobStatus();
    };

    const onJobStarted = () => {
      checkBgJobStatus();
    };

    eventBus.on("meal-logged", onMealLogged);
    eventBus.on("open-meal-logging", handleOpenMealLogging);
    eventBus.on("meal-job-background-started", onJobStarted);
    eventBus.on("meal-job-completed", checkBgJobStatus);
    eventBus.on("meal-job-dismissed", checkBgJobStatus);

    return () => {
      stopPolling();
      eventBus.off("meal-logged", onMealLogged);
      eventBus.off("open-meal-logging", handleOpenMealLogging);
      eventBus.off("meal-job-background-started", onJobStarted);
      eventBus.off("meal-job-completed", checkBgJobStatus);
      eventBus.off("meal-job-dismissed", checkBgJobStatus);
    };
  }, [fetchDailyData, checkBgJobStatus, handleOpenMealLogging, stopPolling]);

  const dailyTotals = data?.dailyTotals || {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
  };
  const targets = data?.targets || {
    calories: 2200,
    protein: 130,
    carbs: 250,
    fat: 65,
    fiber: 30,
  };
  const loggedCount = data?.loggedCount ?? 0;
  const maxMeals = data?.maxMeals ?? 6;
  const remainingMeals = data?.remainingMeals ?? maxMeals;
  const streak = data?.streak ?? 0;

  const bgCircleColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  return (
    <View
      style={[
        styles.cardContainer,
        {
          backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
          borderColor: theme.colors.border,
        },
      ]}
    >
      {/* CARD HEADER */}
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <LinearGradient
            colors={["#9747FF", "#7C3AED"]}
            style={styles.headerIconBadge}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <MaterialCommunityIcons name="food-apple" size={16} color="#FFF" />
          </LinearGradient>
          <View>
            <Text style={[styles.cardTitle, { color: theme.colors.text }]}>
              Daily Nutrition & Macros
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <Text style={[styles.cardSubtitle, { color: theme.colors.textSecondary }]}>
                AI Meal Tracker • Resets midnight
              </Text>
              {data?.isLocked && (
                <View
                  style={{
                    backgroundColor: isDark
                      ? "rgba(245, 158, 11, 0.2)"
                      : "rgba(245, 158, 11, 0.12)",
                    paddingHorizontal: 6,
                    paddingVertical: 1.5,
                    borderRadius: 4,
                  }}
                >
                  <Text style={{ fontSize: 9.5, fontWeight: "700", color: "#F59E0B" }}>
                    MAINTENANCE
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Right Action Icons: Share Story + Collapse Toggle + Arrow (Direct Log) */}
        <View style={styles.cardHeaderRight}>
          {/* Share Story Button */}
          <TouchableOpacity
            style={[
              styles.iconBtn,
              {
                backgroundColor: isDark
                  ? "rgba(151, 71, 255, 0.16)"
                  : "rgba(151, 71, 255, 0.1)",
              },
            ]}
            onPress={handleShareMealCardStory}
            disabled={sharingMealStory}
            activeOpacity={0.7}
            accessibilityLabel="Share nutrition story"
          >
            {sharingMealStory ? (
              <ActivityIndicator size="small" color="#9747FF" />
            ) : (
              <Ionicons
                name="share-social-outline"
                size={17}
                color="#9747FF"
              />
            )}
          </TouchableOpacity>

          {/* Collapse / Expand Toggle Button */}
          <TouchableOpacity
            style={[
              styles.iconBtn,
              {
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.08)"
                  : "rgba(0,0,0,0.05)",
              },
            ]}
            onPress={toggleCollapse}
            activeOpacity={0.7}
            accessibilityLabel={
              isCollapsed
                ? "Expand meal nutrition details"
                : "Collapse meal nutrition details"
            }
          >
            <Ionicons
              name={isCollapsed ? "chevron-down" : "chevron-up"}
              size={18}
              color={theme.colors.text}
            />
          </TouchableOpacity>

          {/* Quick Camera Action to Log Meal directly (Green theme shade) */}
          <TouchableOpacity
            style={[
              styles.arrowBtn,
              { backgroundColor: theme.colors.success || "#67C694" },
            ]}
            onPress={handleOpenMealLogging}
            activeOpacity={0.8}
            accessibilityLabel="Capture meal with AI"
          >
            <Ionicons name="camera" size={17} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* BACKGROUND ANALYSIS STATUS BANNER (always visible when active, even if collapsed) */}
      {bgJobState !== "none" && (
        <TouchableOpacity
          style={[
            styles.bgAnalysisBanner,
            {
              backgroundColor:
                bgJobState === "ready"
                  ? isDark
                    ? "rgba(16, 185, 129, 0.16)"
                    : "rgba(16, 185, 129, 0.1)"
                  : isDark
                  ? "rgba(151, 71, 255, 0.16)"
                  : "rgba(151, 71, 255, 0.09)",
              borderColor:
                bgJobState === "ready"
                  ? "rgba(16, 185, 129, 0.35)"
                  : "rgba(151, 71, 255, 0.3)",
            },
          ]}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.8}
        >
          {bgJobState === "ready" ? (
            <Ionicons name="checkmark-circle" size={16} color="#10B981" />
          ) : (
            <ActivityIndicator size="small" color="#9747FF" />
          )}
          <Text
            style={[
              styles.bgAnalysisBannerText,
              { color: bgJobState === "ready" ? "#10B981" : "#9747FF" },
            ]}
          >
            {bgJobState === "ready"
              ? "Meal Analysis Ready! Tap to review & save"
              : "AI is analyzing meal in background... Tap to view"}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={bgJobState === "ready" ? "#10B981" : "#9747FF"}
          />
        </TouchableOpacity>
      )}

      {/* EXPANDED CONTENT: STREAK & REMAINING MEALS PILL BAR */}
      {!isCollapsed && (
        <>
          {/* DAILY NUTRITION STREAK BADGE */}
          <View
            style={[
              styles.streakBanner,
              {
                backgroundColor:
                  streak > 0
                    ? isDark
                      ? "rgba(255, 107, 0, 0.12)"
                      : "rgba(255, 107, 0, 0.08)"
                    : isDark
                    ? "rgba(255, 255, 255, 0.03)"
                    : "rgba(0, 0, 0, 0.02)",
                borderColor:
                  streak > 0
                    ? "rgba(255, 107, 0, 0.28)"
                    : theme.colors.border,
              },
            ]}
          >
            <View style={styles.streakLeft}>
              <Text style={styles.streakFlameIcon}>🔥</Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.streakTitleText,
                    {
                      color:
                        streak > 0
                          ? isDark
                            ? "#FFA756"
                            : "#E65100"
                          : theme.colors.text,
                    },
                  ]}
                >
                  {streak > 0
                    ? `${streak}-Day Meal Logging Streak`
                    : "Start Your Meal Logging Streak"}
                </Text>
                <Text
                  style={[
                    styles.streakSubText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {streak > 0
                    ? "Maintained by logging at least 1 meal before midnight"
                    : "Log a meal today before midnight to ignite your streak!"}
                </Text>
              </View>
            </View>

            {streak > 0 && (
              <View style={styles.streakBadgeRight}>
                <LinearGradient
                  colors={["#FF6B00", "#FF4500"]}
                  style={styles.streakNumberBadge}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Text style={styles.streakNumberText}>{streak}</Text>
                  <Text style={styles.streakNumberLabel}>DAYS</Text>
                </LinearGradient>
              </View>
            )}
          </View>

          {/* PILL BAR: REMAINING MEALS BADGE & CALORIE SUMMARY */}
          <View
            style={[
              styles.statusPillBar,
              {
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.03)"
                  : "rgba(0,0,0,0.02)",
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.pillLeft}>
              <MaterialCommunityIcons
                name="silverware-fork-knife"
                size={14}
                color={
                  remainingMeals > 0
                    ? (theme.colors.success || "#67C694")
                    : "#F44336"
                }
              />
              <Text style={[styles.pillText, { color: theme.colors.text }]}>
                {loggedCount}/{maxMeals} meals logged
              </Text>
              <View
                style={[
                  styles.remainingTag,
                  {
                    backgroundColor:
                      remainingMeals > 0
                        ? isDark
                          ? "rgba(103,198,148,0.2)"
                          : "rgba(103,198,148,0.12)"
                        : "rgba(244,67,54,0.15)",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.remainingTagText,
                    {
                      color:
                        remainingMeals > 0
                          ? (theme.colors.success || "#67C694")
                          : "#F44336",
                    },
                  ]}
                >
                  {remainingMeals > 0
                    ? `${remainingMeals} left`
                    : "Limit reached"}
                </Text>
              </View>
            </View>

            <View style={styles.pillRight}>
              <Text
                style={[
                  styles.calorieSmallText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                <Text style={{ fontWeight: "700", color: theme.colors.text }}>
                  {dailyTotals.calories}
                </Text>{" "}
                kcal logged today
              </Text>
            </View>
          </View>
        </>
      )}

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator
            size="small"
            color={theme.colors.success || "#67C694"}
          />
        </View>
      ) : (
        <>
          {/* 4 CIRCULAR MACRO MARKS PROGRESS (Visible in both collapsed and expanded states) */}
          <View style={styles.macroCirclesRow}>
            {/* Protein */}
            <MacroCircleProgress
              label="Protein"
              value={dailyTotals.protein}
              color="#9747FF"
              textColor={theme.colors.text}
              textMutedColor={theme.colors.textMuted}
              bgCircleColor={bgCircleColor}
            />

            {/* Carbs */}
            <MacroCircleProgress
              label="Carbs"
              value={dailyTotals.carbs}
              color="#F59E0B"
              textColor={theme.colors.text}
              textMutedColor={theme.colors.textMuted}
              bgCircleColor={bgCircleColor}
            />

            {/* Fat */}
            <MacroCircleProgress
              label="Fat"
              value={dailyTotals.fat}
              color="#EC4899"
              textColor={theme.colors.text}
              textMutedColor={theme.colors.textMuted}
              bgCircleColor={bgCircleColor}
            />

            {/* Fiber */}
            <MacroCircleProgress
              label="Fiber"
              value={dailyTotals.fiber}
              color="#10B981"
              textColor={theme.colors.text}
              textMutedColor={theme.colors.textMuted}
              bgCircleColor={bgCircleColor}
            />
          </View>

          {/* AI NUTRITION & DIET INSIGHTS BANNER (HIGH-VIBE CTA + HISTORY) */}
          {!isCollapsed && (
            <View
              style={{
                backgroundColor: isDark ? "rgba(16, 185, 129, 0.1)" : "rgba(16, 185, 129, 0.08)",
                borderColor: isDark ? "rgba(16, 185, 129, 0.3)" : "rgba(16, 185, 129, 0.22)",
                borderWidth: 1.5,
                borderRadius: 16,
                padding: 14,
                marginVertical: 8,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, marginRight: 8 }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      backgroundColor: "#10B981",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <MaterialCommunityIcons name="creation" size={20} color="#FFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: theme.colors.text }}>
                        AI Nutrition Analysis
                      </Text>
                      <View style={{ backgroundColor: "#10B981", paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5 }}>
                        <Text style={{ fontSize: 8.5, fontWeight: "800", color: "#FFF" }}>COACH</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 11.5, color: theme.colors.textSecondary, marginTop: 1 }}>
                      Macros, diet quality & metabolic score
                    </Text>
                  </View>
                </View>
              </View>

              {/* Action Buttons Row */}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)" }}>
                {/* History Button */}
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    setAiMealHistoryVisible(true);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)",
                    borderWidth: 1,
                    borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)",
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="time-outline" size={14} color="#10B981" />
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#10B981" }}>History</Text>
                </TouchableOpacity>

                {/* Primary CTA Button */}
                <TouchableOpacity
                  onPress={handleRequestMealAiAnalysis}
                  disabled={aiMealLoading}
                  activeOpacity={0.85}
                  style={{
                    borderRadius: 10,
                    overflow: "hidden",
                    shadowColor: "#10B981",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.25,
                    shadowRadius: 4,
                    elevation: 2,
                  }}
                >
                  <LinearGradient
                    colors={["#10B981", "#059669"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 7.5,
                    }}
                  >
                    {aiMealLoading ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Ionicons name="sparkles" size={13} color="#FFF" />
                    )}
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFF" }}>
                      {aiMealLoading ? "Analyzing..." : "Analyze Diet with AI ✨"}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* BOTTOM CALENDAR HISTORY BUTTON (Only visible when expanded) */}
          {!isCollapsed && (
            <TouchableOpacity
              style={[
                styles.calendarBottomBtn,
                {
                  backgroundColor: isDark
                    ? "rgba(103, 198, 148, 0.08)"
                    : "rgba(103, 198, 148, 0.08)",
                  borderColor: isDark
                    ? "rgba(103, 198, 148, 0.22)"
                    : "rgba(103, 198, 148, 0.24)",
                },
              ]}
              onPress={() =>
                safeRouter.navigate("/dashboard/mealHistory" as any)
              }
              activeOpacity={0.7}
              accessibilityLabel="View Meal History Calendar"
            >
              <View style={styles.calendarBottomLeft}>
                <View
                  style={[
                    styles.calendarIconCircle,
                    {
                      backgroundColor: isDark
                        ? "rgba(103, 198, 148, 0.18)"
                        : "rgba(103, 198, 148, 0.14)",
                    },
                  ]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={15}
                    color={theme.colors.success || "#67C694"}
                  />
                </View>
                <Text
                  style={[
                    styles.calendarBottomText,
                    { color: theme.colors.text },
                  ]}
                >
                  View Meal History & Calendar
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.success || "#67C694"}
              />
            </TouchableOpacity>
          )}
        </>
      )}

      {/* MEAL LOG FLOW MODAL */}
      <MealLogFlowModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
          setPendingMealImage(null);
        }}
        onMealSaved={fetchDailyData}
        initialImageUri={pendingMealImage?.uri}
        initialBase64={pendingMealImage?.base64 || undefined}
        autoAnalyze={!!pendingMealImage}
      />

      {/* MEAL MAINTENANCE BOTTOM SHEET */}
      <MealMaintenanceBottomSheet
        visible={maintenanceVisible}
        onClose={() => setMaintenanceVisible(false)}
      />

      {/* AI MEAL ANALYSIS MODAL */}
      <HealthAiAnalysisModal
        visible={aiMealModalVisible}
        onClose={() => setAiMealModalVisible(false)}
        type="meal"
        data={aiMealData}
        onOpenHistory={() => setAiMealHistoryVisible(true)}
      />

      {/* AI MEAL HISTORY MODAL */}
      <HealthAiHistoryModal
        visible={aiMealHistoryVisible}
        onClose={() => setAiMealHistoryVisible(false)}
        initialType="meal"
        onSelectAnalysis={(analysis) => {
          setAiMealData(analysis);
          setAiMealModalVisible(true);
        }}
      />

      {/* Hidden Off-Screen Story Card for Nutrition Sharing */}
      <View
        style={{
          position: "absolute",
          top: -9999,
          left: -9999,
          opacity: 0,
        }}
        pointerEvents="none"
      >
        <View
          ref={mealCardStoryRef}
          collapsable={false}
          style={styles.offscreenStoryCard}
        >
          <LinearGradient
            colors={["#12141A", "#14221A", "#12141A"]}
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
          />

          {/* Brand Header */}
          <View style={styles.storyHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <LinearGradient
                colors={["#10B981", "#67C694"]}
                style={styles.storyLogoBadge}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="food-apple" size={16} color="#FFF" />
              </LinearGradient>
              <Text style={styles.storyBrandTitle}>INESS FITNESS</Text>
            </View>
            <View style={[styles.storyTypePill, { borderColor: "#10B981", backgroundColor: "rgba(16,185,129,0.25)" }]}>
              <Text style={[styles.storyTypePillText, { color: "#6EE7B7" }]}>DAILY NUTRITION</Text>
            </View>
          </View>

          {/* Center Calorie Circle */}
          <View style={styles.storyCenterContainer}>
            <View style={styles.storyCalorieRing}>
              <Text style={styles.storyCalorieNumber}>{dailyTotals.calories || 0}</Text>
              <Text style={styles.storyCalorieLabel}>KCAL TODAY</Text>
            </View>
            <Text style={styles.storyCompletedTitle}>NUTRITION & MACROS 🥗</Text>
            <Text style={styles.storyCompletedSubtitle}>
              {loggedCount} {loggedCount === 1 ? "meal" : "meals"} logged • Target: {targets.calories} kcal
            </Text>
          </View>

          {/* Macro Breakdown Grid */}
          <View style={styles.storyMacroGrid}>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(151,71,255,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#9747FF" }]}>{dailyTotals.protein || 0}g</Text>
              <Text style={styles.storyMacroLbl}>PROTEIN</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#F59E0B" }]}>{dailyTotals.carbs || 0}g</Text>
              <Text style={styles.storyMacroLbl}>CARBS</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(236,72,153,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#EC4899" }]}>{dailyTotals.fat || 0}g</Text>
              <Text style={styles.storyMacroLbl}>FAT</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#10B981" }]}>{dailyTotals.fiber || 0}g</Text>
              <Text style={styles.storyMacroLbl}>FIBER</Text>
            </View>
          </View>

          {/* Streak Tag */}
          <View style={styles.storyCoachBox}>
            <Text style={styles.storyCoachTitle}>LOGGING STREAK</Text>
            <Text style={styles.storyCoachText}>
              🔥 {streak} Consecutive Days Logged
            </Text>
          </View>

          {/* Footer */}
          <View style={styles.storyFooter}>
            <Text style={styles.storyFooterText}>INESS FITNESS • AI NUTRITION COACH</Text>
          </View>
        </View>
      </View>
    </View>
  );
});

export default MealTrackingCard;

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  headerIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  cardSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  cardHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  arrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#67C694",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  statusPillBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  pillLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  remainingTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  remainingTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  pillRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  calorieSmallText: {
    fontSize: 11,
  },
  macroCirclesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  macroCircleItem: {
    alignItems: "center",
    flex: 1,
  },
  circleCenterText: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
  },
  circleValueText: {
    fontSize: 13,
    fontWeight: "800",
  },
  circleLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
  circleTarget: {
    fontSize: 10,
    marginTop: 1,
  },
  streakBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    gap: 8,
  },
  streakLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
  },
  streakFlameIcon: {
    fontSize: 20,
  },
  streakTitleText: {
    fontSize: 13,
    fontWeight: "700",
  },
  streakSubText: {
    fontSize: 10,
    marginTop: 1,
  },
  streakBadgeRight: {
    marginLeft: 6,
  },
  streakNumberBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  streakNumberText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF",
    lineHeight: 14,
  },
  streakNumberLabel: {
    fontSize: 7,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  calendarBottomBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  calendarBottomLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  calendarIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarBottomText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  loadingBox: {
    paddingVertical: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  bgAnalysisBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 12,
    gap: 8,
  },
  bgAnalysisBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  offscreenStoryCard: {
    width: 380,
    height: 600,
    borderRadius: 28,
    padding: 24,
    overflow: "hidden",
    justifyContent: "space-between",
  },
  storyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  storyLogoBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  storyBrandTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1,
  },
  storyTypePill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  storyTypePillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  storyCenterContainer: {
    alignItems: "center",
    marginVertical: 8,
  },
  storyCalorieRing: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 2.5,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  storyCalorieNumber: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 30,
  },
  storyCalorieLabel: {
    color: "#6EE7B7",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 2,
  },
  storyCompletedTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  storyCompletedSubtitle: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12.5,
    marginTop: 4,
    textAlign: "center",
  },
  storyMacroGrid: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },
  storyMacroItem: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  storyMacroVal: {
    fontSize: 15,
    fontWeight: "800",
  },
  storyMacroLbl: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 8.5,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginTop: 3,
  },
  storyCoachBox: {
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    borderColor: "rgba(16, 185, 129, 0.25)",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
  },
  storyCoachTitle: {
    color: "#6EE7B7",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  storyCoachText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  storyFooter: {
    alignItems: "center",
    paddingTop: 4,
  },
  storyFooterText: {
    color: "rgba(255, 255, 255, 0.4)",
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
});
