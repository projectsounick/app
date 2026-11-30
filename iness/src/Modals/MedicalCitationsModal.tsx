import React from "react";
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Linking,
  StyleSheet,
  Dimensions,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGlobalTheme, useTheme } from "@/src/Theme/ThemeContext";

const { height: screenHeight } = Dimensions.get("window");

export interface CitationItem {
  title: string;
  category: string;
  summary: string;
  authority: string;
  url: string;
  icon: string;
  buttonLabel: string;
}

export const MEDICAL_CITATIONS: CitationItem[] = [
  {
    category: "Body Composition & BMI",
    title: "Body Mass Index (BMI) Standards",
    authority: "World Health Organization (WHO)",
    summary:
      "Global standard weight-for-height metric classifying adult status: Underweight (<18.5), Normal (18.5–24.9), Overweight (25–29.9), and Obesity (≥30).",
    url: "https://www.who.int/europe/news-room/fact-sheets/item/a-healthy-lifestyle---who-recommendations",
    icon: "scale-bathroom",
    buttonLabel: "Open WHO Standards",
  },
  {
    category: "Physical Activity & Steps",
    title: "Adult Activity & Step Benchmarks",
    authority: "Centers for Disease Control and Prevention (CDC)",
    summary:
      "Recommends 150–300 minutes of moderate activity weekly, with 7,500–10,000 daily steps linked to cardiovascular fitness and metabolic health.",
    url: "https://www.cdc.gov/physicalactivity/basics/adults/index.htm",
    icon: "walk",
    buttonLabel: "Open CDC Guidelines",
  },
  {
    category: "Nutrition & Macronutrients",
    title: "Dietary Guidelines & Macro Balances",
    authority: "USDA & U.S. Dept of Health and Human Services",
    summary:
      "Evidence-based macronutrient ranges: 45–65% carbohydrates, 10–35% protein, 20–35% healthy fats, along with essential daily dietary fiber.",
    url: "https://www.dietaryguidelines.gov/",
    icon: "food-apple",
    buttonLabel: "Open DietaryGuidelines.gov",
  },
  {
    category: "Resistance & Training",
    title: "Exercise Testing & Prescription",
    authority: "American College of Sports Medicine (ACSM)",
    summary:
      "Clinical protocols for progressive resistance training 2–3 times per week, cardio conditioning, and active joint preservation.",
    url: "https://www.acsm.org/education-resources/trending-topics-resources/physical-activity-guidelines",
    icon: "dumbbell",
    buttonLabel: "Open ACSM Standards",
  },
  {
    category: "Sleep & Circadian Health",
    title: "Optimal Sleep Duration Guidelines",
    authority: "National Sleep Foundation",
    summary:
      "Clinical consensus recommending 7 to 9 hours of nightly sleep for healthy adults for optimal cellular recovery, hormone balance, and cognitive function.",
    url: "https://www.sleepfoundation.org/how-sleep-works/how-much-sleep-do-we-really-need",
    icon: "sleep",
    buttonLabel: "Open SleepFoundation.org",
  },
  {
    category: "Daily Hydration",
    title: "Fluid Intake & Electrolyte Balance",
    authority: "National Academies of Sciences, Engineering & Medicine",
    summary:
      "Adequate daily fluid intake guidelines: approximately 3.7 liters (125 oz) for men and 2.7 liters (91 oz) for women across water and beverages.",
    url: "https://www.nationalacademies.org/news/2004/02/report-sets-dietary-intake-levels-for-water-salt-and-potassium-to-maintain-health-and-reduce-chronic-disease-risk",
    icon: "water",
    buttonLabel: "Open National Academies Report",
  },
  {
    category: "Metabolic Calculations",
    title: "Basal Metabolic Rate (BMR) Formula",
    authority: "American Journal of Clinical Nutrition (Mifflin-St Jeor)",
    summary:
      "Clinically validated formula predicting resting energy expenditure (REE) from age, sex, weight, and height to guide daily caloric targets.",
    url: "https://pubmed.ncbi.nlm.nih.gov/2305711/",
    icon: "fire",
    buttonLabel: "Open PubMed Clinical Study",
  },
];

interface MedicalCitationsModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function MedicalCitationsModal({
  visible,
  onClose,
}: MedicalCitationsModalProps) {
  const theme = useGlobalTheme();
  const { isDark } = useTheme();

  const handleOpenUrl = (url: string) => {
    Linking.openURL(url).catch((err) => {
      console.warn("Could not open citation link:", err);
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.container,
            { backgroundColor: theme.colors.background },
          ]}
        >
          {/* Top Indicator */}
          <View style={styles.dragIndicatorWrap}>
            <View
              style={[
                styles.dragIndicator,
                { backgroundColor: theme.colors.divider || "#E5E7EB" },
              ]}
            />
          </View>

          {/* Clean Header */}
          <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
            <View style={{ flex: 1 }}>
              <View style={styles.badgeRow}>
                <MaterialCommunityIcons
                  name="shield-check"
                  size={15}
                  color={theme.colors.secondPrimary}
                />
                <Text
                  style={[
                    styles.badgeText,
                    { color: theme.colors.secondPrimary },
                  ]}
                >
                  Verified Public Health Standards
                </Text>
              </View>
              <Text
                style={[
                  styles.title,
                  { color: theme.colors.text, fontFamily: theme.fonts.bold },
                ]}
              >
                Health Sources & Citations
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                {
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.08)"
                    : "rgba(0,0,0,0.05)",
                },
              ]}
              accessibilityLabel="Close Citations"
            >
              <Ionicons name="close" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Simple Notice Card */}
          <View
            style={[
              styles.noticeCard,
              {
                backgroundColor: isDark
                  ? "rgba(151,71,255,0.10)"
                  : "rgba(151,71,255,0.06)",
                borderColor: `${theme.colors.secondPrimary}35`,
              },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={theme.colors.secondPrimary}
              style={{ marginTop: 2, marginRight: 8 }}
            />
            <Text
              style={[
                styles.noticeText,
                { color: theme.colors.textSecondary },
              ]}
            >
              Iness calculations, nutritional estimates, and workout recommendations
              are based on peer-reviewed guidelines from recognized public health
              organizations. Tapping any source opens the official publication.
            </Text>
          </View>

          {/* Citations List */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {MEDICAL_CITATIONS.map((item, idx) => (
              <View
                key={idx}
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      theme.colors.backgroundCard ||
                      theme.colors.backgroundSecondary,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                {/* Top Row: Icon + Category + Title */}
                <View style={styles.cardTopRow}>
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: isDark
                          ? "rgba(151,71,255,0.18)"
                          : "rgba(151,71,255,0.1)",
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={item.icon as any}
                      size={20}
                      color={theme.colors.secondPrimary}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text
                      style={[
                        styles.category,
                        { color: theme.colors.secondPrimary },
                      ]}
                    >
                      {item.category.toUpperCase()}
                    </Text>
                    <Text
                      style={[
                        styles.citationTitle,
                        { color: theme.colors.text },
                      ]}
                    >
                      {item.title}
                    </Text>
                  </View>
                </View>

                {/* Plain-English Summary */}
                <Text
                  style={[
                    styles.summaryText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {item.summary}
                </Text>

                {/* Authority & Direct Link Button */}
                <View
                  style={[
                    styles.sourceFooter,
                    { borderTopColor: theme.colors.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.authorityText,
                      { color: theme.colors.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    Source:{" "}
                    <Text style={{ color: theme.colors.text, fontWeight: "600" }}>
                      {item.authority}
                    </Text>
                  </Text>

                  <TouchableOpacity
                    onPress={() => handleOpenUrl(item.url)}
                    style={[
                      styles.openLinkBtn,
                      {
                        backgroundColor: isDark
                          ? "rgba(151,71,255,0.12)"
                          : "rgba(151,71,255,0.08)",
                        borderColor: `${theme.colors.secondPrimary}40`,
                      },
                    ]}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.openLinkText,
                        { color: theme.colors.secondPrimary },
                      ]}
                    >
                      {item.buttonLabel}
                    </Text>
                    <Ionicons
                      name="open-outline"
                      size={12}
                      color={theme.colors.secondPrimary}
                      style={{ marginLeft: 4 }}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            <View style={{ height: 24 }} />
          </ScrollView>

          {/* Bottom Done Button */}
          <View
            style={[
              styles.footer,
              { borderTopColor: theme.colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.doneBtn,
                { backgroundColor: theme.colors.secondPrimary },
              ]}
              activeOpacity={0.85}
            >
              <Text style={styles.doneBtnText}>Close Citations</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  container: {
    height: screenHeight * 0.88,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  dragIndicatorWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 4,
  },
  dragIndicator: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 10,
  },
  noticeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  card: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  category: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  citationTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  summaryText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 10,
  },
  sourceFooter: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  authorityText: {
    fontSize: 11.5,
  },
  openLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  openLinkText: {
    fontSize: 12,
    fontWeight: "600",
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  doneBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
