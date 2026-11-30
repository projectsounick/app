import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Dimensions,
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
import eventBus from "@/event";

interface PromoVideoModalProps {
  visible?: boolean;
  onDismiss?: () => void;
}

const PromoVideoModal: React.FC<PromoVideoModalProps> = () => {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const [showModal, setShowModal] = useState(false);
  const [currentVideo, setCurrentVideo] = useState<PromotionalVideoItem | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const isFocused = useIsFocused();
  const pathname = usePathname();
  const hasTriggeredCheckRef = useRef(false);

  // Safety timeout: dismiss spinner if network is extremely slow (>8s)
  useEffect(() => {
    if (showModal && loading) {
      const timer = setTimeout(() => {
        setLoading(false);
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [showModal, loading]);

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

  // Check for promotional video ONLY after the notification flow has finished
  useEffect(() => {
    let isMounted = true;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const startVideoCheck = async () => {
      if (hasTriggeredCheckRef.current) return;
      hasTriggeredCheckRef.current = true;

      try {
        const video = await promotionalVideoService.checkForPromotionalVideo();
        if (isMounted && video && video.active) {
          setCurrentVideo(video);
          setVideoUrl(video.url);
          setIsPlaying(true);
          setLoading(true);
          setShowModal(true);
        }
      } catch (err) {
        console.warn("Error checking for promotional video:", err);
      }
    };

    // 1. Wait for notification permission sheet to finish first
    const onNotificationsFinished = () => {
      // 400ms smooth delay after notification modal dismisses before video card appears
      setTimeout(() => {
        if (isMounted) {
          startVideoCheck();
        }
      }, 400);
    };

    eventBus.on("home-notifications-flow-finished", onNotificationsFinished);

    // 2. Fallback timer: if notification flow finished immediately or wasn't needed, start check after 1800ms
    fallbackTimer = setTimeout(() => {
      if (isMounted) {
        startVideoCheck();
      }
    }, 1800);

    return () => {
      isMounted = false;
      eventBus.off("home-notifications-flow-finished", onNotificationsFinished);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  // Pause immediately whenever user switches tabs or navigates away
  useFocusEffect(
    useCallback(() => {
      return () => {
        setIsPlaying(false);
      };
    }, [])
  );

  // Tab switch listener via isFocused
  useEffect(() => {
    if (!isFocused) {
      setIsPlaying(false);
    } else if (showModal && currentVideo) {
      if (!videoUrl) setVideoUrl(currentVideo.url);
      setIsPlaying(true);
    }
  }, [isFocused, showModal, currentVideo, videoUrl]);

  // Pathname change listener
  useEffect(() => {
    const isDashboardTab =
      !pathname ||
      pathname === "/" ||
      pathname.includes("dashboard/tabs") ||
      pathname.includes("(tabs)");

    if (!isDashboardTab) {
      setIsPlaying(false);
    }
  }, [pathname]);

  // Pause when app goes to background; resume safely when returning to active
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState !== "active") {
        setIsPlaying(false);
      } else if (nextState === "active" && showModal && currentVideo) {
        // Never leave videoUrl null when app returns to foreground
        setVideoUrl(currentVideo.url);
        setIsPlaying(true);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [showModal, currentVideo]);

  const handleClose = async () => {
    try {
      setIsPlaying(false);
      setIsFullscreen(false);
      stopPlayback(true);
      setShowModal(false);

      if (dontShowAgain && currentVideo) {
        await promotionalVideoService.dismissPromotionalVideo(currentVideo.number || 1);
      }
    } catch (err) {
      console.error("Error closing promo video modal:", err);
      setShowModal(false);
    }
  };

  const handlePlayPause = () => {
    // Ignore clicks while buffering so we don't accidentally pause before playback even starts
    if (loading) return;
    setIsPlaying((currentlyPlaying) => !currentlyPlaying);
  };

  const handleExpand = () => {
    setIsFullscreen((prev) => !prev);
  };

  if (!showModal) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={styles.overlay}>
        <Pressable
          style={styles.overlayPressable}
          onPress={!isFullscreen ? handleClose : undefined}
          accessibilityLabel="Dismiss promotional video"
        />
        <View style={[styles.modalContainer, isFullscreen && styles.modalContainerFullscreen]}>
          {!isFullscreen && (
            <>
              {/* Top Handle Bar */}
              <View style={styles.handleBar} />

              {/* Header */}
              <View style={styles.headerContainer}>
                <View style={styles.iconContainer}>
                  <Ionicons name="school-outline" size={26} color={theme.colors.secondPrimary} />
                </View>
                <View style={styles.titleContainer}>
                  <Text style={styles.modalTitle}>Watch & Learn</Text>
                  <Text style={styles.modalSubtitle}>Discover what's new</Text>
                </View>
                <TouchableOpacity
                  onPress={handleClose}
                  style={styles.closeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel="Close video modal"
                >
                  <Ionicons name="close" size={20} color={theme.colors.text} />
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* Fullscreen Header */}
          {isFullscreen && (
            <View style={styles.fullscreenHeader}>
              <View style={styles.fullscreenTitleContainer}>
                <Ionicons
                  name="school-outline"
                  size={24}
                  color={theme.colors.secondPrimary}
                  style={{ marginRight: 8 }}
                />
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
                  onLoad={() => {
                    setLoading(false);
                    setIsPlaying(true);
                  }}
                  onReadyForDisplay={() => {
                    setLoading(false);
                    setIsPlaying(true);
                  }}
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
                  <View style={styles.loaderOverlay} pointerEvents="none">
                    <ActivityIndicator size="large" color="#FFFFFF" />
                    <Text style={styles.loadingText}>Loading video...</Text>
                  </View>
                )}

                {/* Play/Pause Overlay Button (Center) */}
                <TouchableOpacity
                  onPress={handlePlayPause}
                  style={styles.playPauseButton}
                  activeOpacity={0.8}
                  disabled={loading}
                >
                  {!isPlaying && !loading && (
                    <View style={styles.playPauseIconContainer}>
                      <Ionicons name="play" size={36} color="#FFFFFF" />
                    </View>
                  )}
                </TouchableOpacity>

                {/* Video Controls Overlay (Bottom Right) */}
                <View style={styles.videoControlsOverlay}>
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
    </View>
  );
};

export default PromoVideoModal;

const getStyles = (theme: any, isDark: boolean) => {
  const { width: winWidth, height: winHeight } = Dimensions.get("window");
  return StyleSheet.create({
    overlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.overlay || "rgba(0, 0, 0, 0.65)",
      justifyContent: "center",
      alignItems: "center",
      padding: 12,
      zIndex: 99999,
      elevation: 10,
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
      maxWidth: winWidth - 24,
      maxHeight: winHeight * 0.7,
      height: winHeight * 0.62,
      borderWidth: 1,
      borderColor: theme.colors.border || theme.colors.mediumGrey,
      overflow: "hidden",
      zIndex: 100000,
      elevation: 12,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
    },
    modalContainerFullscreen: {
      width: winWidth,
      height: winHeight,
      maxWidth: winWidth,
      maxHeight: winHeight,
      borderRadius: 0,
      borderWidth: 0,
    },
    handleBar: {
      width: 44,
      height: 4,
      backgroundColor: theme.colors.border || theme.colors.textLight,
      borderRadius: 2,
      alignSelf: "center",
      marginTop: 8,
      marginBottom: 10,
    },
    headerContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      marginBottom: 10,
    },
    iconContainer: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    titleContainer: {
      flex: 1,
    },
    modalTitle: {
      fontSize: theme.fontSizes.medium,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      marginBottom: 2,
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
      backgroundColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.06)",
      alignItems: "center",
      justifyContent: "center",
    },
    videoContainer: {
      paddingHorizontal: 12,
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
      backgroundColor: "#000",
      position: "relative",
    },
    videoWrapperFullscreen: {
      width: winWidth,
      height: winHeight,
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
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: "rgba(0, 0, 0, 0.65)",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "#FFFFFF",
    },
    videoControlsOverlay: {
      position: "absolute",
      bottom: 14,
      right: 14,
      flexDirection: "row",
      gap: 12,
      zIndex: 10,
    },
    controlButton: {},
    controlIconContainer: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: "rgba(0, 0, 0, 0.65)",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.5)",
    },
    loaderContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    },
    loadingText: {
      marginTop: 12,
      color: "#FFF",
      fontSize: theme.fontSizes.regularSmall,
    },
    footerContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border || "rgba(0,0,0,0.06)",
    },
    dontShowAgainOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    dontShowAgainText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textSecondary,
    },
    dismissButton: {
      backgroundColor: theme.colors.secondPrimary,
      paddingHorizontal: 20,
      paddingVertical: 9,
      borderRadius: 10,
    },
    dismissButtonText: {
      color: "#FFF",
      fontWeight: "700",
      fontSize: theme.fontSizes.regularSmall,
    },
    fullscreenHeader: {
      position: "absolute",
      top: Platform.OS === "ios" ? 48 : 20,
      left: 16,
      right: 16,
      zIndex: 20,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    fullscreenTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    fullscreenTitle: {
      color: "#FFF",
      fontSize: theme.fontSizes.medium,
      fontWeight: "700",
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
    },
    fullscreenDontShowText: {
      color: "#FFF",
      fontSize: theme.fontSizes.regularSmall,
    },
    fullscreenCloseButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: "rgba(0,0,0,0.5)",
      alignItems: "center",
      justifyContent: "center",
    },
  });
};
