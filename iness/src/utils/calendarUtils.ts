import { Alert, Linking, Platform } from "react-native";

export interface CalendarEventParams {
  title: string;
  sessionDate: string | Date;
  sessionTime?: string; // e.g. "10:00 AM" or "14:30"
  durationMinutes?: number;
  description?: string;
  location?: string;
}

function parseDateTime(dateValue: string | Date, timeString?: string): Date {
  const base = new Date(dateValue);
  if (isNaN(base.getTime())) return new Date();

  if (timeString) {
    const match = timeString.match(/(\d+):(\d+)\s*(AM|PM)?/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const period = match[3]?.toUpperCase();

      if (period === "PM" && hours < 12) hours += 12;
      if (period === "AM" && hours === 12) hours = 0;

      base.setHours(hours, minutes, 0, 0);
      return base;
    }
  }

  return base;
}

function formatIsoForCalendar(d: Date): string {
  return d.toISOString().replace(/-|:|\.\d\d\d/g, "");
}

export const calendarUtils = {
  /**
   * Generates a 1-tap Google / Apple Calendar event creation link
   * and opens it in the native browser / calendar app.
   */
  async addSessionToCalendar(params: CalendarEventParams): Promise<boolean> {
    try {
      const start = parseDateTime(params.sessionDate, params.sessionTime);
      const duration = params.durationMinutes || 45;
      const end = new Date(start.getTime() + duration * 60 * 1000);

      const startIso = formatIsoForCalendar(start);
      const endIso = formatIsoForCalendar(end);

      const title = encodeURIComponent(`Iness: ${params.title || "1-on-1 Fitness Session"}`);
      const details = encodeURIComponent(
        params.description || "Personal Training & Fitness Session with Iness Fitness Coach."
      );
      const location = encodeURIComponent(params.location || "Iness Mobile App (Live Video)");

      // Universal Google Calendar web intent
      const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startIso}/${endIso}&details=${details}&location=${location}`;

      const supported = await Linking.canOpenURL(googleCalendarUrl);
      if (supported) {
        await Linking.openURL(googleCalendarUrl);
        return true;
      } else {
        Alert.alert("Calendar Error", "Unable to launch calendar on this device.");
        return false;
      }
    } catch (error) {
      console.error("Failed to add event to calendar:", error);
      Alert.alert("Error", "Could not create calendar event. Please check the date and time.");
      return false;
    }
  },
};

