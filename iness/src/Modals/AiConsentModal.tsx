import React, { useState } from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { LinearGradient } from "expo-linear-gradient";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import { aiConsentUtils } from "@/src/utils/aiConsentUtils";
import PrivacyPolicyModal from "./PrivacyPolicyModal";

const { height } = Dimensions.get("window");

export interface AiConsentModalProps {
  visible: boolean;
  onClose?: () => void;
  onAccept: () => void;
  onDecline?: () => void;
  featureName?: string;
  featureTitle?: string;
}

export const AiConsentModal: React.FC<AiConsentModalProps> = ({
  visible,
  onClose,
  onAccept,
  onDecline,
  featureName,
  featureTitle,
}) => {
  const displayTitle = featureTitle || featureName || "Iness AI Wellness Features";
  const theme = useGlobalTheme();
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  const handleAgree = async () => {
    await aiConsentUtils.setConsentStatus("granted");
    onAccept();
    if (onClose) onClose();
  };

  const handleDecline = async () => {
    await aiConsentUtils.setConsentStatus("declined");
    if (onDecline) {
      onDecline();
    }
    if (onClose) onClose();
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="slide"
        onRequestClose={() => (onClose ? onClose() : handleDecline())}
        transparent={true}
      >
        <View style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}>
          <View
            style={[
              styles.container,
              {
                backgroundColor: theme.colors.background,
                maxHeight: height * 0.90,
              },
            ]}
          >
            {/* Top Drag Indicator */}
            <View style={styles.dragIndicatorContainer}>
              <View
                style={[
                  styles.dragIndicator,
                  { backgroundColor: theme.colors.divider },
                ]}
              />
            </View>

            {/* Header */}
            <View
              style={[
                styles.header,
                { borderBottomColor: theme.colors.border },
              ]}
            >
              <View style={styles.headerIconContainer}>
                <LinearGradient
                  colors={[theme.colors.primary, theme.colors.secondPrimary]}
                  style={styles.headerIconGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <MaterialCommunityIcons
                    name="shield-check"
                    size={22}
                    color="#fff"
                  />
                </LinearGradient>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text
                    style={[
                      styles.title,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.medium,
                      },
                    ]}
                  >
                    AI Processing & Privacy Consent
                  </Text>
                  <Text
                    style={[
                      styles.subtitle,
                      {
                        color: theme.colors.textSecondary,
                        fontFamily: theme.fonts.regular,
                        fontSize: theme.fontSizes.small,
                      },
                    ]}
                  >
                    Third-Party AI Services & Transparency
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => (onClose ? onClose() : handleDecline())}
                activeOpacity={0.7}
                style={[
                  styles.closeButton,
                  { backgroundColor: theme.colors.divider },
                ]}
              >
                <MaterialCommunityIcons
                  name="close"
                  size={18}
                  color={theme.colors.text}
                />
              </TouchableOpacity>
            </View>

            {/* Scrollable Disclosures */}
            <ScrollView
              style={styles.scrollArea}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              <Text
                style={[
                  styles.introText,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.regular,
                    fontSize: theme.fontSizes.regularSmall,
                  },
                ]}
              >
                Iness uses artificial intelligence to power your personalized wellness experience across{" "}
                <Text style={{ fontFamily: theme.fonts.bold }}>
                  Snap Meal nutrition scanning, Iness AI Coach conversations, and daily Steps/Sleep insights
                </Text>
                . Before any data is transmitted to our AI processors, we ask for your explicit permission.
              </Text>

              {/* Disclosure 1: What Data is Sent */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      theme.colors.backgroundCard ||
                      theme.colors.backgroundSecondary ||
                      theme.colors.background,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <MaterialCommunityIcons
                    name="database-arrow-up"
                    size={20}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.regularSmall,
                      },
                    ]}
                  >
                    1. What Personal Data is Sent
                  </Text>
                </View>
                <Text
                  style={[
                    styles.cardBody,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.regular,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  • Meal photos, food images, and optional ingredient text you capture or upload.{"\n"}
                  • Questions, wellness prompts, and fitness chats you submit to Iness AI Coach.{"\n"}
                  • Aggregated daily activity stats (step counts, sleep duration, and calorie goals) when you request AI health insights.{"\n"}
                  • We NEVER send sensitive payment, contact list, or biometric authentication data.
                </Text>
              </View>

              {/* Disclosure 2: Who the Data is Sent To */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      theme.colors.backgroundCard ||
                      theme.colors.backgroundSecondary ||
                      theme.colors.background,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <MaterialCommunityIcons
                    name="server-security"
                    size={20}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.regularSmall,
                      },
                    ]}
                  >
                    2. Who the Data is Sent To
                  </Text>
                </View>
                <Text
                  style={[
                    styles.cardBody,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.regular,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  Data is processed securely by{" "}
                  <Text style={{ fontFamily: theme.fonts.bold, color: theme.colors.text }}>
                    Google LLC (Google Gemini AI APIs)
                  </Text>{" "}
                  and/or{" "}
                  <Text style={{ fontFamily: theme.fonts.bold, color: theme.colors.text }}>
                    OpenAI, LLC
                  </Text>
                  . These enterprise providers act solely as authorized data processors on behalf of Iness under enterprise data protection terms.
                </Text>
              </View>

              {/* Disclosure 3: Protection & Equal Privacy Guarantee */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      theme.colors.backgroundCard ||
                      theme.colors.backgroundSecondary ||
                      theme.colors.background,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <MaterialCommunityIcons
                    name="lock-check"
                    size={20}
                    color="#4CAF50"
                  />
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.regularSmall,
                      },
                    ]}
                  >
                    3. Privacy & Equal Protection Guarantee
                  </Text>
                </View>
                <Text
                  style={[
                    styles.cardBody,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.regular,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  • All transmissions occur via industry-standard encrypted HTTPS/TLS connections.{"\n"}
                  • Iness confirms our third-party AI partners provide the same or equal privacy protection as outlined in our Privacy Policy.{"\n"}
                  • Your personal data, photos, and messages are <Text style={{ fontFamily: theme.fonts.bold }}>NEVER</Text> used to train public foundation models.{"\n"}
                  • Your data is never sold, leased, or shared with third-party advertisers or brokers.
                </Text>
              </View>

              {/* Disclosure 4: Optional & Revocable */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      theme.colors.backgroundCard ||
                      theme.colors.backgroundSecondary ||
                      theme.colors.background,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <MaterialCommunityIcons
                    name="hand-coin-outline"
                    size={20}
                    color={theme.colors.secondPrimary}
                  />
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.regularSmall,
                      },
                    ]}
                  >
                    4. Optional & Fully Revocable
                  </Text>
                </View>
                <Text
                  style={[
                    styles.cardBody,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.regular,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  AI processing is 100% optional. If you decline, you can still track workouts, log meals manually, and use all core fitness features. Your choice is saved to your account and can be turned on or off at any time in App Settings.
                </Text>
              </View>

              {/* View Full Policy Link */}
              <TouchableOpacity
                onPress={() => setPrivacyModalVisible(true)}
                activeOpacity={0.7}
                style={styles.policyLinkContainer}
              >
                <MaterialCommunityIcons
                  name="shield-outline"
                  size={16}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.policyLinkText,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.medium,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  Read the complete Iness Privacy Policy
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Bottom Actions */}
            <SafeAreaView edges={["bottom"]} style={styles.bottomBar}>
              <TouchableOpacity
                onPress={handleAgree}
                activeOpacity={0.85}
                style={styles.agreeButton}
              >
                <LinearGradient
                  colors={[theme.colors.primary, theme.colors.secondPrimary]}
                  style={styles.agreeButtonGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Text
                    style={[
                      styles.agreeButtonText,
                      {
                        fontFamily: theme.fonts.bold,
                        fontSize: theme.fontSizes.regular,
                      },
                    ]}
                  >
                    Agree & Enable AI
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleDecline}
                activeOpacity={0.7}
                style={styles.declineButton}
              >
                <Text
                  style={[
                    styles.declineButtonText,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.medium,
                      fontSize: theme.fontSizes.small,
                    },
                  ]}
                >
                  Decline / Use Manual Features
                </Text>
              </TouchableOpacity>
            </SafeAreaView>
          </View>
        </View>
      </Modal>

      {/* Embedded Full Privacy Policy Modal */}
      <PrivacyPolicyModal
        visible={privacyModalVisible}
        onClose={() => setPrivacyModalVisible(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  container: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  dragIndicatorContainer: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  dragIndicator: {
    width: 44,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerIconContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  headerIconGradient: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    letterSpacing: -0.2,
  },
  subtitle: {
    marginTop: 2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  scrollArea: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  introText: {
    lineHeight: 22,
    marginBottom: 16,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  cardTitle: {
    letterSpacing: -0.1,
  },
  cardBody: {
    lineHeight: 19,
  },
  policyLinkContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 6,
  },
  policyLinkText: {
    textDecorationLine: "underline",
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
  },
  agreeButton: {
    borderRadius: 14,
    overflow: "hidden",
  },
  agreeButtonGradient: {
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  agreeButtonText: {
    color: "#fff",
  },
  declineButton: {
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  declineButtonText: {},
});

export default AiConsentModal;
