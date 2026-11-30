import { safeRouter } from "@/src/utils/safeRouter";
import CurrentPlans from "@/src/Components/Train/CurrentPlans";
import { manualWorkoutPlanService } from "@/src/services/manualWorkoutPlan";
import { planService } from "@/src/services/plan.service";
import { SliceKey } from "@/sliceRegistery";

import useFetchMultipleStoreDataHook from "@/hooks/useMultipleDataStoreHook";
import { RootState } from "@/store";
import React, { useCallback, useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  Animated,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import TrainerShimmer from "@/src/modules/Shimmer/TrainerShimmer";
import SmallHeader from "@/src/modules/SmallHeader";
import { sessionService } from "@/src/services/sessionService";
import AvailablePlans from "@/src/Components/Train/AvaialblePlan";
import { otherService } from "@/src/services/singleService.service";
import eventBus from "@/event";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import CustomSnackbar from "@/src/modules/Snackbar";
import { CacheTTL } from "@/utils/apiCache";

export default function TrainScreen() {
  const theme = useGlobalTheme();

  const [activeTab, setActiveTab] = useState<"available" | "current">(
    "current"
  );
  const [refreshing, setRefreshing] = useState(false);

  // Redux store state
  const activePlans = useSelector((state: RootState) => state.plan.activePlans);
  const activeServices = useSelector((state: RootState) => state.plan.activeServices);
  const activeManualPlan = useSelector((state: RootState) => state.plan.activeManualPlan);
  const plans = useSelector((state: RootState) => state.plan.plans);

  // High priority - needed immediately for Current Plans tab
  // Enable cache + stale-while-revalidate so UI loads in <50ms if data was cached!
  const currentTabConfigs: any = useMemo(
    () => [
      {
        sliceKey: "activePlans" as SliceKey,
        fetchFunction: planService.getActivePlans,
        priority: "high" as const,
        enableCache: true,
        cacheTTL: CacheTTL.FIVE_MINUTES,
        staleWhileRevalidate: true,
      },
      {
        sliceKey: "activeManualPlan" as SliceKey,
        fetchFunction: manualWorkoutPlanService.getUserActiveManualPlan,
        priority: "high" as const,
        enableCache: true,
        cacheTTL: CacheTTL.FIVE_MINUTES,
        staleWhileRevalidate: true,
      },
      {
        sliceKey: "activeServices" as SliceKey,
        fetchFunction: sessionService.getServices,
        priority: "high" as const,
        enableCache: true,
        cacheTTL: CacheTTL.FIVE_MINUTES,
        staleWhileRevalidate: true,
      },
    ],
    []
  );

  // Lower priority - only needed when switching to Available Plans tab
  const availableTabConfigs: any = useMemo(
    () => [
      {
        sliceKey: "dietPlan" as SliceKey,
        fetchFunction: planService.getDietPlans,
        priority: "low" as const,
        enableCache: true,
        cacheTTL: CacheTTL.ONE_HOUR,
        staleWhileRevalidate: true,
      },
      {
        sliceKey: "plan" as SliceKey,
        fetchFunction: planService.getAllPlans,
        priority: "low" as const,
        enableCache: true,
        cacheTTL: CacheTTL.ONE_HOUR,
        staleWhileRevalidate: true,
      },
      {
        sliceKey: "availableSessions" as SliceKey,
        fetchFunction: otherService.getAvailableServices,
        priority: "low" as const,
        enableCache: true,
        cacheTTL: CacheTTL.ONE_HOUR,
        staleWhileRevalidate: true,
      },
    ],
    []
  );

  // Always fetch current plans with stale-while-revalidate
  const {
    loading: currentLoading,
    fetchAll: refetchCurrent,
    snackbarVisible,
    snackbarMessage,
    setSnackbarVisible,
  } = useFetchMultipleStoreDataHook(currentTabConfigs, true, true);

  // Only auto-fetch available plans when the user opens the Available tab or has switched to it!
  const hasAvailableTabBeenOpened = activeTab === "available" || (plans && plans.length > 0);
  const {
    loading: availableLoading,
    fetchAll: refetchAvailable,
  } = useFetchMultipleStoreDataHook(availableTabConfigs, hasAvailableTabBeenOpened, false);

  // Has existing data to render immediately without showing a blank shimmer
  const hasExistingCurrentData =
    (activePlans && activePlans.length > 0) ||
    (activeServices && activeServices.length > 0) ||
    !!activeManualPlan;

  // Only show full shimmer if we literally have zero existing data to display
  const showShimmer = currentLoading && !hasExistingCurrentData && activeTab === "current";

  const [translateX] = useState(
    () => new Animated.Value(activeTab === "current" ? 0 : 1)
  );

  const handlePress = useCallback(
    (tab: "current" | "available") => {
      setActiveTab(tab);
      Animated.timing(translateX, {
        toValue: tab === "current" ? 0 : 1,
        duration: 250, // toggle animation
        useNativeDriver: true,
      }).start();
    },
    [translateX]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (activeTab === "current") {
        await refetchCurrent();
      } else {
        await refetchAvailable();
      }
    } finally {
      setRefreshing(false);
    }
  }, [activeTab, refetchCurrent, refetchAvailable]);

  // Listen for events from ButtonSection
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (callback: () => void, delay: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        callback();
      }, delay);
      timers.add(timer);
    };

    const handleSwitchTab = (data: { tab: "available" | "current"; planType?: string; serviceType?: string }) => {
      if (data.tab === "available" && activeTab !== "available") {
        handlePress("available");
      }
      // Emit event to AvailablePlans to scroll to specific type
      if (data.planType || data.serviceType) {
        schedule(() => {
          eventBus.emit("scroll-to-type", {
            planType: data.planType,
            serviceType: data.serviceType,
          });
        }, 300);
      }
    };

    const handleOpenPlan = (data: { planId: string; type: "plan" | "service" }) => {
      // Ensure we're on current tab
      if (activeTab !== "current") {
        handlePress("current");
      }
      // Navigate to appropriate details page after a short delay
      // Use the same navigation as CurrentPlanCard for consistency
      schedule(() => {
        if (data.type === "service" || data.type === "plan") {
          safeRouter.navigate({
            pathname: "/dashboard/fullPlanDetails",
            params: { id: data.planId, type: data.type },
          });
        }
      }, 500);
    };

    // New handler: Check and navigate after data is loaded
    const handleCheckAndNavigate = (data: {
      type: "plan-or-service" | "service";
      planType?: string;
      serviceType?: "online" | "offline";
      action: string;
    }) => {
      // Wait for loading to complete - this handles first-time load
      let attempts = 0;
      const maxAttempts = 50; // Maximum 10 seconds (50 * 200ms)

      const checkAfterLoad = () => {
        attempts++;

        // If still loading, wait a bit more
        if (currentLoading) {
          if (attempts < maxAttempts) {
            schedule(checkAfterLoad, 200);
          } else {
            // Timeout - proceed anyway (might be an error, will go to available tab)
            proceedWithNavigation();
          }
          return;
        }

        // Loading is complete, proceed with navigation
        proceedWithNavigation();
      };

      const proceedWithNavigation = () => {
        // Get fresh data from Redux (inside the closure to get latest values)
        // These values are reactive and will have the latest data
        const currentActivePlans = activePlans;
        const currentActiveServices = activeServices;

        // Data is loaded, now check and navigate
        if (data.type === "plan-or-service" && data.planType) {
          // Weight Training always goes to available plans
          if (data.planType.toLowerCase() === "weight training") {
            handlePress("available");
            schedule(() => {
              eventBus.emit("scroll-to-type", {
                planType: data.planType,
              });
            }, 300);
            return;
          }

          // For Yoga, check for current plans/services first
          if (data.planType.toLowerCase() === "yoga") {
            // First check for a plan
            const currentPlan = currentActivePlans.find(
              (plan) => {
                const planTypeTitle = plan.plan?.planType?.title?.toLowerCase() || "";
                return planTypeTitle.includes("yoga") || planTypeTitle === "yoga";
              }
            );

            if (currentPlan) {
              // Ensure we're on current tab and open the plan
              if (activeTab !== "current") {
                handlePress("current");
              }
              schedule(() => {
                safeRouter.navigate({
                  pathname: "/dashboard/fullPlanDetails",
                  params: { id: currentPlan._id, type: "plan" },
                });
              }, 300);
              return;
            }

            // Then check for a service
            const currentService = currentActiveServices.find(
              (service) => {
                const title = service.serviceDetails?.title?.toLowerCase() || "";
                return title.includes("yoga");
              }
            );

            if (currentService) {
              // Navigate directly to service details
              safeRouter.navigate({
                pathname: "/dashboard/fullPlanDetails",
                params: { id: currentService._id, type: "service" },
              });
              return;
            }

            // No current plan or service, go to available tab
            handlePress("available");
            schedule(() => {
              eventBus.emit("scroll-to-type", {
                planType: data.planType,
              });
            }, 300);
            return;
          }

          // For other plan types, go to available tab
          handlePress("available");
          schedule(() => {
            eventBus.emit("scroll-to-type", {
              planType: data.planType,
            });
          }, 300);
        } else if (data.type === "service" && data.serviceType !== undefined) {
          // Handle Online/Offline Class - check for current plans FIRST
          const isOnline = data.serviceType === "online";

          // First, check if there's any current plan (plans take priority over services)
          if (currentActivePlans.length > 0) {
            // Open the first active plan
            const firstPlan = currentActivePlans[0];
            if (activeTab !== "current") {
              handlePress("current");
            }
            schedule(() => {
              safeRouter.navigate({
                pathname: "/dashboard/fullPlanDetails",
                params: { id: firstPlan._id, type: "plan" },
              });
            }, 300);
            return;
          }

          // If no plan, then check for a service
          const currentService = currentActiveServices.find(
            (service) => service.serviceDetails?.isOnline === isOnline
          );

          if (currentService) {
            // Navigate directly to service details
            safeRouter.navigate({
              pathname: "/dashboard/fullPlanDetails",
              params: { id: currentService._id, type: "service" },
            });
            return;
          }

          // No current plan or service, go to available tab
          handlePress("available");
          schedule(() => {
            eventBus.emit("scroll-to-type", {
              serviceType: data.serviceType,
            });
          }, 300);
        }
      };

      // Start checking - wait a bit first to ensure component is mounted and data fetch has started
      schedule(() => {
        checkAfterLoad();
      }, 100);
    };

    eventBus.on("switch-train-tab", handleSwitchTab);
    eventBus.on("open-plan", handleOpenPlan);
    eventBus.on("check-and-navigate", handleCheckAndNavigate);

    return () => {
      eventBus.off("switch-train-tab", handleSwitchTab);
      eventBus.off("open-plan", handleOpenPlan);
      eventBus.off("check-and-navigate", handleCheckAndNavigate);
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [activeTab, currentLoading, activePlans, activeServices, handlePress]);
  return (
    <>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: theme.colors.backgroundSecondary }}
        edges={["left", "right"]}
      >
        {showShimmer ? (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginTop: 30,
            }}
          >
            <TrainerShimmer screenName="train" />
          </View>
        ) : (
          <>
            {/* Header */}
            <SmallHeader
              weightShow={false}
              title={"Plans"}
              showHistory={false}
              showCart={true}
              showBell={true}
            />

            {/* Toggle Tabs */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "center",
                marginTop: 12,
                marginBottom: 8,
                marginHorizontal: 16,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: theme.colors.background,
                  borderRadius: 16,
                  padding: 4,
                  width: 300,
                  position: "relative",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 3,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                }}
              >
                {/* Sliding Highlight */}
                <Animated.View
                  style={{
                    position: "absolute",
                    top: 4,
                    bottom: 4,
                    width: "50%",
                    borderRadius: 12,
                    backgroundColor: theme.colors.success,
                    transform: [
                      {
                        translateX: translateX.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 150], // half of width (300/2 = 150)
                        }),
                      },
                    ],
                    shadowColor: theme.colors.success,
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.3,
                    shadowRadius: 4,
                    elevation: 4,
                  }}
                />

                {/* Current Plans */}
                <TouchableOpacity
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingVertical: 12,
                    zIndex: 1,
                  }}
                  onPress={() => handlePress("current")}
                >
                  <Text
                    style={{
                      color: activeTab === "current" ? theme.colors.textWhite : theme.colors.textSecondary,
                      fontWeight: theme.fontWeights.bold as "700",
                      fontSize: theme.fontSizes.regularSmall,
                    }}
                  >
                    Current Plans
                  </Text>
                </TouchableOpacity>

                {/* Available Plans */}
                <TouchableOpacity
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingVertical: 12,
                    zIndex: 1,
                  }}
                  onPress={() => handlePress("available")}
                >
                  <Text
                    style={{
                      color: activeTab === "available" ? theme.colors.textWhite : theme.colors.textSecondary,
                      fontWeight: theme.fontWeights.bold as "700",
                      fontSize: theme.fontSizes.regularSmall,
                    }}
                  >
                    Available Plans
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Scrollable Content */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{
                paddingTop: 10,
                paddingBottom: 100,
                paddingHorizontal: 16,
              }}
              showsVerticalScrollIndicator={true}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.success}
                  colors={[theme.colors.success]}
                />
              }
            >
              {activeTab === "current" ? (
                <CurrentPlans isActive={true} />
              ) : availableLoading && (!plans || plans.length === 0) ? (
                <View style={{ marginTop: 20 }}>
                  <TrainerShimmer screenName="train" />
                </View>
              ) : (
                <AvailablePlans />
              )}
            </ScrollView>
          </>
        )}
      </SafeAreaView>
      <CustomSnackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
        bgColor={theme.colors.backgroundCard}
      />
    </>
  );
}
