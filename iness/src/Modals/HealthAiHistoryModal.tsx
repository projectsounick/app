import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Dimensions,
  Platform,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { trackService } from "../services/track.service";
import dayjs from "dayjs";

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get("window");

export interface HealthAiHistoryItem {
  _id?: string;
  date: string;
  type: "steps" | "sleep" | "meal" | string;
  analysis: any;
  savedByUser?: boolean;
  createdAt?: string;
}

interface HealthAiHistoryModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectAnalysis: (analysis: any, type: "steps" | "sleep" | "meal" | string) => void;
  onShareAnalysis?: (analysis: any, type: "steps" | "sleep" | "meal" | string) => void;
  initialType?: string;
}

export default function HealthAiHistoryModal({
  visible,
  onClose,
  onSelectAnalysis,
  onShareAnalysis,
  initialType = "all",
}: HealthAiHistoryModalProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();

  const [activeFilter, setActiveFilter] = useState<string>(initialType);
  const [historyList, setHistoryList] = useState<HealthAiHistoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const isTypeLocked = Boolean(initialType && initialType !== "all");

  const fetchHistory = useCallback(async (filterType: string) => {
    setLoading(true);
    try {
      const typeParam = filterType === "all" ? undefined : filterType;
      const res = await trackService.getHealthAiHistory(typeParam);
      if (res && res.success && Array.isArray(res.data)) {
        setHistoryList(res.data);
      } else {
        setHistoryList([]);
      }
    } catch (err) {
      console.warn("[HealthAiHistoryModal] fetchHistory error:", err);
      setHistoryList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setActiveFilter(initialType);
      fetchHistory(initialType);
    }
  }, [visible, initialType, fetchHistory]);

  const displayList = useMemo(() => {
    const targetType = (isTypeLocked ? initialType : activeFilter)?.toLowerCase();
    if (!targetType || targetType === "all") return historyList;
    return historyList.filter((item) => item.type?.toLowerCase() === targetType);
  }, [historyList, isTypeLocked, initialType, activeFilter]);

  const handleFilterChange = (filter: string) => {
    Haptics.selectionAsync().catch(() => {});
    setActiveFilter(filter);
    fetchHistory(filter);
  };

  const getTypeColor = (type: string) => {
    if (type === "steps") return "#9747FF";
    if (type === "sleep") return "#B39DDB";
    return "#10B981"; // meal
  };

  const getTypeIcon = (type: string) => {
    if (type === "steps") return "walk";
    if (type === "sleep") return "moon-waning-crescent";
    return "food-apple";
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "#10B981";
    if (score >= 65) return "#F59E0B";
    return "#EF4444";
  };

  const modalTitle = isTypeLocked
    ? `${initialType.charAt(0).toUpperCase() + initialType.slice(1)} AI History`
    : "AI Analysis History";
  const modalSubtitle = isTypeLocked
    ? `Saved ${initialType.toLowerCase()} reports date-wise`
    : "Saved reports date-wise";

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
          {/* Grab Handle */}
          <View style={styles.grabHandle} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <LinearGradient
                colors={["#9747FF", "#7C3AED"]}
                style={styles.headerIconCircle}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="time" size={18} color="#FFF" />
              </LinearGradient>
              <View>
                <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
                  {modalTitle}
                </Text>
                <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
                  {modalSubtitle}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                {
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.08)"
                    : "rgba(0,0,0,0.05)",
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Category Filter Chips - Only show when browsing All reports */}
          {!isTypeLocked && (
            <View style={styles.filterBar}>
              {[
                { id: "all", label: "All Reports", icon: "apps-outline" },
                { id: "steps", label: "Steps", icon: "walk-outline" },
                { id: "sleep", label: "Sleep", icon: "moon-outline" },
                { id: "meal", label: "Meals", icon: "nutrition-outline" },
              ].map((f) => {
                const active = activeFilter === f.id;
                return (
                  <TouchableOpacity
                    key={f.id}
                    style={[
                      styles.filterChip,
                      active
                        ? { backgroundColor: "#9747FF", borderColor: "#9747FF" }
                        : {
                            backgroundColor: isDark
                              ? "rgba(255,255,255,0.06)"
                              : "rgba(0,0,0,0.04)",
                            borderColor: theme.colors.border,
                          },
                    ]}
                    onPress={() => handleFilterChange(f.id)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={f.icon as any}
                      size={14}
                      color={active ? "#FFF" : theme.colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.filterChipText,
                        { color: active ? "#FFF" : theme.colors.text },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Body Content */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#9747FF" />
              <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
                Loading your AI health reports...
              </Text>
            </View>
          ) : displayList.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View
                style={[
                  styles.emptyIconCircle,
                  {
                    backgroundColor: isDark
                      ? "rgba(151,71,255,0.15)"
                      : "rgba(151,71,255,0.08)",
                  },
                ]}
              >
                <MaterialCommunityIcons name="creation" size={38} color="#9747FF" />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
                No {isTypeLocked ? initialType.charAt(0).toUpperCase() + initialType.slice(1) : "AI"} Analyses Yet
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
                {isTypeLocked
                  ? `Generate an AI analysis from your ${initialType.charAt(0).toUpperCase() + initialType.slice(1)} card to track your history!`
                  : "Generate an AI health analysis from your Steps, Sleep, or Meals card to track your wellness history!"}
              </Text>
            </View>
          ) : (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.scrollList}
              showsVerticalScrollIndicator={false}
            >
              {displayList.map((item, index) => {
                const analysisData = item.analysis || {};
                const score = analysisData.score || 75;
                const scoreColor = getScoreColor(score);
                const typeColor = getTypeColor(item.type);
                const typeIcon = getTypeIcon(item.type);
                const displayDate = item.date
                  ? dayjs(item.date).format("ddd, D MMM YYYY")
                  : item.createdAt
                  ? dayjs(item.createdAt).format("ddd, D MMM YYYY")
                  : "Recent Analysis";

                return (
                  <View
                    key={item._id || index}
                    style={[
                      styles.historyCard,
                      {
                        backgroundColor: theme.colors.backgroundSecondary || theme.colors.background,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    {/* Top Row: Type Pill + Date + Saved Tag */}
                    <View style={styles.historyCardTopRow}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View
                          style={[
                            styles.typeBadge,
                            { backgroundColor: `${typeColor}20` },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={typeIcon as any}
                            size={14}
                            color={typeColor}
                          />
                          <Text style={[styles.typeBadgeText, { color: typeColor }]}>
                            {item.type.toUpperCase()}
                          </Text>
                        </View>
                        <Text style={[styles.dateText, { color: theme.colors.textSecondary }]}>
                          {displayDate}
                        </Text>
                      </View>

                      {/* Score Pill */}
                      <View
                        style={[
                          styles.scorePill,
                          {
                            backgroundColor: `${scoreColor}18`,
                            borderColor: `${scoreColor}40`,
                          },
                        ]}
                      >
                        <Text style={[styles.scorePillText, { color: scoreColor }]}>
                          {score}/100
                        </Text>
                      </View>
                    </View>

                    {/* Headline */}
                    <Text
                      style={[styles.headlineText, { color: theme.colors.text }]}
                      numberOfLines={2}
                    >
                      {analysisData.headline || "Health & Performance Analysis"}
                    </Text>

                    {/* Score Badge Subtext */}
                    {analysisData.scoreBadge && (
                      <Text
                        style={[styles.badgeSubtext, { color: typeColor }]}
                        numberOfLines={1}
                      >
                        • {analysisData.scoreBadge}
                      </Text>
                    )}

                    {/* Bottom Action Row: View Report + Share Story */}
                    <View style={styles.cardActionsRow}>
                      <TouchableOpacity
                        style={[
                          styles.actionBtnSecondary,
                          {
                            borderColor: typeColor,
                            backgroundColor: isDark
                              ? "rgba(255,255,255,0.05)"
                              : "rgba(0,0,0,0.03)",
                          },
                        ]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                          onClose();
                          onSelectAnalysis(analysisData, item.type);
                        }}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="eye-outline" size={15} color={typeColor} />
                        <Text style={[styles.actionBtnSecondaryText, { color: typeColor }]}>
                          View Full Report
                        </Text>
                      </TouchableOpacity>

                      {onShareAnalysis && (
                        <TouchableOpacity
                          style={[styles.actionBtnPrimary, { backgroundColor: typeColor }]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            onShareAnalysis(analysisData, item.type);
                          }}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="share-social-outline" size={15} color="#FFF" />
                          <Text style={styles.actionBtnPrimaryText}>
                            Story
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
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
    height: SCREEN_HEIGHT * 0.85,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 10,
  },
  grabHandle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(150, 150, 150, 0.4)",
    alignSelf: "center",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBar: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  scrollList: {
    paddingBottom: 24,
    gap: 12,
  },
  historyCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  historyCardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "500",
  },
  scorePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  scorePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  headlineText: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 4,
  },
  badgeSubtext: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
    marginBottom: 12,
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 6,
  },
  actionBtnSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnSecondaryText: {
    fontSize: 12,
    fontWeight: "600",
  },
  actionBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  actionBtnPrimaryText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFF",
  },
});
