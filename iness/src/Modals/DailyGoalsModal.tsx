import React, { useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Switch,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGlobalTheme } from "@/src/Theme/ThemeContext";
import { dailyGoalsService, DailyGoals, DEFAULT_DAILY_GOALS } from "../services/dailyGoals.service";
import { hydrationReminderService } from "../services/hydrationReminder.service";

interface DailyGoalsModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (goals: DailyGoals) => void;
}

const STEP_PRESETS = [6000, 8000, 10000, 12000, 15000];
const WATER_PRESETS = [6, 8, 10, 12, 14];
const SLEEP_PRESETS = [6, 7, 8, 9];
const CALORIE_PRESETS = [1600, 1800, 2000, 2200, 2500];

export default function DailyGoalsModal({
  visible,
  onClose,
  onSaved,
}: DailyGoalsModalProps) {
  const theme = useGlobalTheme();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [stepsGoal, setStepsGoal] = useState<string>("10000");
  const [waterGoal, setWaterGoal] = useState<string>("10");
  const [sleepGoal, setSleepGoal] = useState<string>("8");
  const [calorieGoal, setCalorieGoal] = useState<string>("2000");
  const [hydrationAlerts, setHydrationAlerts] = useState<boolean>(true);

  useEffect(() => {
    if (visible) {
      setLoading(true);
      dailyGoalsService
        .getDailyGoals()
        .then((goals) => {
          setStepsGoal(String(goals.stepsGoal || DEFAULT_DAILY_GOALS.stepsGoal));
          setWaterGoal(String(goals.waterGoal || DEFAULT_DAILY_GOALS.waterGoal));
          setSleepGoal(String(goals.sleepGoal || DEFAULT_DAILY_GOALS.sleepGoal));
          setCalorieGoal(String(goals.calorieGoal || DEFAULT_DAILY_GOALS.calorieGoal));
        })
        .finally(() => setLoading(false));

      hydrationReminderService.getSettings().then((s) => {
        setHydrationAlerts(s.enabled);
      });
    }
  }, [visible]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const parsedWater = Math.max(1, Number(waterGoal) || DEFAULT_DAILY_GOALS.waterGoal);
      const saved = await dailyGoalsService.saveDailyGoals({
        stepsGoal: Math.max(1000, Number(stepsGoal) || DEFAULT_DAILY_GOALS.stepsGoal),
        waterGoal: parsedWater,
        sleepGoal: Math.max(1, Number(sleepGoal) || DEFAULT_DAILY_GOALS.sleepGoal),
        calorieGoal: Math.max(500, Number(calorieGoal) || DEFAULT_DAILY_GOALS.calorieGoal),
      });

      // Update and reschedule smart hydration reminders
      await hydrationReminderService.updateSettings({ enabled: hydrationAlerts });
      if (hydrationAlerts) {
        await hydrationReminderService.syncSmartReminders(undefined, parsedWater);
      } else {
        await hydrationReminderService.cancelAllReminders();
      }

      onSaved?.(saved);
      onClose();
    } catch (e) {
      console.error("Error saving goals:", e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.backdrop}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={[styles.card, { backgroundColor: theme.colors.background }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: theme.colors.text }]}>Custom Daily Goals</Text>
              <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                Set personal targets for health cards & briefing
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollBody}
            >
              {/* Steps Section */}
              <View style={[styles.sectionCard, { backgroundColor: theme.colors.backgroundCard || theme.colors.background }]}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.iconBox, { backgroundColor: "#E3F2FD" }]}>
                    <Ionicons name="footsteps" size={20} color="#1E88E5" />
                  </View>
                  <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Daily Steps</Text>
                  <View style={{ flex: 1 }} />
                  <TextInput
                    style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.divider }]}
                    keyboardType="number-pad"
                    value={stepsGoal}
                    onChangeText={setStepsGoal}
                    placeholder="10000"
                    placeholderTextColor={theme.colors.textSecondary}
                  />
                  <Text style={[styles.unitText, { color: theme.colors.textSecondary }]}>steps</Text>
                </View>
                {/* Presets */}
                <View style={styles.presetRow}>
                  {STEP_PRESETS.map((val) => {
                    const active = Number(stepsGoal) === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        onPress={() => setStepsGoal(String(val))}
                        style={[
                          styles.presetChip,
                          active && { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Text style={[styles.presetText, active && { color: "#fff", fontWeight: "700" }]}>
                          {(val / 1000).toFixed(0)}k
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Water Section */}
              <View style={[styles.sectionCard, { backgroundColor: theme.colors.backgroundCard || theme.colors.background }]}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.iconBox, { backgroundColor: "#E0F7FA" }]}>
                    <Ionicons name="water" size={20} color="#00ACC1" />
                  </View>
                  <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Water Intake</Text>
                  <View style={{ flex: 1 }} />
                  <TextInput
                    style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.divider }]}
                    keyboardType="number-pad"
                    value={waterGoal}
                    onChangeText={setWaterGoal}
                    placeholder="10"
                    placeholderTextColor={theme.colors.textSecondary}
                  />
                  <Text style={[styles.unitText, { color: theme.colors.textSecondary }]}>glasses</Text>
                </View>
                {/* Presets */}
                <View style={styles.presetRow}>
                  {WATER_PRESETS.map((val) => {
                    const active = Number(waterGoal) === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        onPress={() => setWaterGoal(String(val))}
                        style={[
                          styles.presetChip,
                          active && { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Text style={[styles.presetText, active && { color: "#fff", fontWeight: "700" }]}>
                          {val} gls
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {/* Smart Hydration Notification Toggle */}
                <View style={[styles.hydrationDivider, { backgroundColor: theme.colors.divider }]} />
                <View style={styles.hydrationAlertRow}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={[styles.hydrationAlertTitle, { color: theme.colors.text }]}>
                      Smart Hydration Reminders 💧
                    </Text>
                    <Text style={[styles.hydrationAlertSub, { color: theme.colors.textSecondary }]}>
                      Contextual alerts during the day if you fall behind target
                    </Text>
                  </View>
                  <Switch
                    value={hydrationAlerts}
                    onValueChange={setHydrationAlerts}
                    trackColor={{ false: "rgba(150,150,150,0.3)", true: "#00ACC1" }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>

              {/* Sleep Section */}
              <View style={[styles.sectionCard, { backgroundColor: theme.colors.backgroundCard || theme.colors.background }]}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.iconBox, { backgroundColor: "#EDE7F6" }]}>
                    <Ionicons name="moon" size={20} color="#5E35B1" />
                  </View>
                  <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Sleep Duration</Text>
                  <View style={{ flex: 1 }} />
                  <TextInput
                    style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.divider }]}
                    keyboardType="number-pad"
                    value={sleepGoal}
                    onChangeText={setSleepGoal}
                    placeholder="8"
                    placeholderTextColor={theme.colors.textSecondary}
                  />
                  <Text style={[styles.unitText, { color: theme.colors.textSecondary }]}>hours</Text>
                </View>
                {/* Presets */}
                <View style={styles.presetRow}>
                  {SLEEP_PRESETS.map((val) => {
                    const active = Number(sleepGoal) === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        onPress={() => setSleepGoal(String(val))}
                        style={[
                          styles.presetChip,
                          active && { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Text style={[styles.presetText, active && { color: "#fff", fontWeight: "700" }]}>
                          {val}h
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Calories Section */}
              <View style={[styles.sectionCard, { backgroundColor: theme.colors.backgroundCard || theme.colors.background }]}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.iconBox, { backgroundColor: "#FFF3E0" }]}>
                    <MaterialCommunityIcons name="fire" size={20} color="#FB8C00" />
                  </View>
                  <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Active Calories</Text>
                  <View style={{ flex: 1 }} />
                  <TextInput
                    style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.divider }]}
                    keyboardType="number-pad"
                    value={calorieGoal}
                    onChangeText={setCalorieGoal}
                    placeholder="2000"
                    placeholderTextColor={theme.colors.textSecondary}
                  />
                  <Text style={[styles.unitText, { color: theme.colors.textSecondary }]}>kcal</Text>
                </View>
                {/* Presets */}
                <View style={styles.presetRow}>
                  {CALORIE_PRESETS.map((val) => {
                    const active = Number(calorieGoal) === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        onPress={() => setCalorieGoal(String(val))}
                        style={[
                          styles.presetChip,
                          active && { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Text style={[styles.presetText, active && { color: "#fff", fontWeight: "700" }]}>
                          {val}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Save Button */}
              <TouchableOpacity
                onPress={handleSave}
                disabled={saving}
                style={[styles.saveBtn, { backgroundColor: theme.colors.primary }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Goals</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    maxHeight: Dimensions.get("window").height * 0.85,
    borderRadius: 24,
    padding: 20,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  scrollBody: {
    paddingBottom: 10,
  },
  sectionCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    width: 70,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "600",
  },
  unitText: {
    fontSize: 12,
    marginLeft: 6,
    width: 45,
  },
  presetRow: {
    flexDirection: "row",
    marginTop: 10,
    justifyContent: "flex-start",
    gap: 8,
  },
  presetChip: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "rgba(150,150,150,0.12)",
  },
  presetText: {
    fontSize: 12,
    color: "#666",
  },
  hydrationDivider: {
    height: 1,
    marginVertical: 12,
    opacity: 0.3,
  },
  hydrationAlertRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hydrationAlertTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  hydrationAlertSub: {
    fontSize: 11,
    marginTop: 2,
  },
  saveBtn: {
    marginTop: 10,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
});
