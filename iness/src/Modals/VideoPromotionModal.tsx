import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Dimensions,
  Modal,
  ActivityIndicator,
  Pressable,
  AppState,
  AppStateStatus,
  Platform,
} from "react-native";
import { Video, ResizeMode } from "@/src/modules/AppVideo";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused, useFocusEffect, usePathname } from "expo-router";
import {
  promotionalVideoService,
  PromotionalVideoItem,
} from "../services/promotionalVideo.service";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";

const PromoVideoModal = () => {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [showModal, setShowModal] = useState(false);
  const [currentVideo, setCurrentVideo] = useState<PromotionalVideoItem | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFocused = useIsFocused();
  const pathname = usePathname();

  const videoSource = useMemo(
    () =>
      videoUrl
        ? {
            uri: videoUrl,
            overrideFileExtensionAndroid: "mp4",
          }
        : null,
    [videoUrl]
  );

  const stopPlayback = useCallback((shouldUnload: boolean = false) => {
    setIsPlaying(false);
    if (shouldUnload) {
      setVideoUrl(null);
    }
  }, []);

  // Check for promotional video quickly on screen mount
  useEffect(() => {
    let isMounted = true;
    const checkForVideo = async () => {
      try {
        const video = await promotionalVideoService.checkForPromotionalVideo();

        if (isMounted && video) {
          setCurrentVideo(video);
          setVideoUrl(video.url);
          setIsPlaying(true);
          setShowModal(true);
        } else if (isMounted) {
          setLoading(false);
        }
      } catch (err) {
        console.error("Error checking for promotional video:", err);
        if (isMounted) setLoading(false);
      }
    };

    // 400ms delay to let the initial dashboard screen paint smoothly first
    checkTimerRef.current = setTimeout(() => {
      checkForVideo();
    }, 400);

    return () => {
      isMounted = false;
      if (checkTimerRef.current) {
        clearTimeout(checkTimerRef.current);
      }
    };
  }, []);

  // Pause immediately whenever user switches tabs or navigates away
  useFocusEffect(
    useCallback(() => {
      // Screen focused
      return () => {
        // Screen lost focus (user switched tab or navigated away) -> pause video!
        setIsPlaying(false);
      };
    }, [])
  );

  // Tab switch listener via isFocused
  useEffect(() => {
    if (!isFocused) {
      setIsPlaying(false);
      setVideoUrl(null);
    } else if (showModal && currentVideo) {
      setVideoUrl(currentVideo.url);
      setIsPlaying(true);
    }
  }, [isFocused, showModal, currentVideo]);

  // Tab switch listener via pathname change
  useEffect(() => {
    const isDashboardTab =
      !pathname ||
      pathname === "/" ||
      pathname.includes("dashboard/tabs") ||
      pathname.includes("(tabs)");

    if (!isDashboardTab) {
      setIsPlaying(false);
      // Unload video to free hardware decoder memory when user navigates away
      setVideoUrl(null);
    }
  }, [pathname]);

  // Pause when app goes to background or becomes inactive
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState !== "active") {
        setIsPlaying(false);
        // Release video decoder resources when app goes to background
        // This prevents the OS from killing the app due to high memory usage
        setVideoUrl(null);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [stopPlayback]);

  const handleClose = async () => {
    try {
      setIsPlaying(false);
      setIsFullscreen(false);
      await stopPlayback(true);

      // Close modal immediately
      setShowModal(false);

      // If user selected "Don't show again", persist to MongoDB UserDetails & local storage
      if (dontShowAgain && currentVideo) {
        await promotionalVideoService.dismissPromotionalVideo(currentVideo.number || 1);
      }
    } catch (err) {
      console.error("Error closing promo video modal:", err);
      setShowModal(false);
    }
  };

  const handlePlayPause = () => {
    setIsPlaying((currentlyPlaying) => !currentlyPlaying);
  };

  const handleExpand = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <Modal transparent visible={showModal} animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.overlayPressable} onPress={!isFullscreen ? handleClose : undefined} />
        <View style={[styles.modalContainer, isFullscreen && styles.modalContainerFullscreen]}>
          {!isFullscreen && (
            <>
              {/* Top Handle Bar */}
              <View style={styles.handleBar} />

              {/* Header */}
              <View style={styles.headerContainer}>
                <View style={styles.iconContainer}>
                  <Ionicons name="school-outline" size={28} color={theme.colors.secondPrimary} />
                </View>
                <View style={styles.titleContainer}>
                  <Text style={styles.modalTitle}>Watch & Learn</Text>
                  <Text style={styles.modalSubtitle}>Discover what's new</Text>
                </View>
                <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                  <Ionicons name="close" size={20} color={theme.colors.text} />
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* Fullscreen Header */}
          {isFullscreen && (
            <View style={styles.fullscreenHeader}>
              <View style={styles.fullscreenTitleContainer}>
                <Ionicons name="school-outline" size={24} color={theme.colors.secondPrimary} style={{ marginRight: 8 }} />
                <Text style={styles.fullscreenTitle}>Watch & Learn</Text>
              </View>
              <View style={styles.fullscreenActions}>
                <TouchableOpacity
                  style={styles.fullscreenDontShowOption}
                  onPress={() => setDontShowAgain((prev) => !prev)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={dontShowAgain ? "checkbox" : "square-outline"}
                    size={20}
                    color={theme.colors.textWhite}
                  />
                  <Text style={styles.fullscreenDontShowText}>Don't show again</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleClose} style={styles.fullscreenCloseButton}>
                  <Ionicons name="close" size={24} color={theme.colors.textWhite} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Video Container */}
          <View style={[styles.videoContainer, isFullscreen && styles.videoContainerFullscreen]}>
            {videoSource ? (
              <View style={[styles.videoWrapper, isFullscreen && styles.videoWrapperFullscreen]}>
                <Video
                  source={videoSource}
                  shouldPlay={isPlaying}
                  isLooping={true}
                  useNativeControls={false}
                  resizeMode={ResizeMode.CONTAIN}
                  style={styles.video}
                  onLoad={() => setLoading(false)}
                  onReadyForDisplay={() => setLoading(false)}
                  onPlaybackStatusUpdate={(status) => {
                    if (status.isLoaded) {
                      setLoading(false);
                    }
                  }}
                  onError={(error) => {
                    console.error("Video error:", error);
                    setLoading(false);
                  }}
                />
                {loading && (
                  <View style={styles.loaderOverlay}>
                    <ActivityIndicator size="large" color={theme.colors.secondPrimary} />
                    <Text style={styles.loadingText}>Loading video...</Text>
                  </View>
                )}
                {/* Play/Pause Overlay Button (Center) */}
                <TouchableOpacity
                  onPress={handlePlayPause}
                  style={styles.playPauseButton}
                  activeOpacity={0.8}
                >
                  {!isPlaying && !loading && (
                    <View style={styles.playPauseIconContainer}>
                      <Ionicons
                        name="play"
                        size={36}
                        color="#FFFFFF"
                      />
                    </View>
                  )}
                </TouchableOpacity>

                {/* Video Controls Overlay (Bottom Right) */}
                <View style={styles.videoControlsOverlay}>
                  {/* Expand/Contract Button */}
                  <TouchableOpacity
                    onPress={handleExpand}
                    style={styles.controlButton}
                    activeOpacity={0.8}
                  >
                    <View style={styles.controlIconContainer}>
                      <Ionicons
                        name={isFullscreen ? "contract" : "expand"}
                        size={18}
                        color={theme.colors.textWhite}
                      />
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.loaderContainer}>
                <ActivityIndicator size="large" color={theme.colors.secondPrimary} />
                <Text style={styles.loadingText}>Preparing your video...</Text>
              </View>
            )}
          </View>

          {/* Bottom Footer with "Don't show again" toggle and Done button */}
          {!isFullscreen && (
            <View style={styles.footerContainer}>
              <TouchableOpacity
                style={styles.dontShowAgainOption}
                activeOpacity={0.7}
                onPress={() => setDontShowAgain((prev) => !prev)}
              >
                <Ionicons
                  name={dontShowAgain ? "checkbox" : "square-outline"}
                  size={22}
                  color={dontShowAgain ? theme.colors.secondPrimary : theme.colors.textSecondary}
                />
                <Text style={styles.dontShowAgainText}>Don't show again</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dismissButton}
                activeOpacity={0.8}
                onPress={handleClose}
              >
                <Text style={styles.dismissButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

export default PromoVideoModal;

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 10,
    },
    overlayPressable: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    modalContainer: {
      backgroundColor: theme.colors.background,
      borderRadius: 20,
      width: "100%",
      maxWidth: Dimensions.get("window").width - 20,
      maxHeight: Dimensions.get("window").height * 0.65,
      height: Dimensions.get("window").height * 0.6,
      borderWidth: 1,
      borderColor: theme.colors.mediumGrey,
      overflow: "hidden",
    },
    modalContainerFullscreen: {
      width: Dimensions.get("window").width,
      height: Dimensions.get("window").height,
      maxWidth: Dimensions.get("window").width,
      maxHeight: Dimensions.get("window").height,
      borderRadius: 0,
      borderWidth: 0,
    },
    handleBar: {
      width: 50,
      height: 5,
      backgroundColor: theme.colors.textLight,
      borderRadius: 3,
      alignSelf: "center",
      marginTop: 8,
      marginBottom: 12,
    },
    headerContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      marginBottom: 12,
      position: "relative",
    },
    iconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    titleContainer: {
      flex: 1,
    },
    modalTitle: {
      fontSize: theme.fontSizes.large,
      fontWeight: theme.fontWeights.bold as "700",
      color: isDark ? theme.colors.textWhite : theme.colors.black,
      marginBottom: 4,
    },
    modalSubtitle: {
      fontSize: theme.fontSizes.regularSmall,
      fontWeight: theme.fontWeights.regular as "400",
      color: theme.colors.textSecondary,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.colors.lightGrey,
      alignItems: "center",
      justifyContent: "center",
    },
    videoContainer: {
      paddingHorizontal: 10,
      marginBottom: 6,
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    videoContainerFullscreen: {
      paddingHorizontal: 0,
      marginBottom: 0,
      width: "100%",
      height: "100%",
      justifyContent: "center",
      alignItems: "center",
    },
    videoWrapper: {
      width: "100%",
      height: "100%",
      borderRadius: 12,
      overflow: "hidden",
      backgroundColor: theme.colors.black,
      position: "relative",
    },
    videoWrapperFullscreen: {
      width: Dimensions.get("window").width,
      height: Dimensions.get("window").height,
      aspectRatio: undefined,
      borderRadius: 0,
    },
    video: {
      width: "100%",
      height: "100%",
    },
    playPauseButton: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
      zIndex: 5,
    },
    loaderOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 10,
    },
    playPauseIconContainer: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: "rgba(0, 0, 0, 0.65)",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "#FFFFFF",
    },
    videoControlsOverlay: {
      position: "absolute",
      bottom: 20,
      right: 20,
      flexDirection: "row",
      gap: 12,
      zIndex: 10,
    },
    controlButton: {
      // Touchable area
    },
    controlIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.success + "E6",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "rgba(255, 255, 255, 0.3)",
    },
    loaderContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    },
    loaderIconContainer: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 8,
    },
    loadingText: {
      marginTop: 20,
      fontSize: theme.fontSizes.regular,
      color: theme.colors.textSecondary,
      fontWeight: "500",
    },
    errorContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    },
    errorText: {
      marginTop: 16,
      fontSize: theme.fontSizes.regular,
      color: theme.colors.textMuted,
      fontWeight: "500",
    },
    fullscreenHeader: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: Platform.OS === "ios" ? 50 : 20,
      paddingBottom: 16,
      backgroundColor: theme.colors.overlay,
      zIndex: 20,
    },
    fullscreenTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    fullscreenTitle: {
      fontSize: theme.fontSizes.medium,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.textWhite,
    },
    fullscreenActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    fullscreenDontShowOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(0,0,0,0.55)",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.2)",
    },
    fullscreenDontShowText: {
      color: theme.colors.textWhite,
      fontSize: theme.fontSizes.small,
      fontWeight: "500",
    },
    fullscreenCloseButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.colors.textWhite + "40",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.3)",
    },
    footerContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.mediumGrey,
      backgroundColor: theme.colors.backgroundCardLight || theme.colors.background,
    },
    dontShowAgainOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 4,
    },
    dontShowAgainText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textSecondary,
      fontWeight: theme.fontWeights.medium as "500",
    },
    dismissButton: {
      backgroundColor: theme.colors.secondPrimary,
      paddingHorizontal: 20,
      paddingVertical: 8,
      borderRadius: 18,
    },
    dismissButtonText: {
      color: theme.colors.textWhite,
      fontSize: theme.fontSizes.regularSmall,
      fontWeight: theme.fontWeights.bold as "700",
    },
  });
