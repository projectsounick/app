import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Animated,
  TouchableOpacity,
  ImageBackground,
  Dimensions,
  Easing,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator } from "react-native-paper";
import { MaterialCommunityIcons, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import SmallHeader from "@/src/modules/SmallHeader";
import BackHeader from "@/src/modules/BackHeader";
import { cartService } from "@/src/services/cart.service";
import { planService } from "@/src/services/plan.service";
import { useDispatch } from "react-redux";
import { setActivePlans } from "@/Slices/planSlice";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearCart } from "@/Slices/cartSlice";
import theme from "@/src/Theme/globalTheme";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const CONFETTI_COLORS = ["#FFD700", "#67C694", "#FFA000", "#A7F3D0", "#FFFFFF", "#2ED573"];

const PaymentSuccessScreen = () => {
  const router = useRouter();

  const slideUpAnim = useRef(new Animated.Value(50)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const stampScaleAnim = useRef(new Animated.Value(0.2)).current;
  const receiptSlideAnim = useRef(new Animated.Value(60)).current;
  const receiptOpacityAnim = useRef(new Animated.Value(0)).current;
  const [showConfetti, setShowConfetti] = useState(false);

  const confettiPieces = useRef(
    Array.from({ length: 28 }).map(() => ({
      x: Math.random() * SCREEN_WIDTH,
      rotate: new Animated.Value(Math.random() * 360),
      fall: new Animated.Value(-Math.random() * 80 - 20),
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      size: Math.random() * 8 + 6,
      widthRatio: Math.random() > 0.45 ? 1 : 2.4, // square pieces + ribbon banners
      delay: Math.random() * 800,
    }))
  ).current;

  const [orderId, setOrderId] = useState<string | null>(null);
  const [reciptShow, setReciptShow] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "warning" | "info">("info");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchOrderStatus();
    Animated.parallel([
      Animated.timing(slideUpAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  useEffect(() => {
    if (messageType === "success") {
      setShowConfetti(true);
      try {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      // 1. Stamp Pop Animation (0.2 -> 1.15 -> 1.0)
      stampScaleAnim.setValue(0.2);
      Animated.spring(stampScaleAnim, {
        toValue: 1,
        friction: 3.5,
        tension: 70,
        useNativeDriver: true,
      }).start();

      // 2. Receipt Bouncy Slide-in
      receiptSlideAnim.setValue(60);
      receiptOpacityAnim.setValue(0);
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.spring(receiptSlideAnim, {
            toValue: 0,
            friction: 5,
            tension: 65,
            useNativeDriver: true,
          }),
          Animated.timing(receiptOpacityAnim, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
      ]).start();

      // 3. Golden Ribbon & Emerald Confetti cascade
      confettiPieces.forEach((piece) => {
        piece.fall.setValue(-40);
        piece.rotate.setValue(0);
        Animated.parallel([
          Animated.timing(piece.fall, {
            toValue: SCREEN_HEIGHT + 80,
            duration: 3300 + Math.random() * 1200,
            delay: piece.delay,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.timing(piece.rotate, {
            toValue: 360 * (1 + Math.random() * 2),
            duration: 2600 + Math.random() * 1000,
            delay: piece.delay,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]).start();
      });

      const timer = setTimeout(() => {
        setShowConfetti(false);
      }, 4200);
      return () => clearTimeout(timer);
    }
  }, [messageType, confettiPieces, stampScaleAnim, receiptSlideAnim, receiptOpacityAnim]);
  const dispatch = useDispatch();

  const wait = (milliseconds: number) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

  async function fetchOrderStatus() {
    try {
      setLoading(true);

      const savedOrderId = await AsyncStorage.getItem("currentOrderId");
      const paymentError = await AsyncStorage.getItem("paymentError");

      if (savedOrderId) {
        setOrderId(savedOrderId);
        try {
          let response: any = null;
          let resolvedStatus: string | undefined;

          for (let attempt = 0; attempt < 4; attempt += 1) {
            response = await cartService.getOrderStatus(savedOrderId);
            resolvedStatus =
              response?.data?.status || response?.data?.payment?.status;

            if (resolvedStatus !== "pending" || attempt === 3) {
              break;
            }
            await wait(2000);
          }

          if (response.success && resolvedStatus === "success") {
            setMessage("Thank you! Payment successful.");
            setMessageType("success");
            setReciptShow(true);
            dispatch(clearCart());
            try {
              const activePlansResp = await planService.getActivePlans();
              if (
                activePlansResp.success &&
                Array.isArray(activePlansResp.data)
              ) {
                dispatch(setActivePlans(activePlansResp.data));
              }
            } catch {
              // Payment is already confirmed. Plans will refresh on the dashboard.
            }
            await AsyncStorage.removeItem("paymentError");
            await AsyncStorage.removeItem("currentOrderId");
          } else if (resolvedStatus === "pending") {
            const isCancellation =
              paymentError &&
              (paymentError.toLowerCase().includes("cancel") ||
                paymentError.toLowerCase().includes("stopped") ||
                paymentError.toLowerCase().includes("closed"));

            setMessage(
              paymentError ||
                "Your payment is still pending. If money was debited, please check again in a moment."
            );
            setMessageType(isCancellation ? "error" : "warning");
            await AsyncStorage.removeItem("paymentError");
            if (isCancellation) {
              await AsyncStorage.removeItem("currentOrderId");
            }
          } else {
            setMessage(
              paymentError ||
                "Your payment could not be processed. Please try again."
            );
            setMessageType("error");
            await AsyncStorage.removeItem("paymentError");
            await AsyncStorage.removeItem("currentOrderId");
          }
        } catch (err) {
          setMessage(
            paymentError || "Something went wrong. Please try again later."
          );
          setMessageType(paymentError ? "warning" : "error");
          await AsyncStorage.removeItem("paymentError");
        } finally {
          setLoading(false);
        }
      } else if (paymentError) {
        setMessage(paymentError);
        setMessageType("error");
        await AsyncStorage.removeItem("paymentError");
        setLoading(false);
      } else {
        setMessage("No payment information found.");
        setMessageType("info");
        setLoading(false);
      }
    } catch (error) {
      setMessage("Unable to process the payment. Please try again.");
      setMessageType("error");
      setLoading(false);
    }
  }
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.backgroundSecondary }}
      edges={["left", "right"]}
    >
      <ImageBackground
        style={{ flex: 1 }}
        source={require("../../../assets/images/basicBackground.jpg")}
      >
        <SmallHeader title="Payment" />
        <BackHeader />

        {/* Golden Ribbon & Emerald Confetti */}
        {showConfetti &&
          confettiPieces.map((piece, i) => (
            <Animated.View
              key={i}
              pointerEvents="none"
              style={{
                position: "absolute",
                zIndex: 999,
                width: piece.size * piece.widthRatio,
                height: piece.size,
                backgroundColor: piece.color,
                borderRadius: piece.widthRatio > 1 ? 2 : 4,
                transform: [
                  { translateX: piece.x },
                  { translateY: piece.fall },
                  {
                    rotate: piece.rotate.interpolate({
                      inputRange: [0, 360],
                      outputRange: ["0deg", "360deg"],
                    }),
                  },
                ],
              }}
            />
          ))}

        {loading ? (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <ActivityIndicator />
          </View>
        ) : (
          <View style={{ marginTop: 20, alignItems: "center", gap: 20, paddingHorizontal: 20, paddingBottom: messageType === "error" ? 200 : 180 }}>
            {/* Message Box with Icon */}
            {message && (
              <View
                style={{
                  width: "100%",
                  backgroundColor: messageType === "success" 
                    ? "#E6FFF0" 
                    : messageType === "error" 
                    ? "#FFEBEE" 
                    : messageType === "warning"
                    ? "#FFF3E0"
                    : "#E3F2FD",
                  borderColor: messageType === "success" 
                    ? "#67C694" 
                    : messageType === "error" 
                    ? "#EF5350" 
                    : messageType === "warning"
                    ? "#FF9800"
                    : "#42A5F5",
                  borderWidth: 1.5,
                  borderRadius: 16,
                  padding: 20,
                  flexDirection: "row",
                  alignItems: "center",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.1,
                  shadowRadius: 4,
                  elevation: 3,
                }}
              >
                <Animated.View
                  style={{
                    transform: [{ scale: messageType === "success" ? stampScaleAnim : 1 }],
                  }}
                >
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      backgroundColor: messageType === "success" 
                        ? "#67C694" 
                        : messageType === "error" 
                        ? "#EF5350" 
                        : messageType === "warning"
                        ? "#FF9800"
                        : "#42A5F5",
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 16,
                      shadowColor: messageType === "success" ? "#67C694" : "#000",
                      shadowOffset: { width: 0, height: 3 },
                      shadowOpacity: 0.3,
                      shadowRadius: 6,
                      elevation: 4,
                    }}
                  >
                    <MaterialCommunityIcons
                      name={
                        messageType === "success"
                          ? "check-circle"
                          : messageType === "error"
                          ? "alert-circle"
                          : messageType === "warning"
                          ? "alert"
                          : "information"
                      }
                      size={32}
                      color="#FFFFFF"
                    />
                  </View>
                </Animated.View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: theme.fontSizes.regular,
                      color: messageType === "success" 
                        ? "#1B5E20" 
                        : messageType === "error" 
                        ? "#C62828" 
                        : messageType === "warning"
                        ? "#E65100"
                        : "#1565C0",
                      fontWeight: "700",
                      marginBottom: 4,
                    }}
                  >
                    {messageType === "success"
                      ? "Payment Successful"
                      : messageType === "error"
                      ? message.toLowerCase().includes("cancel") ||
                        message.toLowerCase().includes("stopped")
                        ? "Payment Cancelled"
                        : "Payment Failed"
                      : messageType === "warning"
                      ? "Payment Pending"
                      : "Information"}
                  </Text>
                  <Text
                    style={{
                      fontSize: theme.fontSizes.regularSmall,
                      color: messageType === "success" 
                        ? "#2E7D32" 
                        : messageType === "error" 
                        ? "#D32F2F" 
                        : messageType === "warning"
                        ? "#F57C00"
                        : "#1976D2",
                      fontWeight: "500",
                    }}
                  >
                    {message}
                  </Text>
                </View>
              </View>
            )}

            {messageType === "warning" && (
              <TouchableOpacity
                onPress={fetchOrderStatus}
                disabled={loading}
                style={{
                  backgroundColor: theme.colors.success,
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                  borderRadius: 24,
                }}
              >
                <Text
                  style={{
                    color: theme.colors.textWhite,
                    fontWeight: "700",
                  }}
                >
                  Check Payment Again
                </Text>
              </TouchableOpacity>
            )}

            {/* Receipt Download Card */}
            {reciptShow ? (
              <Animated.View
                style={{
                  width: "100%",
                  opacity: receiptOpacityAnim,
                  transform: [{ translateY: receiptSlideAnim }],
                }}
              >
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/purchases")}
                  activeOpacity={0.8}
                  style={{
                    width: "100%",
                    borderRadius: 22,
                    backgroundColor: theme.colors.background,
                    paddingVertical: 18,
                    paddingHorizontal: 18,
                    flexDirection: "row",
                    alignItems: "center",
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    elevation: 4,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.08,
                    shadowRadius: 6,
                  }}
                >
                <View
                  style={{
                    width: 52,
                    height: 52,
                    backgroundColor: theme.colors.greenLight,
                    borderRadius: 26,
                    justifyContent: "center",
                    alignItems: "center",
                    marginRight: 16,
                  }}
                >
                  <Ionicons
                    name="receipt-outline"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: theme.fontSizes.regular, fontWeight: theme.fontWeights.medium as "500", color: theme.colors.text }}
                  >
                    Purchase History
                  </Text>
                  <Text style={{ fontSize: theme.fontSizes.small, color: theme.colors.textSecondary }}>
                    Open your orders and download the receipt PDF there
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </Animated.View>
            ) : null}
          </View>
        )}

        {/* Bottom CTA - White Sheet for Failed/Error, Gradient for Success */}
        <Animated.View
          style={{
            position: "absolute",
            bottom: 0,
            width: "100%",
            transform: [{ translateY: slideUpAnim }],
            opacity: opacityAnim,
          }}
        >
          {/* White Bottom Sheet for All Cases */}
          <View
            style={{
              backgroundColor: theme.colors.background,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingTop: 12,
              paddingHorizontal: 20,
              paddingBottom: 0,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.1,
              shadowRadius: 12,
              elevation: 10,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: "#F5F5F5",
            }}
          >
            {/* Dash Handle */}
            <View
              style={{
                width: 50,
                height: 5,
                backgroundColor: theme.colors.border,
                borderRadius: 3,
                alignSelf: "center",
                marginBottom: 20,
              }}
            />

            {messageType === "error" ? (
              <>
                {/* Go to Cart Button */}
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/cart")}
                  style={{
                    backgroundColor: theme.colors.success,
                    paddingVertical: 14,
                    borderRadius: 25,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    marginBottom: 12,
                    shadowColor: "#67C694",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.3,
                    shadowRadius: 4,
                    elevation: 3,
                  }}
                >
                  <Ionicons name="cart" size={20} color="#FFFFFF" />
                  <Text
                    style={{
                      color: theme.colors.textWhite,
                      fontSize: theme.fontSizes.regular,
                      fontWeight: "600",
                      marginLeft: 8,
                    }}
                  >
                    Go to Cart
                  </Text>
                </TouchableOpacity>

                {/* Plans Button */}
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/tabs/train")}
                  style={{
                    backgroundColor: theme.colors.backgroundCardLight,
                    paddingVertical: 14,
                    borderRadius: 25,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    marginBottom: 12,
                    borderWidth: 1,
                    borderColor: "#E0D5FF",
                  }}
                >
                  <MaterialCommunityIcons name="format-list-bulleted" size={20} color="#9747FF" />
                  <Text
                    style={{
                      color: theme.colors.secondPrimary,
                      fontSize: theme.fontSizes.regular,
                      fontWeight: "600",
                      marginLeft: 8,
                    }}
                  >
                    View Plans
                  </Text>
                </TouchableOpacity>

                {/* Continue Exploring Button */}
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/tabs")}
                  style={{
                    paddingTop: 14,
                    paddingBottom: 20,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                  }}
                >
                  <Ionicons name="compass-outline" size={18} color="#666" />
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: theme.fontSizes.regularSmall,
                      fontWeight: "500",
                      marginLeft: 8,
                    }}
                  >
                    Continue Exploring
                  </Text>
                </TouchableOpacity>
              </>
            ) : messageType === "success" ? (
              <>
                {/* See my plans Button for Success */}
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/tabs/train")}
                  style={{
                    backgroundColor: theme.colors.success,
                    paddingVertical: 14,
                    borderRadius: 25,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    marginBottom: 12,
                    shadowColor: "#67C694",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.3,
                    shadowRadius: 4,
                    elevation: 5,
                  }}
                >
                  <MaterialCommunityIcons name="clipboard-check" size={20} color="#FFFFFF" />
                  <Text
                    style={{
                      color: theme.colors.textWhite,
                      fontSize: theme.fontSizes.regular,
                      fontWeight: "600",
                      marginLeft: 8,
                    }}
                  >
                    See my plans
                  </Text>
                </TouchableOpacity>

                {/* Continue Exploring Button */}
                <TouchableOpacity
                  onPress={() => router.replace("/(tabs)/dashboard/tabs")}
                  style={{
                    paddingTop: 14,
                    paddingBottom: 20,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                  }}
                >
                  <Ionicons name="compass-outline" size={18} color="#666" />
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: theme.fontSizes.regularSmall,
                      fontWeight: "500",
                      marginLeft: 8,
                    }}
                  >
                    Continue exploring
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                onPress={() => router.replace("/(tabs)/dashboard/cart")}
                style={{
                  backgroundColor: theme.colors.success,
                  paddingVertical: 14,
                  borderRadius: 25,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  marginBottom: 20,
                }}
              >
                <Ionicons name="cart-outline" size={20} color="#FFFFFF" />
                <Text
                  style={{
                    color: theme.colors.textWhite,
                    fontSize: theme.fontSizes.regular,
                    fontWeight: "600",
                    marginLeft: 8,
                  }}
                >
                  Return to Cart
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </ImageBackground>
    </SafeAreaView>
  );
};

export default PaymentSuccessScreen;
