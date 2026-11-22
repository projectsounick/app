import React, { useRef, useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { communityService } from "../services/community.service";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = Math.min(SCREEN_WIDTH - 48, 340);
const CARD_HEIGHT = CARD_WIDTH * 1.5; // High-impact 2:3 vertical proportion (fits stories & WhatsApp)

export interface ShareCardData {
  type: "workout" | "progress" | "badge";
  title?: string;
  subtitle?: string;
  metrics?: {
    label: string;
    value: string | number;
    unit?: string;
    icon: any;
    color?: string;
  }[];
  date?: string;
}

interface BrandedSocialShareModalProps {
  visible: boolean;
  onClose: () => void;
  data: ShareCardData;
}

export default function BrandedSocialShareModal({
  visible,
  onClose,
  data,
}: BrandedSocialShareModalProps) {
  const theme = useGlobalTheme();
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const [postingToFeed, setPostingToFeed] = useState(false);
  const [userName, setUserName] = useState<string>("Athlete");
  const [communityId, setCommunityId] = useState<string>("");

  useEffect(() => {
    if (visible) {
      asyncStorageUtils.checkIfKeyExistsInAsyncStorage<any>("user").then((res) => {
        if (res.exists && res.data) {
          if (res.data.name) setUserName(res.data.name);
          const cId = res.data.communityId || res.data.community?._id || "";
          if (cId) setCommunityId(cId);
        }
      });
    }
  }, [visible]);

  const handlePostToCommunityFeed = async () => {
    setPostingToFeed(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      let cId = communityId;
      if (!cId) {
        const userRes = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage<any>("user");
        cId = userRes.data?.communityId || userRes.data?.community?._id || "";
      }

      if (!cId) {
        Alert.alert("Feed Unavailable", "You are not currently enrolled in a community feed.");
        return;
      }

      const workoutTitle = data.title || "Workout Session";
      const subtitle = data.subtitle || "Consistency wins!";
      const response = await communityService.createPost({
        communityId: cId,
        type: "text",
        contentType: "workout",
        text: `💪 Just crushed ${workoutTitle}! ${subtitle} Give a fist bump 👊!`,
        metadata: {
          workoutName: workoutTitle,
          subtitle: subtitle,
          badge: "Workout Done",
          metrics: data.metrics,
        },
        commentsEnabled: true,
        sharingEnabled: true,
      } as any);

      if (response && (response.success || (response as any).status === "success")) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert(
          "Shared to Activity Feed! 👊",
          "Your workout partners can now send you fist bumps on the community feed!"
        );
        onClose();
      } else {
        Alert.alert("Could not post", response?.message || "Please try again shortly.");
      }
    } catch (e: any) {
      console.warn("handlePostToCommunityFeed error:", e);
      Alert.alert("Posting Error", e.message || "Failed to post to activity feed.");
    } finally {
      setPostingToFeed(false);
    }
  };

  const handleShare = async () => {
    if (!cardRef.current) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, {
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
    } catch (error) {
      console.error("Failed to share graphic card:", error);
      Alert.alert("Error", "Could not generate share image. Please try again.");
    } finally {
      setSharing(false);
    }
  };

  const formattedDate = data.date || new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.contentContainer}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <Text style={styles.topTitle}>Share Achievement</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Capture Card */}
          <View style={styles.cardWrapper}>
            <View
              ref={cardRef}
              collapsable={false}
              style={[styles.card, { width: CARD_WIDTH, height: CARD_HEIGHT }]}
            >
              <LinearGradient
                colors={["#080E1A", "#111C2E", "#1B2A47", "#0A101C"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              {/* Decorative Accent Glow */}
              <View style={styles.glowTopRight} />
              <View style={styles.glowBottomLeft} />

              {/* Header: Brand & Tag */}
              <View style={styles.cardHeader}>
                <View style={styles.brandRow}>
                  <View style={styles.brandBadge}>
                    <Ionicons name="flash" size={14} color="#FFD54F" />
                  </View>
                  <Text style={styles.brandName}>INESS</Text>
                </View>
                <Text style={styles.dateText}>{formattedDate}</Text>
              </View>

              {/* Middle Section: User & Highlight */}
              <View style={styles.cardMiddle}>
                <View style={styles.userBadgePill}>
                  <Ionicons name="person-circle" size={16} color="#4DD0E1" />
                  <Text style={styles.userNameText}>{userName}</Text>
                </View>

                <Text style={styles.cardTitle}>
                  {data.title || "WORKOUT COMPLETED"}
                </Text>

                {data.subtitle ? (
                  <Text style={styles.cardSubtitle}>{data.subtitle}</Text>
                ) : null}
              </View>

              {/* Metrics Grid */}
              <View style={styles.metricsGrid}>
                {(data.metrics || [
                  { label: "Steps", value: "10,240", icon: "footsteps", color: "#4FC3F7" },
                  { label: "Water", value: "8 / 10", unit: "glasses", icon: "water", color: "#26C6DA" },
                  { label: "Sleep", value: "7.8", unit: "hours", icon: "moon", color: "#AB47BC" },
                  { label: "Streak", value: "🔥 7", unit: "days", icon: "flame", color: "#FF7043" },
                ]).slice(0, 4).map((metric, i) => (
                  <View key={i} style={styles.metricCard}>
                    <Ionicons
                      name={metric.icon as any}
                      size={18}
                      color={metric.color || "#4DD0E1"}
                    />
                    <Text style={styles.metricValue}>{metric.value}</Text>
                    <Text style={styles.metricLabel}>
                      {metric.label} {metric.unit ? `(${metric.unit})` : ""}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Footer Watermark */}
              <View style={styles.cardFooter}>
                <View style={styles.footerLine} />
                <Text style={styles.footerTag}>TRANSFORMING WITH INESS FITNESS</Text>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <TouchableOpacity
            style={styles.shareBtn}
            onPress={handleShare}
            disabled={sharing || postingToFeed}
            activeOpacity={0.8}
          >
            {sharing ? (
              <ActivityIndicator color="#000" />
            ) : (
              <>
                <Ionicons name="share-social" size={18} color="#000" />
                <Text style={styles.shareBtnText}>Share to Stories / WhatsApp</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Post to Iness Community Activity Feed Button */}
          <TouchableOpacity
            style={styles.communityPostBtn}
            onPress={handlePostToCommunityFeed}
            disabled={postingToFeed || sharing}
            activeOpacity={0.85}
          >
            {postingToFeed ? (
              <ActivityIndicator color="#67C694" />
            ) : (
              <>
                <Text style={{ fontSize: 16 }}>👊</Text>
                <Text style={styles.communityPostBtnText}>Post to Gym Partner Activity Feed</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.82)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  contentContainer: {
    alignItems: "center",
    width: "100%",
  },
  topBar: {
    width: CARD_WIDTH,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  topTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  cardWrapper: {
    borderRadius: 24,
    overflow: "hidden",
    shadowColor: "#00E5FF",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  card: {
    borderRadius: 24,
    padding: 22,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  glowTopRight: {
    position: "absolute",
    top: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(0, 229, 255, 0.15)",
  },
  glowBottomLeft: {
    position: "absolute",
    bottom: -40,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(255, 112, 67, 0.12)",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  brandBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(255, 213, 79, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  brandName: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 2,
  },
  dateText: {
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 11,
    fontWeight: "500",
  },
  cardMiddle: {
    marginVertical: 12,
  },
  userBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  userNameText: {
    color: "#E0F7FA",
    fontSize: 12,
    fontWeight: "600",
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.5,
    lineHeight: 28,
  },
  cardSubtitle: {
    color: "#80CBC4",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  metricCard: {
    width: (CARD_WIDTH - 44 - 10) / 2,
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  metricValue: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 6,
  },
  metricLabel: {
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 10,
    fontWeight: "500",
    marginTop: 2,
  },
  cardFooter: {
    alignItems: "center",
    marginTop: 10,
  },
  footerLine: {
    width: "100%",
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    marginBottom: 8,
  },
  footerTag: {
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  shareBtn: {
    width: CARD_WIDTH,
    backgroundColor: "#FFD54F",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 20,
  },
  shareBtnText: {
    color: "#000000",
    fontSize: 14,
    fontWeight: "700",
  },
  communityPostBtn: {
    width: CARD_WIDTH,
    backgroundColor: "rgba(103, 198, 148, 0.16)",
    borderWidth: 1.5,
    borderColor: "rgba(103, 198, 148, 0.45)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 10,
  },
  communityPostBtnText: {
    color: "#67C694",
    fontSize: 14,
    fontWeight: "700",
  },
});

