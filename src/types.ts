export type WhatsAppMode = 'picker' | 'group' | 'contact';
export type ScheduleMode = 'daily' | 'delay';
export type DeliveryChannel = 'whatsapp' | 'email' | 'local';
export type CheckInKind = 'daily' | 'false_alert' | 'callback' | 'resend';
export type AppTab = 'home' | 'history' | 'install' | 'settings';

export interface AppSettings {
  personName: string;
  greetingLabel: string;
  scheduleMode: ScheduleMode;
  dailyDeadline: string; // "HH:MM", e.g. "12:00"
  delayHours: number; // 12..168 (7 days)
  whatsappMode: WhatsAppMode;
  whatsappGroupUrl: string;
  whatsappPhone: string;
  autoOpenWhatsApp: boolean;
  familyEmails: string; // comma-separated email addresses
  emergencyPhone: string; // family phone number for quick call
  soundEnabled: boolean;
  simpleMode: boolean; // hides navigation bar for maximum simplicity on father's phone
  reminderEnabled: boolean;
  alertEnabled: boolean; // server-side e-mail alert when the sign is overdue
  apiSecret: string; // CHECKIN_SECRET shared with the serverless endpoint
}

export interface CheckInEntry {
  id: string;
  timestamp: string; // ISO string
  dateKey: string; // YYYY-MM-DD local
  kind: CheckInKind;
  channel: DeliveryChannel;
  note: string;
}

export type CheckInState = 'ok' | 'pending' | 'soon' | 'overdue';

export interface CheckInStatusInfo {
  state: CheckInState;
  checkedInToday: boolean;
  lastCheckIn: CheckInEntry | null;
  todayCheckIn: CheckInEntry | null;
  nextDeadline: Date;
  msRemaining: number;
  label: string;
  detail: string;
}

export interface MoodPreset {
  id: string;
  label: string;
  message: string;
  isCallback?: boolean;
}
