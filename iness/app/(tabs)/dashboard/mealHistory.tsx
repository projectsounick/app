import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  Platform,
  LayoutAnimation,
  Share,
} from "react-native";
import { Image as ExpoImage } from "expo-image";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Calendar } from "react-native-calendars";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { safeRouter } from "@/src/utils/safeRouter";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import {
  mealLogService,
  MealLogItem,
  WeeklyNutritionTrendsResponse,
  UserStreakDataResponse,
} from "@/src/services/mealLog.service";
import MealLogFlowModal from "@/src/Modals/MealLogFlowModal";
import eventBus from "@/event";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export default function MealHistoryScreen() {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [historyData, setHistoryData] = useState<
    Record<
      string,
      {
        date: string;
        mealsCount: number;
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        fiber: number;
        meals: MealLogItem[];
      }
    >
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [logModalVisible, setLogModalVisible] = useState<boolean>(false);
  const [pendingMealImage, setPendingMealImage] = useState<{
    uri: string;
    base64: string | null;
  } | null>(null);

  const handleLaunchMealLogCamera = async () => {
    try {
      if (Platform.OS === "android") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert(
            "Camera permission required",
            "Allow camera access to capture your meal plate or nutrition label."
          );
          setPendingMealImage(null);
          setLogModalVisible(true);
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
        setLogModalVisible(true);
      } else {
        setPendingMealImage(null);
        setLogModalVisible(true);
      }
    } catch {
      setPendingMealImage(null);
      setLogModalVisible(true);
    }
  };
  const [selectedImageForViewer, setSelectedImageForViewer] = useState<{
    uri: string;
    title: string;
  } | null>(null);

  // 📊 Trends & 🔥 Streaks State
  const [trendsData, setTrendsData] = useState<WeeklyNutritionTrendsResponse | null>(null);
  const [streakData, setStreakData] = useState<UserStreakDataResponse | null>(null);
  const [badgesModalVisible, setBadgesModalVisible] = useState<boolean>(false);
  const [streakReminderEnabled, setStreakReminderEnabled] = useState<boolean>(true);
  const [calendarSheetVisible, setCalendarSheetVisible] = useState<boolean>(false);

  useEffect(() => {
    AsyncStorage.getItem("@iness_meal_streak_reminder")
      .then((val) => {
        if (val !== null) setStreakReminderEnabled(val === "true");
      })
      .catch(() => {});
  }, []);

  const handleToggleStreakReminder = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const nextVal = !streakReminderEnabled;
    setStreakReminderEnabled(nextVal);
    await AsyncStorage.setItem("@iness_meal_streak_reminder", String(nextVal));
    if (nextVal) {
      Alert.alert(
        "Streak Protection Active 🔥",
        "We'll remind you at 8:30 PM if you haven't logged dinner so your daily streak stays protected!"
      );
    }
  };

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);
      const today = getTodayStr();
      const [res, trendsRes, streakRes] = await Promise.all([
        mealLogService.getMealHistory(),
        mealLogService.getWeeklyNutritionTrends(today),
        mealLogService.getUserStreakData(),
      ]);
      if (res && res.success && res.history) {
        setHistoryData(res.history);
      }
      if (trendsRes && trendsRes.success) {
        setTrendsData(trendsRes);
      }
      if (streakRes && streakRes.success) {
        setStreakData(streakRes);
      }
    } catch (error) {
      console.error("fetchHistory error:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory])
  );

  useEffect(() => {
    fetchHistory();

    const onMealLogged = () => {
      fetchHistory();
    };
    eventBus.on("meal-logged", onMealLogged);

    return () => {
      eventBus.off("meal-logged", onMealLogged);
    };
  }, [fetchHistory]);

  const handleDeleteMeal = (meal: MealLogItem) => {
    Alert.alert(
      "Delete Meal Log",
      `Are you sure you want to delete "${meal.mealName}" from ${meal.date}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            const res = await mealLogService.deleteMeal(meal._id);
            if (res.success) {
              eventBus.emit("meal-logged");
              fetchHistory();
            } else {
              Alert.alert("Error", res.message || "Failed to delete meal log");
            }
          },
        },
      ]
    );
  };

  // Build marked dates for Calendar
  const markedDates: Record<string, any> = {};
  Object.keys(historyData).forEach((dateKey) => {
    markedDates[dateKey] = {
      marked: true,
      dotColor: theme.colors.success || "#67C694",
    };
  });

  // Highlight selected date
  markedDates[selectedDate] = {
    ...(markedDates[selectedDate] || {}),
    selected: true,
    selectedColor: theme.colors.success || "#67C694",
    selectedTextColor: "#FFFFFF",
  };

  const selectedDayEntry = historyData[selectedDate] || {
    date: selectedDate,
    mealsCount: 0,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    meals: [],
  };

  const mealsForDate = selectedDayEntry.meals || [];

  const mealStoryCardRef = useRef<View>(null);
  const [sharingMealStory, setSharingMealStory] = useState(false);

  // Single Meal Expand, Modal, and Story Sharing states
  const [expandedMealIds, setExpandedMealIds] = useState<Record<string, boolean>>({});
  const [selectedMealForStory, setSelectedMealForStory] = useState<MealLogItem | null>(null);
  const [selectedMealForDetail, setSelectedMealForDetail] = useState<MealLogItem | null>(null);
  const [sharingSingleMealStory, setSharingSingleMealStory] = useState(false);
  const singleMealStoryCardRef = useRef<View>(null);

  const toggleExpandMeal = useCallback((mealId: string) => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
    setExpandedMealIds((prev) => ({
      ...prev,
      [mealId]: !prev[mealId],
    }));
  }, []);

  const handleShareSingleMealStory = async (meal: MealLogItem) => {
    if (sharingSingleMealStory) return;
    setSharingSingleMealStory(true);
    setSelectedMealForStory(meal);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (!singleMealStoryCardRef.current) {
        Alert.alert("Share Error", "Unable to capture meal image.");
        return;
      }
      const uri = await captureRef(singleMealStoryCardRef, {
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
        dialogTitle: `Share ${meal.mealName || "Meal"} Story`,
        UTI: "public.png",
      });
    } catch (err: any) {
      console.warn("handleShareSingleMealStory error:", err);
      Alert.alert("Share Failed", err?.message || "Could not share meal story card.");
    } finally {
      setSharingSingleMealStory(false);
    }
  };

  const handleShareMealStory = async () => {
    if (sharingMealStory) return;
    setSharingMealStory(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      if (!mealStoryCardRef.current) {
        Alert.alert("Share Error", "Unable to capture nutrition image.");
        return;
      }
      const uri = await captureRef(mealStoryCardRef, {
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
      console.warn("handleShareMealStory error:", err);
      Alert.alert("Share Failed", err?.message || "Could not share nutrition image.");
    } finally {
      setSharingMealStory(false);
    }
  };

  // 🔥 Streak & Gamification Computations
  const currentStreak = streakData?.currentStreak || 0;
  const longestStreak = streakData?.longestStreak || 0;

  let highProteinDays = 0;
  let cleanMealsTotal = 0;
  let breakfastMealsCount = 0;
  let photoMealsCount = 0;

  Object.values(historyData).forEach((entry) => {
    if ((entry.protein || 0) >= 100) highProteinDays++;
    (entry.meals || []).forEach((m) => {
      if ((m.healthScore || 0) >= 8) cleanMealsTotal++;
      if (m.mealType === "Breakfast") breakfastMealsCount++;
      if (m.imageUrl) photoMealsCount++;
    });
  });

  const milestoneBadges = [
    {
      id: "streak_7",
      title: "7-Day Iron Streak",
      desc: "Log daily meals for 7 consecutive days",
      icon: "fire",
      color: "#FF5722",
      unlocked: longestStreak >= 7 || currentStreak >= 7,
      progress: Math.min(Math.max(currentStreak, longestStreak), 7) / 7,
      progressLabel: `${Math.min(Math.max(currentStreak, longestStreak), 7)}/7 days`,
    },
    {
      id: "protein_champ",
      title: "Protein Champion",
      desc: "Hit 100g+ protein on 5 days",
      icon: "arm-flex",
      color: "#9747FF",
      unlocked: highProteinDays >= 5,
      progress: Math.min(highProteinDays, 5) / 5,
      progressLabel: `${Math.min(highProteinDays, 5)}/5 days`,
    },
    {
      id: "clean_eater",
      title: "Clean Eater",
      desc: "Log 10 meals with 8.0+ health score",
      icon: "food-apple",
      color: "#10B981",
      unlocked: cleanMealsTotal >= 10,
      progress: Math.min(cleanMealsTotal, 10) / 10,
      progressLabel: `${Math.min(cleanMealsTotal, 10)}/10 meals`,
    },
    {
      id: "early_bird",
      title: "Early Bird",
      desc: "Log 3 nutritious breakfasts",
      icon: "weather-sunset-up",
      color: "#F59E0B",
      unlocked: breakfastMealsCount >= 3,
      progress: Math.min(breakfastMealsCount, 3) / 3,
      progressLabel: `${Math.min(breakfastMealsCount, 3)}/3 breakfasts`,
    },
    {
      id: "photo_pro",
      title: "Plate Photographer",
      desc: "Analyze 5 meals with food photos",
      icon: "camera-iris",
      color: "#3B82F6",
      unlocked: photoMealsCount >= 5,
      progress: Math.min(photoMealsCount, 5) / 5,
      progressLabel: `${Math.min(photoMealsCount, 5)}/5 photos`,
    },
  ];

  const unlockedBadgesCount = milestoneBadges.filter((b) => b.unlocked).length;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <TouchableOpacity
          style={[
            styles.backBtn,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(0,0,0,0.05)",
            },
          ]}
          onPress={() => safeRouter.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]} numberOfLines={1}>
            Nutrition Diary & History
          </Text>
        </View>

        <View style={styles.headerRightActions}>
          {/* 🔥 Streak Counter Button - beside calendar, opens Habits & Streaks bottom sheet */}
          <TouchableOpacity
            style={[
              styles.streakHeaderBtn,
              {
                backgroundColor: isDark
                  ? "rgba(255, 107, 0, 0.16)"
                  : "rgba(255, 107, 0, 0.1)",
                borderColor: isDark
                  ? "rgba(255, 107, 0, 0.35)"
                  : "rgba(255, 107, 0, 0.25)",
              },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setBadgesModalVisible(true);
            }}
            activeOpacity={0.8}
            accessibilityLabel={`Active streak: ${currentStreak} days. Tap to open habits and streak details.`}
          >
            <Text style={{ fontSize: 14 }}>🔥</Text>
            <Text
              style={[
                styles.streakHeaderCount,
                { color: isDark ? "#FFA756" : "#E65100" },
              ]}
            >
              {currentStreak}
            </Text>
          </TouchableOpacity>

          {/* 📸 Add Meal Camera Button */}
          <TouchableOpacity
            style={[
              styles.calendarHeaderBtn,
              {
                backgroundColor: theme.colors.success || "#67C694",
                borderColor: theme.colors.success || "#67C694",
              },
            ]}
            onPress={handleLaunchMealLogCamera}
            activeOpacity={0.8}
            accessibilityLabel="Log meal with camera"
          >
            <Ionicons
              name="camera"
              size={18}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          {/* 📅 Calendar Button (Green theme shade) */}
          <TouchableOpacity
            style={[
              styles.calendarHeaderBtn,
              {
                backgroundColor: isDark
                  ? "rgba(103, 198, 148, 0.16)"
                  : "rgba(103, 198, 148, 0.12)",
                borderColor: isDark
                  ? "rgba(103, 198, 148, 0.35)"
                  : "rgba(103, 198, 148, 0.25)",
              },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setCalendarSheetVisible(true);
            }}
            activeOpacity={0.8}
            accessibilityLabel="Open calendar"
          >
            <Ionicons
              name="calendar-outline"
              size={19}
              color={theme.colors.success || "#67C694"}
            />
          </TouchableOpacity>

          {/* 📤 Story Share Button */}
          <TouchableOpacity
            style={[
              styles.calendarHeaderBtn,
              {
                backgroundColor: isDark
                  ? "rgba(151, 71, 255, 0.16)"
                  : "rgba(151, 71, 255, 0.12)",
                borderColor: isDark
                  ? "rgba(151, 71, 255, 0.35)"
                  : "rgba(151, 71, 255, 0.25)",
              },
            ]}
            onPress={handleShareMealStory}
            disabled={sharingMealStory}
            activeOpacity={0.8}
            accessibilityLabel="Share nutrition story"
          >
            {sharingMealStory ? (
              <ActivityIndicator size="small" color="#9747FF" />
            ) : (
              <Ionicons
                name="share-social-outline"
                size={18}
                color="#9747FF"
              />
            )}
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={mealsForDate}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 24) + 20,
        }}
        ListHeaderComponent={
          <View style={styles.listHeader}>


            {/* 📊 7-DAY MACRO & CALORIE TREND GRAPHS */}
            {trendsData && trendsData.dailySummaries && trendsData.dailySummaries.length > 0 && (
              <View
                style={[
                  styles.trendsCard,
                  {
                    backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.trendsHeaderRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MaterialCommunityIcons name="chart-bell-curve" size={18} color="#9747FF" />
                    <Text style={[styles.trendsCardTitle, { color: theme.colors.text }]}>
                      7-Day Nutrition Trends
                    </Text>
                  </View>
                  <View style={styles.trendsWeeklyAvgBadge}>
                    <Text style={styles.trendsWeeklyAvgLabel}>Weekly Avg:</Text>
                    <Text style={styles.trendsWeeklyAvgValue}>
                      {trendsData.weeklyAverageCalories} kcal
                    </Text>
                  </View>
                </View>

                {/* CALORIE BAR CHART */}
                <View style={styles.barChartContainer}>
                  {(() => {
                    const maxCal = Math.max(
                      ...trendsData.dailySummaries.map((d) => d.calories),
                      trendsData.weeklyAverageCalories,
                      1500
                    );
                    return (
                      <View style={styles.barsRow}>
                        {trendsData.dailySummaries.map((day) => {
                          const isSelected = selectedDate === day.date;
                          const barHeightPercent = Math.min(100, Math.max(6, (day.calories / maxCal) * 100));
                          const isOverAvg =
                            day.calories > trendsData.weeklyAverageCalories &&
                            trendsData.weeklyAverageCalories > 0;

                          return (
                            <TouchableOpacity
                              key={day.date}
                              style={styles.barCol}
                              onPress={() => {
                                Haptics.selectionAsync().catch(() => {});
                                setSelectedDate(day.date);
                              }}
                              activeOpacity={0.7}
                            >
                              <Text
                                style={[
                                  styles.barValueText,
                                  { color: isSelected ? (theme.colors.success || "#67C694") : theme.colors.textMuted },
                                ]}
                              >
                                {day.calories > 0
                                  ? day.calories >= 1000
                                    ? `${(day.calories / 1000).toFixed(1)}k`
                                    : day.calories
                                  : "-"}
                              </Text>
                              <View style={styles.barTrack}>
                                <View
                                  style={[
                                    styles.barFill,
                                    {
                                      height: `${barHeightPercent}%`,
                                      backgroundColor: isSelected
                                        ? (theme.colors.success || "#67C694")
                                        : isOverAvg
                                        ? "#F59E0B"
                                        : day.calories > 0
                                        ? isDark
                                          ? "rgba(151,71,255,0.6)"
                                          : "rgba(151,71,255,0.45)"
                                        : "transparent",
                                    },
                                  ]}
                                />
                              </View>
                              <View
                                style={[
                                  styles.dayLabelPill,
                                  isSelected && { backgroundColor: theme.colors.success || "#67C694" },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.barDayLabel,
                                    {
                                      color: isSelected ? "#FFF" : theme.colors.textSecondary,
                                      fontWeight: isSelected ? "700" : "500",
                                    },
                                  ]}
                                >
                                  {day.dayOfWeek}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })()}
                </View>

                {/* MACRO SPLIT MULTI-SEGMENT PROGRESS BAR */}
                <View style={styles.macroSplitSection}>
                  <View style={styles.macroSplitHeaderRow}>
                    <Text style={[styles.macroSplitTitle, { color: theme.colors.textSecondary }]}>
                      Weekly Macro Split
                    </Text>
                    <Text style={[styles.macroSplitSub, { color: theme.colors.textMuted }]}>
                      P: {trendsData.macroSplit.proteinPercent}% • C: {trendsData.macroSplit.carbsPercent}% • F: {trendsData.macroSplit.fatPercent}%
                    </Text>
                  </View>
                  <View style={styles.stackedBar}>
                    <View
                      style={[
                        styles.stackedSegment,
                        {
                          flex: Math.max(1, trendsData.macroSplit.proteinPercent),
                          backgroundColor: "#9747FF",
                          borderTopLeftRadius: 6,
                          borderBottomLeftRadius: 6,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.stackedSegment,
                        {
                          flex: Math.max(1, trendsData.macroSplit.carbsPercent),
                          backgroundColor: "#F59E0B",
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.stackedSegment,
                        {
                          flex: Math.max(1, trendsData.macroSplit.fatPercent),
                          backgroundColor: "#EC4899",
                          borderTopRightRadius: 6,
                          borderBottomRightRadius: 6,
                        },
                      ]}
                    />
                  </View>

                  {/* Legend Row */}
                  <View style={styles.macroLegendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: "#9747FF" }]} />
                      <Text style={[styles.legendText, { color: theme.colors.textSecondary }]}>
                        Protein ({trendsData.macroSplit.proteinPercent}%)
                      </Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: "#F59E0B" }]} />
                      <Text style={[styles.legendText, { color: theme.colors.textSecondary }]}>
                        Carbs ({trendsData.macroSplit.carbsPercent}%)
                      </Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: "#EC4899" }]} />
                      <Text style={[styles.legendText, { color: theme.colors.textSecondary }]}>
                        Fat ({trendsData.macroSplit.fatPercent}%)
                      </Text>
                    </View>
                  </View>
                </View>

                {/* ⭐ BEST & CLEANEST DAYS HIGHLIGHT */}
                {(trendsData.bestProteinDay || trendsData.cleanestDay) && (
                  <View style={styles.highlightPillsRow}>
                    {trendsData.bestProteinDay && (
                      <TouchableOpacity
                        style={[
                          styles.highlightPill,
                          {
                            backgroundColor: "rgba(151,71,255,0.12)",
                            borderColor: "rgba(151,71,255,0.3)",
                          },
                        ]}
                        onPress={() => {
                          if (trendsData.bestProteinDay) {
                            Haptics.selectionAsync().catch(() => {});
                            setSelectedDate(trendsData.bestProteinDay.date);
                          }
                        }}
                      >
                        <Text style={{ fontSize: 13 }}>💪</Text>
                        <View>
                          <Text style={[styles.highlightPillTitle, { color: "#9747FF" }]}>
                            Peak Protein Day
                          </Text>
                          <Text style={[styles.highlightPillSub, { color: theme.colors.textSecondary }]}>
                            {trendsData.bestProteinDay.protein}g ({trendsData.bestProteinDay.dayOfWeek})
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {trendsData.cleanestDay && (
                      <TouchableOpacity
                        style={[
                          styles.highlightPill,
                          {
                            backgroundColor: "rgba(16,185,129,0.12)",
                            borderColor: "rgba(16,185,129,0.3)",
                          },
                        ]}
                        onPress={() => {
                          if (trendsData.cleanestDay) {
                            Haptics.selectionAsync().catch(() => {});
                            setSelectedDate(trendsData.cleanestDay.date);
                          }
                        }}
                      >
                        <Text style={{ fontSize: 13 }}>🥗</Text>
                        <View>
                          <Text style={[styles.highlightPillTitle, { color: "#10B981" }]}>
                            Cleanest Eating Day
                          </Text>
                          <Text style={[styles.highlightPillSub, { color: theme.colors.textSecondary }]}>
                            Score {trendsData.cleanestDay.healthScore}/10 ({trendsData.cleanestDay.dayOfWeek})
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* Selected Date Summary Card */}
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    setCalendarSheetVisible(true);
                  }}
                  activeOpacity={0.7}
                  accessibilityLabel="Change date via calendar"
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={[styles.summaryDateText, { color: theme.colors.text }]}>
                      {selectedDate === getTodayStr()
                        ? "Today's Nutrition"
                        : new Date(selectedDate + "T12:00:00").toLocaleDateString(undefined, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                    </Text>
                    <Ionicons
                      name="calendar-outline"
                      size={15}
                      color={theme.colors.success || "#67C694"}
                    />
                  </View>
                  <Text style={[styles.summaryMealsCount, { color: theme.colors.textSecondary }]}>
                    {selectedDayEntry.mealsCount}{" "}
                    {selectedDayEntry.mealsCount === 1 ? "meal" : "meals"} logged
                  </Text>
                </TouchableOpacity>

                {/* Calorie badge & Story Share */}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={styles.calorieBadge}>
                    <Text style={styles.calorieBadgeNum}>
                      {selectedDayEntry.calories}
                    </Text>
                    <Text style={styles.calorieBadgeUnit}>kcal</Text>
                  </View>

                  <TouchableOpacity
                    onPress={handleShareMealStory}
                    disabled={sharingMealStory}
                    activeOpacity={0.8}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: isDark ? "rgba(103, 198, 148, 0.16)" : "rgba(103, 198, 148, 0.12)",
                      borderWidth: 1,
                      borderColor: isDark ? "rgba(103, 198, 148, 0.35)" : "rgba(103, 198, 148, 0.25)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                    accessibilityLabel="Share day nutrition story"
                  >
                    <Ionicons name="share-social-outline" size={17} color={theme.colors.success || "#67C694"} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Macro pills */}
              <View style={styles.macroPillsRow}>
                <View style={[styles.macroPill, { backgroundColor: "rgba(151,71,255,0.15)" }]}>
                  <Text style={[styles.macroPillLabel, { color: "#9747FF" }]}>Protein</Text>
                  <Text style={[styles.macroPillVal, { color: "#9747FF" }]}>
                    {selectedDayEntry.protein}g
                  </Text>
                </View>

                <View style={[styles.macroPill, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
                  <Text style={[styles.macroPillLabel, { color: "#F59E0B" }]}>Carbs</Text>
                  <Text style={[styles.macroPillVal, { color: "#F59E0B" }]}>
                    {selectedDayEntry.carbs}g
                  </Text>
                </View>

                <View style={[styles.macroPill, { backgroundColor: "rgba(236,72,153,0.15)" }]}>
                  <Text style={[styles.macroPillLabel, { color: "#EC4899" }]}>Fat</Text>
                  <Text style={[styles.macroPillVal, { color: "#EC4899" }]}>
                    {selectedDayEntry.fat}g
                  </Text>
                </View>

                <View style={[styles.macroPill, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
                  <Text style={[styles.macroPillLabel, { color: "#10B981" }]}>Fiber</Text>
                  <Text style={[styles.macroPillVal, { color: "#10B981" }]}>
                    {selectedDayEntry.fiber}g
                  </Text>
                </View>
              </View>
            </View>

            <Text style={[styles.listSectionHeading, { color: theme.colors.text }]}>
              Logged Meals ({mealsForDate.length})
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const isExpanded = !!expandedMealIds[item._id];
          const isSharingThisMeal = sharingSingleMealStory && selectedMealForStory?._id === item._id;

          return (
            <View
              style={[
                styles.mealCard,
                {
                  backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                  borderColor: isExpanded ? (theme.colors.secondPrimary || "#9747FF") : theme.colors.border,
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => toggleExpandMeal(item._id)}
                style={styles.mealCardHeader}
              >
                {/* Photo Thumbnail */}
                {item.imageUrl ? (
                  <TouchableOpacity
                    style={styles.mealThumbWrapper}
                    onPress={() =>
                      setSelectedImageForViewer({
                        uri: item.imageUrl,
                        title: item.mealName,
                      })
                    }
                    activeOpacity={0.85}
                    accessibilityLabel="Tap to view full screen food photo"
                  >
                    <ExpoImage
                      source={{ uri: item.imageUrl }}
                      style={styles.mealThumb}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={200}
                    />
                    <View style={styles.thumbZoomBadge}>
                      <Ionicons name="expand" size={10} color="#FFF" />
                    </View>
                  </TouchableOpacity>
                ) : (
                  <View
                    style={[
                      styles.mealThumbPlaceholder,
                      { backgroundColor: theme.colors.backgroundSecondary },
                    ]}
                  >
                    <MaterialCommunityIcons name="food-apple" size={24} color="#9747FF" />
                  </View>
                )}

                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={styles.mealTitleRow}>
                    <Text
                      style={[styles.mealItemName, { color: theme.colors.text }]}
                      numberOfLines={1}
                    >
                      {item.mealName}
                    </Text>

                    {/* Action buttons: Share Story Icon, Expand Icon, Delete Icon */}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => handleShareSingleMealStory(item)}
                        style={styles.mealActionBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        disabled={isSharingThisMeal}
                        accessibilityLabel="Share meal story"
                      >
                        {isSharingThisMeal ? (
                          <ActivityIndicator size="small" color="#10B981" />
                        ) : (
                          <Ionicons name="share-social-outline" size={17} color="#10B981" />
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => toggleExpandMeal(item._id)}
                        style={styles.mealActionBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={isExpanded ? "Collapse meal details" : "Expand meal details"}
                      >
                        <Ionicons
                          name={isExpanded ? "chevron-up" : "chevron-down"}
                          size={18}
                          color={theme.colors.textSecondary}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleDeleteMeal(item)}
                        style={styles.deleteBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel="Delete meal"
                      >
                        <Ionicons name="trash-outline" size={16} color="#F44336" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.mealMetaRow}>
                    <View
                      style={[
                        styles.mealTypeTag,
                        {
                          backgroundColor: isDark
                            ? "rgba(151,71,255,0.2)"
                            : "rgba(151,71,255,0.1)",
                        },
                      ]}
                    >
                      <Text style={styles.mealTypeTagText}>{item.mealType}</Text>
                    </View>
                    <Text style={[styles.mealTimeText, { color: theme.colors.textMuted }]}>
                      {item.time || "Logged"}
                    </Text>
                    <Text style={[styles.mealCalText, { color: theme.colors.text }]}>
                      • {item.calories} kcal
                    </Text>
                  </View>

                  {/* Macro summary line */}
                  <Text style={[styles.macroSummaryLine, { color: theme.colors.textSecondary }]}>
                    P: {item.protein}g • C: {item.carbs}g • F: {item.fat}g • Fib: {item.fiber}g
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Dietary & Allergen Safety Guardrails */}
              {((item.dietaryTags && item.dietaryTags.length > 0) ||
                (item.allergenAlerts && item.allergenAlerts.length > 0)) && (
                <View style={styles.historyGuardrailsRow}>
                  {item.dietaryTags?.map((tag, tIdx) => (
                    <View key={`diet-${tIdx}`} style={styles.historyDietaryPill}>
                      <Text style={styles.historyDietaryPillText}>🌱 {tag}</Text>
                    </View>
                  ))}
                  {item.allergenAlerts?.map((alert, aIdx) => (
                    <View key={`alert-${aIdx}`} style={styles.historyAllergenPill}>
                      <Ionicons name="warning" size={10} color="#D97706" style={{ marginRight: 3 }} />
                      <Text style={styles.historyAllergenPillText}>{alert}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* EXPANDED SECTION */}
              {isExpanded && (
                <View style={styles.expandedMealDetails}>
                  {/* Health score row */}
                  {item.healthScore ? (
                    <View style={styles.expandedHealthBadgeRow}>
                      <View style={styles.expandedHealthScoreBadge}>
                        <Ionicons name="shield-checkmark" size={13} color="#10B981" />
                        <Text style={styles.expandedHealthScoreText}>
                          Health Score: {item.healthScore}/10
                        </Text>
                      </View>
                      {item.confidence ? (
                        <Text style={[styles.expandedConfidenceText, { color: theme.colors.textMuted }]}>
                          Confidence: {item.confidence}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Detailed 4-Macro Grid */}
                  <View style={styles.expandedMacroGrid}>
                    <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(151,71,255,0.12)" : "rgba(151,71,255,0.08)", borderColor: "rgba(151,71,255,0.25)" }]}>
                      <Text style={[styles.expandedMacroValue, { color: "#9747FF" }]}>{item.protein}g</Text>
                      <Text style={styles.expandedMacroLabel}>Protein</Text>
                    </View>
                    <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(245,158,11,0.12)" : "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.25)" }]}>
                      <Text style={[styles.expandedMacroValue, { color: "#F59E0B" }]}>{item.carbs}g</Text>
                      <Text style={styles.expandedMacroLabel}>Carbs</Text>
                    </View>
                    <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(236,72,153,0.12)" : "rgba(236,72,153,0.08)", borderColor: "rgba(236,72,153,0.25)" }]}>
                      <Text style={[styles.expandedMacroValue, { color: "#EC4899" }]}>{item.fat}g</Text>
                      <Text style={styles.expandedMacroLabel}>Fat</Text>
                    </View>
                    <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(16,185,129,0.12)" : "rgba(16,185,129,0.08)", borderColor: "rgba(16,185,129,0.25)" }]}>
                      <Text style={[styles.expandedMacroValue, { color: "#10B981" }]}>{item.fiber}g</Text>
                      <Text style={styles.expandedMacroLabel}>Fiber</Text>
                    </View>
                  </View>

                  {/* Itemized ingredients breakdown */}
                  {item.ingredients && item.ingredients.length > 0 && (
                    <View style={styles.expandedIngredientsBox}>
                      <Text style={[styles.expandedSectionSubhead, { color: theme.colors.textSecondary }]}>
                        Ingredients Breakdown:
                      </Text>
                      <View style={styles.expandedIngredientsList}>
                        {item.ingredients.map((ing, i) => (
                          <View
                            key={i}
                            style={[
                              styles.expandedIngredientRow,
                              {
                                backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
                                borderColor: theme.colors.border,
                              },
                            ]}
                          >
                            <Text style={[styles.expandedIngName, { color: theme.colors.text }]}>
                              • {ing.name}
                            </Text>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                              {ing.quantity ? (
                                <Text style={[styles.expandedIngQty, { color: theme.colors.textMuted }]}>
                                  {ing.quantity}
                                </Text>
                              ) : null}
                              {ing.calories ? (
                                <Text style={[styles.expandedIngCal, { color: "#9747FF" }]}>
                                  {ing.calories} kcal
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* Notes if any */}
                  {item.notes ? (
                    <View style={styles.expandedNotesBox}>
                      <Text style={[styles.expandedNotesText, { color: theme.colors.textSecondary }]}>
                        📝 {item.notes}
                      </Text>
                    </View>
                  ) : null}

                  {/* Expanded Action Buttons (Share Story & Open Modal) */}
                  <View style={styles.expandedActionsRow}>
                    <TouchableOpacity
                      style={styles.expandedSharePill}
                      onPress={() => handleShareSingleMealStory(item)}
                      disabled={isSharingThisMeal}
                      activeOpacity={0.85}
                      accessibilityLabel="Share meal story"
                    >
                      <LinearGradient
                        colors={["#10B981", "#059669"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.expandedSharePillGrad}
                      >
                        {isSharingThisMeal ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <Ionicons name="share-social" size={14} color="#FFF" />
                        )}
                        <Text style={styles.expandedSharePillText}>
                          {isSharingThisMeal ? "Preparing..." : "Share Meal Story 📸"}
                        </Text>
                      </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.expandedModalPill,
                        {
                          backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      onPress={() => setSelectedMealForDetail(item)}
                      activeOpacity={0.85}
                      accessibilityLabel="Open meal details modal"
                    >
                      <Ionicons name="open-outline" size={14} color={theme.colors.text} />
                      <Text style={[styles.expandedModalPillText, { color: theme.colors.text }]}>
                        Detail View
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Collapsed Ingredients pills if not expanded */}
              {!isExpanded && item.ingredients && item.ingredients.length > 0 && (
                <View style={styles.ingredientsPillsBox}>
                  {item.ingredients.slice(0, 3).map((ing, i) => (
                    <View
                      key={i}
                      style={[
                        styles.ingredientPill,
                        { backgroundColor: theme.colors.backgroundSecondary },
                      ]}
                    >
                      <Text style={[styles.ingredientPillText, { color: theme.colors.textSecondary }]}>
                        {ing.name} {ing.quantity ? `(${ing.quantity})` : ""}
                      </Text>
                    </View>
                  ))}
                  {item.ingredients.length > 3 && (
                    <TouchableOpacity
                      onPress={() => toggleExpandMeal(item._id)}
                      style={[
                        styles.ingredientPill,
                        { backgroundColor: isDark ? "rgba(151,71,255,0.2)" : "rgba(151,71,255,0.1)" },
                      ]}
                    >
                      <Text style={[styles.ingredientPillText, { color: "#9747FF", fontWeight: "700" }]}>
                        +{item.ingredients.length - 3} more
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color="#9747FF" />
            </View>
          ) : (
            <View
              style={[
                styles.emptyBox,
                {
                  backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="silverware-fork-knife"
                size={36}
                color={theme.colors.textMuted}
              />
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
                No meals logged on this date
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
                Snap a meal picture with Iness AI to analyze calories and macros.
              </Text>
              <TouchableOpacity
                style={[styles.emptyActionBtn, { backgroundColor: theme.colors.success || "#67C694" }]}
                onPress={handleLaunchMealLogCamera}
              >
                <Ionicons name="camera" size={16} color="#FFF" />
                <Text style={styles.emptyActionBtnText}>Log a Meal with Camera</Text>
              </TouchableOpacity>
            </View>
          )
        }
      />

      {/* Meal Log Modal */}
      <MealLogFlowModal
        visible={logModalVisible}
        onClose={() => {
          setLogModalVisible(false);
          setPendingMealImage(null);
        }}
        onMealSaved={fetchHistory}
        initialImageUri={pendingMealImage?.uri}
        initialBase64={pendingMealImage?.base64 || undefined}
        autoAnalyze={!!pendingMealImage}
      />

      {/* Full-Screen High-Res Photo Viewer Modal */}
      <Modal
        visible={!!selectedImageForViewer}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setSelectedImageForViewer(null)}
      >
        <View style={styles.viewerContainer}>
          <SafeAreaView edges={["top"]} style={styles.viewerHeaderSafeArea}>
            <View style={styles.viewerHeader}>
              <TouchableOpacity
                style={styles.viewerCloseBtn}
                onPress={() => setSelectedImageForViewer(null)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.viewerTitleBox}>
                <Text style={styles.viewerTitleText} numberOfLines={1}>
                  {selectedImageForViewer?.title || "Meal Photo"}
                </Text>
                <Text style={styles.viewerSubtitleText}>
                  Pinch to zoom • Drag to pan
                </Text>
              </View>

              <View style={{ width: 36 }} />
            </View>
          </SafeAreaView>

          {selectedImageForViewer && (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.viewerScrollContent}
              maximumZoomScale={4}
              minimumZoomScale={1}
              centerContent={true}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              bouncesZoom={true}
            >
              <ExpoImage
                source={{ uri: selectedImageForViewer.uri }}
                style={styles.viewerImage}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* 📅 CALENDAR BOTTOM SHEET MODAL */}
      <Modal
        visible={calendarSheetVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setCalendarSheetVisible(false)}
      >
        <TouchableOpacity
          style={styles.calendarModalOverlay}
          activeOpacity={1}
          onPress={() => setCalendarSheetVisible(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.calendarModalCard,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
                paddingBottom: Math.max(insets.bottom, 20) + 12,
              },
            ]}
          >
            {/* Modal Drag Handle */}
            <View style={styles.modalDragHandle} />

            {/* Modal Header */}
            <View style={styles.calendarModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.calendarModalTitle, { color: theme.colors.text }]}>
                  Select Date 📅
                </Text>
                <Text style={[styles.calendarModalSub, { color: theme.colors.textSecondary }]}>
                  {selectedDate === getTodayStr()
                    ? "Currently viewing today"
                    : `Viewing ${new Date(selectedDate + "T12:00:00").toLocaleDateString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}`}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.badgesCloseBtn,
                  {
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(0,0,0,0.05)",
                  },
                ]}
                onPress={() => setCalendarSheetVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={18} color={theme.colors.text} />
              </TouchableOpacity>
            </View>

            {/* Quick jump to Today button if a past/future date is chosen */}
            {selectedDate !== getTodayStr() && (
              <TouchableOpacity
                style={[
                  styles.todayJumpBtn,
                  {
                    backgroundColor: isDark
                      ? "rgba(103, 198, 148, 0.16)"
                      : "rgba(103, 198, 148, 0.08)",
                    borderColor: "rgba(103, 198, 148, 0.3)",
                  },
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  setSelectedDate(getTodayStr());
                  setCalendarSheetVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="today-outline"
                  size={14}
                  color={theme.colors.success || "#67C694"}
                />
                <Text
                  style={[
                    styles.todayJumpBtnText,
                    { color: theme.colors.success || "#67C694" },
                  ]}
                >
                  Jump to Today
                </Text>
              </TouchableOpacity>
            )}

            {/* Calendar inside Bottom Sheet */}
            <View
              style={[
                styles.sheetCalendarWrapper,
                {
                  backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Calendar
                current={selectedDate}
                onDayPress={(day: any) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  setSelectedDate(day.dateString);
                  setCalendarSheetVisible(false);
                }}
                markedDates={markedDates}
                theme={{
                  calendarBackground: "transparent",
                  textSectionTitleColor: theme.colors.textSecondary,
                  selectedDayBackgroundColor: theme.colors.success || "#67C694",
                  selectedDayTextColor: "#ffffff",
                  todayTextColor: theme.colors.success || "#67C694",
                  dayTextColor: theme.colors.text,
                  textDisabledColor: theme.colors.textMuted,
                  dotColor: theme.colors.success || "#67C694",
                  selectedDotColor: "#ffffff",
                  arrowColor: theme.colors.success || "#67C694",
                  monthTextColor: theme.colors.text,
                  indicatorColor: theme.colors.success || "#67C694",
                  textDayFontWeight: "600",
                  textMonthFontWeight: "700",
                  textDayHeaderFontWeight: "600",
                  textDayFontSize: 14,
                  textMonthFontSize: 16,
                  textDayHeaderFontSize: 12,
                }}
              />
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* 🏆 MILESTONE BADGES & MIDNIGHT STREAK REMINDERS MODAL */}
      <Modal
        visible={badgesModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setBadgesModalVisible(false)}
      >
        <View style={styles.badgesModalOverlay}>
          <View
            style={[
              styles.badgesModalCard,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
                paddingBottom: Math.max(insets.bottom, 20) + 12,
              },
            ]}
          >
            {/* Modal Handle */}
            <View style={styles.modalDragHandle} />

            {/* Modal Header */}
            <View style={styles.badgesModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.badgesModalTitle, { color: theme.colors.text }]}>
                  Habits & Streaks 🏆
                </Text>
                <Text style={[styles.badgesModalSub, { color: theme.colors.textSecondary }]}>
                  {unlockedBadgesCount} of {milestoneBadges.length} milestone badges unlocked
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.badgesCloseBtn,
                  {
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(0,0,0,0.05)",
                  },
                ]}
                onPress={() => setBadgesModalVisible(false)}
              >
                <Ionicons name="close" size={18} color={theme.colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: SCREEN_HEIGHT * 0.65 }}>
              {/* STREAK HERO BANNER */}
              <LinearGradient
                colors={["#FF5722", "#F43F5E"]}
                style={styles.streakHeroBanner}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.streakHeroRow}>
                  <View>
                    <Text style={styles.streakHeroLabel}>ACTIVE LOGGING STREAK</Text>
                    <Text style={styles.streakHeroCount}>{currentStreak} Days</Text>
                    <Text style={styles.streakHeroSub}>Personal Best: {longestStreak} Days</Text>
                  </View>
                  <Text style={{ fontSize: 44 }}>🔥</Text>
                </View>
              </LinearGradient>

              {/* ⏰ SMART MIDNIGHT STREAK REMINDER CARD */}
              <View
                style={[
                  styles.reminderBox,
                  {
                    backgroundColor: theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.reminderContentLeft}>
                  <Ionicons name="notifications-circle" size={26} color="#9747FF" />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.reminderTitle, { color: theme.colors.text }]}>
                      Midnight Streak Protection
                    </Text>
                    <Text style={[styles.reminderSub, { color: theme.colors.textSecondary }]}>
                      Get an 8:30 PM reminder if you haven't snapped dinner yet so your streak stays protected.
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={[
                    styles.reminderToggleBtn,
                    {
                      backgroundColor: streakReminderEnabled
                        ? "#9747FF"
                        : isDark
                        ? "rgba(255,255,255,0.1)"
                        : "rgba(0,0,0,0.1)",
                    },
                  ]}
                  onPress={handleToggleStreakReminder}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.reminderToggleText,
                      { color: streakReminderEnabled ? "#FFF" : theme.colors.textMuted },
                    ]}
                  >
                    {streakReminderEnabled ? "ON" : "OFF"}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* BADGES LIST */}
              <Text style={[styles.badgesSectionHeading, { color: theme.colors.text }]}>
                Milestone Achievements
              </Text>

              <View style={styles.badgesList}>
                {milestoneBadges.map((badge) => (
                  <View
                    key={badge.id}
                    style={[
                      styles.badgeCard,
                      {
                        backgroundColor: theme.colors.backgroundSecondary,
                        borderColor: badge.unlocked ? badge.color : theme.colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.badgeIconCircle,
                        {
                          backgroundColor: badge.unlocked
                            ? `${badge.color}25`
                            : isDark
                            ? "rgba(255,255,255,0.05)"
                            : "rgba(0,0,0,0.04)",
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={badge.icon as any}
                        size={24}
                        color={badge.unlocked ? badge.color : theme.colors.textMuted}
                      />
                    </View>

                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={styles.badgeTitleRow}>
                        <Text style={[styles.badgeTitleText, { color: theme.colors.text }]}>
                          {badge.title}
                        </Text>
                        {badge.unlocked ? (
                          <View style={[styles.unlockedPill, { backgroundColor: `${badge.color}20` }]}>
                            <Ionicons name="checkmark-circle" size={10} color={badge.color} />
                            <Text style={[styles.unlockedPillText, { color: badge.color }]}>
                              Unlocked
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.progressRatioText, { color: theme.colors.textMuted }]}>
                            {badge.progressLabel}
                          </Text>
                        )}
                      </View>
                      <Text style={[styles.badgeDescText, { color: theme.colors.textSecondary }]}>
                        {badge.desc}
                      </Text>

                      {/* Progress Bar if locked */}
                      {!badge.unlocked && (
                        <View style={styles.badgeProgressTrack}>
                          <View
                            style={[
                              styles.badgeProgressFill,
                              {
                                width: `${Math.round(badge.progress * 100)}%`,
                                backgroundColor: badge.color,
                              },
                            ]}
                          />
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 🍲 MEAL DETAIL MODAL */}
      <Modal
        visible={!!selectedMealForDetail}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSelectedMealForDetail(null)}
      >
        <TouchableOpacity
          style={styles.calendarModalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedMealForDetail(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.mealDetailModalCard,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
                paddingBottom: Math.max(insets.bottom, 20) + 12,
              },
            ]}
          >
            <View style={styles.modalDragHandle} />

            {/* Modal Header */}
            <View style={styles.mealDetailModalHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={[styles.mealDetailModalTitle, { color: theme.colors.text }]} numberOfLines={1}>
                    {selectedMealForDetail?.mealName || "Meal Details"}
                  </Text>
                  <View style={[styles.mealTypeTag, { backgroundColor: isDark ? "rgba(151,71,255,0.2)" : "rgba(151,71,255,0.1)" }]}>
                    <Text style={styles.mealTypeTagText}>{selectedMealForDetail?.mealType}</Text>
                  </View>
                </View>
                <Text style={[styles.mealDetailModalSub, { color: theme.colors.textSecondary }]}>
                  {selectedMealForDetail?.time || "Logged"} • {selectedMealForDetail?.calories || 0} kcal
                </Text>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {/* Story Share Icon in Modal Header */}
                <TouchableOpacity
                  style={[styles.modalShareHeaderBtn, { backgroundColor: isDark ? "rgba(16,185,129,0.2)" : "rgba(16,185,129,0.1)" }]}
                  onPress={() => {
                    if (selectedMealForDetail) {
                      handleShareSingleMealStory(selectedMealForDetail);
                    }
                  }}
                  disabled={sharingSingleMealStory}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Share meal story"
                >
                  {sharingSingleMealStory ? (
                    <ActivityIndicator size="small" color="#10B981" />
                  ) : (
                    <Ionicons name="share-social-outline" size={19} color="#10B981" />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.badgesCloseBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)" }]}
                  onPress={() => setSelectedMealForDetail(null)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={18} color={theme.colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: Dimensions.get("window").height * 0.65 }}>
              {/* Optional Photo */}
              {selectedMealForDetail?.imageUrl ? (
                <View style={styles.mealDetailPhotoContainer}>
                  <ExpoImage
                    source={{ uri: selectedMealForDetail.imageUrl }}
                    style={styles.mealDetailPhoto}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                </View>
              ) : null}

              {/* Health Score Pill */}
              {selectedMealForDetail?.healthScore ? (
                <View style={styles.detailHealthScoreBox}>
                  <Ionicons name="shield-checkmark" size={16} color="#10B981" />
                  <Text style={styles.detailHealthScoreText}>
                    Diet Health Score: {selectedMealForDetail.healthScore}/10
                  </Text>
                </View>
              ) : null}

              {/* 4 Macros Cards */}
              <View style={styles.expandedMacroGrid}>
                <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(151,71,255,0.12)" : "rgba(151,71,255,0.08)", borderColor: "rgba(151,71,255,0.25)" }]}>
                  <Text style={[styles.expandedMacroValue, { color: "#9747FF" }]}>{selectedMealForDetail?.protein || 0}g</Text>
                  <Text style={styles.expandedMacroLabel}>Protein</Text>
                </View>
                <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(245,158,11,0.12)" : "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.25)" }]}>
                  <Text style={[styles.expandedMacroValue, { color: "#F59E0B" }]}>{selectedMealForDetail?.carbs || 0}g</Text>
                  <Text style={styles.expandedMacroLabel}>Carbs</Text>
                </View>
                <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(236,72,153,0.12)" : "rgba(236,72,153,0.08)", borderColor: "rgba(236,72,153,0.25)" }]}>
                  <Text style={[styles.expandedMacroValue, { color: "#EC4899" }]}>{selectedMealForDetail?.fat || 0}g</Text>
                  <Text style={styles.expandedMacroLabel}>Fat</Text>
                </View>
                <View style={[styles.expandedMacroCard, { backgroundColor: isDark ? "rgba(16,185,129,0.12)" : "rgba(16,185,129,0.08)", borderColor: "rgba(16,185,129,0.25)" }]}>
                  <Text style={[styles.expandedMacroValue, { color: "#10B981" }]}>{selectedMealForDetail?.fiber || 0}g</Text>
                  <Text style={styles.expandedMacroLabel}>Fiber</Text>
                </View>
              </View>

              {/* Ingredients */}
              {selectedMealForDetail?.ingredients && selectedMealForDetail.ingredients.length > 0 && (
                <View style={{ marginTop: 14 }}>
                  <Text style={[styles.expandedSectionSubhead, { color: theme.colors.textSecondary, marginBottom: 8 }]}>
                    Ingredients & Portions:
                  </Text>
                  {selectedMealForDetail.ingredients.map((ing, i) => (
                    <View
                      key={i}
                      style={[
                        styles.expandedIngredientRow,
                        {
                          backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.expandedIngName, { color: theme.colors.text }]}>
                        {ing.name}
                      </Text>
                      <Text style={[styles.expandedIngQty, { color: theme.colors.textMuted }]}>
                        {ing.quantity || ""} {ing.calories ? `(${ing.calories} kcal)` : ""}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Dietary Tags & Allergens */}
              {((selectedMealForDetail?.dietaryTags && selectedMealForDetail.dietaryTags.length > 0) ||
                (selectedMealForDetail?.allergenAlerts && selectedMealForDetail.allergenAlerts.length > 0)) && (
                <View style={[styles.historyGuardrailsRow, { marginTop: 12 }]}>
                  {selectedMealForDetail?.dietaryTags?.map((tag, tIdx) => (
                    <View key={`modal-diet-${tIdx}`} style={styles.historyDietaryPill}>
                      <Text style={styles.historyDietaryPillText}>🌱 {tag}</Text>
                    </View>
                  ))}
                  {selectedMealForDetail?.allergenAlerts?.map((alert, aIdx) => (
                    <View key={`modal-alert-${aIdx}`} style={styles.historyAllergenPill}>
                      <Ionicons name="warning" size={10} color="#D97706" style={{ marginRight: 3 }} />
                      <Text style={styles.historyAllergenPillText}>{alert}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Notes */}
              {selectedMealForDetail?.notes ? (
                <View style={[styles.expandedNotesBox, { marginTop: 12 }]}>
                  <Text style={[styles.expandedNotesText, { color: theme.colors.textSecondary }]}>
                    📝 {selectedMealForDetail.notes}
                  </Text>
                </View>
              ) : null}

              {/* Primary Story Share CTA Button at Bottom */}
              <TouchableOpacity
                style={{ marginTop: 20, borderRadius: 14, overflow: "hidden" }}
                onPress={() => {
                  if (selectedMealForDetail) {
                    handleShareSingleMealStory(selectedMealForDetail);
                  }
                }}
                disabled={sharingSingleMealStory}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#10B981", "#059669"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    paddingVertical: 14,
                  }}
                >
                  {sharingSingleMealStory ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Ionicons name="share-social" size={18} color="#FFF" />
                  )}
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFF" }}>
                    {sharingSingleMealStory ? "Creating Story Card..." : "Share Meal Story 📸"}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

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
          ref={mealStoryCardRef}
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
              <Text style={styles.storyCalorieNumber}>{selectedDayEntry.calories}</Text>
              <Text style={styles.storyCalorieLabel}>KCAL INTAKE</Text>
            </View>
            <Text style={styles.storyCompletedTitle}>NUTRITION TARGETS 🥗</Text>
            <Text style={styles.storyCompletedSubtitle}>
              {selectedDayEntry.mealsCount} {selectedDayEntry.mealsCount === 1 ? "meal" : "meals"} logged • {selectedDate}
            </Text>
          </View>

          {/* Macro Breakdown Grid */}
          <View style={styles.storyMacroGrid}>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(151,71,255,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#9747FF" }]}>{selectedDayEntry.protein}g</Text>
              <Text style={styles.storyMacroLbl}>PROTEIN</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#F59E0B" }]}>{selectedDayEntry.carbs}g</Text>
              <Text style={styles.storyMacroLbl}>CARBS</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(236,72,153,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#EC4899" }]}>{selectedDayEntry.fat}g</Text>
              <Text style={styles.storyMacroLbl}>FAT</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#10B981" }]}>{selectedDayEntry.fiber}g</Text>
              <Text style={styles.storyMacroLbl}>FIBER</Text>
            </View>
          </View>

          {/* Streak Tag */}
          <View style={styles.storyCoachBox}>
            <Text style={styles.storyCoachTitle}>LOGGING STREAK</Text>
            <Text style={styles.storyCoachText}>
              🔥 {currentStreak} Consecutive Days Logged
            </Text>
          </View>

          {/* Footer */}
          <View style={styles.storyFooter}>
            <Text style={styles.storyFooterText}>INESS FITNESS • AI NUTRITION & MACROS</Text>
          </View>
        </View>
      </View>

      {/* Hidden Off-Screen Story Card for Single Meal Sharing */}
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
          ref={singleMealStoryCardRef}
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
              <Text style={[styles.storyTypePillText, { color: "#6EE7B7" }]}>
                {selectedMealForStory?.mealType?.toUpperCase() || "MEAL"}
              </Text>
            </View>
          </View>

          {/* Center Content */}
          <View style={styles.storyCenterContainer}>
            {selectedMealForStory?.imageUrl ? (
              <View style={styles.singleMealStoryHeroBox}>
                <Image
                  source={{ uri: selectedMealForStory.imageUrl }}
                  style={styles.singleMealStoryHeroImg}
                  resizeMode="cover"
                />
              </View>
            ) : (
              <View style={styles.storyCalorieRing}>
                <Text style={styles.storyCalorieNumber}>{selectedMealForStory?.calories || 0}</Text>
                <Text style={styles.storyCalorieLabel}>KCAL</Text>
              </View>
            )}

            <Text style={styles.storyCompletedTitle} numberOfLines={1}>
              {selectedMealForStory?.mealName || "Healthy Fuel 🥗"}
            </Text>
            <Text style={styles.storyCompletedSubtitle}>
              {selectedMealForStory?.calories || 0} kcal • {selectedMealForStory?.time || "Today"}
            </Text>
          </View>

          {/* Macro Breakdown Grid */}
          <View style={styles.storyMacroGrid}>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(151,71,255,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#9747FF" }]}>{selectedMealForStory?.protein || 0}g</Text>
              <Text style={styles.storyMacroLbl}>PROTEIN</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#F59E0B" }]}>{selectedMealForStory?.carbs || 0}g</Text>
              <Text style={styles.storyMacroLbl}>CARBS</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(236,72,153,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#EC4899" }]}>{selectedMealForStory?.fat || 0}g</Text>
              <Text style={styles.storyMacroLbl}>FAT</Text>
            </View>
            <View style={[styles.storyMacroItem, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
              <Text style={[styles.storyMacroVal, { color: "#10B981" }]}>{selectedMealForStory?.fiber || 0}g</Text>
              <Text style={styles.storyMacroLbl}>FIBER</Text>
            </View>
          </View>

          {/* Health Score / Streak Tag */}
          <View style={styles.storyCoachBox}>
            <Text style={styles.storyCoachTitle}>
              {selectedMealForStory?.healthScore ? "NUTRITION QUALITY" : "DAILY FUEL"}
            </Text>
            <Text style={styles.storyCoachText}>
              {selectedMealForStory?.healthScore
                ? `✨ Health Score: ${selectedMealForStory.healthScore}/10 Clean Nutrition`
                : `🔥 ${currentStreak} Consecutive Days Logged`}
            </Text>
          </View>

          {/* Footer */}
          <View style={styles.storyFooter}>
            <Text style={styles.storyFooterText}>INESS FITNESS • FUEL YOUR AMBITION</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleBox: {
    flex: 1,
    marginHorizontal: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  streakHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    gap: 4,
  },
  streakHeaderCount: {
    fontSize: 13,
    fontWeight: "800",
  },
  calendarHeaderBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#9747FF",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  calendarModalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  calendarModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  calendarModalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  calendarModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  todayJumpBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  todayJumpBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#9747FF",
  },
  sheetCalendarWrapper: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 8,
    overflow: "hidden",
  },
  listHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 14,
  },
  calendarCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 10,
    overflow: "hidden",
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryDateText: {
    fontSize: 16,
    fontWeight: "800",
  },
  summaryMealsCount: {
    fontSize: 12,
    marginTop: 2,
  },
  calorieBadge: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
    backgroundColor: "#9747FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  calorieBadgeNum: {
    color: "#FFF",
    fontSize: 18,
    fontWeight: "800",
  },
  calorieBadgeUnit: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 10,
    fontWeight: "700",
  },
  macroPillsRow: {
    flexDirection: "row",
    gap: 8,
  },
  macroPill: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: "center",
  },
  macroPillLabel: {
    fontSize: 10,
    fontWeight: "700",
  },
  macroPillVal: {
    fontSize: 13,
    fontWeight: "800",
    marginTop: 2,
  },
  listSectionHeading: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 4,
  },
  mealCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  mealCardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  mealThumb: {
    width: 60,
    height: 60,
    borderRadius: 12,
  },
  mealThumbPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  mealTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mealItemName: {
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },
  deleteBtn: {
    padding: 4,
  },
  mealMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  mealTypeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  mealTypeTagText: {
    color: "#9747FF",
    fontSize: 10,
    fontWeight: "700",
  },
  mealTimeText: {
    fontSize: 11,
  },
  mealCalText: {
    fontSize: 11,
    fontWeight: "700",
  },
  macroSummaryLine: {
    fontSize: 11,
    marginTop: 3,
  },
  ingredientsPillsBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(128,128,128,0.2)",
  },
  ingredientPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ingredientPillText: {
    fontSize: 10,
    fontWeight: "500",
  },
  historyGuardrailsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 6,
  },
  historyDietaryPill: {
    backgroundColor: "rgba(16,185,129,0.12)",
    borderColor: "rgba(16,185,129,0.3)",
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  historyDietaryPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
  },
  historyAllergenPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(245,158,11,0.14)",
    borderColor: "rgba(245,158,11,0.35)",
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  historyAllergenPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#B45309",
  },
  emptyBox: {
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: "center",
    maxWidth: 260,
    lineHeight: 16,
  },
  emptyActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 6,
  },
  emptyActionBtnText: {
    color: "#FFF",
    fontSize: 13,
    fontWeight: "700",
  },
  mealThumbWrapper: {
    position: "relative",
  },
  thumbZoomBadge: {
    position: "absolute",
    bottom: 3,
    right: 3,
    backgroundColor: "rgba(0,0,0,0.65)",
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  // Full-Screen Image Viewer
  viewerContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  viewerHeaderSafeArea: {
    backgroundColor: "rgba(0,0,0,0.9)",
  },
  viewerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  viewerCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewerTitleBox: {
    flex: 1,
    alignItems: "center",
    marginHorizontal: 12,
  },
  viewerTitleText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  viewerSubtitleText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 11,
    marginTop: 2,
  },
  viewerScrollContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  viewerImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.75,
  },
  // 🔥 Streak & Gamification Header Banner
  streakGamificationCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  streakGradientBg: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  streakCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  streakFireCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,87,34,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  streakNumberText: {
    fontSize: 15,
    fontWeight: "800",
  },
  todayMaintainedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(16,185,129,0.12)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  todayMaintainedText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
  },
  pendingStreakPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(245,158,11,0.15)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pendingStreakText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#D97706",
  },
  streakSubText: {
    fontSize: 11,
    marginTop: 2,
  },

  // 📊 7-Day Trends Card
  trendsCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  trendsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  trendsCardTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  trendsWeeklyAvgBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(151,71,255,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  trendsWeeklyAvgLabel: {
    fontSize: 10,
    color: "#9747FF",
    fontWeight: "600",
  },
  trendsWeeklyAvgValue: {
    fontSize: 11,
    color: "#9747FF",
    fontWeight: "800",
  },
  barChartContainer: {
    marginBottom: 12,
  },
  barsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: 110,
    paddingTop: 10,
  },
  barCol: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    height: "100%",
  },
  barValueText: {
    fontSize: 9,
    fontWeight: "700",
    marginBottom: 4,
  },
  barTrack: {
    width: 14,
    height: 64,
    backgroundColor: "rgba(151,71,255,0.06)",
    borderRadius: 7,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  barFill: {
    width: "100%",
    borderRadius: 7,
  },
  dayLabelPill: {
    marginTop: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  barDayLabel: {
    fontSize: 10,
  },
  macroSplitSection: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(128,128,128,0.2)",
  },
  macroSplitHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  macroSplitTitle: {
    fontSize: 11,
    fontWeight: "700",
  },
  macroSplitSub: {
    fontSize: 10,
  },
  stackedBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 8,
  },
  stackedSegment: {
    height: "100%",
  },
  macroLegendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    flexWrap: "wrap",
    gap: 6,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 10,
  },
  highlightPillsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    flexWrap: "wrap",
  },
  highlightPill: {
    flex: 1,
    minWidth: 140,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  highlightPillTitle: {
    fontSize: 10,
    fontWeight: "700",
  },
  highlightPillSub: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 1,
  },

  // 🏆 Badges Modal
  badgesModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  badgesModalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  modalDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128,128,128,0.4)",
    alignSelf: "center",
    marginBottom: 10,
  },
  badgesModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  badgesModalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  badgesModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  badgesCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  streakHeroBanner: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  streakHeroRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  streakHeroLabel: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  streakHeroCount: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
    marginTop: 2,
  },
  streakHeroSub: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 11,
    marginTop: 2,
  },
  reminderBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
    gap: 10,
  },
  reminderContentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  reminderTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  reminderSub: {
    fontSize: 10,
    lineHeight: 14,
    marginTop: 2,
  },
  reminderToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  reminderToggleText: {
    fontSize: 11,
    fontWeight: "800",
  },
  badgesSectionHeading: {
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 10,
  },
  badgesList: {
    gap: 10,
    paddingBottom: 16,
  },
  badgeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  badgeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badgeTitleText: {
    fontSize: 13,
    fontWeight: "700",
  },
  unlockedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  unlockedPillText: {
    fontSize: 9,
    fontWeight: "700",
  },
  progressRatioText: {
    fontSize: 10,
    fontWeight: "600",
  },
  badgeDescText: {
    fontSize: 11,
    marginTop: 2,
  },
  badgeProgressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128,128,128,0.2)",
    marginTop: 6,
    overflow: "hidden",
  },
  badgeProgressFill: {
    height: "100%",
    borderRadius: 2,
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
  mealActionBtn: {
    padding: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  expandedMealDetails: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(150, 150, 150, 0.2)",
  },
  expandedHealthBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  expandedHealthScoreBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderColor: "rgba(16, 185, 129, 0.35)",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  expandedHealthScoreText: {
    color: "#10B981",
    fontSize: 11,
    fontWeight: "700",
  },
  expandedConfidenceText: {
    fontSize: 10.5,
    fontStyle: "italic",
  },
  expandedMacroGrid: {
    flexDirection: "row",
    gap: 8,
    marginVertical: 4,
  },
  expandedMacroCard: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    alignItems: "center",
  },
  expandedMacroValue: {
    fontSize: 13,
    fontWeight: "800",
  },
  expandedMacroLabel: {
    fontSize: 9.5,
    fontWeight: "600",
    color: "rgba(150, 150, 150, 0.9)",
    marginTop: 2,
  },
  expandedIngredientsBox: {
    marginTop: 10,
  },
  expandedSectionSubhead: {
    fontSize: 11.5,
    fontWeight: "700",
    marginBottom: 6,
  },
  expandedIngredientsList: {
    gap: 4,
  },
  expandedIngredientRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  expandedIngName: {
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  expandedIngQty: {
    fontSize: 11,
  },
  expandedIngCal: {
    fontSize: 11,
    fontWeight: "700",
  },
  expandedNotesBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "rgba(150, 150, 150, 0.08)",
  },
  expandedNotesText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  expandedActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  expandedSharePill: {
    flex: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
  expandedSharePillGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
  },
  expandedSharePillText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  expandedModalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  expandedModalPillText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  mealDetailModalCard: {
    width: "100%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  mealDetailModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(150, 150, 150, 0.2)",
  },
  mealDetailModalTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  mealDetailModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalShareHeaderBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  mealDetailPhotoContainer: {
    width: "100%",
    height: 180,
    borderRadius: 16,
    overflow: "hidden",
    marginVertical: 10,
  },
  mealDetailPhoto: {
    width: "100%",
    height: "100%",
  },
  detailHealthScoreBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "rgba(16, 185, 129, 0.3)",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  detailHealthScoreText: {
    color: "#10B981",
    fontSize: 13,
    fontWeight: "700",
  },
  singleMealStoryHeroBox: {
    width: 140,
    height: 140,
    borderRadius: 70,
    overflow: "hidden",
    borderWidth: 3,
    borderColor: "#10B981",
    marginBottom: 12,
  },
  singleMealStoryHeroImg: {
    width: "100%",
    height: "100%",
  },
});
