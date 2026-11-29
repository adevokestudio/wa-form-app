"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CLIENT_TIERS,
  TIER_PRESETS,
  featureDefsByGroup,
  tierLabel,
  type ClientTier,
  type FeatureGroup,
} from "@/lib/features";
import type { PublicUser } from "@/lib/usersStore";

const GROUP_LABELS: Record<FeatureGroup, string> = {
  basic: "Basic",
  advanced: "Advanced",
  pro: "Pro",
};

export default function AdminClients({ initialClients }: { initialClients: PublicUser[] }) {
  const [clients, setClients] = useState(initialClients);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshFromServer() {
    const res = await fetch("/api/admin/clients");
    if (res.ok) {
      const data = await res.json();
      setClients(data.clients);
    }
  }

  async function handleDelete(client: PublicUser) {
    if (!window.confirm(`Delete ${client.name}? Their forms will stay, but they won't be able to log in.`)) return;
    const res = await fetch(`/api/admin/clients/${client.id}`, { method: "DELETE" });
    if (res.ok) setClients((prev) => prev.filter((c) => c.id !== client.id));
  }

  async function handleToggleStatus(client: PublicUser) {
    const nextStatus = client.status === "active" ? "disabled" : "active";
    const res = await fetch(`/api/admin/clients/${client.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setClients((prev) => prev.map((c) => (c.id === client.id ? { ...c, status: nextStatus } : c)));
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-gray-900">Clients</h1>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowAdd(true);
          }}
          className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
        >
          + Add client
        </button>
      </div>

      {clients.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No clients yet — add your first one to get started.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-400">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">WhatsApp number</th>
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="px-4 py-2 font-medium">Catalogue</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.id} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-3 font-medium text-gray-900">{client.name}</td>
                  <td className="px-4 py-3 text-gray-600">{client.email}</td>
                  <td className="px-4 py-3 text-gray-600">{client.whatsappNumber || "—"}</td>
                  <td className="px-4 py-3">
                    <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                      {tierLabel(client.tier)}
                    </span>
                    <span className="ml-1 text-xs text-gray-400">
                      {client.formLimit === 0 ? "unlimited forms" : `${client.formLimit} forms max`}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        client.catalogEnabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {client.catalogEnabled ? "On" : "Off"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        client.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {client.status === "active" ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3 text-sm">
                      <Link
                        href={`/dashboard?client=${client.id}`}
                        className="font-medium text-gray-700 hover:text-green-700"
                      >
                        View forms
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setEditing(client);
                        }}
                        className="font-medium text-gray-700 hover:text-green-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(client)}
                        className="font-medium text-gray-700 hover:text-green-700"
                      >
                        {client.status === "active" ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(client)}
                        className="font-medium text-red-600 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && (
        <AddClientModal
          onClose={() => setShowAdd(false)}
          onError={setError}
          onCreated={(client) => {
            setClients((prev) => [...prev, client]);
            setShowAdd(false);
          }}
        />
      )}

      {editing && (
        <EditClientModal
          client={editing}
          onClose={() => setEditing(null)}
          onError={setError}
          onSaved={async () => {
            setEditing(null);
            await refreshFromServer();
          }}
        />
      )}

      {error && (
        <p className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-md bg-red-600 px-4 py-2 text-sm text-white shadow-lg">
          {error}
        </p>
      )}
    </main>
  );
}

function AddClientModal({
  onClose,
  onCreated,
  onError,
}: {
  onClose: () => void;
  onCreated: (client: PublicUser) => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [catalogEnabled, setCatalogEnabled] = useState(false);
  const [tier, setTier] = useState<ClientTier>("basic");
  const [formLimit, setFormLimit] = useState(TIER_PRESETS.basic.formLimit);
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>(TIER_PRESETS.basic.features);
  const [saving, setSaving] = useState(false);

  function handleTierChange(nextTier: ClientTier) {
    setTier(nextTier);
    const preset = TIER_PRESETS[nextTier];
    setFormLimit(preset.formLimit);
    setEnabledFeatures(preset.features);
    if (nextTier !== "premium") setCatalogEnabled(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          whatsappNumber,
          catalogEnabled,
          tier,
          formLimit,
          enabledFeatures,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "Couldn't create that client.");
        return;
      }
      onCreated(data.client);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} maxWidth="max-w-lg">
      <form onSubmit={handleSubmit}>
        <h2 className="mb-4 text-sm font-semibold text-gray-900">Add a client</h2>
        <div className="flex flex-col gap-3">
          <Field label="Client / business name">
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ceylon Wild Safaris"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Login email">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.com"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Temporary password">
            <input
              required
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              minLength={8}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="WhatsApp number" hint="Used as the default number for this client's new forms.">
            <input
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="94771234567"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <PlanFields
            tier={tier}
            onTierChange={handleTierChange}
            formLimit={formLimit}
            onFormLimitChange={setFormLimit}
            enabledFeatures={enabledFeatures}
            onFeaturesChange={setEnabledFeatures}
            catalogEnabled={catalogEnabled}
            onCatalogChange={setCatalogEnabled}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
          >
            {saving ? "Creating…" : "Create client"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditClientModal({
  client,
  onClose,
  onSaved,
  onError,
}: {
  client: PublicUser;
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(client.name);
  const [whatsappNumber, setWhatsappNumber] = useState(client.whatsappNumber);
  const [newPassword, setNewPassword] = useState("");
  const [catalogEnabled, setCatalogEnabled] = useState(client.catalogEnabled);
  const [tier, setTier] = useState<ClientTier>(client.tier);
  const [formLimit, setFormLimit] = useState(client.formLimit);
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>(client.enabledFeatures);
  const [saving, setSaving] = useState(false);

  function handleTierChange(nextTier: ClientTier) {
    setTier(nextTier);
    const preset = TIER_PRESETS[nextTier];
    setFormLimit(preset.formLimit);
    setEnabledFeatures(preset.features);
    if (nextTier !== "premium") setCatalogEnabled(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          whatsappNumber,
          password: newPassword || undefined,
          catalogEnabled,
          tier,
          formLimit,
          enabledFeatures,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onError(data?.error || "Couldn't save those changes.");
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} maxWidth="max-w-lg">
      <form onSubmit={handleSubmit}>
        <h2 className="mb-1 text-sm font-semibold text-gray-900">Edit {client.name}</h2>
        <p className="mb-4 text-xs text-gray-400">{client.email}</p>
        <div className="flex flex-col gap-3">
          <Field label="Client / business name">
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="WhatsApp number">
            <input
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Reset password" hint="Leave blank to keep their current password.">
            <input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (optional)"
              minLength={8}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </Field>
          <PlanFields
            tier={tier}
            onTierChange={handleTierChange}
            formLimit={formLimit}
            onFormLimitChange={setFormLimit}
            enabledFeatures={enabledFeatures}
            onFeaturesChange={setEnabledFeatures}
            catalogEnabled={catalogEnabled}
            onCatalogChange={setCatalogEnabled}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The Plan section shown in both the Add and Edit client modals — tier
 * preset, form limit, and the Basic/Advanced/Pro feature checklist, plus
 * the Premium-only Catalogue switch. Picking a tier re-fills the limit and
 * feature list from its preset; the admin can still fine-tune every box
 * afterwards, which is how two clients on the same tier end up with
 * different bundles. */
function PlanFields({
  tier,
  onTierChange,
  formLimit,
  onFormLimitChange,
  enabledFeatures,
  onFeaturesChange,
  catalogEnabled,
  onCatalogChange,
}: {
  tier: ClientTier;
  onTierChange: (tier: ClientTier) => void;
  formLimit: number;
  onFormLimitChange: (limit: number) => void;
  enabledFeatures: string[];
  onFeaturesChange: (features: string[]) => void;
  catalogEnabled: boolean;
  onCatalogChange: (enabled: boolean) => void;
}) {
  const proAllowed = tier === "pro" || tier === "premium";
  const catalogAllowed = tier === "premium";

  function toggleFeature(id: string, checked: boolean) {
    onFeaturesChange(checked ? [...new Set([...enabledFeatures, id])] : enabledFeatures.filter((f) => f !== id));
  }

  return (
    <div className="flex flex-col gap-3 border-t border-gray-100 pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Plan</p>

      <div className="flex flex-wrap gap-3">
        <Field label="Tier">
          <select
            value={tier}
            onChange={(e) => onTierChange(e.target.value as ClientTier)}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm"
          >
            {CLIENT_TIERS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Form limit" hint="0 = unlimited">
          <input
            type="number"
            min={0}
            value={formLimit}
            onChange={(e) => onFormLimitChange(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </Field>
      </div>

      {(["basic", "advanced", "pro"] as FeatureGroup[]).map((group) => (
        <div key={group}>
          <p className="mb-1 text-xs font-medium text-gray-500">{GROUP_LABELS[group]}</p>
          <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2">
            {featureDefsByGroup(group).map((feature) => {
              const locked = group === "pro" && !proAllowed;
              return (
                <label
                  key={feature.id}
                  className={`flex items-center gap-1.5 text-xs ${locked ? "text-gray-300" : "text-gray-700"}`}
                  title={locked ? "Requires the Pro or Premium tier" : feature.description}
                >
                  <input
                    type="checkbox"
                    checked={enabledFeatures.includes(feature.id)}
                    disabled={locked}
                    onChange={(e) => toggleFeature(feature.id, e.target.checked)}
                  />
                  {feature.label}
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <label
        className={`flex items-start gap-2 text-sm ${catalogAllowed ? "" : "opacity-50"}`}
        title={catalogAllowed ? undefined : "Requires the Premium tier"}
      >
        <input
          type="checkbox"
          checked={catalogEnabled}
          disabled={!catalogAllowed}
          onChange={(e) => onCatalogChange(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium text-gray-700">WhatsApp Catalogue (Premium)</span>
          <br />
          <span className="text-xs text-gray-400">
            Lets this client build a product catalogue with a cart, and accept PayPal, PayHere, cash on delivery,
            or bank transfer at checkout.
          </span>
        </span>
      </label>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-gray-700">{label}</span>
      {children}
      {hint && <span className="text-xs text-gray-400">{hint}</span>}
    </label>
  );
}

function Modal({
  children,
  onClose,
  maxWidth = "max-w-sm",
}: {
  children: React.ReactNode;
  onClose: () => void;
  /** Tailwind max-width class — the client Add/Edit modals pass a wider
   * one since the Plan section (tier + a two-column feature checklist)
   * doesn't fit comfortably at the default width. */
  maxWidth?: string;
}) {
  // The scrolling lives on this outer layer, not on the flex-centered one
  // — centering a flex item while that same element also clips overflow
  // is a well-known trap (the content that overflows past the top edge
  // becomes unreachable, which is exactly what made the Create/Cancel
  // buttons unreachable on a short screen). Nesting the centering inside
  // a plain scrollable wrapper, with `min-h-full` rather than a fixed
  // height, keeps it centered for short content and lets everything —
  // including the buttons at the bottom — scroll into view otherwise.
  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-black/30">
      <div className="flex min-h-full items-center justify-center px-4 py-8">
        <div
          className={`w-full ${maxWidth} rounded-lg bg-white p-5 shadow-xl`}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
      <button type="button" aria-label="Close" onClick={onClose} className="fixed inset-0 -z-10" />
    </div>
  );
}
