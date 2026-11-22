import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { safeRouter } from "@/src/utils/safeRouter";
import { useSelector } from "react-redux";
import { RootState } from "@/store";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { dailyGoalsService, DailyGoals, DEFAULT_DAILY_GOALS } from "@/src/services/dailyGoals.service";
import eventBus from "@/event";

export default function ProactiveBriefingCard() {
  const theme = useGlobalTheme();
  const [dismissed, setDismissed] = useState(false);
  const [userName, setUserName] = useState<string>("");
  const [dailyGoals, setDailyGoals] = useState<DailyGoals>(DEFAULT_DAILY_GOALS);

  const currentDayTrackData = useSelector(
    (state: RootState) => state.track?.currentDateTrackData
  );
  const streakData = useSelector(
    (state: RootState) => state.streak?.streakData
  );

  const steps = currentDayTrackData?.steps?.steps ?? 0;
  const sleep = currentDayTrackData?.sleep?.sleepDuration ?? 0;
  const water = currentDayTrackData?.water?.waterIntake ?? 0;
  const streakCount =
    (streakData as any)?.currentStreak ??
    (streakData as any)?.streakCount ??
    streakData?.totalStreak ??
    0;

  useEffect(() => {
    let isMounted = true;
    asyncStorageUtils.checkIfKeyExistsInAsyncStorage<any>("user").then((res) => {
      if (isMounted && res.exists && res.data?.name) {
        const firstName = res.data.name.trim().split(" ")[0];
        setUserName(firstName);
      }
    });

    dailyGoalsService.getDailyGoals().then((goals) => {
      if (isMounted) setDailyGoals(goals);
    });

    const onGoalsUpdated = (updated: DailyGoals) => {
      if (isMounted) setDailyGoals(updated);
    };
    eventBus.on("dailyGoalsUpdated", onGoalsUpdated);

    return () => {
      isMounted = false;
      eventBus.off("dailyGoalsUpdated", onGoalsUpdated);
    };
  }, []);

  const briefing = useMemo(() => {
    const hour = new Date().getHours();
    let greeting = "Good morning";
    let icon = "weather-sunny";
    let period: "morning" | "afternoon" | "evening" = "morning";

    if (hour >= 12 && hour < 17) {
      greeting = "Good afternoon";
      icon = "white-balance-sunny";
      period = "afternoon";
    } else if (hour >= 17) {
      greeting = "Good evening";
      icon = "weather-night";
      period = "evening";
    }

    const stepsGoal = dailyGoals.stepsGoal || 10000;
    const sleepGoal = dailyGoals.sleepGoal || 8;
    const waterGoal = dailyGoals.waterGoal || 10;

    let insightText = "";

    if (period === "morning") {
      if (sleep >= sleepGoal) {
        insightText = `You logged ${sleep}h of sleep — prime recovery for today's workout!`;
      } else if (sleep > 0) {
        insightText = `You slept ${sleep}h. Focus on warm-up and hydration before training today.`;
      } else {
        insightText = "Ready to start strong? Hydrate, warm up, and let's crush today's plan.";
      }
    } else if (period === "afternoon") {
      const stepPct = Math.round((steps / stepsGoal) * 100);
      if (stepPct >= 70) {
        insightText = `You're crushing it at ${steps.toLocaleString()} steps (${stepPct}% of your goal)!`;
      } else {
        insightText = `${steps.toLocaleString()} / ${stepsGoal.toLocaleString()} steps logged. A quick walk keeps your energy high!`;
      }
    } else {
      if (water >= waterGoal) {
        insightText = `Hydration goal complete (${water} glasses). Time to relax and recharge for tomorrow!`;
      } else {
        insightText = `Great effort today! Take time to stretch and get ready for a restful sleep.`;
      }
    }

    return { greeting, icon, insightText };
  }, [dailyGoals, sleep, steps, water]);

  if (dismissed) {
    return null;
  }

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={["#0F2027", "#203A43", "#2C5364"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cardGradient}
      >
        {/* Header Row */}
        <View style={styles.headerRow}>
          <View style={styles.greetingContainer}>
            <View style={styles.iconBadge}>
              <MaterialCommunityIcons name={briefing.icon as any} size={18} color="#FFD54F" />
            </View>
            <Text style={styles.greetingText}>
              {briefing.greeting}{userName ? `, ${userName}` : ""}!
            </Text>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <TouchableOpacity
              onPress={() => {
                eventBus.emit("openShareCardModal", {
                  type: "progress",
                  title: "DAILY HEALTH STATS",
                  subtitle: streakCount > 0 ? `${streakCount} Day Active Streak` : "Daily Iness Fitness Progress",
                  metrics: [
                    { label: "Steps", value: steps.toLocaleString(), unit: "today", icon: "footsteps", color: "#4FC3F7" },
                    { label: "Water", value: `${water} / ${dailyGoals.waterGoal}`, unit: "gls", icon: "water", color: "#26C6DA" },
                    { label: "Sleep", value: `${sleep}`, unit: "hrs", icon: "moon", color: "#AB47BC" },
                    { label: "Streak", value: `🔥 ${streakCount}`, unit: "days", icon: "flame", color: "#FF7043" },
                  ],
                });
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.closeBtn}
            >
              <Ionicons name="share-social-outline" size={14} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Dismiss button */}
            <TouchableOpacity
              onPress={() => setDismissed(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={16} color="rgba(255,255,255,0.6)" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Insight / Briefing Text */}
        <Text style={styles.insightText}>{briefing.insightText}</Text>

        {/* Status Badges Row */}
        <View style={styles.statsRow}>
          {streakCount > 0 && (
            <View style={styles.statPill}>
              <MaterialCommunityIcons name="fire" size={14} color="#FF7043" />
              <Text style={styles.statPillText}>{streakCount} Day Streak</Text>
            </View>
          )}

          <View style={styles.statPill}>
            <Ionicons name="footsteps" size={13} color="#4FC3F7" />
            <Text style={styles.statPillText}>
              {steps.toLocaleString()} / {dailyGoals.stepsGoal.toLocaleString()}
            </Text>
          </View>

          <View style={styles.statPill}>
            <Ionicons name="water" size={13} color="#4DD0E1" />
            <Text style={styles.statPillText}>
              {water} / {dailyGoals.waterGoal} gls
            </Text>
          </View>
        </View>

        {/* Action Buttons Row */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={() => safeRouter.push("/dashboard/activeManualPlan" as any)}
            style={styles.primaryActionBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="barbell" size={15} color="#fff" />
            <Text style={styles.primaryActionText}>Start Workout</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => safeRouter.push("/(tabs)/dashboard/tabs/ai" as any)}
            style={styles.secondaryActionBtn}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="robot" size={15} color="#E0F2F1" />
            <Text style={styles.secondaryActionText}>Ask Iness AI</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginVertical: 10,
  },
  cardGradient: {
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  greetingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  greetingText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  insightText: {
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.9)",
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 14,
  },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  statPillText: {
    fontSize: 11,
    color: "#FFFFFF",
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#2E7D32",
    paddingVertical: 9,
    borderRadius: 12,
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    paddingVertical: 9,
    borderRadius: 12,
  },
  secondaryActionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
});
