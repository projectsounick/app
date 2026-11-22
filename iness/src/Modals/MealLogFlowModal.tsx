import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Image,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  AppState,
  Animated,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import { Image as ExpoImage } from "expo-image";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import {
  mealLogService,
  MealAnalysisResult,
  MealIngredient,
} from "../services/mealLog.service";
import PrivacyPolicyModal from "./PrivacyPolicyModal";
import eventBus from "@/event";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

const MEAL_SPARKLES = [
  { icon: "fire", color: "#FF7A00", dx: -22, dy: -26, size: 16 },
  { icon: "sparkles", color: "#FFD700", dx: 26, dy: -24, size: 15 },
  { icon: "leaf", color: "#67C694", dx: -30, dy: 6, size: 14 },
  { icon: "star", color: "#FFA000", dx: 28, dy: 8, size: 13 },
  { icon: "lightning-bolt", color: "#FF6584", dx: -10, dy: -32, size: 15 },
  { icon: "heart", color: "#FF4500", dx: 16, dy: -30, size: 13 },
];

interface MealLogFlowModalProps {
  visible: boolean;
  onClose: () => void;
  onMealSaved?: () => void;
  initialImageUri?: string;
  initialBase64?: string;
  autoAnalyze?: boolean;
}

export default function MealLogFlowModal({
  visible,
  onClose,
  onMealSaved,
  initialImageUri,
  initialBase64,
  autoAnalyze = false,
}: MealLogFlowModalProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // State
  const [step, setStep] = useState<"capture" | "review">("capture");
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Background Async Job State
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [isAnalyzingInBackground, setIsAnalyzingInBackground] = useState<boolean>(false);
  const [analysisStepIndex, setAnalysisStepIndex] = useState<number>(0);
  const pollTimerRef = React.useRef<any>(null);

  // Camera Mode: "food" (Plate estimation) or "label" (Packaged Nutrition Facts OCR)
  const [scanMode, setScanMode] = useState<"food" | "label">("food");
  // Full-Screen Image Viewer State
  const [fullScreenViewerVisible, setFullScreenViewerVisible] = useState<boolean>(false);

  // AI Nutrition & Camera Policy Consent State
  const [policyAccepted, setPolicyAccepted] = useState<boolean>(true);
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);
  const [privacyModalVisible, setPrivacyModalVisible] = useState<boolean>(false);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [hint, setHint] = useState<string>("");

  const getDefaultMealType = (): "Breakfast" | "Lunch" | "Dinner" | "Snack" => {
    const hour = new Date().getHours();
    if (hour >= 4 && hour < 11.5) return "Breakfast";
    if (hour >= 11.5 && hour < 16) return "Lunch";
    if (hour >= 16 && hour < 19) return "Snack";
    return "Dinner";
  };

  // Review & Editable Fields
  const [mealName, setMealName] = useState<string>("");
  const [mealType, setMealType] = useState<
    "Breakfast" | "Lunch" | "Dinner" | "Snack"
  >(getDefaultMealType());
  const [portionMultiplier, setPortionMultiplier] = useState<number>(1.0);
  const [baseNutrition, setBaseNutrition] = useState<{
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  }>({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  const [baseIngredients, setBaseIngredients] = useState<MealIngredient[]>([]);

  const [calories, setCalories] = useState<number>(0);
  const [displayedCalories, setDisplayedCalories] = useState<number>(0);
  const ringScaleAnim = useRef(new Animated.Value(1)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;

  const startCalorieRoll = useCallback(
    (target: number) => {
      if (target <= 0) {
        setDisplayedCalories(0);
        return;
      }
      const startTime = Date.now();
      const duration = 800;
      const animateCount = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / duration);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(easeProgress * target);
        setDisplayedCalories(current);

        if (progress < 1) {
          requestAnimationFrame(animateCount);
        } else {
          setDisplayedCalories(target);
          try {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } catch {}
        }
      };
      requestAnimationFrame(animateCount);

      ringScaleAnim.setValue(0.5);
      sparkleAnim.setValue(0);

      Animated.parallel([
        Animated.spring(ringScaleAnim, {
          toValue: 1,
          friction: 4,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(sparkleAnim, {
            toValue: 1,
            duration: 600,
            delay: 100,
            easing: Easing.out(Easing.back(1.5)),
            useNativeDriver: true,
          }),
          Animated.timing(sparkleAnim, {
            toValue: 0,
            duration: 350,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [ringScaleAnim, sparkleAnim]
  );

  useEffect(() => {
    if (step === "review" && calories > 0) {
      startCalorieRoll(calories);
    } else {
      setDisplayedCalories(calories);
    }
  }, [step, calories, startCalorieRoll]);
  const [protein, setProtein] = useState<number>(0);
  const [carbs, setCarbs] = useState<number>(0);
  const [fat, setFat] = useState<number>(0);
  const [fiber, setFiber] = useState<number>(0);
  const [healthScore, setHealthScore] = useState<number>(7.5);
  const [nutritionNotes, setNutritionNotes] = useState<string>("");
  const [ingredients, setIngredients] = useState<MealIngredient[]>([]);

  // Edit Macros Bottom Sheet State
  const [editMacrosVisible, setEditMacrosVisible] = useState<boolean>(false);
  const [tempCalories, setTempCalories] = useState<string>("0");
  const [tempProtein, setTempProtein] = useState<string>("0");
  const [tempCarbs, setTempCarbs] = useState<string>("0");
  const [tempFat, setTempFat] = useState<string>("0");
  const [tempFiber, setTempFiber] = useState<string>("0");

  // Dietary & Allergen Safety Guardrails
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [allergenAlerts, setAllergenAlerts] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState<string>("");
  const [showAddCustomTag, setShowAddCustomTag] = useState<boolean>(false);

  // Recent Meals (1-Tap Re-Log) & Water Integration
  const [recentMeals, setRecentMeals] = useState<any[]>([]);
  const [waterToAdd, setWaterToAdd] = useState<number>(0);

  // Apply analyzed meal data to review step
  const applyMealDataToReview = (
    data: MealAnalysisResult,
    jobId?: string,
    imgUrl?: string
  ) => {
    const initialCals = data.calories || 0;
    const initialProt = data.protein || 0;
    const initialCarbs = data.carbs || 0;
    const initialFat = data.fat || 0;
    const initialFib = data.fiber || 0;
    const initialIngs = data.ingredients || [];

    setBaseNutrition({
      calories: initialCals,
      protein: initialProt,
      carbs: initialCarbs,
      fat: initialFat,
      fiber: initialFib,
    });
    setBaseIngredients(initialIngs);
    setPortionMultiplier(1.0);

    setMealName(data.mealName || "Nutritious Meal");
    setMealType(data.mealType || getDefaultMealType());
    setCalories(initialCals);
    setProtein(initialProt);
    setCarbs(initialCarbs);
    setFat(initialFat);
    setFiber(initialFib);
    setHealthScore(data.healthScore || 7.5);
    setNutritionNotes(data.nutritionNotes || "");
    setIngredients(initialIngs);
    setDietaryTags(Array.isArray(data.dietaryTags) ? data.dietaryTags : []);
    setAllergenAlerts(Array.isArray(data.allergenAlerts) ? data.allergenAlerts : []);

    if (imgUrl) {
      setImageUri(imgUrl);
    }
    if (jobId) {
      setActiveJobId(jobId);
    }

    setAnalyzing(false);
    setIsAnalyzingInBackground(false);
    setStep("review");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // Animate dynamic status messages while analyzing
  useEffect(() => {
    let stepTimer: any = null;
    if (analyzing) {
      stepTimer = setInterval(() => {
        setAnalysisStepIndex((prev) => (prev + 1) % 3);
      }, 2800);
    } else {
      setAnalysisStepIndex(0);
    }
    return () => {
      if (stepTimer) clearInterval(stepTimer);
    };
  }, [analyzing]);

  // Optional: Send current analysis to background so user can navigate elsewhere
  const handleSendToBackground = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (activeJobId) {
      await AsyncStorage.setItem("@iness_active_meal_job_id", activeJobId);
      if (imageUri) {
        await AsyncStorage.setItem("@iness_active_meal_image_uri", imageUri);
      }
      eventBus.emit("meal-job-background-started", { jobId: activeJobId });
    }
    setAnalyzing(false);
    setIsAnalyzingInBackground(true);
    handleClose();
  };

  // Stop/Cancel current analysis and return to photo capture
  const handleCancelAnalysis = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    await AsyncStorage.removeItem("@iness_active_meal_job_id");
    await AsyncStorage.removeItem("@iness_active_meal_image_uri");
    setActiveJobId(null);
    setAnalyzing(false);
    setIsAnalyzingInBackground(false);
  };

  // Poll status of Azure Queue job (Foreground waiting by default)
  const startPollingJob = (jobId: string) => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);

    let attempts = 0;
    const maxAttempts = 60; // 60 * 2.0s = 120s

    const poll = async () => {
      attempts += 1;
      try {
        const res = await mealLogService.getMealAnalysisJobStatus(jobId);
        if (res.success && res.status === "completed" && res.data) {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          await AsyncStorage.removeItem("@iness_active_meal_job_id");
          await AsyncStorage.removeItem("@iness_active_meal_image_uri");
          applyMealDataToReview(res.data, jobId, res.imageUrl || imageUri || undefined);
          eventBus.emit("meal-job-completed", { jobId });
        } else if (res.status === "failed") {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          await AsyncStorage.removeItem("@iness_active_meal_job_id");
          await AsyncStorage.removeItem("@iness_active_meal_image_uri");
          setAnalyzing(false);
          setIsAnalyzingInBackground(false);
          setActiveJobId(null);
          Alert.alert(
            "Analysis Error",
            res.error || "Meal analysis could not be completed. You can try again or enter details manually.",
            [
              { text: "Try Again", onPress: () => handleAnalyzeMeal() },
              {
                text: "Enter Manually",
                onPress: () => {
                  setMealName("Custom Meal");
                  setStep("review");
                },
              },
              { text: "Cancel", style: "cancel" },
            ]
          );
        } else if (attempts >= maxAttempts) {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          Alert.alert(
            "Analysis Taking Longer",
            "Iness AI is still analyzing your meal. Would you like to let it finish in the background or keep waiting?",
            [
              {
                text: "Continue in Background",
                onPress: () => handleSendToBackground(),
              },
              {
                text: "Keep Waiting",
                onPress: () => startPollingJob(jobId),
              },
              {
                text: "Cancel",
                style: "cancel",
                onPress: () => handleCancelAnalysis(),
              },
            ]
          );
        }
      } catch (e) {
        // network hiccup, retry next interval
      }
    };

    // Immediate initial check so fast results return without artificial delay
    poll();
    pollTimerRef.current = setInterval(poll, 2000);
  };

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background" || nextState === "inactive") {
        // If app goes to background while user is analyzing, preserve job so work isn't lost
        if (analyzing && activeJobId) {
          AsyncStorage.setItem("@iness_active_meal_job_id", activeJobId).catch(() => {});
          if (imageUri) {
            AsyncStorage.setItem("@iness_active_meal_image_uri", imageUri).catch(() => {});
          }
          setIsAnalyzingInBackground(true);
        }
      } else if (nextState === "active") {
        AsyncStorage.getItem("@iness_active_meal_job_id")
          .then(async (savedJobId) => {
            if (savedJobId) {
              const res = await mealLogService.getMealAnalysisJobStatus(savedJobId);
              if (res.success && res.status === "completed" && res.data) {
                await AsyncStorage.removeItem("@iness_active_meal_job_id");
                await AsyncStorage.removeItem("@iness_active_meal_image_uri");
                applyMealDataToReview(res.data, savedJobId, res.imageUrl);
                eventBus.emit("meal-job-completed", { jobId: savedJobId });
              }
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      subscription.remove();
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [analyzing, activeJobId, imageUri]);

  useEffect(() => {
    if (visible) {
      if (initialImageUri) {
        setImageUri(initialImageUri);
        setStep("capture");
        if (initialBase64) {
          setImageBase64(initialBase64);
          if (autoAnalyze) {
            setTimeout(() => {
              handleAnalyzeMeal(initialBase64);
            }, 350);
          }
        } else if (
          initialImageUri.startsWith("file://") ||
          initialImageUri.startsWith("/") ||
          initialImageUri.startsWith("content://")
        ) {
          // Read base64 from file system if not supplied directly
          FileSystem.readAsStringAsync(initialImageUri, {
            encoding: FileSystem.EncodingType.Base64,
          })
            .then((b64) => {
              if (b64) {
                const fullB64 = `data:image/jpeg;base64,${b64}`;
                setImageBase64(fullB64);
                if (autoAnalyze) {
                  setTimeout(() => {
                    handleAnalyzeMeal(fullB64);
                  }, 200);
                }
              }
            })
            .catch((err) => {
              console.warn("Could not read initialImageUri base64:", err);
            });
        }
      } else {
        resetState();
      }

      // Check if user has an active background meal analysis job
      AsyncStorage.getItem("@iness_active_meal_job_id")
        .then(async (savedJobId) => {
          if (savedJobId) {
            const savedUri = await AsyncStorage.getItem("@iness_active_meal_image_uri");
            if (savedUri) setImageUri(savedUri);
            setActiveJobId(savedJobId);

            // Immediate check!
            const checkRes = await mealLogService.getMealAnalysisJobStatus(savedJobId);
            if (checkRes.success && checkRes.status === "completed" && checkRes.data) {
              await AsyncStorage.removeItem("@iness_active_meal_job_id");
              await AsyncStorage.removeItem("@iness_active_meal_image_uri");
              applyMealDataToReview(checkRes.data, savedJobId, checkRes.imageUrl || savedUri || undefined);
              return;
            }

            // Still processing: show analyzing with options to wait or stay in background
            setAnalyzing(true);
            setIsAnalyzingInBackground(true);
            startPollingJob(savedJobId);
          } else {
            // Also check latest unreviewed job on backend!
            const checkRes = await mealLogService.getMealAnalysisJobStatus(undefined, true);
            if (checkRes.success && checkRes.status === "completed" && checkRes.data && !checkRes.isReviewed) {
              if (checkRes.jobId) setActiveJobId(checkRes.jobId);
              if (checkRes.imageUrl) setImageUri(checkRes.imageUrl);
              applyMealDataToReview(checkRes.data, checkRes.jobId, checkRes.imageUrl);
            }
          }
        })
        .catch(() => {});

      // Check if user has previously accepted AI meal & camera policy
      AsyncStorage.getItem("@iness_meal_ai_consent_accepted")
        .then((val) => {
          if (val !== "true") {
            setPolicyAccepted(false);
            setShowConsentModal(true);
          } else {
            setPolicyAccepted(true);
          }
        })
        .catch(() => {});

      // Fetch user's recent meals for 1-tap re-log
      mealLogService
        .getRecentMeals()
        .then((res) => {
          if (res && res.success && Array.isArray(res.meals)) {
            setRecentMeals(res.meals);
          }
        })
        .catch(() => {});
    }
  }, [visible, initialImageUri, initialBase64]);

  const handleAcceptPolicy = async () => {
    try {
      await AsyncStorage.setItem("@iness_meal_ai_consent_accepted", "true");
      setPolicyAccepted(true);
      setShowConsentModal(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      setShowConsentModal(false);
    }
  };

  const resetState = () => {
    setStep("capture");
    setAnalyzing(false);
    setSaving(false);
    setImageUri(null);
    setImageBase64(null);
    setHint("");
    setMealName("");
    setMealType(getDefaultMealType());
    setWaterToAdd(0);
    setPortionMultiplier(1.0);
    setBaseNutrition({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
    setBaseIngredients([]);
    setCalories(0);
    setProtein(0);
    setCarbs(0);
    setFat(0);
    setFiber(0);
    setHealthScore(7.5);
    setNutritionNotes("");
    setIngredients([]);
    setDietaryTags([]);
    setAllergenAlerts([]);
    setCustomTagInput("");
    setShowAddCustomTag(false);
    setEditMacrosVisible(false);
    setScanMode("food");
    setFullScreenViewerVisible(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  // Launch Camera
  const handleLaunchCamera = async () => {
    if (!policyAccepted) {
      setShowConsentModal(true);
      return;
    }
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Camera permission is required to capture meal photos."
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        setImageUri(asset.uri);
        setImageBase64(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null);
      }
    } catch (err: any) {
      Alert.alert("Camera Error", err.message || "Could not open camera.");
    }
  };

  // Launch Gallery
  const handleLaunchGallery = async () => {
    if (!policyAccepted) {
      setShowConsentModal(true);
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        setImageUri(asset.uri);
        setImageBase64(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null);
      }
    } catch (err: any) {
      Alert.alert("Gallery Error", err.message || "Could not select photo.");
    }
  };

  // Analyze Meal Image with AI (Async Cloud Queue + Local Persistence)
  const handleAnalyzeMeal = async (overrideBase64?: any) => {
    const targetBase64 = typeof overrideBase64 === "string" ? overrideBase64 : imageBase64;
    if (!targetBase64) {
      Alert.alert("Photo Required", "Please take or choose a meal picture first.");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setAnalyzing(true);

    try {
      // 1. Submit to Asynchronous Queue
      const response = await mealLogService.analyzeMealAsync({
        base64Image: targetBase64,
        mimeType: "image/jpeg",
        hint: hint.trim(),
        scanMode,
      });

      if (response.isLocked) {
        setAnalyzing(false);
        Alert.alert(
          "Under Maintenance 🛠️",
          response.message ||
            "Meal logging is currently undergoing maintenance. Please check back shortly.",
          [{ text: "OK", onPress: handleClose }]
        );
        return;
      }

      if (response.limitReached) {
        setAnalyzing(false);
        Alert.alert("Daily Meal Limit Reached", response.message || "Daily limit reached.");
        return;
      }

      if (response.success && response.jobId) {
        const jobId = response.jobId;
        setActiveJobId(jobId);
        // Persist permanent image URL right away if returned by queue upload
        const resolvedImageUri = response.imageUrl || imageUri || "";
        if (resolvedImageUri) {
          setImageUri(resolvedImageUri);
          await AsyncStorage.setItem("@iness_active_meal_image_uri", resolvedImageUri);
        }
        await AsyncStorage.setItem("@iness_active_meal_job_id", jobId);
        eventBus.emit("meal-job-background-started", { jobId });

        // Always dispatch directly to background process flow
        setAnalyzing(false);
        setIsAnalyzingInBackground(true);
        handleClose();

        Alert.alert(
          "Processing in Background 🍲",
          "Iness AI is analyzing your meal in the background. You can continue using the app—tap the banner on Home when you're ready to review & save!",
          [{ text: "OK" }]
        );
        return;
      }

      // Fallback: Synchronous analysis if queue did not return a jobId
      const syncResp = await mealLogService.analyzeMeal({
        base64Image: targetBase64,
        mimeType: "image/jpeg",
        hint: hint.trim(),
        scanMode,
      });

      if (syncResp.success && syncResp.data) {
        const cloudUrl = (syncResp as any).imageUrl || response.imageUrl || undefined;
        applyMealDataToReview(syncResp.data, undefined, cloudUrl);
      } else if (syncResp.isLocked) {
        setAnalyzing(false);
        Alert.alert(
          "Under Maintenance 🛠️",
          syncResp.message ||
            "Meal logging is currently undergoing maintenance. Please check back shortly.",
          [{ text: "OK", onPress: handleClose }]
        );
      } else if (syncResp.limitReached) {
        setAnalyzing(false);
        Alert.alert("Daily Meal Limit Reached", syncResp.message || "Daily limit reached.");
      } else {
        setAnalyzing(false);
        Alert.alert("AI Analysis", syncResp.message || "Could not analyze meal. Please try again.");
      }
    } catch (err: any) {
      setAnalyzing(false);
      Alert.alert("Analysis Failed", err.message || "An unexpected error occurred.");
    }
  };

  // Adjust Portion Multiplier
  const handleMultiplierChange = (mult: number) => {
    Haptics.selectionAsync().catch(() => {});
    setPortionMultiplier(mult);
    setCalories(Math.max(0, Math.round(baseNutrition.calories * mult)));
    setProtein(Math.max(0, Math.round(baseNutrition.protein * mult)));
    setCarbs(Math.max(0, Math.round(baseNutrition.carbs * mult)));
    setFat(Math.max(0, Math.round(baseNutrition.fat * mult)));
    setFiber(Math.max(0, Math.round(baseNutrition.fiber * mult)));

    setIngredients(
      baseIngredients.map((ing) => ({
        ...ing,
        calories: Math.max(0, Math.round((ing.calories || 0) * mult)),
        protein: Math.max(0, Math.round((ing.protein || 0) * mult)),
        carbs: Math.max(0, Math.round((ing.carbs || 0) * mult)),
        fat: Math.max(0, Math.round((ing.fat || 0) * mult)),
        fiber: Math.max(0, Math.round((ing.fiber || 0) * mult)),
      }))
    );
  };

  // Remove individual hallucinated or uneaten ingredient
  const handleRemoveIngredient = (idxToRemove: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const item = ingredients[idxToRemove];
    if (!item) return;

    const updated = ingredients.filter((_, idx) => idx !== idxToRemove);
    setIngredients(updated);

    const nextCals = Math.max(0, calories - (item.calories || 0));
    const nextProt = Math.max(0, protein - (item.protein || 0));
    const nextCarbs = Math.max(0, carbs - (item.carbs || 0));
    const nextFat = Math.max(0, fat - (item.fat || 0));
    const nextFib = Math.max(0, fiber - (item.fiber || 0));

    setCalories(nextCals);
    setProtein(nextProt);
    setCarbs(nextCarbs);
    setFat(nextFat);
    setFiber(nextFib);

    if (portionMultiplier > 0) {
      setBaseNutrition({
        calories: Math.round(nextCals / portionMultiplier),
        protein: Math.round(nextProt / portionMultiplier),
        carbs: Math.round(nextCarbs / portionMultiplier),
        fat: Math.round(nextFat / portionMultiplier),
        fiber: Math.round(nextFib / portionMultiplier),
      });
      setBaseIngredients((prev) => prev.filter((_, idx) => idx !== idxToRemove));
    }
  };

  // 1-Tap Re-Log from Recent Meals
  const handleSelectRecentMeal = (recent: any) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const c = recent.calories || 0;
    const p = recent.protein || 0;
    const cb = recent.carbs || 0;
    const f = recent.fat || 0;
    const fb = recent.fiber || 0;
    const ings = recent.ingredients || [];

    setMealName(recent.mealName || "Nutritious Meal");
    setMealType(recent.mealType || "Lunch");
    setCalories(c);
    setProtein(p);
    setCarbs(cb);
    setFat(f);
    setFiber(fb);
    setHealthScore(recent.healthScore || 7.5);
    setNutritionNotes(recent.notes || "Re-logged from recent history.");
    setIngredients(ings);
    setDietaryTags(Array.isArray(recent.dietaryTags) ? recent.dietaryTags : []);
    setAllergenAlerts(Array.isArray(recent.allergenAlerts) ? recent.allergenAlerts : []);

    setBaseNutrition({
      calories: c,
      protein: p,
      carbs: cb,
      fat: f,
      fiber: fb,
    });
    setBaseIngredients(ings);
    setPortionMultiplier(1.0);

    if (recent.imageUrl) {
      setImageUri(recent.imageUrl);
    }
    setStep("review");
  };

  // Open Edit Macros Bottom Sheet
  const handleOpenEditMacros = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTempCalories(String(calories));
    setTempProtein(String(protein));
    setTempCarbs(String(carbs));
    setTempFat(String(fat));
    setTempFiber(String(fiber));
    setEditMacrosVisible(true);
  };

  // Adjust numeric value with stepper
  const handleStepValue = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    currentVal: string,
    delta: number
  ) => {
    Haptics.selectionAsync().catch(() => {});
    const num = Math.max(0, Math.round((parseFloat(currentVal) || 0) + delta));
    setter(String(num));
  };

  // Auto calculate calories based on (P * 4 + C * 4 + F * 9)
  const handleAutoCalculateCalories = () => {
    const p = parseFloat(tempProtein) || 0;
    const c = parseFloat(tempCarbs) || 0;
    const f = parseFloat(tempFat) || 0;
    const calculated = Math.round(p * 4 + c * 4 + f * 9);
    setTempCalories(String(calculated));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // Save manually edited macros
  const handleSaveEditedMacros = () => {
    const newCal = Math.max(0, Math.round(parseFloat(tempCalories) || 0));
    const newProt = Math.max(0, Math.round(parseFloat(tempProtein) || 0));
    const newCarbs = Math.max(0, Math.round(parseFloat(tempCarbs) || 0));
    const newFat = Math.max(0, Math.round(parseFloat(tempFat) || 0));
    const newFib = Math.max(0, Math.round(parseFloat(tempFiber) || 0));

    setCalories(newCal);
    setProtein(newProt);
    setCarbs(newCarbs);
    setFat(newFat);
    setFiber(newFib);

    if (portionMultiplier > 0) {
      setBaseNutrition({
        calories: Math.round(newCal / portionMultiplier),
        protein: Math.round(newProt / portionMultiplier),
        carbs: Math.round(newCarbs / portionMultiplier),
        fat: Math.round(newFat / portionMultiplier),
        fiber: Math.round(newFib / portionMultiplier),
      });
    }

    setEditMacrosVisible(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // Save Meal to Database
  const handleSaveMeal = async () => {
    if (!mealName.trim()) {
      Alert.alert("Meal Name Required", "Please provide a name for this meal.");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    setSaving(true);

    try {
      let resolvedBase64 = imageBase64;
      const finalImgUrl = imageUri?.startsWith("http") ? imageUri : undefined;

      // Ensure base64 is present if image is still a local file
      if (!finalImgUrl && imageUri && (!resolvedBase64 || resolvedBase64.length === 0)) {
        try {
          if (
            imageUri.startsWith("file://") ||
            imageUri.startsWith("/") ||
            imageUri.startsWith("content://")
          ) {
            const b64 = await FileSystem.readAsStringAsync(imageUri, {
              encoding: FileSystem.EncodingType.Base64,
            });
            if (b64) {
              resolvedBase64 = `data:image/jpeg;base64,${b64}`;
              setImageBase64(resolvedBase64);
            }
          }
        } catch (fsErr) {
          console.warn("Could not read local image file as base64:", fsErr);
        }
      }

      const mealNotes = [
        hint.trim(),
        waterToAdd > 0 ? `Hydration: +${waterToAdd}ml water` : "",
      ]
        .filter(Boolean)
        .join(" • ");

      const d = new Date();
      const localDateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

      const response = await mealLogService.saveMeal({
        mealName: mealName.trim(),
        mealType,
        calories,
        protein,
        carbs,
        fat,
        fiber,
        ingredients,
        notes: mealNotes,
        healthScore,
        dietaryTags: dietaryTags.length > 0 ? dietaryTags : undefined,
        allergenAlerts: allergenAlerts.length > 0 ? allergenAlerts : undefined,
        base64Image: resolvedBase64 || undefined,
        imageUrl: finalImgUrl,
        mimeType: "image/jpeg",
        date: localDateStr,
      });

      if (response.success) {
        if (activeJobId) {
          await mealLogService.markJobReviewed(activeJobId).catch(() => {});
        }
        await AsyncStorage.removeItem("@iness_active_meal_job_id").catch(() => {});
        await AsyncStorage.removeItem("@iness_active_meal_image_uri").catch(() => {});
        setActiveJobId(null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        eventBus.emit("meal-logged", response.data);
        eventBus.emit("meal-job-dismissed");
        onMealSaved?.();
        Alert.alert(
          "Meal Logged! 🎉",
          `${mealName} saved successfully to your nutrition diary.`,
          [{ text: "Done", onPress: handleClose }]
        );
      } else if (response.isLocked) {
        Alert.alert(
          "Under Maintenance 🛠️",
          response.message || "Meal logging is currently undergoing maintenance. Please check back shortly.",
          [{ text: "OK", onPress: handleClose }]
        );
      } else if (response.limitReached) {
        Alert.alert("Daily Limit Reached", response.message || "Daily limit reached.");
      } else {
        Alert.alert("Save Failed", response.message || "Could not save meal log.");
      }
    } catch (err: any) {
      Alert.alert("Save Error", err.message || "Failed to save meal log.");
    } finally {
      setSaving(false);
    }
  };

  // Discard Meal Analysis
  const handleDisownMeal = () => {
    Alert.alert(
      "Discard Meal?",
      "Are you sure you want to discard this meal? It will not be saved to your nutrition diary.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            if (activeJobId) {
              await mealLogService.markJobReviewed(activeJobId).catch(() => {});
            }
            await AsyncStorage.removeItem("@iness_active_meal_job_id").catch(() => {});
            await AsyncStorage.removeItem("@iness_active_meal_image_uri").catch(() => {});
            setActiveJobId(null);
            eventBus.emit("meal-job-dismissed");
            resetState();
            handleClose();
          },
        },
      ]
    );
  };

  const mealTypes: Array<"Breakfast" | "Lunch" | "Dinner" | "Snack"> = [
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snack",
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
      statusBarTranslucent={true}
    >
      <View style={styles.sheetModalBackdrop}>
        {/* Backdrop tap to dismiss */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => {
            if (analyzing) {
              Alert.alert(
                "Meal Analysis in Progress",
                "Would you like to continue in the background or cancel?",
                [
                  { text: "Continue in Background", onPress: handleSendToBackground },
                  { text: "Cancel Analysis", style: "destructive", onPress: handleCancelAnalysis },
                  { text: "Stay Here", style: "cancel" },
                ]
              );
            } else {
              handleClose();
            }
          }}
        />

        <View
          style={[
            styles.sheetModalContainer,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.border,
              height: Math.min(SCREEN_HEIGHT * 0.90, 820),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            {/* Top Handle Pill */}
            <View style={styles.sheetHandlePill} />

          {/* Top Header */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.headerTitleBox}>
              <LinearGradient
                colors={["#9747FF", "#7C3AED"]}
                style={styles.headerIconBadge}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="food-apple" size={14} color="#FFF" />
              </LinearGradient>
              <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
                {analyzing
                  ? "Analyzing Meal with AI..."
                  : step === "capture"
                  ? "Log Meal with AI"
                  : "Review Nutrition"}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Background Processing Indicator Banner */}
          {isAnalyzingInBackground && !analyzing && (
            <TouchableOpacity
              style={[
                styles.bgProcessingBanner,
                {
                  backgroundColor: isDark
                    ? "rgba(151,71,255,0.18)"
                    : "rgba(151,71,255,0.1)",
                  borderColor: "rgba(151,71,255,0.3)",
                },
              ]}
              onPress={() => setAnalyzing(true)}
              activeOpacity={0.8}
            >
              <ActivityIndicator size="small" color="#9747FF" />
              <Text style={styles.bgProcessingBannerText}>
                AI is analyzing your meal in background... Tap to view
              </Text>
              <Ionicons name="chevron-up" size={16} color="#9747FF" />
            </TouchableOpacity>
          )}

          {!analyzing ? (
            <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 20 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 1: CAPTURE & OPTIONAL HINT */}
          {step === "capture" && (
            <View style={styles.stepContainer}>
              {/* CAMERA / SCAN MODE SELECTOR */}
              <View
                style={[
                  styles.modeSelectorBar,
                  {
                    backgroundColor: isDark ? "#1E2028" : "#EEF2F6",
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.modeOptionBtn,
                    scanMode === "food" && [
                      styles.modeOptionBtnActive,
                      {
                        backgroundColor: isDark ? "#2C303E" : "#FFFFFF",
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.1,
                        shadowRadius: 2,
                        elevation: 2,
                      },
                    ],
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setScanMode("food");
                  }}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons
                    name="silverware-fork-knife"
                    size={15}
                    color={scanMode === "food" ? (theme.colors.success || "#67C694") : theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.modeOptionText,
                      {
                        color: scanMode === "food" ? (theme.colors.success || "#67C694") : theme.colors.textSecondary,
                        fontWeight: scanMode === "food" ? "700" : "500",
                      },
                    ]}
                  >
                    Food Plate
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modeOptionBtn,
                    scanMode === "label" && [
                      styles.modeOptionBtnActive,
                      {
                        backgroundColor: isDark ? "#2C303E" : "#FFFFFF",
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.1,
                        shadowRadius: 2,
                        elevation: 2,
                      },
                    ],
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setScanMode("label");
                  }}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons
                    name="barcode-scan"
                    size={15}
                    color={scanMode === "label" ? (theme.colors.success || "#67C694") : theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.modeOptionText,
                      {
                        color: scanMode === "label" ? (theme.colors.success || "#67C694") : theme.colors.textSecondary,
                        fontWeight: scanMode === "label" ? "700" : "500",
                      },
                    ]}
                  >
                    Nutrition Table
                  </Text>
                  <View style={[styles.proModeBadge, { backgroundColor: isDark ? "rgba(103,198,148,0.2)" : "rgba(103,198,148,0.12)" }]}>
                    <Text style={[styles.proModeBadgeText, { color: theme.colors.success || "#67C694" }]}>100% OCR</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Photo Card / Preview */}
              {imageUri ? (
                <View style={styles.previewContainer}>
                  <ExpoImage source={{ uri: imageUri }} style={styles.previewImage} contentFit="cover" cachePolicy="memory-disk" />
                  <TouchableOpacity
                    style={styles.retakeFloatingBtn}
                    onPress={() => setImageUri(null)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="camera-reverse" size={16} color="#FFF" />
                    <Text style={styles.retakeText}>Retake Photo</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View
                  style={[
                    styles.capturePlaceholder,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  {/* Modern Viewfinder Corner Guides */}
                  <View style={[styles.viewfinderCorner, styles.cornerTL, { borderColor: theme.colors.success || "#67C694" }]} />
                  <View style={[styles.viewfinderCorner, styles.cornerTR, { borderColor: theme.colors.success || "#67C694" }]} />
                  <View style={[styles.viewfinderCorner, styles.cornerBL, { borderColor: theme.colors.success || "#67C694" }]} />
                  <View style={[styles.viewfinderCorner, styles.cornerBR, { borderColor: theme.colors.success || "#67C694" }]} />

                  {/* Top Scanner Indicator */}
                  <View style={[styles.viewfinderStatusPill, { backgroundColor: isDark ? "rgba(103,198,148,0.16)" : "rgba(103,198,148,0.1)" }]}>
                    <Ionicons name="scan-outline" size={12} color={theme.colors.success || "#67C694"} />
                    <Text style={[styles.viewfinderStatusText, { color: theme.colors.success || "#67C694" }]}>
                      {scanMode === "label" ? "OCR Label Scanner Ready" : "AI Plate Vision Ready"}
                    </Text>
                  </View>

                  <LinearGradient
                    colors={["#67C694", "#4CAF50"]}
                    style={styles.cameraEmblem}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {scanMode === "label" ? (
                      <MaterialCommunityIcons name="barcode-scan" size={32} color="#FFF" />
                    ) : (
                      <Ionicons name="camera" size={32} color="#FFF" />
                    )}
                  </LinearGradient>
                  <Text style={[styles.placeholderTitle, { color: theme.colors.text }]}>
                    {scanMode === "label" ? "Scan Nutrition Facts Table" : "Snap Your Meal"}
                  </Text>
                  <Text style={[styles.placeholderDesc, { color: theme.colors.textSecondary }]}>
                    {scanMode === "label"
                      ? "Point your camera directly at the printed Nutrition Table on packaged foods, protein bars, yogurt, or supplements for 100% precision."
                      : "Point your camera at your food plate. Iness AI will automatically estimate portions, identify ingredients, and calculate macros."}
                  </Text>

                  {/* Primary CTA Green Button & Gallery Option */}
                  <View style={styles.actionButtonsCol}>
                    <TouchableOpacity
                      style={[
                        styles.primaryActionBtn,
                        {
                          backgroundColor: theme.colors.success || "#67C694",
                          shadowColor: "#67C694",
                          shadowOffset: { width: 0, height: 4 },
                          shadowOpacity: 0.35,
                          shadowRadius: 8,
                          elevation: 4,
                        },
                      ]}
                      onPress={handleLaunchCamera}
                      activeOpacity={0.85}
                    >
                      <LinearGradient
                        colors={["#67C694", "#4CAF50"]}
                        style={styles.primaryActionBtnGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                      >
                        {scanMode === "label" ? (
                          <MaterialCommunityIcons name="barcode-scan" size={20} color="#FFF" />
                        ) : (
                          <Ionicons name="camera" size={20} color="#FFF" />
                        )}
                        <Text style={styles.actionBtnText}>
                          {scanMode === "label" ? "Scan Nutrition Table" : "Take Photo"}
                        </Text>
                      </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.secondaryActionBtn,
                        {
                          backgroundColor: isDark
                            ? "rgba(255,255,255,0.06)"
                            : "rgba(0,0,0,0.03)",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      onPress={handleLaunchGallery}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="images-outline" size={18} color={theme.colors.text} />
                      <Text style={[styles.secondaryActionBtnText, { color: theme.colors.text }]}>
                        Choose from Gallery
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* RECENT MEALS (1-TAP QUICK RE-LOG) */}
              {!imageUri && recentMeals && recentMeals.length > 0 && (
                <View style={styles.recentSection}>
                  <View style={styles.recentHeaderRow}>
                    <MaterialCommunityIcons name="history" size={16} color={theme.colors.success || "#67C694"} />
                    <Text style={[styles.recentTitle, { color: theme.colors.text }]}>
                      Quick Re-Log (Recent Meals)
                    </Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.recentScrollContent}
                  >
                    {recentMeals.map((m, idx) => (
                      <TouchableOpacity
                        key={idx}
                        style={[
                          styles.recentCard,
                          {
                            backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                            borderColor: theme.colors.border,
                          },
                        ]}
                        onPress={() => handleSelectRecentMeal(m)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.recentCardTop}>
                          <Text
                            style={[styles.recentCardName, { color: theme.colors.text }]}
                            numberOfLines={1}
                          >
                            {m.mealName}
                          </Text>
                          <View style={styles.recentTypePill}>
                            <Text style={styles.recentTypeText}>{m.mealType}</Text>
                          </View>
                        </View>
                        <View style={styles.recentCardMacros}>
                          <Text style={[styles.recentCal, { color: theme.colors.text }]}>
                            {m.calories} <Text style={{ fontSize: 9 }}>kcal</Text>
                          </Text>
                          <Text style={[styles.recentProt, { color: theme.colors.success || "#67C694" }]}>
                            {m.protein}g protein
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Optional Hint Input */}
              {imageUri && (
                <View
                  style={[
                    styles.hintCard,
                    {
                      backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.hintHeaderRow}>
                    <Ionicons
                      name={scanMode === "label" ? "barcode-outline" : "chatbubble-ellipses-outline"}
                      size={16}
                      color={theme.colors.success || "#67C694"}
                    />
                    <Text style={[styles.hintTitle, { color: theme.colors.text }]}>
                      {scanMode === "label" ? "Packaged Item Details (Optional)" : "Add a Hint (Optional)"}
                    </Text>
                  </View>
                  <Text style={[styles.hintSubtitle, { color: theme.colors.textSecondary }]}>
                    {scanMode === "label"
                      ? "Mention brand name, flavor, or serving size (e.g. 1 whole bar or 2 scoops) for exact precision."
                      : "Mention hidden ingredients like butter, olive oil, whey powder, or exact portions for better accuracy."}
                  </Text>
                  <TextInput
                    style={[
                      styles.hintInput,
                      {
                        color: theme.colors.text,
                        backgroundColor: isDark ? "#1E2028" : "#F4F6F9",
                        borderColor: theme.colors.border,
                      },
                    ]}
                    placeholder={
                      scanMode === "label"
                        ? "e.g. Whole Truth Peanut Butter Bar (60g) or 1 scoop whey"
                        : "e.g. 2 whole scrambled eggs with brown bread and 1 tsp butter"
                    }
                    placeholderTextColor={theme.colors.textMuted}
                    value={hint}
                    onChangeText={setHint}
                    multiline
                    maxLength={200}
                  />

                  {/* Primary CTA: Start Processing Button (Only Background Process Flow) */}
                  <TouchableOpacity
                    style={[
                      styles.analyzeBtn,
                      {
                        backgroundColor: theme.colors.success || "#67C694",
                        shadowColor: "#67C694",
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.35,
                        shadowRadius: 8,
                        elevation: 4,
                      },
                    ]}
                    onPress={handleAnalyzeMeal}
                    activeOpacity={0.85}
                    disabled={analyzing}
                  >
                    <LinearGradient
                      colors={["#67C694", "#4CAF50"]}
                      style={styles.gradientBtnBg}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      {analyzing ? (
                        <ActivityIndicator size="small" color="#FFF" style={{ marginRight: 8 }} />
                      ) : (
                        <Ionicons
                          name="cloud-upload-outline"
                          size={19}
                          color="#FFF"
                        />
                      )}
                      <Text style={styles.analyzeBtnText}>
                        {analyzing ? "Starting background processing..." : "Start processing"}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              )}

              {/* Policy & Disclaimers Link */}
              <TouchableOpacity
                style={styles.policyFooterLink}
                onPress={() => setShowConsentModal(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="shield-checkmark-outline" size={13} color={theme.colors.textMuted} />
                <Text style={[styles.policyFooterText, { color: theme.colors.textMuted }]}>
                  AI Nutrition & Camera Policy • Disclaimers
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 2: REVIEW & BREAKDOWN (CLEAN, STREAMLINED HIERARCHY) */}
          {step === "review" && (
            <View style={styles.stepContainer}>
              {/* CARD 1: MEAL IDENTITY & TYPE HERO */}
              <View
                style={[
                  styles.reviewHeroCard,
                  {
                    backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.reviewHeroTopRow}>
                  {imageUri && (
                    <TouchableOpacity
                      style={styles.reviewThumbWrapper}
                      onPress={() => setFullScreenViewerVisible(true)}
                      activeOpacity={0.85}
                      accessibilityLabel="View full size meal photo"
                    >
                      <ExpoImage source={{ uri: imageUri }} style={styles.reviewThumb} contentFit="cover" cachePolicy="memory-disk" />
                      <View style={styles.zoomBadge}>
                        <Ionicons name="expand" size={11} color="#FFF" />
                      </View>
                    </TouchableOpacity>
                  )}
                  <View style={{ flex: 1, marginLeft: imageUri ? 12 : 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={[styles.inputLabelSmall, { color: theme.colors.textMuted }]}>
                        MEAL NAME
                      </Text>
                      {scanMode === "label" && (
                        <View style={[styles.labelDetectedBadge, { backgroundColor: isDark ? "rgba(103,198,148,0.2)" : "rgba(103,198,148,0.12)" }]}>
                          <MaterialCommunityIcons name="barcode-scan" size={10} color={theme.colors.success || "#67C694"} />
                          <Text style={[styles.labelDetectedText, { color: theme.colors.success || "#67C694" }]}>Label OCR</Text>
                        </View>
                      )}
                    </View>
                    <TextInput
                      style={[
                        styles.mealNameInput,
                        { color: theme.colors.text, borderBottomColor: theme.colors.border },
                      ]}
                      value={mealName}
                      onChangeText={setMealName}
                      placeholder="Meal Name"
                      placeholderTextColor={theme.colors.textMuted}
                    />
                    <View style={styles.healthScoreRow}>
                      <Ionicons name="leaf" size={13} color={theme.colors.success || "#67C694"} />
                      <Text style={[styles.healthScoreText, { color: theme.colors.success || "#67C694" }]}>
                        Health Score: {healthScore.toFixed(1)}/10
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Integrated Meal Type Selector */}
                <View style={styles.mealTypeRow}>
                  {mealTypes.map((type) => {
                    const isSelected = mealType === type;
                    return (
                      <TouchableOpacity
                        key={type}
                        style={[
                          styles.mealTypePill,
                          {
                            backgroundColor: isSelected
                              ? isDark
                                ? "rgba(103,198,148,0.22)"
                                : "rgba(103,198,148,0.14)"
                              : isDark
                              ? "rgba(255,255,255,0.04)"
                              : "rgba(0,0,0,0.03)",
                            borderColor: isSelected
                              ? (theme.colors.success || "#67C694")
                              : theme.colors.border,
                          },
                        ]}
                        onPress={() => setMealType(type)}
                      >
                        <Text
                          style={[
                            styles.mealTypeText,
                            {
                              color: isSelected
                                ? (theme.colors.success || "#67C694")
                                : theme.colors.textSecondary,
                              fontWeight: isSelected ? "700" : "500",
                            },
                          ]}
                        >
                          {type}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* CARD 2: TOTAL ENERGY & 4 MACRO CHIPS WITH INTEGRATED PORTION SCALER */}
              <View
                style={[
                  styles.nutritionSummaryCard,
                  {
                    backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                {/* Total Calories + Edit Button Row */}
                <View style={styles.energyHeaderRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => startCalorieRoll(calories)}
                      style={{ position: "relative", alignItems: "center", justifyContent: "center" }}
                    >
                      {/* Radial Sparkles */}
                      {MEAL_SPARKLES.map((sp, idx) => (
                        <Animated.View
                          key={idx}
                          pointerEvents="none"
                          style={{
                            position: "absolute",
                            zIndex: 10,
                            opacity: sparkleAnim,
                            transform: [
                              {
                                translateX: sparkleAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, sp.dx],
                                }),
                              },
                              {
                                translateY: sparkleAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, sp.dy],
                                }),
                              },
                              {
                                scale: sparkleAnim.interpolate({
                                  inputRange: [0, 0.6, 1],
                                  outputRange: [0.2, 1.2, 0.9],
                                }),
                              },
                            ],
                          }}
                        >
                          <MaterialCommunityIcons name={sp.icon as any} size={sp.size} color={sp.color} />
                        </Animated.View>
                      ))}

                      {/* Animated Badge & Flame */}
                      <Animated.View
                        style={{
                          transform: [{ scale: ringScaleAnim }],
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <LinearGradient
                          colors={["#FF7A00", "#FF4500"]}
                          style={styles.calorieIconBadge}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                        >
                          <MaterialCommunityIcons name="fire" size={18} color="#FFF" />
                        </LinearGradient>
                      </Animated.View>
                    </TouchableOpacity>

                    <View>
                      <Text style={[styles.energyValue, { color: theme.colors.text }]}>
                        {displayedCalories} <Text style={{ fontSize: 14, fontWeight: "600" }}>kcal</Text>
                      </Text>
                      <Text style={[styles.energySub, { color: theme.colors.textMuted }]}>
                        Estimated Energy
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.editMacrosQuickBtn,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.06)"
                          : "rgba(0,0,0,0.04)",
                      },
                    ]}
                    onPress={handleOpenEditMacros}
                    activeOpacity={0.8}
                    accessibilityLabel="Edit macro values manually"
                  >
                    <Ionicons name="pencil" size={12} color={theme.colors.text} />
                    <Text style={[styles.editMacrosQuickText, { color: theme.colors.text }]}>Edit</Text>
                  </TouchableOpacity>
                </View>

                {/* 4 Clean Inline Macro Chips */}
                <View style={styles.macroChipsRow}>
                  <TouchableOpacity
                    style={[
                      styles.macroChip,
                      {
                        backgroundColor: isDark ? "rgba(103,198,148,0.12)" : "rgba(103,198,148,0.08)",
                        borderColor: "rgba(103,198,148,0.25)",
                      },
                    ]}
                    onPress={handleOpenEditMacros}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.macroChipLabel, { color: theme.colors.success || "#67C694" }]}>PROTEIN</Text>
                    <Text style={[styles.macroChipVal, { color: theme.colors.text }]}>{protein}g</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.macroChip,
                      {
                        backgroundColor: isDark ? "rgba(245,158,11,0.12)" : "rgba(245,158,11,0.08)",
                        borderColor: "rgba(245,158,11,0.25)",
                      },
                    ]}
                    onPress={handleOpenEditMacros}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.macroChipLabel, { color: "#F59E0B" }]}>CARBS</Text>
                    <Text style={[styles.macroChipVal, { color: theme.colors.text }]}>{carbs}g</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.macroChip,
                      {
                        backgroundColor: isDark ? "rgba(236,72,153,0.12)" : "rgba(236,72,153,0.08)",
                        borderColor: "rgba(236,72,153,0.25)",
                      },
                    ]}
                    onPress={handleOpenEditMacros}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.macroChipLabel, { color: "#EC4899" }]}>FAT</Text>
                    <Text style={[styles.macroChipVal, { color: theme.colors.text }]}>{fat}g</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.macroChip,
                      {
                        backgroundColor: isDark ? "rgba(14,165,233,0.12)" : "rgba(14,165,233,0.08)",
                        borderColor: "rgba(14,165,233,0.25)",
                      },
                    ]}
                    onPress={handleOpenEditMacros}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.macroChipLabel, { color: "#0EA5E9" }]}>FIBER</Text>
                    <Text style={[styles.macroChipVal, { color: theme.colors.text }]}>{fiber}g</Text>
                  </TouchableOpacity>
                </View>

                {/* Serving Portion Selector directly under macros */}
                <View style={[styles.portionInlineRow, { borderTopColor: theme.colors.border }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <MaterialCommunityIcons name="scale" size={15} color={theme.colors.textSecondary} />
                    <Text style={[styles.portionInlineLabel, { color: theme.colors.textSecondary }]}>
                      Portion:
                    </Text>
                  </View>
                  <View style={styles.portionPillsRow}>
                    {[0.5, 0.75, 1.0, 1.5, 2.0].map((mult) => {
                      const isSelected = portionMultiplier === mult;
                      return (
                        <TouchableOpacity
                          key={mult}
                          style={[
                            styles.portionPill,
                            {
                              backgroundColor: isSelected
                                ? (theme.colors.success || "#67C694")
                                : isDark
                                ? "rgba(255,255,255,0.05)"
                                : "rgba(0,0,0,0.03)",
                              borderColor: isSelected
                                ? (theme.colors.success || "#67C694")
                                : theme.colors.border,
                            },
                          ]}
                          onPress={() => handleMultiplierChange(mult)}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.portionPillText,
                              {
                                color: isSelected ? "#FFF" : theme.colors.textSecondary,
                                fontWeight: isSelected ? "700" : "500",
                              },
                            ]}
                          >
                            {mult === 1.0 ? "1x" : `${mult}x`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* CARD 3: DETECTED ITEMS & NUTRITIONIST NOTES */}
              {ingredients.length > 0 && (
                <View
                  style={[
                    styles.ingredientsCard,
                    {
                      backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.ingredientsCardHeader}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <MaterialCommunityIcons name="format-list-bulleted" size={16} color={theme.colors.text} />
                      <Text style={[styles.ingredientsCardTitle, { color: theme.colors.text }]}>
                        Detected Items ({ingredients.length})
                      </Text>
                    </View>
                  </View>

                  {ingredients.map((ing, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.ingredientRow,
                        idx < ingredients.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: theme.colors.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={[styles.ingredientName, { color: theme.colors.text }]}>
                          {ing.name}
                        </Text>
                        {ing.quantity ? (
                          <Text style={[styles.ingredientQty, { color: theme.colors.textMuted }]}>
                            {ing.quantity}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.ingredientMacros}>
                        <Text style={[styles.ingredientCal, { color: theme.colors.text }]}>
                          {ing.calories} kcal
                        </Text>
                        <Text style={[styles.ingredientMacroText, { color: theme.colors.textSecondary }]}>
                          P: {ing.protein}g • C: {ing.carbs}g • F: {ing.fat}g
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.removeIngBtn}
                        onPress={() => handleRemoveIngredient(idx)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={`Remove ${ing.name}`}
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={18}
                          color={isDark ? "#F87171" : "#EF4444"}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}

                  {/* Nutritionist AI Notes */}
                  {nutritionNotes ? (
                    <View
                      style={[
                        styles.notesBox,
                        {
                          backgroundColor: isDark
                            ? "rgba(103,198,148,0.1)"
                            : "rgba(103,198,148,0.06)",
                          borderColor: "rgba(103,198,148,0.25)",
                        },
                      ]}
                    >
                      <Ionicons name="sparkles" size={14} color={theme.colors.success || "#67C694"} style={{ marginTop: 2 }} />
                      <Text style={[styles.notesText, { color: theme.colors.text }]}>
                        {nutritionNotes}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}

              {/* CARD 4: DIETARY & ALLERGEN SAFETY (CLEAN & COMPACT) */}
              <View
                style={[
                  styles.dietaryCompactCard,
                  {
                    backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.dietaryCompactHeader}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MaterialCommunityIcons name="shield-check" size={16} color={theme.colors.success || "#67C694"} />
                    <Text style={[styles.dietaryCompactTitle, { color: theme.colors.text }]}>
                      Dietary & Safety
                    </Text>
                  </View>

                  {!showAddCustomTag && (
                    <TouchableOpacity
                      style={[
                        styles.addTagSmallBtn,
                        {
                          borderColor: theme.colors.border,
                          backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)",
                        },
                      ]}
                      onPress={() => setShowAddCustomTag(true)}
                    >
                      <Ionicons name="add" size={12} color={theme.colors.textSecondary} />
                      <Text style={[styles.addTagSmallText, { color: theme.colors.textSecondary }]}>
                        Add Tag
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Allergen Advisories (if any) */}
                {allergenAlerts.length > 0 && (
                  <View style={styles.allergenAlertRow}>
                    {allergenAlerts.map((alert, idx) => (
                      <View key={`alert-${idx}`} style={styles.allergenAlertPill}>
                        <Text style={styles.allergenAlertPillText}>⚠️ {alert}</Text>
                        <TouchableOpacity
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            setAllergenAlerts((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Ionicons name="close-circle" size={13} color="#D97706" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {/* Verified Dietary Tags */}
                <View style={styles.dietaryTagsWrap}>
                  {dietaryTags.map((tag, idx) => (
                    <View key={`diet-${idx}`} style={styles.dietaryVerifiedPill}>
                      <Text style={styles.dietaryVerifiedPillText}>🌱 {tag}</Text>
                      <TouchableOpacity
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                          setDietaryTags((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Ionicons name="close-circle" size={13} color="#059669" />
                      </TouchableOpacity>
                    </View>
                  ))}

                  {dietaryTags.length === 0 && allergenAlerts.length === 0 && (
                    <Text style={[styles.safeNoAllergenText, { color: theme.colors.textMuted }]}>
                      ✓ No common allergens or restrictions flagged
                    </Text>
                  )}
                </View>

                {/* Inline Add Custom Tag Input */}
                {showAddCustomTag && (
                  <View style={styles.customTagInputRow}>
                    <TextInput
                      style={[
                        styles.customTagTextInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#F4F6F9",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      placeholder="e.g. Nut Allergy, Keto, Halal"
                      placeholderTextColor={theme.colors.textMuted}
                      value={customTagInput}
                      onChangeText={setCustomTagInput}
                      autoFocus
                      maxLength={30}
                    />
                    <TouchableOpacity
                      style={[styles.customTagAddBtn, { backgroundColor: theme.colors.success || "#67C694" }]}
                      onPress={() => {
                        const trimmed = customTagInput.trim();
                        if (trimmed && !dietaryTags.includes(trimmed)) {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                          setDietaryTags((prev) => [...prev, trimmed]);
                        }
                        setCustomTagInput("");
                        setShowAddCustomTag(false);
                      }}
                    >
                      <Text style={styles.customTagAddBtnText}>Add</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.customTagCancelBtn, { borderColor: theme.colors.border }]}
                      onPress={() => {
                        setCustomTagInput("");
                        setShowAddCustomTag(false);
                      }}
                    >
                      <Ionicons name="close" size={16} color={theme.colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* CARD 5: HYDRATION QUICK LOG */}
              <View
                style={[
                  styles.waterQuickLogBox,
                  {
                    backgroundColor: theme.colors.backgroundCard || theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="water" size={16} color="#38BDF8" />
                  <Text style={[styles.waterBoxLabel, { color: theme.colors.text }]}>
                    Hydration:
                  </Text>
                </View>
                <View style={styles.waterPillsRow}>
                  {[0, 250, 500].map((amt) => {
                    const isSelected = waterToAdd === amt;
                    return (
                      <TouchableOpacity
                        key={amt}
                        style={[
                          styles.waterPill,
                          {
                            backgroundColor: isSelected
                              ? isDark
                                ? "rgba(56,189,248,0.25)"
                                : "rgba(56,189,248,0.12)"
                              : isDark
                              ? "rgba(255,255,255,0.05)"
                              : "rgba(0,0,0,0.03)",
                            borderColor: isSelected ? "#38BDF8" : theme.colors.border,
                          },
                        ]}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setWaterToAdd(amt);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.waterPillText,
                            {
                              color: isSelected ? "#38BDF8" : theme.colors.textSecondary,
                              fontWeight: isSelected ? "700" : "500",
                            },
                          ]}
                        >
                          {amt === 0 ? "None" : `+${amt}ml`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* PRIMARY ACTION BUTTONS: EVEN SIZED (DISCARD & SAVE) */}
              <View style={styles.bottomButtonsRow}>
                <TouchableOpacity
                  style={[
                    styles.discardBtn,
                    {
                      backgroundColor: isDark
                        ? "rgba(255, 255, 255, 0.05)"
                        : "rgba(0, 0, 0, 0.02)",
                      borderColor: isDark
                        ? "rgba(255, 255, 255, 0.9)"
                        : "rgba(0, 0, 0, 0.22)",
                    },
                  ]}
                  onPress={handleDisownMeal}
                  disabled={saving}
                  activeOpacity={0.75}
                  accessibilityLabel="Discard meal"
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={isDark ? "#FFFFFF" : theme.colors.text}
                  />
                  <Text
                    style={[
                      styles.discardBtnText,
                      { color: isDark ? "#FFFFFF" : theme.colors.text },
                    ]}
                  >
                    Discard
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    {
                      backgroundColor: theme.colors.success || "#67C694",
                      shadowColor: "#67C694",
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: 0.35,
                      shadowRadius: 8,
                      elevation: 4,
                    },
                  ]}
                  onPress={handleSaveMeal}
                  disabled={saving}
                  activeOpacity={0.85}
                  accessibilityLabel="Save meal"
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <LinearGradient
                      colors={["#67C694", "#4CAF50"]}
                      style={styles.saveBtnGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name="checkmark-circle" size={19} color="#FFF" />
                      <Text style={styles.saveBtnText}>Save</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
            </ScrollView>
          ) : (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: Math.max(insets.bottom, 24) + 20 },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {/* TOP IMAGE PREVIEW AREA REPLACING WHITE / BLANK VOID */}
              <View style={styles.analyzingTopImageContainer}>
                {imageUri ? (
                  <View style={styles.analyzingImageWrapper}>
                    <ExpoImage
                      source={{ uri: imageUri }}
                      style={styles.analyzingTopImage}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                    <LinearGradient
                      colors={["rgba(0,0,0,0.5)", "transparent", "rgba(0,0,0,0.85)"]}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.analyzingScanBadge}>
                      <Ionicons name="scan-outline" size={14} color={theme.colors.success || "#67C694"} />
                      <Text style={styles.analyzingScanBadgeText}>Iness AI Vision Scanner Active</Text>
                    </View>
                  </View>
                ) : (
                  <View style={[styles.analyzingImageFallback, { backgroundColor: isDark ? "#12141A" : "#1A1D24" }]}>
                    <MaterialCommunityIcons name="food-apple" size={56} color={theme.colors.success || "#67C694"} />
                    <Text style={{ color: "#FFF", fontSize: 13, fontWeight: "600", marginTop: 8 }}>
                      Analyzing Nutrition Data
                    </Text>
                  </View>
                )}
              </View>

              <View
                style={[
                  styles.analyzingCard,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.border,
                    paddingBottom: Math.max(insets.bottom, 20) + 16,
                  },
                ]}
              >
                {/* Header with Title and Cancel Button */}
                <View style={styles.analyzingHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.analyzingTitle, { color: theme.colors.text }]}>
                      Analyzing Meal with AI...
                    </Text>
                    <Text style={[styles.analyzingSubtitle, { color: theme.colors.textSecondary }]}>
                      Stay here to review immediately, or process in background
                    </Text>
                  </View>
                </View>

                {/* Center Emblem with Signature Green Shade */}
                <LinearGradient
                  colors={["#67C694", "#4CAF50"]}
                  style={styles.analyzingEmblem}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="sparkles" size={26} color="#FFF" />
                </LinearGradient>

                <ActivityIndicator
                  size="large"
                  color={theme.colors.success || "#67C694"}
                  style={{ marginVertical: 10 }}
                />

                {/* Dynamic Status Progress Indicator */}
                <View
                  style={[
                    styles.analyzingStepBadge,
                    {
                      backgroundColor: isDark
                        ? "rgba(103,198,148,0.14)"
                        : "rgba(103,198,148,0.1)",
                      borderColor: isDark
                        ? "rgba(103,198,148,0.3)"
                        : "rgba(103,198,148,0.22)",
                    },
                  ]}
                >
                  <Ionicons
                    name="sync"
                    size={14}
                    color={theme.colors.success || "#67C694"}
                  />
                  <Text
                    style={[
                      styles.analyzingStepText,
                      { color: theme.colors.success || "#67C694" },
                    ]}
                  >
                    {analysisStepIndex === 0
                      ? "Identifying dish ingredients & items..."
                      : analysisStepIndex === 1
                      ? "Calculating portion calories & macros..."
                      : "Finalizing health score & dietary attributes..."}
                  </Text>
                </View>

                <View
                  style={[
                    styles.analyzingTipBox,
                    {
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.04)"
                        : "rgba(0,0,0,0.03)",
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons name="information-circle-outline" size={16} color={theme.colors.textMuted} />
                  <Text style={[styles.analyzingTipText, { color: theme.colors.textSecondary }]}>
                    You can stay right here for instant review, or send this to the background to freely explore Iness while it finishes.
                  </Text>
                </View>

                {/* Action Buttons: Continue in Background + Cancel (Green Primary CTA) */}
                <View style={styles.analyzingActionsRow}>
                  {/* Optional Process in Background Button (Green Shade) */}
                  <TouchableOpacity
                    style={[
                      styles.minimizeBtn,
                      {
                        backgroundColor: theme.colors.success || "#67C694",
                        borderColor: theme.colors.success || "#67C694",
                        shadowColor: "#67C694",
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.35,
                        shadowRadius: 8,
                        elevation: 4,
                      },
                    ]}
                    onPress={handleSendToBackground}
                    activeOpacity={0.8}
                  >
                    <LinearGradient
                      colors={["#67C694", "#4CAF50"]}
                      style={styles.minimizeBtnGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name="cloud-download-outline" size={18} color="#FFF" />
                      <Text style={[styles.minimizeBtnText, { color: "#FFF" }]}>
                        Process in Background
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>

                  {/* Cancel Button */}
                  <TouchableOpacity
                    style={[
                      styles.cancelAnalysisBtn,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.06)"
                          : "rgba(0,0,0,0.04)",
                      },
                    ]}
                    onPress={handleCancelAnalysis}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.cancelAnalysisBtnText, { color: theme.colors.textSecondary }]}>
                      Cancel Analysis
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          )}
          </KeyboardAvoidingView>
        </View>
      </View>

        {/* EDIT MACROS BOTTOM SHEET MODAL */}
        <Modal
          visible={editMacrosVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setEditMacrosVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.sheetOverlay}
          >
            <TouchableOpacity
              style={styles.sheetBackdrop}
              activeOpacity={1}
              onPress={() => setEditMacrosVisible(false)}
            />
            <View
              style={[
                styles.sheetCard,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.border,
                  paddingBottom: Math.max(insets.bottom, 20) + 10,
                },
              ]}
            >
              {/* Drag Handle */}
              <View style={styles.sheetHandlePill} />

              {/* Sheet Header */}
              <View style={styles.sheetHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetTitle, { color: theme.colors.text }]}>
                    Edit Meal Macros
                  </Text>
                  <Text style={[styles.sheetSubtitle, { color: theme.colors.textSecondary }]}>
                    Fine-tune calories or individual macros
                  </Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.sheetCloseBtn,
                    {
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.08)"
                        : "rgba(0,0,0,0.05)",
                    },
                  ]}
                  onPress={() => setEditMacrosVisible(false)}
                >
                  <Ionicons name="close" size={20} color={theme.colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 370 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* CALORIES ROW */}
                <View
                  style={[
                    styles.macroEditRow,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.macroRowLabelBox}>
                    <MaterialCommunityIcons name="fire" size={22} color="#FF5722" />
                    <View>
                      <Text style={[styles.macroRowTitle, { color: theme.colors.text }]}>
                        Calories
                      </Text>
                      <Text style={[styles.macroRowSub, { color: theme.colors.textMuted }]}>
                        Energy (kcal)
                      </Text>
                    </View>
                  </View>
                  <View style={styles.macroStepperBox}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempCalories, tempCalories, -25)}
                    >
                      <Ionicons name="remove" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                    <TextInput
                      style={[
                        styles.stepperInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#FFFFFF",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={tempCalories}
                      onChangeText={setTempCalories}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempCalories, tempCalories, 25)}
                    >
                      <Ionicons name="add" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* PROTEIN ROW */}
                <View
                  style={[
                    styles.macroEditRow,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.macroRowLabelBox}>
                    <View style={[styles.macroIconCircle, { backgroundColor: "rgba(151,71,255,0.15)" }]}>
                      <Text style={{ color: "#9747FF", fontSize: 11, fontWeight: "800" }}>P</Text>
                    </View>
                    <View>
                      <Text style={[styles.macroRowTitle, { color: theme.colors.text }]}>
                        Protein
                      </Text>
                      <Text style={[styles.macroRowSub, { color: theme.colors.textMuted }]}>
                        Grams (4 kcal/g)
                      </Text>
                    </View>
                  </View>
                  <View style={styles.macroStepperBox}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempProtein, tempProtein, -5)}
                    >
                      <Ionicons name="remove" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                    <TextInput
                      style={[
                        styles.stepperInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#FFFFFF",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={tempProtein}
                      onChangeText={setTempProtein}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempProtein, tempProtein, 5)}
                    >
                      <Ionicons name="add" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* CARBS ROW */}
                <View
                  style={[
                    styles.macroEditRow,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.macroRowLabelBox}>
                    <View style={[styles.macroIconCircle, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
                      <Text style={{ color: "#F59E0B", fontSize: 11, fontWeight: "800" }}>C</Text>
                    </View>
                    <View>
                      <Text style={[styles.macroRowTitle, { color: theme.colors.text }]}>
                        Carbs
                      </Text>
                      <Text style={[styles.macroRowSub, { color: theme.colors.textMuted }]}>
                        Grams (4 kcal/g)
                      </Text>
                    </View>
                  </View>
                  <View style={styles.macroStepperBox}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempCarbs, tempCarbs, -5)}
                    >
                      <Ionicons name="remove" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                    <TextInput
                      style={[
                        styles.stepperInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#FFFFFF",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={tempCarbs}
                      onChangeText={setTempCarbs}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempCarbs, tempCarbs, 5)}
                    >
                      <Ionicons name="add" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* FAT ROW */}
                <View
                  style={[
                    styles.macroEditRow,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.macroRowLabelBox}>
                    <View style={[styles.macroIconCircle, { backgroundColor: "rgba(236,72,153,0.15)" }]}>
                      <Text style={{ color: "#EC4899", fontSize: 11, fontWeight: "800" }}>F</Text>
                    </View>
                    <View>
                      <Text style={[styles.macroRowTitle, { color: theme.colors.text }]}>
                        Fat
                      </Text>
                      <Text style={[styles.macroRowSub, { color: theme.colors.textMuted }]}>
                        Grams (9 kcal/g)
                      </Text>
                    </View>
                  </View>
                  <View style={styles.macroStepperBox}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempFat, tempFat, -2)}
                    >
                      <Ionicons name="remove" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                    <TextInput
                      style={[
                        styles.stepperInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#FFFFFF",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={tempFat}
                      onChangeText={setTempFat}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempFat, tempFat, 2)}
                    >
                      <Ionicons name="add" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* FIBER ROW */}
                <View
                  style={[
                    styles.macroEditRow,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.macroRowLabelBox}>
                    <View style={[styles.macroIconCircle, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
                      <Text style={{ color: "#10B981", fontSize: 11, fontWeight: "800" }}>Fib</Text>
                    </View>
                    <View>
                      <Text style={[styles.macroRowTitle, { color: theme.colors.text }]}>
                        Fiber
                      </Text>
                      <Text style={[styles.macroRowSub, { color: theme.colors.textMuted }]}>
                        Grams
                      </Text>
                    </View>
                  </View>
                  <View style={styles.macroStepperBox}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempFiber, tempFiber, -1)}
                    >
                      <Ionicons name="remove" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                    <TextInput
                      style={[
                        styles.stepperInput,
                        {
                          color: theme.colors.text,
                          backgroundColor: isDark ? "#1E2028" : "#FFFFFF",
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={tempFiber}
                      onChangeText={setTempFiber}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                    <TouchableOpacity
                      style={[styles.stepperBtn, { backgroundColor: isDark ? "#2A2D3A" : "#E2E8F0" }]}
                      onPress={() => handleStepValue(setTempFiber, tempFiber, 1)}
                    >
                      <Ionicons name="add" size={16} color={theme.colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* AUTO CALCULATE BUTTON */}
                <TouchableOpacity
                  style={[
                    styles.autoCalcBtn,
                    {
                      borderColor: isDark
                        ? "rgba(151,71,255,0.3)"
                        : "rgba(151,71,255,0.2)",
                      backgroundColor: isDark
                        ? "rgba(151,71,255,0.1)"
                        : "rgba(151,71,255,0.06)",
                    },
                  ]}
                  onPress={handleAutoCalculateCalories}
                  activeOpacity={0.8}
                >
                  <Ionicons name="calculator-outline" size={16} color="#9747FF" />
                  <Text style={styles.autoCalcText}>
                    Sync Calories from Macros (4×P + 4×C + 9×F)
                  </Text>
                </TouchableOpacity>
              </ScrollView>

              {/* ACTION BUTTONS */}
              <View style={styles.sheetButtonsRow}>
                <TouchableOpacity
                  style={[styles.sheetApplyBtn, { backgroundColor: "#9747FF" }]}
                  onPress={handleSaveEditedMacros}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={["#9747FF", "#7C3AED"]}
                    style={styles.sheetApplyGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <Ionicons name="checkmark-circle" size={18} color="#FFF" />
                    <Text style={styles.sheetApplyBtnText}>Apply Macro Changes</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.sheetCancelBtn,
                    {
                      backgroundColor: theme.colors.backgroundSecondary,
                      borderColor: theme.colors.border,
                    },
                  ]}
                  onPress={() => setEditMacrosVisible(false)}
                >
                  <Text style={[styles.sheetCancelBtnText, { color: theme.colors.text }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* FULL-SCREEN HIGH-RES PHOTO VIEWER MODAL WITH PINCH-TO-ZOOM */}
        <Modal
          visible={fullScreenViewerVisible}
          transparent={false}
          animationType="fade"
          onRequestClose={() => setFullScreenViewerVisible(false)}
        >
          <View style={styles.viewerContainer}>
            {/* Top Toolbar */}
            <View style={[styles.viewerHeader, { paddingTop: Math.max(insets.top, 16) }]}>
              <TouchableOpacity
                style={styles.viewerCloseBtn}
                onPress={() => setFullScreenViewerVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.viewerTitleBox}>
                <Text style={styles.viewerTitleText} numberOfLines={1}>
                  {mealName || "High-Res Food Photo"}
                </Text>
                <Text style={styles.viewerSubtitleText}>
                  Pinch to zoom • Pan to inspect details
                </Text>
              </View>

              <View style={{ width: 36 }} />
            </View>

            {/* Pinch to Zoom ScrollView */}
            {imageUri && (
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.viewerScrollContent}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent={true}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                bouncesZoom={true}
              >
                <ExpoImage
                  source={{ uri: imageUri }}
                  style={styles.viewerImage}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                />
              </ScrollView>
            )}
          </View>
        </Modal>

        {/* AI NUTRITION & CAMERA POLICY CONSENT MODAL */}
        <Modal
          visible={showConsentModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => {
            if (!policyAccepted) {
              handleClose();
            } else {
              setShowConsentModal(false);
            }
          }}
        >
          <View style={styles.consentOverlay}>
            <View
              style={[
                styles.consentCard,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.border,
                  paddingBottom: Math.max(insets.bottom, 20) + 12,
                },
              ]}
            >
              {/* Drag Handle */}
              <View style={styles.sheetHandlePill} />

              <View style={styles.consentHeaderRow}>
                <LinearGradient
                  colors={["#9747FF", "#7C3AED"]}
                  style={styles.consentEmblem}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="shield-checkmark" size={20} color="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.consentTitle, { color: theme.colors.text }]}>
                    AI Nutrition & Camera Policy
                  </Text>
                  <Text style={[styles.consentSubtitle, { color: theme.colors.textSecondary }]}>
                    Please review our disclosures before logging meals
                  </Text>
                </View>
              </View>

              <ScrollView
                style={{ maxHeight: 340, marginTop: 14 }}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.consentPointsList}>
                  {/* Point 1 */}
                  <View
                    style={[
                      styles.consentPointCard,
                      {
                        backgroundColor: theme.colors.backgroundSecondary,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={20} color="#9747FF" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.consentPointTitle, { color: theme.colors.text }]}>
                        Camera & Food Photos
                      </Text>
                      <Text style={[styles.consentPointDesc, { color: theme.colors.textSecondary }]}>
                        We access your camera or gallery only to capture food plates and scan printed Nutrition Facts tables. Images are stored securely in your private diary and never sold to third parties.
                      </Text>
                    </View>
                  </View>

                  {/* Point 2 */}
                  <View
                    style={[
                      styles.consentPointCard,
                      {
                        backgroundColor: theme.colors.backgroundSecondary,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons name="robot-outline" size={20} color="#9747FF" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.consentPointTitle, { color: theme.colors.text }]}>
                        AI Vision & OCR Analysis
                      </Text>
                      <Text style={[styles.consentPointDesc, { color: theme.colors.textSecondary }]}>
                        Iness AI uses computer vision to detect meal items, portion weights, and optical character recognition for packaged nutrition labels.
                      </Text>
                    </View>
                  </View>

                  {/* Point 3 */}
                  <View
                    style={[
                      styles.consentPointCard,
                      {
                        backgroundColor: isDark
                          ? "rgba(245,158,11,0.08)"
                          : "rgba(245,158,11,0.05)",
                        borderColor: "rgba(245,158,11,0.25)",
                      },
                    ]}
                  >
                    <Ionicons name="warning-outline" size={20} color="#F59E0B" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.consentPointTitle, { color: isDark ? "#FBBF24" : "#D97706" }]}>
                        Health & Dietary Disclaimer
                      </Text>
                      <Text style={[styles.consentPointDesc, { color: theme.colors.textSecondary }]}>
                        Nutritional estimations (calories, protein, carbs, fat, fiber) and health scores are for fitness and wellness tracking only. They do not constitute certified medical or clinical nutrition advice.
                      </Text>
                    </View>
                  </View>
                </View>
              </ScrollView>

              {/* View Full Privacy Policy Link */}
              <TouchableOpacity
                style={styles.fullPolicyLink}
                onPress={() => setPrivacyModalVisible(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="document-text-outline" size={14} color="#9747FF" />
                <Text style={styles.fullPolicyLinkText}>
                  Read Complete Iness Privacy Policy & Terms
                </Text>
              </TouchableOpacity>

              {/* Action Buttons */}
              <View style={styles.consentButtonsRow}>
                <TouchableOpacity
                  style={[styles.consentAcceptBtn, { backgroundColor: "#9747FF" }]}
                  onPress={handleAcceptPolicy}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={["#9747FF", "#7C3AED"]}
                    style={styles.consentGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                    <Text style={styles.consentAcceptBtnText}>I Understand & Agree</Text>
                  </LinearGradient>
                </TouchableOpacity>

                {!policyAccepted && (
                  <TouchableOpacity
                    style={[
                      styles.consentDeclineBtn,
                      {
                        backgroundColor: theme.colors.backgroundSecondary,
                        borderColor: theme.colors.border,
                      },
                    ]}
                    onPress={() => {
                      setShowConsentModal(false);
                      handleClose();
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.consentDeclineBtnText, { color: theme.colors.textSecondary }]}>
                      Decline & Exit
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </Modal>

        {/* FULL PRIVACY POLICY MODAL */}
        <PrivacyPolicyModal
          visible={privacyModalVisible}
          onClose={() => setPrivacyModalVisible(false)}
          onAccept={() => {
            setPrivacyModalVisible(false);
            handleAcceptPolicy();
          }}
        />
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "flex-end",
  },
  sheetModalContainer: {
    width: "100%",
    maxHeight: "92%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: "hidden",
  },
  disownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 10,
  },
  disownBtnText: {
    color: "#EF4444",
    fontSize: 14,
    fontWeight: "700",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 60,
  },
  stepContainer: {
    gap: 16,
  },
  previewContainer: {
    position: "relative",
    width: "100%",
    height: 240,
    borderRadius: 20,
    overflow: "hidden",
  },
  previewImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  retakeFloatingBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  retakeText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "600",
  },
  capturePlaceholder: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  viewfinderCorner: {
    position: "absolute",
    width: 20,
    height: 20,
  },
  cornerTL: {
    top: 12,
    left: 12,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
    borderTopLeftRadius: 6,
  },
  cornerTR: {
    top: 12,
    right: 12,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderTopRightRadius: 6,
  },
  cornerBL: {
    bottom: 12,
    left: 12,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
    borderBottomLeftRadius: 6,
  },
  cornerBR: {
    bottom: 12,
    right: 12,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
    borderBottomRightRadius: 6,
  },
  viewfinderStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    marginBottom: 14,
  },
  viewfinderStatusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  cameraEmblem: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
    shadowColor: "#67C694",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  placeholderTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 6,
    textAlign: "center",
  },
  placeholderDesc: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
    maxWidth: 290,
    marginBottom: 20,
  },
  actionButtonsCol: {
    width: "100%",
    gap: 10,
    marginTop: 6,
  },
  primaryActionBtn: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
  },
  primaryActionBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
  },
  secondaryActionBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  secondaryActionBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  actionBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "700",
  },
  hintCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  hintHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  hintTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  hintSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  hintInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    minHeight: 56,
    textAlignVertical: "top",
  },
  analyzeBtn: {
    borderRadius: 16,
    overflow: "hidden",
    marginTop: 6,
  },
  gradientBtnBg: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  analyzeBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "700",
  },
  reviewHeroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  reviewHeroTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  reviewThumb: {
    width: 68,
    height: 68,
    borderRadius: 14,
  },
  inputLabelSmall: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  mealNameInput: {
    fontSize: 16,
    fontWeight: "700",
    paddingVertical: 2,
    borderBottomWidth: 1,
  },
  healthScoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  healthScoreText: {
    fontSize: 11,
    fontWeight: "700",
  },
  mealTypeRow: {
    flexDirection: "row",
    gap: 8,
  },
  mealTypePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  mealTypeText: {
    fontSize: 12,
  },
  nutritionSummaryCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  energyHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  calorieIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
  },
  energyValue: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  energySub: {
    fontSize: 11,
    fontWeight: "500",
  },
  editMacrosQuickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  editMacrosQuickText: {
    fontSize: 11,
    fontWeight: "700",
  },
  macroChipsRow: {
    flexDirection: "row",
    gap: 8,
  },
  macroChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  macroChipLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  macroChipVal: {
    fontSize: 15,
    fontWeight: "800",
  },
  portionInlineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  portionInlineLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  portionPillsRow: {
    flexDirection: "row",
    gap: 6,
  },
  portionPill: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  portionPillText: {
    fontSize: 11,
  },
  ingredientsCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 2,
  },
  ingredientsCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  ingredientsCardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  ingredientRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
  },
  ingredientName: {
    fontSize: 13,
    fontWeight: "600",
  },
  ingredientQty: {
    fontSize: 11,
    marginTop: 2,
  },
  ingredientMacros: {
    alignItems: "flex-end",
  },
  ingredientCal: {
    fontSize: 13,
    fontWeight: "700",
  },
  ingredientMacroText: {
    fontSize: 10,
    marginTop: 2,
  },
  removeIngBtn: {
    padding: 6,
    marginLeft: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  notesBox: {
    flexDirection: "row",
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  notesText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  dietaryCompactCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  dietaryCompactHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dietaryCompactTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  addTagSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  addTagSmallText: {
    fontSize: 11,
    fontWeight: "600",
  },
  allergenAlertRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  dietaryTagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  safeNoAllergenText: {
    fontSize: 11,
    fontWeight: "500",
    fontStyle: "italic",
  },
  bottomButtonsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 10,
    alignItems: "center",
  },
  discardBtn: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  discardBtnText: {
    fontSize: 15,
    fontWeight: "700",
  },
  saveBtn: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    overflow: "hidden",
  },
  saveBtnGradient: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  saveBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "700",
  },
  bgProcessingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  bgProcessingBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#67C694",
  },
  analyzingOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  analyzingTopImageContainer: {
    width: "100%",
    height: 220,
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 16,
  },
  analyzingImageWrapper: {
    width: "100%",
    height: "100%",
    position: "relative",
  },
  analyzingTopImage: {
    width: "100%",
    height: "100%",
  },
  analyzingScanBadge: {
    position: "absolute",
    top: 50,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.65)",
    borderWidth: 1,
    borderColor: "rgba(103,198,148,0.5)",
  },
  analyzingScanBadgeText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "700",
  },
  analyzingImageFallback: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  analyzingCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: "center",
    width: "100%",
  },
  analyzingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginBottom: 14,
  },
  analyzingCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  analyzingEmblem: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
    shadowColor: "#67C694",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  analyzingTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  analyzingSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  analyzingTipBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    width: "100%",
  },
  analyzingTipText: {
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },
  analyzingStepBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
  },
  analyzingStepText: {
    fontSize: 12,
    fontWeight: "700",
  },
  analyzingActionsRow: {
    width: "100%",
    gap: 10,
    marginTop: 14,
  },
  minimizeBtn: {
    width: "100%",
    borderRadius: 14,
    overflow: "hidden",
  },
  minimizeBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  minimizeBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  cancelAnalysisBtn: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  cancelAnalysisBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  macroHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  macroEditHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  macroEditHeaderBtnText: {
    color: "#67C694",
    fontSize: 12,
    fontWeight: "700",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.85)",
  },
  sheetBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetCard: {
    width: "100%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandlePill: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(150,150,150,0.4)",
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  sheetSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  macroEditRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  macroRowLabelBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  macroIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
  },
  macroRowTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  macroRowSub: {
    fontSize: 10,
    marginTop: 1,
  },
  macroStepperBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  stepperInput: {
    width: 58,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
  },
  autoCalcBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginVertical: 8,
  },
  autoCalcText: {
    color: "#9747FF",
    fontSize: 12,
    fontWeight: "700",
  },
  sheetButtonsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  sheetApplyBtn: {
    flex: 2,
    borderRadius: 16,
    overflow: "hidden",
  },
  sheetApplyGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  sheetApplyBtnText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "700",
  },
  sheetCancelBtn: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  sheetCancelBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  recentSection: {
    marginTop: 14,
    gap: 8,
  },
  recentHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  recentTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  recentScrollContent: {
    gap: 10,
    paddingVertical: 2,
  },
  recentCard: {
    width: 150,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  recentCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 4,
  },
  recentCardName: {
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },
  recentTypePill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: "rgba(151,71,255,0.12)",
  },
  recentTypeText: {
    fontSize: 9,
    color: "#9747FF",
    fontWeight: "700",
  },
  recentCardMacros: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  recentCal: {
    fontSize: 12,
    fontWeight: "800",
  },
  recentProt: {
    fontSize: 10,
    color: "#9747FF",
    fontWeight: "700",
  },
  waterQuickLogBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
    marginBottom: 8,
  },
  waterBoxLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  waterPillsRow: {
    flexDirection: "row",
    gap: 8,
  },
  waterPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  waterPillText: {
    fontSize: 11,
  },
  // Camera Mode Switcher
  modeSelectorBar: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  modeOptionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modeOptionBtnActive: {},
  modeOptionText: {
    fontSize: 12,
  },
  proModeBadge: {
    backgroundColor: "#9747FF",
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  proModeBadgeText: {
    color: "#FFFFFF",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  // Review thumbnail with zoom indicator
  reviewThumbWrapper: {
    position: "relative",
  },
  zoomBadge: {
    position: "absolute",
    bottom: 4,
    right: 4,
    backgroundColor: "rgba(0,0,0,0.65)",
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  labelDetectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(151,71,255,0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  labelDetectedText: {
    color: "#9747FF",
    fontSize: 9,
    fontWeight: "700",
  },
  // Full-Screen Image Viewer
  viewerContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  viewerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(0,0,0,0.85)",
  },
  viewerCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewerTitleBox: {
    flex: 1,
    alignItems: "center",
    marginHorizontal: 12,
  },
  viewerTitleText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  viewerSubtitleText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 10,
    marginTop: 2,
  },
  viewerScrollContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  viewerImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.75,
  },
  // Policy footer link
  policyFooterLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    marginTop: 6,
  },
  policyFooterText: {
    fontSize: 11,
    fontWeight: "500",
  },
  // Consent Modal
  consentOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  consentCard: {
    width: "100%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  consentHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 6,
  },
  consentEmblem: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  consentTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  consentSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  consentPointsList: {
    gap: 10,
    paddingVertical: 4,
  },
  consentPointCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  consentPointTitle: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 2,
  },
  consentPointDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  fullPolicyLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    marginTop: 6,
  },
  fullPolicyLinkText: {
    color: "#9747FF",
    fontSize: 12,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  consentButtonsRow: {
    gap: 8,
    marginTop: 8,
  },
  consentAcceptBtn: {
    borderRadius: 14,
    overflow: "hidden",
  },
  consentGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  consentAcceptBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  consentDeclineBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  consentDeclineBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  // Guardrail Card Styles
  guardrailCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  guardrailHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  guardrailTitleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  guardrailTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  aiTagBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(151,71,255,0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  aiTagBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#9747FF",
  },
  allergenSectionBox: {
    marginBottom: 10,
    padding: 8,
    borderRadius: 10,
    backgroundColor: "rgba(245,158,11,0.08)",
  },
  allergenSectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 6,
  },
  allergenSectionTitleText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D97706",
  },
  dietarySectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 6,
  },
  dietarySectionTitleText: {
    fontSize: 11,
    fontWeight: "600",
  },
  guardrailsWrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  allergenAlertPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(245,158,11,0.16)",
    borderColor: "rgba(245,158,11,0.4)",
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },
  allergenAlertPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B45309",
  },
  dietaryVerifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16,185,129,0.12)",
    borderColor: "rgba(16,185,129,0.35)",
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },
  dietaryVerifiedPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#059669",
  },
  safeNeutralPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16,185,129,0.06)",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  safeNeutralPillText: {
    fontSize: 11,
    fontWeight: "500",
    color: "#10B981",
  },
  presetAddPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
  },
  presetAddText: {
    fontSize: 11,
  },
  tagDismissBtn: {
    padding: 1,
    marginLeft: 2,
  },
  customTagInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  customTagTextInput: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 12,
  },
  customTagAddBtn: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  customTagAddBtnText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "700",
  },
  customTagCancelBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
