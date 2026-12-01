import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Modal, TouchableOpacity, StyleSheet } from "react-native";
import { useSelector } from "react-redux";
import { DateData } from "react-native-calendars";
import { RootState } from "@/store";
import { sessionService } from "../services/sessionService";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import SessionCalendarContent from "@/src/Components/SessionCalendar/SessionCalendarContent";
import FeedbackModal from "@/src/Modals/SessionFeedbackModal";
import { Session } from "@/src/interfaces/sessionInterface";
import eventBus from "@/event";

interface YearMonth {
  year: number;
  month: number; // 1-12
}

const pad2 = (n: number) => String(n).padStart(2, "0");

const formatMonthKey = (ym: YearMonth) => `${ym.year}-${pad2(ym.month)}`;

const shiftMonth = (ym: YearMonth, delta: number): YearMonth => {
  const d = new Date(ym.year, ym.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

const parseYearMonth = (dateStr?: string | null): YearMonth => {
  const fallback = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  const source = dateStr && /^\d{4}-\d{2}/.test(dateStr) ? dateStr : fallback;
  const [y, m] = source.split("-").map((v) => parseInt(v, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: y, month: m };
};

const getWindowBounds = (startYm: YearMonth, endYm: YearMonth) => {
  const startDate = `${formatMonthKey(startYm)}-01`;
  const lastDay = new Date(endYm.year, endYm.month, 0).getDate();
  const endDate = `${formatMonthKey(endYm)}-${pad2(lastDay)}`;
  return { startDate, endDate };
};

interface SessionCalendarSheetProps {
  isVisible: boolean;
  onClose: () => void;
  setCurrentSession: (session: Session | null) => void;
  currentSession: Session | null;
  setShowFeedbackModal: (value: boolean) => void;
}

/**
 * Bottom sheet wrapper for the session calendar.
 * Loads at most 2 months of sessions per request and fetches adjacent 2-month
 * windows on demand as the user navigates months.
 */
function SessionCalendarSheet({
  isVisible,
  onClose,
  setCurrentSession,
  currentSession,
  setShowFeedbackModal,
}: SessionCalendarSheetProps) {
  const [internalFeedbackModalVisible, setInternalFeedbackModalVisible] =
    useState(false);
  const [sessionData, setSessionData] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState<string | undefined>(
    undefined
  );

  const loadedMonthsRef = useRef<Set<string>>(new Set());
  const inFlightMonthsRef = useRef<Set<string>>(new Set());
  const visibleYmRef = useRef<YearMonth>(parseYearMonth(null));
  const mountedRef = useRef(true);

  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const calendarInitialDate = useSelector(
    (state: RootState) => state.componentOpen.calendarInitialDate
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchWindow = useCallback(
    async (
      startYm: YearMonth,
      endYm: YearMonth,
      options: { isInitial?: boolean; force?: boolean } = {}
    ) => {
      const { isInitial = false, force = false } = options;
      const startKey = formatMonthKey(startYm);
      const endKey = formatMonthKey(endYm);
      const keys = startKey === endKey ? [startKey] : [startKey, endKey];

      if (!force && keys.every((k) => inFlightMonthsRef.current.has(k))) {
        return;
      }

      keys.forEach((k) => inFlightMonthsRef.current.add(k));
      if (isInitial) {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const { startDate, endDate } = getWindowBounds(startYm, endYm);
        const response = await sessionService.getSessions(
          undefined,
          undefined,
          undefined,
          startDate,
          endDate
        );

        if (!mountedRef.current) return;

        if (response?.success && Array.isArray(response.data)) {
          keys.forEach((k) => loadedMonthsRef.current.add(k));
          setSessionData((prev) => {
            const merged = new Map<string, any>();
            (prev || []).forEach((item) => {
              if (item?._id) merged.set(String(item._id), item);
            });
            response.data.forEach((item: any) => {
              if (item?._id) merged.set(String(item._id), item);
            });
            return Array.from(merged.values());
          });
          setError(null);
        } else if (isInitial) {
          setError(response?.message || "Failed to load sessions");
        }
      } catch (err: any) {
        if (!mountedRef.current) return;
        if (isInitial) {
          setError(err?.message || "Failed to load sessions");
        }
      } finally {
        keys.forEach((k) => inFlightMonthsRef.current.delete(k));
        if (mountedRef.current) {
          if (isInitial) setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (isVisible) {
      loadedMonthsRef.current.clear();
      inFlightMonthsRef.current.clear();
      setSessionData(null);
      setError(null);

      const anchor = parseYearMonth(calendarInitialDate);
      visibleYmRef.current = anchor;
      setVisibleMonth(
        calendarInitialDate || `${formatMonthKey(anchor)}-01`
      );
      const prevMonth = shiftMonth(anchor, -1);
      void fetchWindow(prevMonth, anchor, { isInitial: true, force: true });
    } else {
      loadedMonthsRef.current.clear();
      inFlightMonthsRef.current.clear();
    }
  }, [isVisible, calendarInitialDate, fetchWindow]);

  useEffect(() => {
    const handleRefresh = () => {
      if (!isVisible) return;
      const anchor = visibleYmRef.current;
      const prevMonth = shiftMonth(anchor, -1);
      void fetchWindow(prevMonth, anchor, { force: true });
    };
    eventBus.on("session-workout-updated", handleRefresh);
    return () => {
      eventBus.off("session-workout-updated", handleRefresh);
    };
  }, [isVisible, fetchWindow]);

  const handleMonthChange = useCallback(
    (date: DateData) => {
      const target: YearMonth = { year: date.year, month: date.month };
      const targetKey = formatMonthKey(target);
      visibleYmRef.current = target;
      setVisibleMonth(`${targetKey}-01`);

      if (
        loadedMonthsRef.current.has(targetKey) ||
        inFlightMonthsRef.current.has(targetKey)
      ) {
        return;
      }

      const loadedKeys = Array.from(loadedMonthsRef.current).sort();
      const maxLoadedKey = loadedKeys[loadedKeys.length - 1];
      if (maxLoadedKey && targetKey > maxLoadedKey) {
        // Navigating forward: fetch [target, target + 1] (2 months max)
        void fetchWindow(target, shiftMonth(target, 1));
      } else {
        // Navigating backward: fetch [target - 1, target] (2 months max)
        void fetchWindow(shiftMonth(target, -1), target);
      }
    },
    [fetchWindow]
  );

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
              loadingMore={loadingMore}
              error={error}
              initialDate={calendarInitialDate}
              visibleMonth={visibleMonth}
              onMonthChange={handleMonthChange}
              onClose={onClose}
              onRetry={() => {
                const anchor = visibleYmRef.current;
                void fetchWindow(shiftMonth(anchor, -1), anchor, {
                  isInitial: true,
                  force: true,
                });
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
