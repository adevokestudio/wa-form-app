"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { publicFormPath } from "@/lib/publicFormUrl";

/** Shared top bar for every /builder/[slug]/* page — Build / Share /
 * Responses on the left (matching each to its own route so the browser
 * back button and direct links work), Open + Settings on the right.
 * Catalogue / Orders only appear when the form's owning account has the
 * premium WhatsApp Catalogue/Cart feature switched on. */
export default function TopNav({
  slug,
  formName,
  catalogEnabled = false,
  catalogActiveOnForm = false,
  hasAppointmentField = false,
  clientSlug = null,
}: {
  slug: string;
  formName: string;
  catalogEnabled?: boolean;
  /** Whether THIS form's own Catalogue toggle (Settings → Catalogue) is
   * switched on — not just the account-level feature. The Catalogue tab
   * itself always shows once the account has the feature (so there's
   * somewhere to go turn it on); Orders only shows once the form's own
   * catalogue is actually active, since there's nothing to manage there
   * before that. */
  catalogActiveOnForm?: boolean;
  /** Whether this form has at least one "appointment" field — shows the
   * Appointments tab (unlike Catalogue/Orders, this isn't an account-level
   * switch; any form can use the field type it's entitled to). */
  hasAppointmentField?: boolean;
  /** The form owner's own slug — builds the "Open ↗" link as the canonical
   * /<client-slug>/<form-slug> path; falls back to /f/<slug> when the
   * owner couldn't be resolved (shouldn't normally happen). */
  clientSlug?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const base = `/builder/${slug}`;

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const tabs = [
    { href: base, label: "Build", match: (p: string) => p === base },
    { href: `${base}/share`, label: "Share", match: (p: string) => p === `${base}/share` },
    { href: `${base}/responses`, label: "Responses", match: (p: string) => p === `${base}/responses` },
    ...(catalogEnabled
      ? [{ href: `${base}/catalog`, label: "Catalogue", match: (p: string) => p === `${base}/catalog` }]
      : []),
    ...(catalogEnabled && catalogActiveOnForm
      ? [{ href: `${base}/orders`, label: "Orders", match: (p: string) => p === `${base}/orders` }]
      : []),
    ...(hasAppointmentField
      ? [{ href: `${base}/appointments`, label: "Appointments", match: (p: string) => p === `${base}/appointments` }]
      : []),
  ];

  const isSettings = pathname === `${base}/settings`;

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2">
        <div className="flex items-center gap-3 overflow-hidden">
          <Link href="/dashboard" aria-label="Back to dashboard" className="text-gray-400 hover:text-gray-600">
            ←
          </Link>
          <h1 className="truncate text-sm font-semibold text-gray-900">{formName}</h1>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={publicFormPath(clientSlug, slug)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:border-gray-400"
          >
            Open ↗
          </a>
          <Link
            href={`${base}/settings`}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
              isSettings
                ? "border-green-600 text-green-700"
                : "border-gray-300 text-gray-700 hover:border-gray-400"
            }`}
          >
            Settings
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:border-gray-400 disabled:opacity-60"
          >
            {loggingOut ? "…" : "Log out"}
          </button>
        </div>
      </div>
      <nav className="mx-auto flex max-w-5xl gap-1 px-4">
        {tabs.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                active ? "border-green-600 text-green-700" : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
