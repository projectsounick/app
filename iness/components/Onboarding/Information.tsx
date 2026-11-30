import React, { useRef, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
  ScrollView,
  Linking,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import MedicalCitationsModal from "@/src/Modals/MedicalCitationsModal";

const { height } = Dimensions.get("window");

interface Props {
  showIntroModal: boolean;
  setShowIntroModal: (value: boolean) => void;
}

const infoItems = [
  {
    icon: "human-male-height",
    text: "Height, weight, and age help us calculate your BMI, track progress, and tailor safe workout intensities.",
  },
  {
    icon: "target",
    text: "Your goals and current activity level allow us to design programs that match your lifestyle.",
  },
  {
    icon: "shield-check",
    text: "Health & exercise history helps avoid risky movements and keeps your customized workout plan safe and effective.",
  },
  {
    icon: "food-apple",
    text: "Dietary preferences help us identify your eating habits and provide personalized nutrition guidance.",
  },
];

export default function OnboardingInfoModal({
  showIntroModal,
  setShowIntroModal,
}: Props) {
  const theme = useGlobalTheme();
  const slideAnim = useRef(new Animated.Value(height)).current;
  const [citationsModalVisible, setCitationsModalVisible] = useState(false);

  useEffect(() => {
    if (showIntroModal) {
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 50,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: height,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [showIntroModal]);

  const handleProceed = () => {
    setShowIntroModal(false);
  };

  const handleSkip = () => {
    setShowIntroModal(false);
  };

  const styles = getStyles(theme);

  return (
    <Modal transparent visible={showIntroModal} animationType="fade">
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={() => setShowIntroModal(false)}
      />

      <Animated.View
        style={[styles.modalContainer, { transform: [{ translateY: slideAnim }] }]}
      >
        <View style={styles.handle} />

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.headerRow}>
            <Text style={styles.heading}>Why We Ask{"\n"}These Details</Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowIntroModal(false)}
            >
              <Ionicons name="close" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Top Medical & Scientific Sources Banner */}
          <TouchableOpacity
            style={[
              styles.topCitationsBanner,
              {
                backgroundColor: `${theme.colors.secondPrimary}10`,
                borderColor: `${theme.colors.secondPrimary}28`,
              },
            ]}
            onPress={() => setCitationsModalVisible(true)}
            activeOpacity={0.75}
          >
            <View style={styles.topCitationsLeft}>
              <MaterialCommunityIcons
                name="book-open-outline"
                size={16}
                color={theme.colors.secondPrimary}
              />
              <Text style={[styles.topCitationsText, { color: theme.colors.text }]}>
                Health Standards & Medical Citations
              </Text>
            </View>
            <View style={styles.topCitationsRight}>
              <Text style={[styles.topCitationsAction, { color: theme.colors.secondPrimary }]}>
                Read sources
              </Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={theme.colors.secondPrimary}
              />
            </View>
          </TouchableOpacity>

          {infoItems.map((item, index) => (
            <View key={index} style={styles.infoCard}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons
                  name={item.icon as any}
                  size={22}
                  color={theme.colors.secondPrimary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.infoText}>{item.text}</Text>
              </View>
            </View>
          ))}

          <View style={styles.disclaimer}>
            <MaterialCommunityIcons
              name="lock-outline"
              size={16}
              color={theme.colors.textMuted}
            />
            <Text style={styles.disclaimerText}>
              Your information is private and secure
            </Text>
          </View>
        </ScrollView>

        <View style={styles.buttonRow}>
          <TouchableOpacity style={styles.proceedButton} onPress={handleProceed}>
            <Text style={styles.proceedButtonText}>Let's Begin</Text>
            <MaterialCommunityIcons
              name="arrow-right"
              size={20}
              color="#FFFFFF"
              style={{ marginLeft: 8 }}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
            <Text style={styles.skipButtonText}>Skip</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* Full Citations Modal */}
      <MedicalCitationsModal
        visible={citationsModalVisible}
        onClose={() => setCitationsModalVisible(false)}
      />
    </Modal>
  );
}

const getStyles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  modalContainer: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    maxHeight: height * 0.75,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingBottom: 34,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: theme.colors.lightGrey,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 16,
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
  },
  heading: {
    fontSize: 26,
    fontWeight: "700",
    color: theme.colors.text,
    fontFamily: theme.fonts.bold,
    lineHeight: 32,
  },
  closeButton: {
    backgroundColor: theme.colors.backgroundSecondary,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
    backgroundColor: theme.colors.backgroundCardLight, // Purple tint background
  },
  infoText: {
    fontSize: 14,
    lineHeight: 21,
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.regular,
  },
  topCitationsBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  topCitationsLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  topCitationsText: {
    fontSize: 12,
    fontWeight: "600",
    fontFamily: theme.fonts.medium,
  },
  topCitationsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginLeft: 8,
  },
  topCitationsAction: {
    fontSize: 12,
    fontWeight: "600",
    fontFamily: theme.fonts.medium,
  },
  disclaimer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    marginTop: 8,
  },
  disclaimerText: {
    fontSize: 13,
    color: theme.colors.textMuted,
    marginLeft: 8,
    fontFamily: theme.fonts.regular,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  proceedButton: {
    flex: 2,
    backgroundColor: theme.colors.success,
    borderRadius: 16,
    height: 52,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  proceedButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 16,
    fontFamily: theme.fonts.bold,
  },
  skipButton: {
    flex: 1,
    backgroundColor: theme.colors.backgroundSecondary,
    borderRadius: 16,
    height: 52,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  skipButtonText: {
    color: theme.colors.textSecondary,
    fontWeight: "600",
    fontSize: 16,
    fontFamily: theme.fonts.medium,
  },
});
