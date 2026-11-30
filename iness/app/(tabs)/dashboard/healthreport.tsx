import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import NormalHeader from "@/src/modules/NormalHeader";
import { userService } from "@/src/services/user.service";
import { uploadToAzureFromExpo } from "@/utils/azureUtils";
import MedicalCitationsModal from "@/src/Modals/MedicalCitationsModal";

export default function HealthReportScreen() {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [healthReportUrl, setHealthReportUrl] = useState<string | null>(null);
  const [uploadingName, setUploadingName] = useState<string>("");
  const [citationsModalVisible, setCitationsModalVisible] = useState(false);

  useEffect(() => {
    loadUserReport();
  }, []);

  const loadUserReport = async () => {
    try {
      setInitialLoading(true);
      const userStr = await AsyncStorage.getItem("user");
      if (userStr) {
        const user = JSON.parse(userStr);
        if (user.healthReport) {
          setHealthReportUrl(user.healthReport);
        }
      }
    } catch (e) {
      console.warn("Failed to load user health report:", e);
    } finally {
      setInitialLoading(false);
    }
  };

  const handlePickAndUploadPDF = async () => {
    try {
      const result: any = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
      });

      if (!result.canceled && result.assets?.length) {
        const file = result.assets[0];
        setLoading(true);
        setUploadingName(file.name || "health-report.pdf");

        const userStr = await AsyncStorage.getItem("user");
        if (!userStr) {
          throw new Error("User session not found.");
        }
        const user = JSON.parse(userStr);
        const safeFileName = String(file.name || `report-${Date.now()}.pdf`).replace(
          /[^a-zA-Z0-9._-]/g,
          "-"
        );
        const uploadFileName = `${user._id}_${Date.now()}_${safeFileName}`;

        const storageDetails = await userService.getStorageAccountDetails(
          "healthreport",
          uploadFileName
        );
        const { storageAccountName, sasToken } = storageDetails.data;

        const uploaded = await uploadToAzureFromExpo(
          file.uri,
          uploadFileName,
          sasToken,
          storageAccountName,
          "admin-data",
          "healthreport"
        );

        const updateRes = await userService.updateUser({ healthReport: uploaded });
        if (updateRes.success) {
          user.healthReport = uploaded;
          await AsyncStorage.setItem("user", JSON.stringify(user));
          setHealthReportUrl(uploaded);
          Alert.alert("Success", "Health report uploaded successfully!");
        } else {
          throw new Error(updateRes.message || "Failed to save health report.");
        }
      }
    } catch (err: any) {
      Alert.alert("Upload Error", err?.message || "Failed to upload health report.");
    } finally {
      setLoading(false);
      setUploadingName("");
    }
  };

  const handleOpenReport = () => {
    if (healthReportUrl) {
      Linking.openURL(healthReportUrl).catch(() => {
        Alert.alert("Error", "Unable to open document in browser.");
      });
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: theme.colors.background },
      ]}
      edges={["top", "left", "right"]}
    >
      <View style={styles.headerContainer}>
        <NormalHeader screenName="Health Report" />
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Info Banner */}
        <View
          style={[
            styles.infoCard,
            {
              backgroundColor: theme.colors.backgroundSecondary,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.iconCircle}>
            <Ionicons
              name="document-text-outline"
              size={24}
              color={theme.colors.secondPrimary}
            />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text
              style={[
                styles.cardTitle,
                { color: theme.colors.text, fontFamily: theme.fonts.bold },
              ]}
            >
              Medical & Health Records
            </Text>
            <Text
              style={[
                styles.cardSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              Upload PDF health checkups, blood reports, or doctor recommendations to help customize your workout safety and nutrition.
            </Text>
          </View>
        </View>

        {/* Current Active Report Card */}
        {initialLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={theme.colors.secondPrimary} />
          </View>
        ) : healthReportUrl ? (
          <View
            style={[
              styles.reportActiveCard,
              {
                backgroundColor: isDark
                  ? "rgba(16,185,129,0.12)"
                  : "rgba(16,185,129,0.08)",
                borderColor: "#10B981",
              },
            ]}
          >
            <View style={styles.reportActiveTopRow}>
              <View style={styles.reportBadge}>
                <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                <Text style={styles.reportBadgeText}>Active Report On File</Text>
              </View>
            </View>

            <Text style={[styles.reportInfoText, { color: theme.colors.text }]}>
              Your health report is securely attached to your profile for trainer review.
            </Text>

            <View style={styles.reportActionsRow}>
              <TouchableOpacity
                onPress={handleOpenReport}
                style={[styles.viewReportBtn, { borderColor: "#10B981" }]}
                activeOpacity={0.75}
              >
                <Ionicons name="eye-outline" size={16} color="#10B981" />
                <Text style={styles.viewReportBtnText}>View Uploaded PDF</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handlePickAndUploadPDF}
                disabled={loading}
                style={[
                  styles.replaceReportBtn,
                  { backgroundColor: theme.colors.secondPrimary },
                ]}
                activeOpacity={0.8}
              >
                <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
                <Text style={styles.replaceReportBtnText}>Replace PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: theme.colors.backgroundSecondary,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="file-upload-outline"
              size={44}
              color={theme.colors.textMuted}
            />
            <Text
              style={[
                styles.emptyTitle,
                { color: theme.colors.text, fontFamily: theme.fonts.bold },
              ]}
            >
              No Health Report Uploaded
            </Text>
            <Text
              style={[
                styles.emptySubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              You haven't uploaded a health report yet. You can upload one anytime below.
            </Text>

            <TouchableOpacity
              onPress={handlePickAndUploadPDF}
              disabled={loading}
              style={[
                styles.uploadBtn,
                { backgroundColor: theme.colors.secondPrimary },
              ]}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="cloud-upload" size={18} color="#FFFFFF" />
                  <Text style={styles.uploadBtnText}>Upload PDF Health Report</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {loading && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color={theme.colors.secondPrimary} />
            <Text
              style={[
                styles.loadingBannerText,
                { color: theme.colors.textSecondary },
              ]}
            >
              Uploading {uploadingName}...
            </Text>
          </View>
        )}

        {/* Disclaimer & Citations Box */}
        <View
          style={[
            styles.disclaimerBox,
            {
              backgroundColor: isDark
                ? "rgba(151,71,255,0.08)"
                : "rgba(151,71,255,0.05)",
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.disclaimerHeader}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={theme.colors.secondPrimary}
            />
            <Text
              style={[
                styles.disclaimerTitle,
                { color: theme.colors.secondPrimary },
              ]}
            >
              Medical Disclaimer
            </Text>
          </View>
          <Text
            style={[
              styles.disclaimerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            Health reports uploaded here are solely used for informational purposes to tailor exercise safety and avoid risky movements. Iness does not provide clinical diagnosis or medical treatments. Always consult your personal physician.
          </Text>

          <TouchableOpacity
            onPress={() => setCitationsModalVisible(true)}
            style={styles.citationLinkBtn}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name="book-open-outline"
              size={14}
              color={theme.colors.secondPrimary}
            />
            <Text
              style={[
                styles.citationLinkText,
                { color: theme.colors.secondPrimary },
              ]}
            >
              View Official Health Guidelines & Citations →
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <MedicalCitationsModal
        visible={citationsModalVisible}
        onClose={() => setCitationsModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 40,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(151,71,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: "center",
  },
  reportActiveCard: {
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    marginBottom: 20,
  },
  reportActiveTopRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  reportBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reportBadgeText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#10B981",
  },
  reportInfoText: {
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 16,
  },
  reportActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  viewReportBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    backgroundColor: "transparent",
  },
  viewReportBtnText: {
    color: "#10B981",
    fontSize: 13,
    fontWeight: "700",
  },
  replaceReportBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 12,
    gap: 6,
  },
  replaceReportBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  emptyCard: {
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    paddingHorizontal: 22,
    borderRadius: 14,
    gap: 8,
  },
  uploadBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  loadingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 16,
  },
  loadingBannerText: {
    fontSize: 13,
  },
  disclaimerBox: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  disclaimerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  disclaimerTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  disclaimerText: {
    fontSize: 12.5,
    lineHeight: 17.5,
    marginBottom: 10,
  },
  citationLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  citationLinkText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
