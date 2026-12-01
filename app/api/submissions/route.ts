import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { withApiError } from "@/lib/apiRoute";
import { decodeBookingAnswer, nightsBetween } from "@/lib/bookingField";
import { getForm } from "@/lib/formsStore";
import { appendSubmission, readSubmissions, type SubmissionRecord } from "@/lib/submissionsStore";

/**
 * Temporary submission logging.
 *
 * This is a placeholder for step 4 of the "Getting started this week" plan:
 * it gives the form owner a record of every submission independent of
 * whether the respondent actually tapped Send in WhatsApp. Right now it just
 * appends to a local JSON file so the MVP has *something* durable to point
 * at; swap this out for a real Supabase `submissions` insert (see the Data
 * model section of the plan doc) once the account/auth layer exists.
 */

/**
 * Forwards a submission to the form's Google Sheet integration, if enabled.
 *
 * This deliberately doesn't use the Google Sheets API directly — that would
 * need OAuth, a Google Cloud project, and somewhere to store per-account
 * refresh tokens, none of which exist yet (no accounts/DB layer). Instead
 * the form owner deploys a small Apps Script "Web App" on their own Sheet
 * (see the builder's Integrations panel for the exact code + steps), and we
 * just POST the answers to that URL. No OAuth, no secrets on our end.
 *
 * Best-effort: a failure here never breaks the submission itself, since the
 * respondent's WhatsApp handoff already happened client-side independent of
 * this request finishing.
 */
async function forwardToGoogleSheet(record: SubmissionRecord) {
  const form = await getForm(record.formSlug);
  const sheet = form?.integrations?.googleSheet;
  if (!sheet?.enabled || !sheet.webAppUrl) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    await fetch(sheet.webAppUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
      signal: controller.signal,
    });
  } catch (err) {
    console.error(`Google Sheet forward failed for form "${record.formSlug}":`, err);
  } finally {
    clearTimeout(timeout);
  }
}

export const POST = withApiError(async (request: NextRequest) => {
  const body = await request.json();
  const { formSlug, answers, rawAnswers } = body ?? {};

  if (!formSlug || typeof answers !== "object") {
    return NextResponse.json({ error: "Missing formSlug or answers" }, { status: 400 });
  }

  // The "answers" above are already display-formatted text (see
  // resolveFieldValue in DynamicForm.tsx) — fine to log as-is, but not
  // something the server can re-derive structured values from (e.g. a
  // formatted date label doesn't even carry a year). For field types with a
  // real structural invariant, the client also sends the raw stored value
  // (keyed by field id) in `rawAnswers`, which lets this actually be
  // checked here instead of trusting the browser's own HTML5 form
  // validation to be the only thing stopping a bad submission — the
  // "booking" field's Check-out <input> has a client-side `min`, but that's
  // cosmetic against a direct API call.
  //
  // Requiring rawAnswers (rather than only checking it when present) is
  // deliberate: a caller that claims to have answered a form's "booking"
  // field (there's a non-empty entry for its label in `answers`) but omits
  // the raw value entirely would otherwise dodge this check by simply not
  // sending the side-channel the real public form always sends.
  const form = await getForm(formSlug);
  if (form) {
    const rawRecord = rawAnswers && typeof rawAnswers === "object" ? (rawAnswers as Record<string, unknown>) : {};
    for (const field of form.fields) {
      if (field.type !== "booking") continue;
      const hasAnswer = typeof answers[field.label] === "string" && answers[field.label].trim().length > 0;
      if (!hasAnswer) continue;

      const raw = rawRecord[field.id];
      const parsed = typeof raw === "string" ? decodeBookingAnswer(raw) : null;
      if (!parsed || !parsed.checkIn || !parsed.checkOut || nightsBetween(parsed.checkIn, parsed.checkOut) <= 0) {
        return NextResponse.json(
          { error: `"${field.label}": check-out must be after check-in.` },
          { status: 400 }
        );
      }
    }
  }

  const record: SubmissionRecord = {
    formSlug,
    answers,
    submittedAt: new Date().toISOString(),
  };

  await appendSubmission(record);
  await forwardToGoogleSheet(record);

  return NextResponse.json({ ok: true });
});

/** Not used by any page today (the Responses tab reads straight from the
 * store server-side) — kept for admin tooling/export, but gated so a
 * client can't fetch this directly and see every other client's answers. */
export const GET = withApiError(async () => {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const submissions = await readSubmissions();
  return NextResponse.json({ submissions });
});
