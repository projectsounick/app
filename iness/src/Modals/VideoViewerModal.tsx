import React, { memo, useEffect } from "react";
import {
  Modal,
  Pressable,
  View,
  Text,
  Dimensions,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Video, ResizeMode } from "@/src/modules/AppVideo";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";

interface VideoViewerModalProps {
  visible: boolean;
  onClose: () => void;
  videoUrl: string | null;
}

const VideoViewerModal: React.FC<VideoViewerModalProps> = ({
  visible,
  onClose,
  videoUrl,
}) => {
  const insets = useSafeAreaInsets();
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme, insets);

  useEffect(() => {
    if (!visible) return;
    const backAction = () => {
      onClose();
      return true;
    };
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction
    );
    return () => backHandler.remove();
  }, [visible, onClose]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        {/* Full-screen backdrop to catch taps outside */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        {/* Top Control Bar with Close & Minimize buttons */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.pillButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Minimize video"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="contract-outline" size={18} color="#FFFFFF" />
            <Text style={styles.pillButtonText}>Minimize</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.closeCircleButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close video viewer"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Video Player Container */}
        <View style={styles.videoWrapper}>
          {videoUrl && (
            <Video
              source={{ uri: videoUrl }}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              style={styles.video}
              shouldPlay
            />
          )}
        </View>

        <TouchableOpacity onPress={onClose} activeOpacity={0.8} style={styles.bottomTap}>
          <Text style={styles.text}>Tap Minimize, ✕ or here to return</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

const getStyles = (theme: any, insets: any) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.94)",
      justifyContent: "center",
      alignItems: "center",
    },
    topBar: {
      position: "absolute",
      top: Math.max(insets.top, Platform.OS === "ios" ? 44 : 16) + 8,
      left: 16,
      right: 16,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      zIndex: 50,
    },
    pillButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(0, 0, 0, 0.75)",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.3)",
    },
    pillButtonText: {
      color: "#FFFFFF",
      fontSize: 13,
      fontWeight: "600",
    },
    closeCircleButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: "rgba(0, 0, 0, 0.75)",
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.3)",
    },
    videoWrapper: {
      width: Dimensions.get("window").width,
      height: Dimensions.get("window").height * 0.7,
      justifyContent: "center",
      alignItems: "center",
    },
    video: {
      width: Dimensions.get("window").width,
      height: "100%",
    },
    bottomTap: {
      position: "absolute",
      bottom: Math.max(insets.bottom, 20) + 10,
      paddingHorizontal: 16,
      paddingVertical: 8,
      backgroundColor: "rgba(0, 0, 0, 0.6)",
      borderRadius: 16,
    },
    text: {
      color: "rgba(255, 255, 255, 0.8)",
      fontSize: theme.fontSizes.small || 12,
    },
  });

export default memo(VideoViewerModal);
