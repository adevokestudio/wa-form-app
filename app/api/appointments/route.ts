import { NextRequest, NextResponse } from "next/server";
import { withApiError } from "@/lib/apiRoute";
import { bookableDates, slotsForDay } from "@/lib/appointmentSchedule";
import { appendBooking, makeBookingId } from "@/lib/bookingsStore";
import { DEFAULT_APPOINTMENT_SCHEDULE } from "@/lib/formSchema";
import { getForm } from "@/lib/formsStore";

/**
 * Public endpoint behind the "appointment" field (app/f/[slug]/DynamicForm.tsx) —
 * no login required, same as /api/submissions. Called best-effort right
 * after the main form submission, so a respondent's WhatsApp message always
 * sends regardless of whether this succeeds; this is what actually reserves
 * the slot (so the next visitor sees it as taken) rather than just logging
 * it was asked for.
 */
export const POST = withApiError(async (request: NextRequest) => {
  const body = await request.json().catch(() => null);
  const formSlug = typeof body?.formSlug === "string" ? body.formSlug : "";
  const fieldId = typeof body?.fieldId === "string" ? body.fieldId : "";
  const date = typeof body?.date === "string" ? body.date : "";
  const time = typeof body?.time === "string" ? body.time : "";
  const summary = typeof body?.summary === "string" ? body.summary.slice(0, 300) : "";

  if (!formSlug || !fieldId || !date || !time) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const form = await getForm(formSlug);
  if (!form) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  const field = form.fields.find((f) => f.id === fieldId && f.type === "appointment");
  if (!field) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }

  // Re-derived from the field's own schedule, never trusted as freeform
  // from the client — same "never trust the browser" rule the rest of the
  // app follows for prices/totals.
  const schedule = field.appointmentSchedule ?? DEFAULT_APPOINTMENT_SCHEDULE;
  if (!bookableDates(schedule).includes(date) || !slotsForDay(schedule).includes(time)) {
    return NextResponse.json({ error: "That date or time isn't available." }, { status: 400 });
  }

  await appendBooking({
    id: makeBookingId(),
    kind: "appointment",
    formSlug,
    fieldId,
    ownerId: form.ownerId ?? "",
    date,
    time,
    quantity: 1,
    summary,
    status: "confirmed",
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true }, { status: 201 });
});
