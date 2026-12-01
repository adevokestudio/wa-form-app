import { formatDateLabel } from "./appointmentSchedule";

/**
 * Pure logic for the "booking" field type — a structured stay/reservation
 * request (Check-in, Check-out, auto-calculated nights, Rooms, Adults, and
 * "Add Kids" — one age per child, Booking.com-style). No filesystem access,
 * so this is safe to import from client components (app/f/[slug]/
 * DynamicForm.tsx) as well as the builder.
 *
 * Deliberately simple, matching the Appointment field's philosophy: no
 * admin-configured schedule here (unlike Appointment) beyond the three
 * stepper upper bounds in BookingConfig (see lib/formSchema.ts) — just a
 * structured multi-part answer, stored as one JSON string in the field's
 * value the same way every other field stores a single string.
 */

/** Child age range accepted by the "Add Kids" per-child age dropdown. */
export const KID_MIN_AGE = 0;
export const KID_MAX_AGE = 17;

export interface BookingAnswer {
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  rooms: number;
  adults: number;
  /** One entry per child added via "Add Kids", each the child's age in
   * years (KID_MIN_AGE–KID_MAX_AGE). Order matches the order they were
   * added in. */
  kids: number[];
}

export const DEFAULT_BOOKING_ANSWER: BookingAnswer = {
  checkIn: "",
  checkOut: "",
  rooms: 1,
  adults: 2,
  kids: [],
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

/** Coerces an arbitrary decoded value into a clean list of child ages,
 * dropping anything that isn't a whole number inside the accepted range —
 * defensive against both a hand-crafted API payload and an older saved
 * answer that predates this field (which has no `kids` array at all, so
 * this just yields []). */
function sanitizeKidsAges(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => Math.round(Number(v)))
    .filter((n) => Number.isFinite(n) && n >= KID_MIN_AGE && n <= KID_MAX_AGE);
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
      kids: sanitizeKidsAges(parsed.kids),
    };
  } catch {
    return null;
  }
}

/** "{"checkIn":"2026-12-10",...,"kids":[5,9]}" -> "Check-in: Thu, Dec 10,
 * Check-out: Sun, Dec 13, 3 nights, Rooms: 2, Adults: 2, Kids: 2 (ages 5,
 * 9)" — falls back to the raw value if it isn't in the expected shape. */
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
  if (answer.kids.length > 0) {
    const ages = [...answer.kids].sort((a, b) => a - b).join(", ");
    parts.push(`Kids: ${answer.kids.length} (age${answer.kids.length === 1 ? "" : "s"} ${ages})`);
  }
  return parts.join(", ");
}
