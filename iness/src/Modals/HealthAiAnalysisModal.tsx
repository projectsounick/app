import React, { useRef, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { trackService } from "../services/track.service";
import dayjs from "dayjs";
import MedicalCitationsModal from "./MedicalCitationsModal";

const { height: screenHeight, width: screenWidth } = Dimensions.get("window");

export interface HealthAiAnalysisData {
  headline: string;
  score: number;
  scoreBadge: string;
  summary: string;
  keyObservations: string[];
  healthImpact: string;
  actionableTips: string[];
  coachEncouragement: string;
  metrics?: {
    type: "steps" | "sleep" | "meal" | string;
    trackedDays: number;
    averageValue: number;
    targetValue: number;
    achievementRate: number;
    highestDay?: { date: string; value: number } | null;
    lowestDay?: { date: string; value: number } | null;
    weekdayAvg?: number;
    weekendAvg?: number;
    avgProtein?: number;
    avgCarbs?: number;
    avgFat?: number;
    avgFiber?: number;
  };
  remainingCount?: number;
  dailyLimit?: number;
}

interface HealthAiAnalysisModalProps {
  visible: boolean;
  onClose: () => void;
  type: "steps" | "sleep" | "meal" | string;
  data: HealthAiAnalysisData | null;
  onOpenHistory?: () => void;
}

export default function HealthAiAnalysisModal({
  visible,
  onClose,
  type,
  data,
  onOpenHistory,
}: HealthAiAnalysisModalProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();

  const storyCardRef = useRef<View>(null);
  const [savingToDb, setSavingToDb] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [sharingStory, setSharingStory] = useState<boolean>(false);
  const [citationsModalVisible, setCitationsModalVisible] = useState<boolean>(false);

  if (!data) return null;

  const isSteps = type === "steps";
  const isSleep = type === "sleep";
  const isMeal = type === "meal";

  const primaryColor = isSteps ? "#9747FF" : isSleep ? "#B39DDB" : "#10B981";
  const accentLight = isSteps ? "#F3EDFF" : isSleep ? "#EDE7F6" : "#E6F4EA";
  const iconName = isSteps ? "walk" : isSleep ? "moon-waning-crescent" : "food-apple";
  const typeTitle = isSteps ? "Steps" : isSleep ? "Sleep" : "Nutrition";

  const scoreColor =
    data.score >= 80 ? "#2F8C62" : data.score >= 65 ? "#FF9800" : "#D32F2F";
  const scoreBg =
    data.score >= 80 ? "#E8F5E9" : data.score >= 65 ? "#FFF3E0" : "#FFEBEE";

  const handleSaveToDb = async () => {
    if (savingToDb || isSaved) return;
    setSavingToDb(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const res = await trackService.saveHealthAiAnalysis({
        type,
        analysis: data,
        date: dayjs().format("YYYY-MM-DD"),
      });
      if (res && res.success) {
        setIsSaved(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert(
          "Saved to Database! 💾",
          "Your personalized AI health report has been safely saved in your database records. You can view all past reports anytime in History!",
          [{ text: "OK" }]
        );
      } else {
        Alert.alert("Save Failed", res?.message || "Could not save report to database.");
      }
    } catch (err: any) {
      console.warn("handleSaveToDb error:", err);
      Alert.alert("Save Error", err?.message || "An error occurred while saving.");
    } finally {
      setSavingToDb(false);
    }
  };

  const handleShareToStory = async () => {
    if (sharingStory) return;
    setSharingStory(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      if (!storyCardRef.current) {
        Alert.alert("Share Error", "Unable to capture report image.");
        return;
      }

      const uri = await captureRef(storyCardRef, {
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
        dialogTitle: "Share to Instagram Stories or WhatsApp",
        UTI: "public.png",
      });
    } catch (err: any) {
      console.warn("handleShareToStory error:", err);
      Alert.alert("Share Failed", err?.message || "Could not share report image.");
    } finally {
      setSharingStory(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: theme.colors.backgroundCard || theme.colors.background },
          ]}
        >
          {/* Top Grab Handle */}
          <View style={styles.grabHandle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.aiIconBadge,
                  { backgroundColor: accentLight },
                ]}
              >
                <MaterialCommunityIcons
                  name="creation"
                  size={20}
                  color={primaryColor}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.headerTitle,
                    { color: theme.colors.text },
                  ]}
                  numberOfLines={1}
                >
                  AI {typeTitle} Insights
                </Text>
                {data.remainingCount !== undefined && (
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 2 }}>
                    <Ionicons
                      name="sparkles"
                      size={11}
                      color={primaryColor}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[
                        styles.quotaText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {data.remainingCount} of {data.dailyLimit || 2} analyses left today
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {/* History Button in Header */}
              {onOpenHistory && (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    onClose();
                    onOpenHistory();
                  }}
                  style={[
                    styles.historyHeaderBtn,
                    {
                      backgroundColor: isDark
                        ? "rgba(151,71,255,0.18)"
                        : "rgba(151,71,255,0.1)",
                      borderColor: "rgba(151,71,255,0.3)",
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel="View AI Analysis History"
                >
                  <Ionicons name="time-outline" size={16} color={primaryColor} />
                  <Text style={[styles.historyHeaderBtnText, { color: primaryColor }]}>
                    History
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={onClose}
                style={[
                  styles.closeButton,
                  { backgroundColor: theme.colors.backgroundSecondary },
                ]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Scrollable Content */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Score & Headline Card */}
            <View
              style={[
                styles.headlineCard,
                {
                  backgroundColor: theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.scoreRow}>
                <View
                  style={[
                    styles.scoreCircle,
                    { backgroundColor: scoreBg, borderColor: scoreColor },
                  ]}
                >
                  <Text style={[styles.scoreValue, { color: scoreColor }]}>
                    {data.score}
                  </Text>
                  <Text style={[styles.scoreLabel, { color: scoreColor }]}>
                    / 100
                  </Text>
                </View>

                <View style={{ flex: 1, marginLeft: 14 }}>
                  <View
                    style={[
                      styles.scoreBadge,
                      { backgroundColor: accentLight },
                    ]}
                  >
                    <Text
                      style={[
                        styles.scoreBadgeText,
                        { color: primaryColor },
                      ]}
                    >
                      {data.scoreBadge}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.headlineText,
                      { color: theme.colors.text },
                    ]}
                  >
                    {data.headline}
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.summaryText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {data.summary}
              </Text>
            </View>

            {/* Quick Metrics Grid */}
            {data.metrics && (
              <View
                style={[
                  styles.metricsGrid,
                  {
                    backgroundColor: theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.metricItem}>
                  <Text
                    style={[
                      styles.metricVal,
                      { color: primaryColor },
                    ]}
                  >
                    {data.metrics.trackedDays}
                  </Text>
                  <Text
                    style={[
                      styles.metricLbl,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Tracked Days
                  </Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text
                    style={[
                      styles.metricVal,
                      { color: primaryColor },
                    ]}
                  >
                    {isSteps
                      ? `${(data.metrics.averageValue || 0).toLocaleString()}`
                      : isSleep
                      ? `${data.metrics.averageValue || 0}h`
                      : `${(data.metrics.averageValue || 0).toLocaleString()} kcal`}
                  </Text>
                  <Text
                    style={[
                      styles.metricLbl,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Daily Avg
                  </Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text
                    style={[
                      styles.metricVal,
                      { color: primaryColor },
                    ]}
                  >
                    {data.metrics.achievementRate}%
                  </Text>
                  <Text
                    style={[
                      styles.metricLbl,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Goal Met
                  </Text>
                </View>
              </View>
            )}

            {/* Key Observations */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="analytics-outline"
                  size={18}
                  color={primaryColor}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.text },
                  ]}
                >
                  Key Observations
                </Text>
              </View>

              <View
                style={[
                  styles.cardBox,
                  {
                    backgroundColor: theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                {data.keyObservations.map((obs, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <View
                      style={[
                        styles.bulletDot,
                        { backgroundColor: primaryColor },
                      ]}
                    />
                    <Text
                      style={[
                        styles.bulletText,
                        { color: theme.colors.text },
                      ]}
                    >
                      {obs}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Health Impact */}
            {data.healthImpact ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons
                    name="pulse"
                    size={18}
                    color="#E91E63"
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.text },
                    ]}
                  >
                    Physiological Health Impact
                  </Text>
                </View>

                <View
                  style={[
                    styles.cardBox,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.healthImpactText,
                      { color: theme.colors.text },
                    ]}
                  >
                    {data.healthImpact}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Actionable Tips */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <MaterialCommunityIcons
                  name="target"
                  size={18}
                  color={primaryColor}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.text },
                  ]}
                >
                  Actionable Recommendations
                </Text>
              </View>

              {data.actionableTips.map((tip, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.tipCard,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.tipNumberBadge,
                      { backgroundColor: accentLight },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tipNumberText,
                        { color: primaryColor },
                      ]}
                    >
                      {idx + 1}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.tipText,
                      { color: theme.colors.text },
                    ]}
                  >
                    {tip}
                  </Text>
                </View>
              ))}
            </View>

            {/* Coach Encouragement Quote */}
            {data.coachEncouragement ? (
              <View
                style={[
                  styles.quoteCard,
                  {
                    backgroundColor: accentLight,
                    borderColor: primaryColor,
                  },
                ]}
              >
                <View style={styles.quoteHeader}>
                  <MaterialCommunityIcons
                    name="comment-quote-outline"
                    size={22}
                    color={primaryColor}
                  />
                  <Text
                    style={[
                      styles.quoteTitle,
                      { color: primaryColor },
                    ]}
                  >
                    Coach's Takeaway
                  </Text>
                </View>
                <Text
                  style={[
                    styles.quoteBody,
                    { color: theme.colors.text },
                  ]}
                >
                  "{data.coachEncouragement}"
                </Text>
              </View>
            ) : null}

            {/* Apple Guideline 1.4.1 Scientific Citations Footer Banner */}
            <View
              style={[
                styles.citationDisclaimerCard,
                {
                  backgroundColor: isDark
                    ? "rgba(151,71,255,0.12)"
                    : "rgba(151,71,255,0.08)",
                  borderColor: primaryColor,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
                <MaterialCommunityIcons
                  name="shield-check"
                  size={18}
                  color={primaryColor}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.citationDisclaimerTitle, { color: primaryColor }]}>
                  Evidence-Based Health References
                </Text>
              </View>
              <Text style={[styles.citationDisclaimerText, { color: theme.colors.textSecondary }]}>
                Metrics and recommendations are aligned with CDC Physical Activity Guidelines,
                National Sleep Foundation duration standards, and USDA dietary guidelines.
                Calculations are for fitness insights only, not medical diagnosis.
              </Text>
              <Text style={{ fontSize: 11, color: theme.colors.textMuted, fontStyle: "italic", marginBottom: 10 }}>
                AI-generated analysis • Recommendations may contain inaccuracies. Verify with a qualified health professional.
              </Text>
              <TouchableOpacity
                onPress={() => setCitationsModalVisible(true)}
                style={[styles.citationLinkButton, { borderColor: primaryColor }]}
                activeOpacity={0.75}
              >
                <MaterialCommunityIcons
                  name="book-open-outline"
                  size={15}
                  color={primaryColor}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.citationLinkButtonText, { color: primaryColor }]}>
                  View Full Medical Citations & Source Links →
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          {/* Bottom Action Bar: Save to DB + Share to Story + Done */}
          <View
            style={[
              styles.footer,
              { borderTopColor: theme.colors.border },
            ]}
          >
            <View style={styles.footerRow}>
              {/* Save to DB Button */}
              <TouchableOpacity
                onPress={handleSaveToDb}
                disabled={savingToDb || isSaved}
                style={[
                  styles.saveDbBtn,
                  isSaved
                    ? { backgroundColor: "rgba(16,185,129,0.15)", borderColor: "#10B981" }
                    : {
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.08)"
                          : "rgba(0,0,0,0.05)",
                        borderColor: theme.colors.border,
                      },
                ]}
                activeOpacity={0.8}
              >
                {savingToDb ? (
                  <ActivityIndicator size="small" color={primaryColor} />
                ) : isSaved ? (
                  <>
                    <Ionicons name="checkmark-circle" size={17} color="#10B981" />
                    <Text style={[styles.saveDbBtnText, { color: "#10B981" }]}>
                      Saved to DB
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="bookmark-outline" size={17} color={theme.colors.text} />
                    <Text style={[styles.saveDbBtnText, { color: theme.colors.text }]}>
                      Save in DB
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Share to Story Button (Instagram / WhatsApp) */}
              <TouchableOpacity
                onPress={handleShareToStory}
                disabled={sharingStory}
                style={styles.storyShareBtn}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#FF007A", "#7928CA", "#4F46E5"]}
                  style={styles.storyBtnGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {sharingStory ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="logo-instagram" size={17} color="#FFF" />
                      <Text style={styles.storyShareBtnText}>
                        Story Export
                      </Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {/* Done Button */}
              <TouchableOpacity
                onPress={onClose}
                style={[styles.doneButton, { backgroundColor: primaryColor }]}
                activeOpacity={0.8}
              >
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* Hidden Off-Screen Branded Story Card for Clean Instagram / WhatsApp Export */}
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
          ref={storyCardRef}
          collapsable={false}
          style={styles.offscreenStoryCard}
        >
          <LinearGradient
            colors={["#12141A", "#1F232E", "#151820"]}
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
          />

          {/* Top Brand Bar */}
          <View style={styles.storyHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <LinearGradient
                colors={["#9747FF", "#67C694"]}
                style={styles.storyLogoBadge}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="lightning-bolt" size={16} color="#FFF" />
              </LinearGradient>
              <Text style={styles.storyBrandTitle}>INESS FITNESS</Text>
            </View>
            <View style={styles.storyTypePill}>
              <Text style={styles.storyTypePillText}>AI {typeTitle.toUpperCase()}</Text>
            </View>
          </View>

          {/* Center Score Ring */}
          <View style={styles.storyScoreContainer}>
            <View
              style={[
                styles.storyScoreCircle,
                { borderColor: primaryColor },
              ]}
            >
              <Text style={[styles.storyScoreNumber, { color: primaryColor }]}>
                {data.score}
              </Text>
              <Text style={styles.storyScoreLabel}>HEALTH SCORE</Text>
            </View>

            <View style={[styles.storyBadgePill, { backgroundColor: `${primaryColor}30` }]}>
              <Text style={[styles.storyBadgePillText, { color: primaryColor }]}>
                {data.scoreBadge}
              </Text>
            </View>
          </View>

          {/* Headline */}
          <Text style={styles.storyHeadlineText} numberOfLines={3}>
            "{data.headline}"
          </Text>

          {/* Key Bullet */}
          {data.keyObservations && data.keyObservations[0] && (
            <View style={styles.storyObservationBox}>
              <Ionicons name="sparkles" size={14} color="#FFD700" style={{ marginTop: 2 }} />
              <Text style={styles.storyObservationText} numberOfLines={3}>
                {data.keyObservations[0]}
              </Text>
            </View>
          )}

          {/* Coach Advice */}
          {data.coachEncouragement && (
            <View style={styles.storyCoachBox}>
              <Text style={styles.storyCoachTitle}>COACH TAKEAWAY</Text>
              <Text style={styles.storyCoachText} numberOfLines={2}>
                "{data.coachEncouragement}"
              </Text>
            </View>
          )}

          {/* Story Footer */}
          <View style={styles.storyFooter}>
            <Text style={styles.storyDateText}>
              {dayjs().format("D MMMM YYYY")} • Verified by Iness AI
            </Text>
            <Text style={styles.storyWatermark}>
              @iness.fitness • Transform Every Day
            </Text>
          </View>
        </View>
      </View>

      {/* APPLE GUIDELINE 1.4.1 MEDICAL CITATIONS MODAL */}
      <MedicalCitationsModal
        visible={citationsModalVisible}
        onClose={() => setCitationsModalVisible(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    maxHeight: screenHeight * 0.88,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 20,
  },
  grabHandle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(150, 150, 150, 0.4)",
    alignSelf: "center",
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },
  aiIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  aiPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  aiPillText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  historyHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  historyHeaderBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  quotaText: {
    fontSize: 11.5,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  headlineCard: {
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    marginTop: 6,
    marginBottom: 16,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  scoreCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreValue: {
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 26,
  },
  scoreLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  scoreBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  scoreBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  headlineText: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 19,
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 18,
  },
  metricsGrid: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    marginBottom: 18,
    justifyContent: "space-around",
    alignItems: "center",
  },
  metricItem: {
    alignItems: "center",
    flex: 1,
  },
  metricVal: {
    fontSize: 17,
    fontWeight: "800",
  },
  metricLbl: {
    fontSize: 11,
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: "rgba(150, 150, 150, 0.2)",
  },
  section: {
    marginBottom: 18,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  cardBox: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    marginRight: 10,
  },
  bulletText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  healthImpactText: {
    fontSize: 13,
    lineHeight: 19,
  },
  tipCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  tipNumberBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 1,
  },
  tipNumberText: {
    fontSize: 11,
    fontWeight: "800",
  },
  tipText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  quoteCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  quoteHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  quoteTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  quoteBody: {
    fontSize: 13,
    lineHeight: 19,
    fontStyle: "italic",
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 34 : 16,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  saveDbBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  saveDbBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  storyShareBtn: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  storyBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  storyShareBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFF",
  },
  doneButton: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  doneButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  // Off-screen Instagram/WhatsApp Story Template
  offscreenStoryCard: {
    width: 360,
    height: 640,
    borderRadius: 24,
    padding: 24,
    justifyContent: "space-between",
    backgroundColor: "#12141A",
    overflow: "hidden",
  },
  storyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  storyLogoBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  storyBrandTitle: {
    color: "#FFF",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
  },
  storyTypePill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  storyTypePillText: {
    color: "#FFF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  storyScoreContainer: {
    alignItems: "center",
    marginVertical: 16,
  },
  storyScoreCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
    marginBottom: 10,
  },
  storyScoreNumber: {
    fontSize: 34,
    fontWeight: "900",
  },
  storyScoreLabel: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 8.5,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  storyBadgePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  storyBadgePillText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  storyHeadlineText: {
    color: "#FFF",
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 12,
  },
  storyObservationBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.06)",
    padding: 12,
    borderRadius: 14,
    marginBottom: 10,
  },
  storyObservationText: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  storyCoachBox: {
    backgroundColor: "rgba(151,71,255,0.14)",
    borderColor: "rgba(151,71,255,0.3)",
    borderWidth: 1,
    padding: 12,
    borderRadius: 14,
    marginBottom: 12,
  },
  storyCoachTitle: {
    color: "#9747FF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  storyCoachText: {
    color: "#FFF",
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 16,
  },
  storyFooter: {
    alignItems: "center",
    gap: 3,
  },
  storyDateText: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 11,
    fontWeight: "500",
  },
  storyWatermark: {
    color: "rgba(255,255,255,0.35)",
    fontSize: 10,
    fontWeight: "600",
  },
  citationDisclaimerCard: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  citationDisclaimerTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  citationDisclaimerText: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  citationLinkButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "transparent",
  },
  citationLinkButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
