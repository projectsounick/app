import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  ScrollView,
  FlatList,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";
import { userService } from "@/src/services/user.service";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

export interface AddressItem {
  fullAddress: string;
  city: string;
  state: string;
  pincode: string;
}

interface AddressModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (address: AddressItem) => void;
  address: AddressItem;
  setAddress: (addr: any) => void;
}

function parseAddress(data: any): AddressItem | null {
  if (!data) return null;
  if (
    typeof data === "object" &&
    data.fullAddress &&
    data.city &&
    data.state &&
    data.pincode
  ) {
    return {
      fullAddress: String(data.fullAddress).trim(),
      city: String(data.city).trim(),
      state: String(data.state).trim(),
      pincode: String(data.pincode).trim(),
    };
  }
  if (typeof data === "string" && data.trim()) {
    const raw = data.trim();
    if (raw.includes("_")) {
      const parts = raw.split("_");
      if (parts.length >= 4) {
        return {
          fullAddress: parts.slice(0, parts.length - 3).join("_").trim(),
          city: parts[parts.length - 3].trim(),
          state: parts[parts.length - 2].trim(),
          pincode: parts[parts.length - 1].trim(),
        };
      }
    }
    const commaParts = raw.split(",").map((s) => s.trim());
    if (commaParts.length >= 4) {
      return {
        fullAddress: commaParts.slice(0, commaParts.length - 3).join(", "),
        city: commaParts[commaParts.length - 3],
        state: commaParts[commaParts.length - 2],
        pincode: commaParts[commaParts.length - 1],
      };
    }
  }
  return null;
}

export default function AddressModal({
  visible,
  onClose,
  onConfirm,
  address,
  setAddress,
}: AddressModalProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [savedAddress, setSavedAddress] = useState<AddressItem | null>(null);
  const [selectedMode, setSelectedMode] = useState<"saved" | "new">("new");
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const styles = getStyles(theme, isDark);

  useEffect(() => {
    if (!visible) return;

    let isMounted = true;
    const fetchSavedAddress = async () => {
      setIsLoadingSaved(true);
      try {
        // 1. Check local dedicated AsyncStorage key
        const localSaved = await AsyncStorage.getItem("@user_saved_delivery_address");
        if (localSaved) {
          try {
            const parsed = JSON.parse(localSaved);
            const valid = parseAddress(parsed);
            if (valid && isMounted) {
              setSavedAddress(valid);
              setSelectedMode("saved");
              setAddress(valid);
              setIsLoadingSaved(false);
              return;
            }
          } catch {}
        }

        // 2. Check user object in AsyncStorage
        const userRes = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage("user");
        const user = userRes?.data;
        const fromUser =
          parseAddress(user?.deliveryAddress) ||
          parseAddress(user?.address) ||
          parseAddress(user?.preferences?.address);

        if (fromUser && isMounted) {
          setSavedAddress(fromUser);
          setSelectedMode("saved");
          setAddress(fromUser);
          setIsLoadingSaved(false);
          return;
        }

        // 3. Check if address passed via props is non-empty
        const fromProps = parseAddress(address);
        if (fromProps && isMounted) {
          setSavedAddress(fromProps);
          setSelectedMode("saved");
          setIsLoadingSaved(false);
          return;
        }

        if (isMounted) {
          setSavedAddress(null);
          setSelectedMode("new");
        }
      } catch (err) {
        console.warn("Error fetching saved delivery address:", err);
        if (isMounted) {
          setSelectedMode("new");
        }
      } finally {
        if (isMounted) {
          setIsLoadingSaved(false);
        }
      }
    };

    void fetchSavedAddress();

    return () => {
      isMounted = false;
    };
  }, [visible]);

  const handleProceed = async (targetAddr: AddressItem) => {
    if (
      !targetAddr.fullAddress?.trim() ||
      !targetAddr.city?.trim() ||
      !targetAddr.state?.trim() ||
      !targetAddr.pincode?.trim()
    ) {
      Alert.alert(
        "Incomplete Address",
        "Please fill in all address fields (Full address, City, State, Pincode) before proceeding."
      );
      return;
    }

    const cleanAddr: AddressItem = {
      fullAddress: targetAddr.fullAddress.trim(),
      city: targetAddr.city.trim(),
      state: targetAddr.state.trim(),
      pincode: targetAddr.pincode.trim(),
    };

    setIsSubmitting(true);
    try {
      // 1. Save to dedicated AsyncStorage key
      await AsyncStorage.setItem(
        "@user_saved_delivery_address",
        JSON.stringify(cleanAddr)
      );

      // 2. Persist to user table via userService
      const addressString = `${cleanAddr.fullAddress}_${cleanAddr.city}_${cleanAddr.state}_${cleanAddr.pincode}`;
      const userRes = await asyncStorageUtils.checkIfKeyExistsInAsyncStorage("user");
      const existingUser = userRes?.data;

      await userService.updateUser({
        address: addressString,
        deliveryAddress: cleanAddr,
        preferences: {
          ...(existingUser?.preferences || {}),
          address: addressString,
        },
      });

      // Update state
      setSavedAddress(cleanAddr);
    } catch (err) {
      console.warn("Could not save address to user table:", err);
    } finally {
      setIsSubmitting(false);
    }

    setAddress(cleanAddr);
    onConfirm(cleanAddr);
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: "flex-end" }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <View style={styles.overlay}>
            <View style={styles.modalContent}>
              {/* Dash Handle */}
              <View style={styles.dashHandle} />

              {/* Close Button */}
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.8}>
                <Ionicons name="close" size={20} color={theme.colors.text} />
              </TouchableOpacity>

              {/* Icon */}
              <View style={styles.iconWrapper}>
                <View style={styles.modalIconContainer}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={36}
                    color={theme.colors.secondPrimary}
                  />
                </View>
              </View>

              {/* Title */}
              <Text style={styles.modalTitle}>
                {selectedMode === "saved" && savedAddress
                  ? "Delivery Address"
                  : savedAddress
                  ? "Update Delivery Address"
                  : "Enter Delivery Address"}
              </Text>

              {isLoadingSaved ? (
                <View style={{ paddingVertical: 30, alignItems: "center" }}>
                  <ActivityIndicator size="small" color={theme.colors.secondPrimary} />
                  <Text style={[styles.dropdownText, { marginTop: 8 }]}>Loading address...</Text>
                </View>
              ) : (
                <>
                  {/* Mode Selector Tabs if saved address exists */}
                  {savedAddress && (
                    <View style={styles.modeTabsContainer}>
                      <TouchableOpacity
                        style={[
                          styles.modeTab,
                          selectedMode === "saved" && styles.modeTabActive,
                        ]}
                        activeOpacity={0.8}
                        onPress={() => {
                          setSelectedMode("saved");
                          setAddress(savedAddress);
                        }}
                      >
                        <Ionicons
                          name="location"
                          size={16}
                          color={
                            selectedMode === "saved"
                              ? theme.colors.textWhite
                              : theme.colors.textMuted
                          }
                        />
                        <Text
                          style={[
                            styles.modeTabText,
                            selectedMode === "saved" && styles.modeTabTextActive,
                          ]}
                        >
                          Saved Address
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.modeTab,
                          selectedMode === "new" && styles.modeTabActive,
                        ]}
                        activeOpacity={0.8}
                        onPress={() => {
                          setSelectedMode("new");
                        }}
                      >
                        <Ionicons
                          name="create-outline"
                          size={16}
                          color={
                            selectedMode === "new"
                              ? theme.colors.textWhite
                              : theme.colors.textMuted
                          }
                        />
                        <Text
                          style={[
                            styles.modeTabText,
                            selectedMode === "new" && styles.modeTabTextActive,
                          ]}
                        >
                          Type New
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {selectedMode === "saved" && savedAddress ? (
                    /* Saved Address View */
                    <View style={{ marginBottom: 8 }}>
                      <View style={styles.savedCard}>
                        <View style={styles.savedCardHeader}>
                          <View style={styles.savedBadge}>
                            <Ionicons
                              name="checkmark-circle"
                              size={16}
                              color={theme.colors.success}
                            />
                            <Text style={styles.savedBadgeText}>Selected for Delivery</Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => {
                              setAddress(savedAddress);
                              setSelectedMode("new");
                            }}
                            style={styles.editSavedBtn}
                            activeOpacity={0.7}
                          >
                            <Ionicons
                              name="pencil"
                              size={14}
                              color={theme.colors.secondPrimary}
                            />
                            <Text style={styles.editSavedBtnText}>Edit</Text>
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.savedAddressText}>{savedAddress.fullAddress}</Text>
                        <Text style={styles.savedLocationText}>
                          {savedAddress.city}, {savedAddress.state} - {savedAddress.pincode}
                        </Text>
                      </View>

                      {/* Deliver to Saved Address Button */}
                      <TouchableOpacity
                        style={styles.placeOrderButton}
                        activeOpacity={0.85}
                        disabled={isSubmitting}
                        onPress={() => void handleProceed(savedAddress)}
                      >
                        {isSubmitting ? (
                          <ActivityIndicator size="small" color={theme.colors.textWhite} />
                        ) : (
                          <Text style={styles.placeOrderButtonText}>
                            Deliver Here & Place Order
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    /* New / Update Address Form */
                    <>
                      {savedAddress && (
                        <View style={styles.infoNotice}>
                          <Ionicons
                            name="information-circle-outline"
                            size={16}
                            color={theme.colors.secondPrimary}
                          />
                          <Text style={styles.infoNoticeText}>
                            Entering a new address will update your saved delivery address.
                          </Text>
                        </View>
                      )}

                      <ScrollView
                        showsVerticalScrollIndicator={false}
                        style={styles.formContainer}
                        contentContainerStyle={{ paddingBottom: 10 }}
                        keyboardShouldPersistTaps="handled"
                      >
                        {/* Full Address */}
                        <View style={styles.inputRow}>
                          <View style={styles.inputIconContainer}>
                            <MaterialCommunityIcons
                              name="home-outline"
                              size={18}
                              color={theme.colors.secondPrimary}
                            />
                          </View>
                          <TextInput
                            placeholder="Full Address"
                            placeholderTextColor="#999"
                            style={styles.input}
                            value={address.fullAddress}
                            onChangeText={(text) =>
                              setAddress((prev: any) => ({ ...prev, fullAddress: text }))
                            }
                          />
                        </View>

                        {/* City */}
                        <View style={styles.inputRow}>
                          <View style={styles.inputIconContainer}>
                            <MaterialCommunityIcons
                              name="city-variant-outline"
                              size={18}
                              color={theme.colors.secondPrimary}
                            />
                          </View>
                          <TextInput
                            placeholder="City"
                            placeholderTextColor="#999"
                            style={styles.input}
                            value={address.city}
                            onChangeText={(text) =>
                              setAddress((prev: any) => ({ ...prev, city: text }))
                            }
                          />
                        </View>

                        {/* State Dropdown */}
                        <View style={styles.inputRow}>
                          <View style={styles.inputIconContainer}>
                            <MaterialCommunityIcons
                              name="map-outline"
                              size={18}
                              color={theme.colors.secondPrimary}
                            />
                          </View>
                          <TouchableOpacity
                            onPress={() => setShowStatePicker(true)}
                            style={styles.dropdownInput}
                          >
                            <Text
                              style={[
                                styles.dropdownText,
                                !address.state && { color: theme.colors.textMuted },
                              ]}
                            >
                              {address.state || "Select State"}
                            </Text>
                            <View style={styles.dropdownArrow}>
                              <Ionicons name="chevron-down" size={16} color="#9747FF" />
                            </View>
                          </TouchableOpacity>
                        </View>

                        {/* Pincode */}
                        <View style={styles.inputRow}>
                          <View style={styles.inputIconContainer}>
                            <MaterialCommunityIcons
                              name="numeric"
                              size={18}
                              color={theme.colors.secondPrimary}
                            />
                          </View>
                          <TextInput
                            placeholder="Pincode"
                            placeholderTextColor="#999"
                            style={styles.input}
                            value={address.pincode}
                            keyboardType="numeric"
                            onChangeText={(text) =>
                              setAddress((prev: any) => ({ ...prev, pincode: text }))
                            }
                          />
                        </View>
                      </ScrollView>

                      {/* Place Order Button */}
                      <TouchableOpacity
                        style={styles.placeOrderButton}
                        activeOpacity={0.85}
                        disabled={isSubmitting}
                        onPress={() => void handleProceed(address)}
                      >
                        {isSubmitting ? (
                          <ActivityIndicator size="small" color={theme.colors.textWhite} />
                        ) : (
                          <Text style={styles.placeOrderButtonText}>
                            {savedAddress ? "Update & Place Order" : "Place Order"}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </>
              )}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>

      {/* State Picker Modal */}
      <Modal
        transparent
        visible={showStatePicker}
        animationType="slide"
        onRequestClose={() => setShowStatePicker(false)}
      >
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerContent}>
            {/* Dash Handle */}
            <View style={styles.dashHandle} />

            {/* Header */}
            <View style={styles.pickerHeader}>
              <View style={styles.pickerHeaderLeft}>
                <View style={styles.pickerIconContainer}>
                  <MaterialCommunityIcons
                    name="map-outline"
                    size={20}
                    color={theme.colors.secondPrimary}
                  />
                </View>
                <Text style={styles.pickerTitle}>Select State</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowStatePicker(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={theme.colors.text} />
              </TouchableOpacity>
            </View>

            {/* States List */}
            <FlatList
              data={INDIAN_STATES}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isSelected = address.state === item;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      setAddress((prev: any) => ({ ...prev, state: item }));
                      setShowStatePicker(false);
                    }}
                    style={[
                      styles.stateItem,
                      isSelected && styles.stateItemSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stateText,
                        isSelected && styles.stateTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                    {isSelected && (
                      <View style={styles.checkmarkContainer}>
                        <Ionicons name="checkmark" size={16} color={theme.colors.textWhite} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              }}
              style={{ maxHeight: 400 }}
            />
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: "flex-end",
    },
    modalContent: {
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 30,
      maxHeight: "90%",
    },
    dashHandle: {
      width: 50,
      height: 5,
      backgroundColor: theme.colors.border,
      borderRadius: 3,
      alignSelf: "center",
      marginBottom: 16,
    },
    closeBtn: {
      position: "absolute",
      top: 16,
      right: 20,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.colors.mediumGrey,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 10,
    },
    iconWrapper: {
      alignItems: "center",
      marginBottom: 16,
    },
    modalIconContainer: {
      width: 70,
      height: 70,
      borderRadius: 20,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
    },
    modalTitle: {
      fontSize: theme.fontSizes.large,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      textAlign: "center",
      marginBottom: 16,
      fontFamily: theme.fonts.bold,
    },
    modeTabsContainer: {
      flexDirection: "row",
      backgroundColor: theme.colors.backgroundSecondary,
      borderRadius: 14,
      padding: 4,
      marginBottom: 16,
    },
    modeTab: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
      borderRadius: 10,
    },
    modeTabActive: {
      backgroundColor: theme.colors.secondPrimary,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 3,
      elevation: 2,
    },
    modeTabText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.textMuted,
      fontFamily: theme.fonts.medium,
      marginLeft: 6,
    },
    modeTabTextActive: {
      color: theme.colors.textWhite,
      fontFamily: theme.fonts.bold,
    },
    savedCard: {
      backgroundColor: isDark ? theme.colors.backgroundCard : theme.colors.backgroundSecondary,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1.5,
      borderColor: theme.colors.secondPrimary,
      marginBottom: 16,
    },
    savedCardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    savedBadge: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.success + "20",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    savedBadgeText: {
      fontSize: theme.fontSizes.small,
      fontFamily: theme.fonts.medium,
      color: theme.colors.success,
      marginLeft: 5,
    },
    editSavedBtn: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 2,
      paddingHorizontal: 6,
    },
    editSavedBtnText: {
      fontSize: theme.fontSizes.small,
      fontFamily: theme.fonts.medium,
      color: theme.colors.secondPrimary,
      marginLeft: 4,
    },
    savedAddressText: {
      fontSize: theme.fontSizes.regular,
      fontFamily: theme.fonts.medium,
      color: theme.colors.text,
      lineHeight: 22,
      marginBottom: 4,
    },
    savedLocationText: {
      fontSize: theme.fontSizes.regularSmall,
      fontFamily: theme.fonts.regular,
      color: theme.colors.textMuted,
    },
    infoNotice: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.secondPrimary + "15",
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 12,
    },
    infoNoticeText: {
      fontSize: theme.fontSizes.small,
      fontFamily: theme.fonts.regular,
      color: theme.colors.text,
      marginLeft: 8,
      flex: 1,
    },
    formContainer: {
      maxHeight: 280,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 12,
    },
    inputIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    input: {
      flex: 1,
      backgroundColor: theme.colors.backgroundSecondary,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.colors.lightGrey,
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.text,
      fontFamily: theme.fonts.regular,
    },
    dropdownInput: {
      flex: 1,
      backgroundColor: theme.colors.backgroundSecondary,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.colors.lightGrey,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    dropdownText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.text,
      fontFamily: theme.fonts.regular,
    },
    dropdownArrow: {
      width: 24,
      height: 24,
      borderRadius: 8,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
    },
    placeOrderButton: {
      backgroundColor: theme.colors.success,
      paddingVertical: 16,
      borderRadius: 30,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 12,
    },
    placeOrderButtonText: {
      color: theme.colors.textWhite,
      fontWeight: theme.fontWeights.bold as "700",
      fontSize: theme.fontSizes.regular,
      fontFamily: theme.fonts.bold,
    },
    // State Picker Modal
    pickerOverlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: "flex-end",
    },
    pickerContent: {
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 20,
      maxHeight: "70%",
    },
    pickerHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    pickerHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
    },
    pickerIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: theme.colors.backgroundCardLight,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    pickerTitle: {
      fontSize: theme.fontSizes.regular,
      fontWeight: theme.fontWeights.bold as "700",
      color: theme.colors.text,
      fontFamily: theme.fonts.bold,
    },
    stateItem: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 14,
      borderRadius: 12,
      marginBottom: 6,
      backgroundColor: theme.colors.backgroundSecondary,
    },
    stateItemSelected: {
      backgroundColor: theme.colors.backgroundCardLight,
      borderWidth: 1,
      borderColor: theme.colors.secondPrimary,
    },
    stateText: {
      fontSize: theme.fontSizes.regularSmall,
      color: theme.colors.text,
      fontFamily: theme.fonts.regular,
    },
    stateTextSelected: {
      fontWeight: theme.fontWeights.medium as "500",
      color: theme.colors.secondPrimary,
      fontFamily: theme.fonts.medium,
    },
    checkmarkContainer: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.colors.secondPrimary,
      alignItems: "center",
      justifyContent: "center",
    },
  });
