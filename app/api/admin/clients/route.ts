import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/apiAuth";
import { withApiError } from "@/lib/apiRoute";
import { CLIENT_TIERS, FEATURE_CATALOG, type ClientTier } from "@/lib/features";
import { createUser, listClients, toPublicUser } from "@/lib/usersStore";

const VALID_TIERS = new Set<string>(CLIENT_TIERS.map((t) => t.value));
const VALID_FEATURE_IDS = new Set(FEATURE_CATALOG.map((f) => f.id));

function parseTier(value: unknown): ClientTier | undefined {
  return typeof value === "string" && VALID_TIERS.has(value) ? (value as ClientTier) : undefined;
}

function parseFeatureList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((f) => typeof f === "string" && VALID_FEATURE_IDS.has(f));
}

function parseFormLimit(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.floor(value);
}

export const GET = withApiError(async () => {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const clients = await listClients();
  return NextResponse.json({ clients: clients.map(toPublicUser) });
});

export const POST = withApiError(async (request: NextRequest) => {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const whatsappNumber = typeof body?.whatsappNumber === "string" ? body.whatsappNumber.trim() : "";

  if (!name || !email || password.length < 8) {
    return NextResponse.json(
      { error: "Name, a valid email, and a password of at least 8 characters are required." },
      { status: 400 }
    );
  }

  const catalogEnabled = body?.catalogEnabled === true;
  const tier = parseTier(body?.tier);
  const formLimit = parseFormLimit(body?.formLimit);
  const enabledFeatures = parseFeatureList(body?.enabledFeatures);

  try {
    const user = await createUser({
      name,
      email,
      password,
      whatsappNumber,
      role: "client",
      catalogEnabled,
      tier,
      formLimit,
      enabledFeatures,
    });
    return NextResponse.json({ ok: true, client: toPublicUser(user) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Couldn't create that client." },
      { status: 400 }
    );
  }
});
