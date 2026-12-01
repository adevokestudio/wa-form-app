import { NextRequest, NextResponse } from "next/server";
import { canAccessForm, getCurrentUser } from "@/lib/auth";
import { withApiError } from "@/lib/apiRoute";
import { allowedFieldTypes, hasConditionalLogic } from "@/lib/features";
import { deleteForm, getForm, patchForm, saveForm } from "@/lib/formsStore";
import type { FormDefinition } from "@/lib/formSchema";
import type { PublicUser } from "@/lib/usersStore";

/**
 * Mirrors the gating Builder.tsx applies to the palette and the Conditional
 * Logic option (app/builder/[slug]/page.tsx computes the same
 * allowedFieldTypes/hasConditionalLogic from the viewer's own entitlements) —
 * but re-checked here, server-side, since the builder UI hiding a field type
 * only stops the ordinary builder from offering it; nothing previously
 * stopped a client's own account from PUTing/PATCHing a form with any field
 * type (or a condition) directly against this endpoint. An admin is
 * unrestricted, same as in the builder — this is a client-side plan limit,
 * not a cap on what staff can do on a client's behalf.
 */
function entitlementError(user: PublicUser, fields: unknown): string | null {
  if (user.role === "admin" || !Array.isArray(fields)) return null;

  const allowedTypes = new Set(allowedFieldTypes(user.enabledFeatures));
  const conditionsAllowed = hasConditionalLogic(user.enabledFeatures);

  for (const field of fields) {
    if (!field || typeof field !== "object") continue;
    const type = (field as { type?: unknown }).type;
    if (typeof type === "string" && !allowedTypes.has(type as FormDefinition["fields"][number]["type"])) {
      return `Your plan doesn't include the "${type}" field type. Ask your admin to enable it.`;
    }
    if (!conditionsAllowed && (field as { condition?: unknown }).condition) {
      return "Your plan doesn't include Conditional Logic. Ask your admin to enable it.";
    }
  }
  return null;
}

export const GET = withApiError(async (
  _request: NextRequest,
  context: RouteContext<"/api/forms/[slug]">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { slug } = await context.params;
  const form = await getForm(slug);

  if (!form) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }
  if (!canAccessForm(user, form)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ form });
});

export const PUT = withApiError(async (
  request: NextRequest,
  context: RouteContext<"/api/forms/[slug]">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { slug } = await context.params;
  const body = await request.json();

  if (!body || !Array.isArray(body.fields)) {
    return NextResponse.json({ error: "Missing fields[]" }, { status: 400 });
  }

  // Merge onto whatever is already stored (rather than constructing a fresh
  // object) so fields the builder's "Save form" doesn't know about — e.g.
  // Settings-page state like seo/notifications/enabled/teamMode — survive a
  // builder save instead of being silently wiped out.
  const existing = await getForm(slug);
  if (!existing || !canAccessForm(user, existing)) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  const entitlementIssue = entitlementError(user, body.fields);
  if (entitlementIssue) {
    return NextResponse.json({ error: entitlementIssue }, { status: 403 });
  }

  const definition: FormDefinition = {
    ...existing,
    slug,
    name: typeof body.name === "string" && body.name.trim() ? body.name : "Untitled form",
    whatsappNumber: typeof body.whatsappNumber === "string" ? body.whatsappNumber : "",
    fields: body.fields,
    integrations: body.integrations && typeof body.integrations === "object" ? body.integrations : undefined,
    routingRules: Array.isArray(body.routingRules) ? body.routingRules : undefined,
    showQrFallback: typeof body.showQrFallback === "boolean" ? body.showQrFallback : undefined,
  };

  await saveForm(definition);
  return NextResponse.json({ ok: true, form: definition });
});

/** Partial update — used by the Settings pages (General, SEO, Notifications,
 * Team) and the dashboard's Rename action, each of which only touches its
 * own slice of the form rather than resending everything. */
export const PATCH = withApiError(async (
  request: NextRequest,
  context: RouteContext<"/api/forms/[slug]">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { slug } = await context.params;
  const body = await request.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Missing patch body" }, { status: 400 });
  }

  const existing = await getForm(slug);
  if (!existing || !canAccessForm(user, existing)) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  // ownerId is set by the server (at creation / via admin client actions),
  // never by a patch body from the browser.
  const safePatch = { ...body };
  delete safePatch.ownerId;

  if ("fields" in safePatch) {
    const entitlementIssue = entitlementError(user, safePatch.fields);
    if (entitlementIssue) {
      return NextResponse.json({ error: entitlementIssue }, { status: 403 });
    }
  }

  const form = await patchForm(slug, safePatch);
  if (!form) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, form });
});

export const DELETE = withApiError(async (
  _request: NextRequest,
  context: RouteContext<"/api/forms/[slug]">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { slug } = await context.params;
  const existing = await getForm(slug);
  if (!existing || !canAccessForm(user, existing)) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  const ok = await deleteForm(slug);
  if (!ok) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
});
