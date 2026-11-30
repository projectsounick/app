import React, { useState } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { Ionicons } from "@expo/vector-icons";
import { useGlobalTheme, useTheme } from "../Theme/ThemeContext";
import { userService } from "../services/user.service";
import { uploadToAzureFromExpo } from "@/utils/azureUtils";
import MedicalCitationsModal from "../Modals/MedicalCitationsModal";

const { width } = Dimensions.get("window");

interface HealthReportUploaderProps {
  modalVisible: boolean;
  setModalVisible: (visible: boolean) => void;
}

const HealthReportUploader = ({
  modalVisible,
  setModalVisible,
}: HealthReportUploaderProps) => {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [citationsModalVisible, setCitationsModalVisible] = useState(false);

  const checkPermission = async () => {
    const granted = await new Promise<boolean>((resolve) => {
      Alert.alert(
        "Permission Required",
        "Continue to the system picker to select a PDF health report.",
        [
          { text: "Cancel", onPress: () => resolve(false), style: "cancel" },
          { text: "OK", onPress: () => resolve(true) },
        ],
        { cancelable: false }
      );
    });
    return granted;
  };

  const pickAndUploadPDF = async () => {
    try {
      const permission = await checkPermission();
      if (!permission) return;

      const result: any = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
      });
      if (!result.canceled && result.assets?.length) {
        const file = result.assets[0];
        setLoading(true);
        setFileName(file.name);

        const userStr = await AsyncStorage.getItem("user");
        if (!userStr) {
          throw new Error("User not found");
        }
        const user = JSON.parse(userStr);
        const safeFileName = String(file.name || `report-${Date.now()}.pdf`).replace(
          /[^a-zA-Z0-9._-]/g,
          "-"
        );
        const uploadFileName = `${user._id}_${Date.now()}_${safeFileName}`;
        const storageDetails =
          await userService.getStorageAccountDetails(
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

        setUploadedUrl(uploaded);
        setLoading(false);

        const response = await userService.updateUser({
          healthReport: uploaded,
        });
        if (response.success) {
          Alert.alert("Success", "Health report uploaded successfully!");
          user.healthReport = uploaded;
          await AsyncStorage.setItem("user", JSON.stringify(user));
          await AsyncStorage.setItem("healthReportUploaded", "true");
          setModalVisible(false);
        } else {
          throw new Error("Failed to update health report on server");
        }
      }
    } catch (err) {
      Alert.alert("Error", "Failed to upload the health report.");
      setLoading(false);
    }
  };

  const handleClose = async () => {
    if (loading) return;
    await AsyncStorage.setItem("healthReportDismissed", "true");
    setModalVisible(false);
  };

  return (
    <Modal
      animationType="fade"
      visible={modalVisible}
      transparent
      onRequestClose={handleClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.overlay,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: width * 0.85,
            borderRadius: 20,
            backgroundColor: theme.colors.background,
            overflow: "hidden",
            ...(isDark ? {} : {
              elevation: 10,
              shadowColor: theme.colors.black,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
            }),
          }}
        >
          {/* Simple Header */}
          <View
            style={{
              paddingTop: 20,
              paddingBottom: 20,
              paddingHorizontal: 20,
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              backgroundColor: theme.colors.background,
              borderBottomWidth: 1,
              borderBottomColor: theme.colors.border,
            }}
          >
            <Text
              style={{
                color: theme.colors.text,
                fontSize: theme.fontSizes.large,
                fontWeight: theme.fontWeights.bold as "700",
                textAlign: "center",
                fontFamily: theme.fonts.bold,
                marginTop: 10,
              }}
            >
              Upload Health Report
            </Text>

            <TouchableOpacity
              onPress={handleClose}
              style={{
                position: "absolute",
                top: 20,
                right: 15,
                width: 32,
                height: 32,
                borderRadius: 16,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: isDark ? theme.colors.backgroundCard : theme.colors.backgroundSecondary,
              }}
            >
              {loading ? (
                <ActivityIndicator size="small" color={theme.colors.text} />
              ) : (
                <Ionicons name="close" size={20} color={theme.colors.text} />
              )}
            </TouchableOpacity>
          </View>

          <View style={{ padding: 25, alignItems: "center" }}>
            <Text
              style={{
                textAlign: "center",
                fontSize: theme.fontSizes.regularSmall,
                fontFamily: theme.fonts.medium,
                color: theme.colors.textSecondary,
                marginBottom: 12,
                lineHeight: 20,
              }}
            >
              Uploading your health report helps us analyze your fitness data
              and provide personalized recommendations. Please select a PDF file
              from your device.
            </Text>
            <Text
              style={{
                textAlign: "center",
                fontSize: theme.fontSizes.small,
                fontFamily: theme.fonts.regular,
                color: theme.colors.textMuted,
                marginBottom: 14,
                lineHeight: 16,
                fontStyle: "italic",
              }}
            >
              Note: Recommendations provided are for informational fitness purposes only
              and are not a substitute for professional medical advice, diagnosis, or clinical treatment. Always
              consult with a qualified healthcare provider.
            </Text>

            <TouchableOpacity
              onPress={() => setCitationsModalVisible(true)}
              style={{
                marginBottom: 16,
                paddingVertical: 6,
                paddingHorizontal: 12,
                borderRadius: 8,
                backgroundColor: isDark ? "rgba(151,71,255,0.15)" : "rgba(151,71,255,0.08)",
                borderWidth: 1,
                borderColor: theme.colors.secondPrimary,
              }}
              activeOpacity={0.7}
            >
              <Text
                style={{
                  color: theme.colors.secondPrimary,
                  fontSize: 12,
                  fontFamily: theme.fonts.medium,
                  fontWeight: "600",
                }}
              >
                View Scientific Citations & Health Guidelines →
              </Text>
            </TouchableOpacity>

            {loading ? (
              <View
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  marginVertical: 15,
                }}
              >
                <ActivityIndicator size="large" color={theme.colors.secondPrimary} />
                <Text style={{ marginTop: 10, color: theme.colors.text }}>
                  Uploading {fileName}...
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={pickAndUploadPDF}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.colors.success,
                  paddingVertical: 14,
                  paddingHorizontal: 25,
                  borderRadius: 35,
                  marginBottom: 10,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  ...(isDark ? {} : {
                    shadowColor: theme.colors.black,
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.3,
                    shadowRadius: 5,
                    elevation: 3,
                  }),
                }}
              >
                <Ionicons name="cloud-upload" size={24} color={theme.colors.textWhite} />
                <Text
                  style={{
                    color: theme.colors.textWhite,
                    fontWeight: theme.fontWeights.bold as "700",
                    marginLeft: 12,
                    fontSize: theme.fontSizes.regular,
                    fontFamily: theme.fonts.bold,
                  }}
                >
                  Upload Report
                </Text>
              </TouchableOpacity>
            )}

            {uploadedUrl && (
              <Text
                style={{
                  marginTop: 15,
                  color: theme.colors.success,
                  fontSize: theme.fontSizes.regularSmall,
                  textAlign: "center",
                }}
              >
                Uploaded URL: {uploadedUrl}
              </Text>
            )}
          </View>
        </View>
      </View>

      <MedicalCitationsModal
        visible={citationsModalVisible}
        onClose={() => setCitationsModalVisible(false)}
      />
    </Modal>
  );
};

export default HealthReportUploader;
