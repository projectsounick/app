import React, { useEffect } from "react";
import {
  Modal,
  Pressable,
  View,
  Image,
  Text,
  Dimensions,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";

interface ImageViewerModalProps {
  visible: boolean;
  onClose: () => void;
  imageUrl: string | null;
}

const ImageViewerModal: React.FC<ImageViewerModalProps> = ({
  visible,
  onClose,
  imageUrl,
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
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.closeCircleButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {imageUrl && (
          <Image
            source={{ uri: imageUrl }}
            style={styles.image}
            resizeMode="contain"
          />
        )}
        <Text style={styles.text}>Tap anywhere to close</Text>
      </View>
    </Modal>
  );
};

const getStyles = (theme: any, insets: any) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: "center",
      alignItems: "center",
    },
    topBar: {
      position: "absolute",
      top: Math.max(insets.top, Platform.OS === "ios" ? 44 : 16) + 8,
      right: 16,
      zIndex: 50,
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
    image: {
      width: Dimensions.get("window").width * 0.92,
      height: Dimensions.get("window").height * 0.75,
      borderRadius: 12,
    },
    text: {
      marginTop: 20,
      color: theme.colors.text,
      fontSize: theme.fontSizes.regular,
      textAlignVertical: "center",
    },
  });

export default ImageViewerModal;
