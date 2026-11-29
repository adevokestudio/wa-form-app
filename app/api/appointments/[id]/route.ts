import { NextRequest, NextResponse } from "next/server";
import { canAccessForm, getCurrentUser } from "@/lib/auth";
import { withApiError } from "@/lib/apiRoute";
import { cancelBooking, getBooking } from "@/lib/bookingsStore";
import { getForm } from "@/lib/formsStore";

/** Lets the form's owner (or an admin) cancel a booked appointment,
 * freeing the slot back up for the next visitor — the only status change
 * exposed here (no "mark confirmed again"; re-booking is simplest done by
 * the respondent picking a fresh slot). */
export const PATCH = withApiError(async (
  request: NextRequest,
  context: RouteContext<"/api/appointments/[id]">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { id } = await context.params;
  const booking = await getBooking(id);
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  const form = await getForm(booking.formSlug);
  if (!form || !canAccessForm(user, form)) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (body?.status !== "cancelled") {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const updated = await cancelBooking(id);
  return NextResponse.json({ ok: true, booking: updated });
});
