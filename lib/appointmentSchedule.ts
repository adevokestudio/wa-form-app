import type { AppointmentSchedule } from "./formSchema";

/**
 * Pure date/time math for the Appointment field — no filesystem access, so
 * this is safe to import from client components (app/f/[slug]/DynamicForm.tsx)
 * as well as server code (lib/bookingsStore.ts, app/f/[slug]/PublicForm.tsx).
 * The actual "is this slot full" check lives in lib/bookingsStore.ts, which
 * uses these helpers plus the real bookings on file.
 *
 * Deliberately simple for a first version: one shared schedule (no per-staff
 * calendars), the server's own timezone, and a plain "days ahead" horizon
 * instead of a full calendar UI — see the Appointment module plan.
 */

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toDateStr(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Every bookable date (YYYY-MM-DD), from today through the schedule's
 * horizon, filtered down to the schedule's allowed weekdays. */
export function bookableDates(schedule: AppointmentSchedule, today: Date = new Date()): string[] {
  const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const dates: string[] = [];
  const horizon = Math.max(1, schedule.horizonDays);
  for (let i = 0; i < horizon; i++) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + i);
    if (schedule.daysOfWeek.includes(d.getUTCDay())) {
      dates.push(toDateStr(d));
    }
  }
  return dates;
}

/** Every slot start time ("HH:MM", 24h) in one bookable day, from
 * startTime up to (but not starting past) endTime, stepped by
 * slotMinutes. */
export function slotsForDay(schedule: AppointmentSchedule): string[] {
  const [startH, startM] = schedule.startTime.split(":").map(Number);
  const [endH, endM] = schedule.endTime.split(":").map(Number);
  const startMin = startH * 60 + (startM || 0);
  const endMin = endH * 60 + (endM || 0);
  const step = Math.max(5, schedule.slotMinutes || 30);

  const slots: string[] = [];
  for (let t = startMin; t + step <= endMin; t += step) {
    slots.push(`${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`);
  }
  return slots;
}

/** "2026-12-03" -> "Wed, Dec 3" */
export function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return `${DAY_LABELS[date.getUTCDay()]}, ${MONTH_LABELS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** "14:30" -> "2:30 PM" */
export function formatTimeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${pad2(m || 0)} ${period}`;
}

/** The stored field value is "<date>T<time>" (e.g. "2026-12-03T09:00") —
 * plain and unambiguous to persist/parse, formatted nicely only for
 * display (the picker UI, and the WhatsApp message). */
export function combineDateTime(date: string, time: string): string {
  return `${date}T${time}`;
}

export function parseAppointmentValue(value: string | undefined): { date: string; time: string } | null {
  if (!value) return null;
  const [date, time] = value.split("T");
  if (!date || !time) return null;
  return { date, time };
}

/** "2026-12-03T09:00" -> "Wed, Dec 3 · 9:00 AM" — falls back to the raw
 * value if it isn't in the expected shape. */
export function formatAppointmentValue(value: string | undefined): string {
  const parsed = parseAppointmentValue(value);
  if (!parsed) return value ?? "";
  return `${formatDateLabel(parsed.date)} · ${formatTimeLabel(parsed.time)}`;
}
