import { formatDateLabel } from "./appointmentSchedule";

/**
 * Pure logic for the "booking" field type — a structured stay/reservation
 * request (Check-in, Check-out, auto-calculated nights, Rooms, Adults,
 * Children 1-6y, Children 6-12y). No filesystem access, so this is safe to
 * import from client components (app/f/[slug]/DynamicForm.tsx) as well as
 * the builder.
 *
 * Deliberately simple, matching the Appointment field's philosophy: no
 * admin-configured schedule or capacity here (unlike Appointment, nothing
 * in the request calls for limiting rooms/availability yet) — just a
 * structured multi-part answer, stored as one JSON string in the field's
 * value the same way every other field stores a single string.
 */

export interface BookingAnswer {
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  rooms: number;
  adults: number;
  /** Children aged 1–6 years. */
  childrenYoung: number;
  /** Children aged 6–12 years. */
  childrenOld: number;
}

export const DEFAULT_BOOKING_ANSWER: BookingAnswer = {
  checkIn: "",
  checkOut: "",
  rooms: 1,
  adults: 2,
  childrenYoung: 0,
  childrenOld: 0,
};

/** Nights between two YYYY-MM-DD dates — 0 if either is missing/invalid or
 * check-out isn't after check-in. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diffDays = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  return diffDays > 0 ? diffDays : 0;
}

export function encodeBookingAnswer(answer: BookingAnswer): string {
  return JSON.stringify(answer);
}

export function decodeBookingAnswer(value: string | undefined): BookingAnswer | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.checkIn !== "string" || typeof parsed.checkOut !== "string") return null;
    return {
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      rooms: Number(parsed.rooms) || 0,
      adults: Number(parsed.adults) || 0,
      childrenYoung: Number(parsed.childrenYoung) || 0,
      childrenOld: Number(parsed.childrenOld) || 0,
    };
  } catch {
    return null;
  }
}

/** "{"checkIn":"2026-12-10",...}" -> "Check-in: Thu, Dec 10, Check-out: Sun,
 * Dec 13 (3 nights), Rooms: 2, Adults: 2, Children (1-6y): 1" — falls back
 * to the raw value if it isn't in the expected shape. */
export function formatBookingAnswer(value: string | undefined): string {
  const answer = decodeBookingAnswer(value);
  if (!answer) return value ?? "";
  if (!answer.checkIn || !answer.checkOut) return value ?? "";

  const nights = nightsBetween(answer.checkIn, answer.checkOut);
  const parts = [
    `Check-in: ${formatDateLabel(answer.checkIn)}`,
    `Check-out: ${formatDateLabel(answer.checkOut)}`,
    `${nights} night${nights === 1 ? "" : "s"}`,
    `Rooms: ${answer.rooms}`,
    `Adults: ${answer.adults}`,
  ];
  if (answer.childrenYoung > 0) parts.push(`Children (1-6y): ${answer.childrenYoung}`);
  if (answer.childrenOld > 0) parts.push(`Children (6-12y): ${answer.childrenOld}`);
  return parts.join(", ");
}
