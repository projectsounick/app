import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Platform,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";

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
    type: "steps" | "sleep";
    trackedDays: number;
    averageValue: number;
    targetValue: number;
    achievementRate: number;
    highestDay?: { date: string; value: number } | null;
    lowestDay?: { date: string; value: number } | null;
    weekdayAvg: number;
    weekendAvg: number;
  };
  remainingCount?: number;
  dailyLimit?: number;
}

interface HealthAiAnalysisModalProps {
  visible: boolean;
  onClose: () => void;
  type: "steps" | "sleep";
  data: HealthAiAnalysisData | null;
}

export default function HealthAiAnalysisModal({
  visible,
  onClose,
  type,
  data,
}: HealthAiAnalysisModalProps) {
  const theme = useGlobalTheme();

  if (!data) return null;

  const isSteps = type === "steps";
  const primaryColor = isSteps ? "#9747FF" : "#B39DDB";
  const accentLight = isSteps ? "#F3EDFF" : "#EDE7F6";
  const iconName = isSteps ? "walk" : "moon-waning-crescent";

  const scoreColor =
    data.score >= 80 ? "#2F8C62" : data.score >= 65 ? "#FF9800" : "#D32F2F";
  const scoreBg =
    data.score >= 80 ? "#E8F5E9" : data.score >= 65 ? "#FFF3E0" : "#FFEBEE";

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
              <View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text
                    style={[
                      styles.headerTitle,
                      { color: theme.colors.text },
                    ]}
                  >
                    AI {isSteps ? "Steps" : "Sleep"} Analysis
                  </Text>
                  <View
                    style={[
                      styles.aiPill,
                      { backgroundColor: primaryColor },
                    ]}
                  >
                    <Text style={styles.aiPillText}>AI COACH</Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.headerSubtitle,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Personalized performance & recovery insights
                </Text>
              </View>
            </View>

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

          {/* Quota Banner */}
          {data.remainingCount !== undefined && (
            <View
              style={[
                styles.quotaBanner,
                { backgroundColor: theme.colors.backgroundSecondary },
              ]}
            >
              <Ionicons
                name="sparkles"
                size={14}
                color={primaryColor}
                style={{ marginRight: 6 }}
              />
              <Text
                style={[
                  styles.quotaText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Daily AI quota:{" "}
                <Text style={{ fontWeight: "700", color: theme.colors.text }}>
                  {data.remainingCount} of {data.dailyLimit || 2} analyses left today
                </Text>
              </Text>
            </View>
          )}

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
                      styles.metricItemLabel,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    Average
                  </Text>
                  <Text
                    style={[
                      styles.metricItemValue,
                      { color: theme.colors.text },
                    ]}
                  >
                    {isSteps
                      ? `${data.metrics.averageValue.toLocaleString()} steps`
                      : `${data.metrics.averageValue} hrs`}
                  </Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text
                    style={[
                      styles.metricItemLabel,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    Target
                  </Text>
                  <Text
                    style={[
                      styles.metricItemValue,
                      { color: primaryColor },
                    ]}
                  >
                    {isSteps
                      ? `${data.metrics.targetValue.toLocaleString()} steps`
                      : `${data.metrics.targetValue} hrs`}
                  </Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text
                    style={[
                      styles.metricItemLabel,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    Goal Adherence
                  </Text>
                  <Text
                    style={[
                      styles.metricItemValue,
                      { color: scoreColor },
                    ]}
                  >
                    {data.metrics.achievementRate}%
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
          </ScrollView>

          {/* Bottom Action Button */}
          <View
            style={[
              styles.footer,
              { borderTopColor: theme.colors.border },
            ]}
          >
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
    paddingVertical: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  aiIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  aiPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  aiPillText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  quotaBanner: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  quotaText: {
    fontSize: 12,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  headlineCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 14,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  scoreCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreValue: {
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 24,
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
    marginTop: 4,
  },
  metricsGrid: {
    flexDirection: "row",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    marginBottom: 18,
    alignItems: "center",
  },
  metricItem: {
    flex: 1,
    alignItems: "center",
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(150, 150, 150, 0.2)",
  },
  metricItemLabel: {
    fontSize: 11,
    marginBottom: 3,
  },
  metricItemValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  section: {
    marginBottom: 16,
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
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    marginRight: 10,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  healthImpactText: {
    fontSize: 13,
    lineHeight: 19,
  },
  tipCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  tipNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 1,
  },
  tipNumberText: {
    fontSize: 13,
    fontWeight: "700",
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  quoteCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    marginTop: 4,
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
    fontStyle: "italic",
    lineHeight: 18,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 28 : 16,
    borderTopWidth: 1,
  },
  doneButton: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  doneButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});

