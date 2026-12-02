import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { withApiError } from "@/lib/apiRoute";
import { createCatalogForm, createForm, listForms } from "@/lib/formsStore";
import { getUserById } from "@/lib/usersStore";

/** Backs the dashboard: list every form for the signed-in account (or, for
 * an admin viewing a specific client via ?client=<id>, that client's
 * forms), and create a new (near-empty) one for that same account. */

async function resolveOwnerId(request: NextRequest): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const clientId = request.nextUrl.searchParams.get("client");
  if (clientId && user.role === "admin") return clientId;

  return user.id;
}

export const GET = withApiError(async (request: NextRequest) => {
  const ownerId = await resolveOwnerId(request);
  if (!ownerId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const forms = await listForms(ownerId);
  return NextResponse.json({ forms });
});

export const POST = withApiError(async (request: NextRequest) => {
  const ownerId = await resolveOwnerId(request);
  if (!ownerId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name : "";
  const asCatalog = Boolean(body?.asCatalog);

  const owner = await getUserById(ownerId);

  // "+ New Catalogue" is a Catalogue-feature action like any other — gated
  // the same way the builder's own Catalogue tab is, not just hidden on the
  // dashboard — so a direct API call can't create a catalogue-enabled form
  // for an account the feature isn't switched on for.
  if (asCatalog && !owner?.catalogEnabled) {
    return NextResponse.json({ error: "The Catalogue feature isn't enabled for this account." }, { status: 403 });
  }

  // The account's own form limit (0 = unlimited) applies to the account
  // that will own the new form, regardless of whether an admin is creating
  // it on the client's behalf — it's a cap on the client's account, not on
  // whoever happens to click "Create." An admin who needs more room for a
  // client raises that client's limit in Admin → Clients rather than
  // bypassing it here.
  if (owner?.role === "client" && owner.formLimit > 0) {
    const existing = await listForms(ownerId);
    if (existing.length >= owner.formLimit) {
      return NextResponse.json(
        {
          error: `This account's plan allows up to ${owner.formLimit} form${owner.formLimit === 1 ? "" : "s"}. Ask your admin to raise the limit to create another.`,
        },
        { status: 403 }
      );
    }
  }

  const form = asCatalog
    ? await createCatalogForm(name, ownerId, owner?.whatsappNumber ?? "")
    : await createForm(name, ownerId, owner?.whatsappNumber ?? "");
  return NextResponse.json({ ok: true, form }, { status: 201 });
});
