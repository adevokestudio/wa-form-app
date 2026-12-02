import { getForm } from "./formsStore";

/**
 * Shared by both /api/submissions and /api/orders — forwards a record to
 * the form's configured Google Sheet, if the Google Sheet integration is
 * turned on for it (Settings → Integrations). Deliberately doesn't use the
 * Google Sheets API directly — that would need OAuth, a Google Cloud
 * project, and somewhere to store per-account refresh tokens, none of which
 * exist yet (no accounts/DB layer for that). Instead the form owner deploys
 * a small Apps Script "Web App" on their own Sheet (see the Integrations
 * panel for the exact code + steps), and this just POSTs to that URL.
 *
 * The payload shape — `{ submittedAt, answers }` — is deliberately the same
 * for a regular form submission and a catalogue order, so the one Apps
 * Script a client already deployed (which just reads `data.answers` as a
 * flat object and appends a row) keeps working for orders too without
 * anyone needing to redeploy it. `answers` should be plain label -> text
 * pairs, the same way a submission's answers already are.
 *
 * Best-effort: a failure here never breaks the submission/order itself,
 * since the respondent's WhatsApp handoff (or payment redirect) already
 * happened client-side independent of this request finishing.
 */
export async function forwardToGoogleSheet(
  formSlug: string,
  payload: { submittedAt: string; answers: Record<string, string> }
) {
  const form = await getForm(formSlug);
  const sheet = form?.integrations?.googleSheet;
  if (!sheet?.enabled || !sheet.webAppUrl) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    await fetch(sheet.webAppUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      // Google Apps Script Web Apps answer a POST with a 302 redirect to
      // script.googleusercontent.com for the actual response; `fetch`
      // follows that by default, but the redirected request drops to GET
      // per the WHATWG fetch spec for a 302. That's fine here — the
      // original POST already ran `doPost` and appended the row before any
      // redirect happens, so losing the follow-up GET's body costs nothing
      // and isn't worth working around.
    });
  } catch (err) {
    console.error(`Google Sheet forward failed for form "${formSlug}":`, err);
  } finally {
    clearTimeout(timeout);
  }
}
