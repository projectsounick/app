import React, { useMemo } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Dimensions,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { RootState } from "@/store";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import { badgesService, BadgeItem } from "../services/badges.service";
import eventBus from "@/event";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

interface MilestoneBadgesModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function MilestoneBadgesModal({
  visible,
  onClose,
}: MilestoneBadgesModalProps) {
  const theme = useGlobalTheme();

  const currentDayTrackData = useSelector(
    (state: RootState) => state.track?.currentDateTrackData
  );
  const streakData = useSelector(
    (state: RootState) => state.streak?.streakData
  );

  const steps = currentDayTrackData?.steps?.steps ?? 0;
  const water = currentDayTrackData?.water?.waterIntake ?? 0;
  const streak =
    (streakData as any)?.currentStreak ??
    (streakData as any)?.streakCount ??
    streakData?.totalStreak ??
    0;

  const badges = useMemo(() => {
    return badgesService.calculateBadges({
      steps,
      water,
      streak,
      completedWorkouts: streak > 0 ? streak : 1, // estimates active consistency
    });
  }, [steps, water, streak]);

  const unlockedCount = useMemo(
    () => badges.filter((b) => b.unlocked).length,
    [badges]
  );

  const handleShareBadge = (badge: BadgeItem) => {
    onClose();
    setTimeout(() => {
      eventBus.emit("openShareCardModal", {
        type: "badge",
        title: `UNLOCKED: ${badge.title.toUpperCase()}`,
        subtitle: badge.description,
        metrics: [
          { label: "Milestone", value: badge.title, icon: badge.icon, color: badge.color },
          { label: "Target Met", value: `${badge.targetValue} ${badge.unit}`, icon: "checkmark-circle", color: "#00E676" },
          { label: "Streak", value: `🔥 ${streak}`, unit: "days", icon: "flame", color: "#FF7043" },
          { label: "Community", value: "Verified Athlete", icon: "ribbon", color: "#FFD54F" },
        ],
      });
    }, 300);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.content, { backgroundColor: theme.colors.background }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: theme.colors.text }]}>Milestone Badges</Text>
              <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                {unlockedCount} of {badges.length} unlocked • Keep going!
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close-circle" size={28} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Badges List */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollList}
          >
            {badges.map((badge) => {
              const progressPct = Math.min(
                100,
                Math.round((badge.currentValue / badge.targetValue) * 100)
              );

              return (
                <View
                  key={badge.id}
                  style={[
                    styles.badgeCard,
                    {
                      backgroundColor: theme.colors.backgroundCard || theme.colors.background,
                      borderColor: badge.unlocked ? badge.color : "transparent",
                      borderWidth: badge.unlocked ? 1.5 : 0,
                    },
                  ]}
                >
                  {/* Icon Column */}
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: badge.unlocked
                          ? `${badge.color}25`
                          : "rgba(150, 150, 150, 0.15)",
                      },
                    ]}
                  >
                    <Ionicons
                      name={badge.icon as any}
                      size={24}
                      color={badge.unlocked ? badge.color : "#888888"}
                    />
                  </View>

                  {/* Info Column */}
                  <View style={styles.infoCol}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[
                          styles.badgeTitle,
                          {
                            color: badge.unlocked ? theme.colors.text : "#888888",
                          },
                        ]}
                      >
                        {badge.title}
                      </Text>
                      {badge.unlocked ? (
                        <View style={[styles.unlockedPill, { backgroundColor: `${badge.color}20` }]}>
                          <Text style={[styles.unlockedText, { color: badge.color }]}>
                            UNLOCKED
                          </Text>
                        </View>
                      ) : (
                        <Ionicons name="lock-closed" size={14} color="#888888" />
                      )}
                    </View>

                    <Text style={[styles.badgeDesc, { color: theme.colors.textSecondary }]}>
                      {badge.description}
                    </Text>

                    {/* Progress Bar (if locked) */}
                    {!badge.unlocked && (
                      <View style={styles.progressContainer}>
                        <View style={styles.progressBarBg}>
                          <View
                            style={[
                              styles.progressBarFill,
                              { width: `${progressPct}%`, backgroundColor: badge.color },
                            ]}
                          />
                        </View>
                        <Text style={[styles.progressText, { color: theme.colors.textSecondary }]}>
                          {badge.currentValue.toLocaleString()} / {badge.targetValue.toLocaleString()} {badge.unit} ({progressPct}%)
                        </Text>
                      </View>
                    )}

                    {/* Share Button (if unlocked) */}
                    {badge.unlocked && (
                      <TouchableOpacity
                        onPress={() => handleShareBadge(badge)}
                        style={styles.shareBadgeBtn}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="share-social-outline" size={13} color={theme.colors.primary} />
                        <Text style={[styles.shareBadgeText, { color: theme.colors.primary }]}>
                          Share Trophy
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  content: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    maxHeight: SCREEN_HEIGHT * 0.82,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  scrollList: {
    paddingBottom: 20,
    gap: 12,
  },
  badgeCard: {
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },
  infoCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badgeTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  unlockedPill: {
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 10,
  },
  unlockedText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  badgeDesc: {
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  progressContainer: {
    marginTop: 8,
  },
  progressBarBg: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(150, 150, 150, 0.2)",
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 3,
  },
  progressText: {
    fontSize: 10,
    marginTop: 4,
    fontWeight: "500",
  },
  shareBadgeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    alignSelf: "flex-start",
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: "rgba(0, 0, 0, 0.04)",
  },
  shareBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
});

