import { promises as fs } from "fs";
import path from "path";
import type { AppointmentSchedule } from "./formSchema";
import { bookableDates, slotsForDay, formatDateLabel, formatTimeLabel } from "./appointmentSchedule";

/**
 * Server-only JSON-file store for real bookings — same pattern as
 * formsStore.ts / ordersStore.ts. This replaces the old "Booking /
 * Appointment Slot" field's fragile trick of scanning past WhatsApp message
 * text for an already-used label: a BookingRecord here is an actual record
 * created when a respondent picks a slot, so "is this slot full?" is a real
 * count instead of a guess.
 *
 * `kind` leaves room for a future date-range "reservation" feature (e.g.
 * integrating the standalone "booking" field / Catalogue "rooms" with real
 * availability/capacity tracking) to share this same store later — only
 * "appointment" is wired up and used for now. The standalone "booking"
 * field type (lib/bookingField.ts) is unrelated to this store: it's a
 * plain structured answer (check-in/out, rooms, guests) with no capacity
 * checking, same as any other field.
 */

const DATA_DIR = path.join(process.cwd(), "data");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");

export type BookingKind = "appointment" | "reservation";
export type BookingStatus = "confirmed" | "cancelled";

export interface BookingRecord {
  id: string;
  kind: BookingKind;
  formSlug: string;
  fieldId: string;
  ownerId: string;
  /** Appointment: the slot's date (YYYY-MM-DD) and start time (HH:MM,
   * 24h). Reservation (future Booking module): startDate/endDate instead —
   * only the pair relevant to `kind` is set. */
  date?: string;
  time?: string;
  startDate?: string;
  endDate?: string;
  quantity: number;
  /** A short, best-effort readable summary of the submission this came
   * from (e.g. "Name: Jane Doe, Phone: 0771234567") — forms don't all ask
   * the same questions, so this is free text rather than structured
   * contact fields. */
  summary: string;
  status: BookingStatus;
  createdAt: string;
}

async function readAll(): Promise<BookingRecord[]> {
  try {
    const raw = await fs.readFile(BOOKINGS_FILE, "utf-8");
    return JSON.parse(raw) as BookingRecord[];
  } catch {
    return [];
  }
}

async function writeAll(bookings: BookingRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), "utf-8");
}

export async function appendBooking(record: BookingRecord): Promise<void> {
  const bookings = await readAll();
  bookings.push(record);
  await writeAll(bookings);
}

/** Confirmed bookings for one field on one form — used both for capacity
 * counting and for the form's own Appointments tab. */
export async function listBookingsForField(formSlug: string, fieldId: string): Promise<BookingRecord[]> {
  const all = await readAll();
  return all.filter((b) => b.formSlug === formSlug && b.fieldId === fieldId);
}

export async function listBookingsForForm(formSlug: string): Promise<BookingRecord[]> {
  const all = await readAll();
  return all.filter((b) => b.formSlug === formSlug);
}

/** Every booking belonging to one account — mirrors ordersStore's
 * listOrdersForOwner, including the admin ?client=<id> override pattern
 * used throughout. */
export async function listBookingsForOwner(ownerId: string): Promise<BookingRecord[]> {
  const all = await readAll();
  return all.filter((b) => b.ownerId === ownerId);
}

export async function getBooking(id: string): Promise<BookingRecord | null> {
  const all = await readAll();
  return all.find((b) => b.id === id) ?? null;
}

export async function cancelBooking(id: string): Promise<BookingRecord | null> {
  const bookings = await readAll();
  const index = bookings.findIndex((b) => b.id === id);
  if (index < 0) return null;

  bookings[index] = { ...bookings[index], status: "cancelled" };
  await writeAll(bookings);
  return bookings[index];
}

export function makeBookingId(): string {
  return `bkg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export interface AppointmentDaySlots {
  date: string;
  label: string;
  slots: { time: string; label: string; full: boolean }[];
}

/**
 * Every bookable date in the schedule's horizon, each with its slot times
 * and whether that slot has already reached capacity — computed from the
 * schedule plus the field's real confirmed bookings, not from guessed
 * submission text. This is what the public form renders its date/time
 * picker from (see app/f/[slug]/PublicForm.tsx and the "appointment" case
 * in DynamicForm.tsx).
 */
export async function computeAppointmentAvailability(
  formSlug: string,
  fieldId: string,
  schedule: AppointmentSchedule
): Promise<AppointmentDaySlots[]> {
  const bookings = await listBookingsForField(formSlug, fieldId);
  const counts = new Map<string, number>();
  for (const b of bookings) {
    if (b.kind !== "appointment" || b.status !== "confirmed" || !b.date || !b.time) continue;
    const key = `${b.date}|${b.time}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const dates = bookableDates(schedule);
  const times = slotsForDay(schedule);
  const capacity = Math.max(1, schedule.capacityPerSlot || 1);

  return dates.map((date) => ({
    date,
    label: formatDateLabel(date),
    slots: times.map((time) => ({
      time,
      label: formatTimeLabel(time),
      full: (counts.get(`${date}|${time}`) ?? 0) >= capacity,
    })),
  }));
}
