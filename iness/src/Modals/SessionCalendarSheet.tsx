import React, { useEffect } from "react";
import { View, Modal, TouchableOpacity, StyleSheet } from "react-native";
import { useSelector } from "react-redux";
import { RootState } from "@/store";
import useGetDataHook from "@/hooks/useFetchHook";
import { sessionService } from "../services/sessionService";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import SessionCalendarContent from "@/src/Components/SessionCalendar/SessionCalendarContent";
import FeedbackModal from "@/src/Modals/SessionFeedbackModal";
import { Session } from "@/src/interfaces/sessionInterface";
import eventBus from "@/event";

interface SessionCalendarSheetProps {
  isVisible: boolean;
  onClose: () => void;
  setCurrentSession: (session: Session | null) => void;
  currentSession: Session | null;
  setShowFeedbackModal: (value: boolean) => void;
}

/**
 * Bottom sheet wrapper for the session calendar.
 * Uses modular SessionCalendarContent; when opened with initialDate (from Redux),
 * content opens directly to that day's sessions.
 */
function SessionCalendarSheet({
  isVisible,
  onClose,
  setCurrentSession,
  currentSession,
  setShowFeedbackModal,
}: SessionCalendarSheetProps) {
  const [internalFeedbackModalVisible, setInternalFeedbackModalVisible] = React.useState(false);
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const calendarInitialDate = useSelector(
    (state: RootState) => state.componentOpen.calendarInitialDate
  );

  const { data: sessionData, loading, error, fetchData } = useGetDataHook(
    sessionService.getSessions
  );

  useEffect(() => {
    if (isVisible) {
      void fetchData();
    }
  }, [isVisible]);

  useEffect(() => {
    const handleRefresh = () => {
      void fetchData();
    };
    eventBus.on("session-workout-updated", handleRefresh);
    return () => {
      eventBus.off("session-workout-updated", handleRefresh);
    };
  }, [fetchData]);

  const handleOpenFeedback = (show: boolean) => {
    // Only toggle internal feedback modal inside this sheet's view tree
    // to prevent mounting duplicate FeedbackModals in both index.tsx and SessionCalendarSheet.
    setInternalFeedbackModalVisible(show);
  };

  return (
    <>
      <Modal
        visible={isVisible}
        animationType="slide"
        transparent
        onRequestClose={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.backdrop}
          onPress={onClose}
        >
          <View
            style={styles.bottomSheetContainer}
            onStartShouldSetResponder={() => true}
          >
            <SessionCalendarContent
              sessionData={sessionData ?? undefined}
              loading={loading}
              error={error}
              initialDate={calendarInitialDate}
              onClose={onClose}
              onRetry={() => {
                void fetchData();
              }}
              setCurrentSession={setCurrentSession}
              setShowFeedbackModal={handleOpenFeedback}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Render FeedbackModal inside CalendarSheet hierarchy as well so it reliably displays over the calendar */}
      <FeedbackModal
        visible={internalFeedbackModalVisible}
        onClose={() => handleOpenFeedback(false)}
        currentSession={currentSession}
        setCurrentSession={setCurrentSession}
      />
    </>
  );
}

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: "flex-end",
    },
    bottomSheetContainer: {
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: "hidden",
      ...(isDark
        ? {}
        : {
            shadowColor: theme.colors.black,
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: 0.1,
            shadowRadius: 8,
            elevation: 8,
          }),
    },
  });

export default SessionCalendarSheet;
