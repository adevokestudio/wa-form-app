import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { getDb, persist } from "./db";
import { allFeatureIds, TIER_PRESETS, type ClientTier } from "./features";

export type UserRole = "admin" | "client";
export type UserStatus = "active" | "disabled";

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  whatsappNumber: string;
  status: UserStatus;
  createdAt: string;
  /** Admin-controlled "premium" switch for the WhatsApp Catalogue/Cart
   * feature — a client only sees the Catalogue tab, the Orders tab, and
   * the payment-settings section of their Account page once this is on. */
  catalogEnabled: boolean;
  /** Each client's own payment details, so a customer's money goes
   * straight to them — this app never holds or routes anyone's funds. */
  paypalMeUsername: string;
  payHereMerchantId: string;
  payHereMerchantSecret: string;
  /** Defaults to true (sandbox) so a freshly-entered PayHere integration
   * can't take a real payment before the client has tested it. */
  payHereSandbox: boolean;
  bankTransferDetails: string;
  /** Plan tier — mainly a convenience preset for the admin panel (picking
   * one fills in `enabledFeatures`/`formLimit`); what actually gates the
   * builder is `enabledFeatures` below, which the admin can customize past
   * whatever the tier preset started with. */
  tier: ClientTier;
  /** Max forms this account can create; 0 means unlimited. */
  formLimit: number;
  /** Which non-Catalogue client-side features this account can use (field
   * types from lib/features.ts's FEATURE_CATALOG, plus "conditionalLogic")
   * — only enforced for the "client" role; an admin always has everything. */
  enabledFeatures: string[];
  /** This account's own slug for its public form links
   * (whatsform.me/<slug>/<form-slug>, replacing the generic "/f/"). Blank
   * until first needed — see getOrAssignUserSlug, which computes and
   * persists one lazily rather than requiring a backfill migration. */
  slug: string;
}

/** What's safe to send to the browser / use in a session — never the
 * password hash or the PayHere merchant secret (a write-only value, like
 * the password itself: the UI only ever needs to know whether one is
 * already set, via payHereSecretSet, never its actual contents). */
export type PublicUser = Omit<User, "passwordHash" | "payHereMerchantSecret"> & {
  payHereSecretSet: boolean;
};

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _passwordHash, payHereMerchantSecret, ...rest } = user;
  return { ...rest, payHereSecretSet: Boolean(payHereMerchantSecret) };
}

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.passwordHash),
    name: String(row.name),
    role: row.role as UserRole,
    whatsappNumber: String(row.whatsappNumber ?? ""),
    status: row.status as UserStatus,
    createdAt: String(row.createdAt),
    catalogEnabled: Number(row.catalogEnabled ?? 0) !== 0,
    paypalMeUsername: String(row.paypalMeUsername ?? ""),
    payHereMerchantId: String(row.payHereMerchantId ?? ""),
    payHereMerchantSecret: String(row.payHereMerchantSecret ?? ""),
    payHereSandbox: Number(row.payHereSandbox ?? 1) !== 0,
    bankTransferDetails: String(row.bankTransferDetails ?? ""),
    tier: (row.tier as ClientTier) ?? "premium",
    formLimit: Number(row.formLimit ?? 0),
    enabledFeatures: parseFeatureList(row.enabledFeatures),
    slug: String(row.slug ?? ""),
  };
}

/** `enabledFeatures` is stored as a JSON array in a TEXT column — this
 * tolerates it being missing, blank, or (in principle) corrupted, falling
 * back to "everything unlocked" rather than locking an account out by
 * accident. */
function parseFeatureList(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return allFeatureIds();
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((f) => typeof f === "string") : allFeatureIds();
  } catch {
    return allFeatureIds();
  }
}

/** Runs a SELECT and returns every matching row as a plain object array —
 * sql.js's native result shape (parallel `columns`/`values` arrays) is
 * awkward to work with directly, so every read goes through this. */
function queryAll(
  db: Awaited<ReturnType<typeof getDb>>,
  sql: string,
  params: (string | number)[] = []
): Record<string, unknown>[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: Record<string, unknown>[] = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

export async function countUsers(): Promise<number> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT COUNT(*) as count FROM users");
  return Number(rows[0]?.count ?? 0);
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT * FROM users WHERE email = ?", [email.trim().toLowerCase()]);
  return rows[0] ? rowToUser(rows[0]) : null;
}

export async function getUserById(id: string): Promise<User | null> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT * FROM users WHERE id = ?", [id]);
  return rows[0] ? rowToUser(rows[0]) : null;
}

export async function listClients(): Promise<User[]> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT * FROM users WHERE role = 'client' ORDER BY createdAt ASC");
  return rows.map(rowToUser);
}

export async function listAllUsers(): Promise<User[]> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT * FROM users ORDER BY createdAt ASC");
  return rows.map(rowToUser);
}

export async function getUserBySlug(slug: string): Promise<User | null> {
  const db = await getDb();
  const rows = queryAll(db, "SELECT * FROM users WHERE slug = ? AND slug != ''", [slug.trim().toLowerCase()]);
  return rows[0] ? rowToUser(rows[0]) : null;
}

/** First path segment of every other route — a client's slug can never
 * collide with one of these, or their public link would be swallowed by
 * that other page instead of reaching app/[clientSlug]/[formSlug]. */
const RESERVED_SLUGS = new Set([
  "f",
  "login",
  "logout",
  "dashboard",
  "admin",
  "account",
  "builder",
  "api",
  "_next",
  "uploads",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

function slugifyUserName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "client"
  );
}

/** Returns this account's own public-link slug, computing and persisting
 * one the first time it's needed (lazy backfill — same pattern
 * lib/formsStore.ts's readAll() already uses for orphaned ownerId, since a
 * globally-unique per-row value can't be expressed as a static ALTER TABLE
 * DEFAULT). Safe to call repeatedly — a user that already has a slug just
 * gets it back unchanged.
 *
 * Takes just the fields it needs (not the full User) so it accepts either
 * a User straight from the store or a PublicUser (e.g. from
 * getCurrentUser()/requireUser()) without the caller having to re-fetch. */
export async function getOrAssignUserSlug(user: {
  id: string;
  name: string;
  email: string;
  slug: string;
}): Promise<string> {
  if (user.slug) return user.slug;

  const db = await getDb();
  const taken = new Set(RESERVED_SLUGS);
  for (const row of queryAll(db, "SELECT slug FROM users WHERE slug != ''")) {
    taken.add(String(row.slug));
  }

  const base = slugifyUserName(user.name) || slugifyUserName(user.email.split("@")[0] ?? "") || "client";
  let slug = base;
  let suffix = 2;
  while (taken.has(slug)) {
    slug = `${base}-${suffix}`;
    suffix++;
  }

  db.run("UPDATE users SET slug = ? WHERE id = ?", [slug, user.id]);
  await persist(db);
  user.slug = slug;
  return slug;
}

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(user: User, password: string): Promise<boolean> {
  return bcrypt.compare(password, user.passwordHash);
}

function makeId(): string {
  return randomUUID();
}

export interface CreateUserInput {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  whatsappNumber?: string;
  catalogEnabled?: boolean;
  /** Defaults to "basic" (admin can change it right away in the Add Client
   * form) — irrelevant for role "admin", which always bypasses tier/feature
   * gating regardless of what's stored here. */
  tier?: ClientTier;
  /** Defaults to the chosen tier's preset form limit when omitted. */
  formLimit?: number;
  /** Defaults to the chosen tier's preset feature list when omitted. */
  enabledFeatures?: string[];
}

export async function createUser(input: CreateUserInput): Promise<User> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();

  const existing = await getUserByEmail(email);
  if (existing) {
    throw new Error("A user with that email already exists.");
  }

  const tier = input.tier ?? "basic";
  const preset = TIER_PRESETS[tier];

  const user: User = {
    id: makeId(),
    email,
    passwordHash: await hashPassword(input.password),
    name: input.name.trim() || email,
    role: input.role,
    whatsappNumber: input.whatsappNumber?.trim() ?? "",
    status: "active",
    createdAt: new Date().toISOString(),
    catalogEnabled: input.catalogEnabled ?? false,
    paypalMeUsername: "",
    payHereMerchantId: "",
    payHereMerchantSecret: "",
    payHereSandbox: true,
    bankTransferDetails: "",
    tier,
    formLimit: input.formLimit ?? preset.formLimit,
    enabledFeatures: input.enabledFeatures ?? preset.features,
    // Assigned lazily on first use (see getOrAssignUserSlug) rather than
    // here, so the uniqueness/reserved-word check only ever has to run in
    // one place.
    slug: "",
  };

  db.run(
    `INSERT INTO users (
       id, email, passwordHash, name, role, whatsappNumber, status, createdAt,
       catalogEnabled, paypalMeUsername, payHereMerchantId, payHereMerchantSecret, payHereSandbox, bankTransferDetails,
       tier, formLimit, enabledFeatures, slug
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      user.email,
      user.passwordHash,
      user.name,
      user.role,
      user.whatsappNumber,
      user.status,
      user.createdAt,
      user.catalogEnabled ? 1 : 0,
      user.paypalMeUsername,
      user.payHereMerchantId,
      user.payHereMerchantSecret,
      user.payHereSandbox ? 1 : 0,
      user.bankTransferDetails,
      user.tier,
      user.formLimit,
      JSON.stringify(user.enabledFeatures),
      user.slug,
    ]
  );
  await persist(db);

  return user;
}

export interface UpdateUserInput {
  name?: string;
  whatsappNumber?: string;
  status?: UserStatus;
  password?: string;
  /** Admin-only in practice (the account-settings API never forwards this
   * from a client's own request) — see requireAdminApi at the call site. */
  catalogEnabled?: boolean;
  paypalMeUsername?: string;
  payHereMerchantId?: string;
  /** Write-only, same handling as `password`: an empty/undefined value
   * leaves whatever secret is already stored untouched rather than
   * clearing it — a client re-saving their PayPal username shouldn't
   * accidentally wipe out their PayHere secret in the same request. */
  payHereMerchantSecret?: string;
  payHereSandbox?: boolean;
  bankTransferDetails?: string;
  /** Admin-only, same as catalogEnabled — set from the admin panel's Plan
   * section (app/admin/AdminClients.tsx). */
  tier?: ClientTier;
  formLimit?: number;
  enabledFeatures?: string[];
}

export async function updateUser(id: string, patch: UpdateUserInput): Promise<User | null> {
  const db = await getDb();
  const existing = await getUserById(id);
  if (!existing) return null;

  const next: User = {
    ...existing,
    name: patch.name?.trim() || existing.name,
    whatsappNumber: patch.whatsappNumber !== undefined ? patch.whatsappNumber.trim() : existing.whatsappNumber,
    status: patch.status ?? existing.status,
    passwordHash: patch.password ? await hashPassword(patch.password) : existing.passwordHash,
    catalogEnabled: patch.catalogEnabled ?? existing.catalogEnabled,
    paypalMeUsername: patch.paypalMeUsername !== undefined ? patch.paypalMeUsername.trim() : existing.paypalMeUsername,
    payHereMerchantId:
      patch.payHereMerchantId !== undefined ? patch.payHereMerchantId.trim() : existing.payHereMerchantId,
    payHereMerchantSecret: patch.payHereMerchantSecret ? patch.payHereMerchantSecret.trim() : existing.payHereMerchantSecret,
    payHereSandbox: patch.payHereSandbox ?? existing.payHereSandbox,
    bankTransferDetails:
      patch.bankTransferDetails !== undefined ? patch.bankTransferDetails : existing.bankTransferDetails,
    tier: patch.tier ?? existing.tier,
    formLimit: patch.formLimit ?? existing.formLimit,
    enabledFeatures: patch.enabledFeatures ?? existing.enabledFeatures,
  };

  db.run(
    `UPDATE users SET
       name = ?, whatsappNumber = ?, status = ?, passwordHash = ?,
       catalogEnabled = ?, paypalMeUsername = ?, payHereMerchantId = ?, payHereMerchantSecret = ?,
       payHereSandbox = ?, bankTransferDetails = ?, tier = ?, formLimit = ?, enabledFeatures = ?
     WHERE id = ?`,
    [
      next.name,
      next.whatsappNumber,
      next.status,
      next.passwordHash,
      next.catalogEnabled ? 1 : 0,
      next.paypalMeUsername,
      next.payHereMerchantId,
      next.payHereMerchantSecret,
      next.payHereSandbox ? 1 : 0,
      next.bankTransferDetails,
      next.tier,
      next.formLimit,
      JSON.stringify(next.enabledFeatures),
      id,
    ]
  );
  await persist(db);

  return next;
}

export async function deleteUser(id: string): Promise<boolean> {
  const db = await getDb();
  const existing = await getUserById(id);
  if (!existing) return false;

  db.run("DELETE FROM users WHERE id = ?", [id]);
  await persist(db);
  return true;
}

/**
 * First-run setup: if the database has no users at all yet, create the
 * one admin account from ADMIN_EMAIL / ADMIN_PASSWORD environment
 * variables. Only called from the login route (right before checking
 * credentials) — deliberately NOT from the general getCurrentUser() check
 * every page runs, because Next.js tries rendering every page once at
 * build time to decide whether it can be pre-built as static HTML, and
 * runs everything up to (but not including) the first cookie/session
 * read for real while doing that. A database write sitting in that path
 * would — and once did — run for real during the build, more than once,
 * which is how two attempts raced to create the same admin account and
 * failed the whole build. Keeping this out of the common path means it
 * only ever runs when someone actually submits the login form.
 */
export async function ensureBootstrapAdmin(): Promise<void> {
  const existing = await countUsers();
  if (existing > 0) return;

  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    // Nothing to do — the login page will explain that these need to be
    // set. We deliberately don't fall back to a hardcoded default
    // password for a publicly-reachable app.
    return;
  }

  try {
    await createUser({ email, password, name: "Admin", role: "admin" });
  } catch (err) {
    // Two near-simultaneous first logins could both pass the countUsers()
    // check above before either has inserted anything. Whichever loses
    // that race hits a duplicate-email error here — harmless, since the
    // other one succeeded at creating the same admin account a moment
    // earlier. Anything else is a real problem and should still surface.
    const isDuplicateEmail = err instanceof Error && /already exists/i.test(err.message);
    if (!isDuplicateEmail) throw err;
  }
}
