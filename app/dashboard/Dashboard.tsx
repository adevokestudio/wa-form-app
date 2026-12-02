"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import type { FormDefinition } from "@/lib/formSchema";
import { publicFormPath } from "@/lib/publicFormUrl";

export default function Dashboard({
  initialForms,
  ownerQuery,
  viewingClientName,
  clientSlug,
  catalogEnabled = false,
}: {
  initialForms: FormDefinition[];
  /** "" for your own forms, or "?client=<id>" when an admin is managing a
   * specific client's dashboard — appended to the list/create endpoints. */
  ownerQuery: string;
  viewingClientName?: string;
  /** The slug of the account these forms belong to — every form here
   * shares the same owner, so this builds every card's public link. */
  clientSlug: string;
  /** Whether this account has the Catalogue feature switched on — same
   * gate as the builder's own Catalogue tab (see TopNav.tsx). Shows/hides
   * the "+ New Catalogue" button; the API re-checks this independently. */
  catalogEnabled?: boolean;
}) {
  const router = useRouter();
  const [forms, setForms] = useState(initialForms);
  const [createMode, setCreateMode] = useState<"form" | "catalog" | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [openMenuSlug, setOpenMenuSlug] = useState<string | null>(null);
  const [renamingSlug, setRenamingSlug] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  async function handleCreate() {
    if (!createMode) return;
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch(`/api/forms${ownerQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, asCatalog: createMode === "catalog" }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.form?.slug) {
        const mode = createMode;
        setCreateMode(null);
        setNewName("");
        router.push(mode === "catalog" ? `/builder/${data.form.slug}/catalog` : `/builder/${data.form.slug}`);
        return;
      }
      setCreateError(data?.error || "Couldn't create that — try again.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(slug: string) {
    setOpenMenuSlug(null);
    if (!window.confirm("Delete this form? This can't be undone.")) return;
    const res = await fetch(`/api/forms/${slug}`, { method: "DELETE" });
    if (res.ok) setForms((prev) => prev.filter((f) => f.slug !== slug));
  }

  async function handleDuplicate(slug: string) {
    setOpenMenuSlug(null);
    setToastError(null);
    const res = await fetch(`/api/forms/${slug}/duplicate`, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.form) {
      setForms((prev) => [...prev, data.form]);
    } else {
      setToastError(data?.error || "Couldn't duplicate that form — try again.");
    }
  }

  function startRename(form: FormDefinition) {
    setOpenMenuSlug(null);
    setRenamingSlug(form.slug);
    setRenameValue(form.name);
  }

  async function confirmRename() {
    if (!renamingSlug) return;
    const slug = renamingSlug;
    const name = renameValue.trim() || "Untitled form";
    setRenamingSlug(null);
    const res = await fetch(`/api/forms/${slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      setForms((prev) => prev.map((f) => (f.slug === slug ? { ...f, name } : f)));
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      {viewingClientName && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <span>
            You&apos;re managing forms for <strong>{viewingClientName}</strong>.
          </span>
          <Link href="/admin" className="font-medium underline hover:text-amber-900">
            Back to clients
          </Link>
        </div>
      )}

      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-gray-900">
          {viewingClientName ? `${viewingClientName}'s forms` : "Your forms"}
        </h1>
        <div className="flex gap-2">
          {catalogEnabled && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateMode("catalog");
              }}
              className="rounded-md border border-green-600 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-50"
            >
              + New Catalogue
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateMode("form");
            }}
            className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
          >
            + New Form
          </button>
        </div>
      </div>

      {forms.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No forms yet — create your first one to get started.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {forms.map((form) => (
            <FormCard
              key={form.slug}
              form={form}
              clientSlug={clientSlug}
              menuOpen={openMenuSlug === form.slug}
              onToggleMenu={() => setOpenMenuSlug((prev) => (prev === form.slug ? null : form.slug))}
              onCloseMenu={() => setOpenMenuSlug(null)}
              onDelete={() => handleDelete(form.slug)}
              onDuplicate={() => handleDuplicate(form.slug)}
              onRename={() => startRename(form)}
            />
          ))}
        </div>
      )}

      {createMode && (
        <Modal onClose={() => setCreateMode(null)}>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">
            {createMode === "catalog" ? "New catalogue" : "New form"}
          </h2>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">
              {createMode === "catalog" ? "Catalogue name" : "Form name"}
            </span>
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder={createMode === "catalog" ? "Mobile Accessories" : "Booking Enquiry"}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          {createMode === "catalog" && (
            <p className="mt-2 text-xs text-gray-500">
              This becomes the heading your customers see — you&apos;ll add products next.
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateMode(null)}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating}
              className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
            >
              {creating ? "Creating…" : "Create"}
            </button>
          </div>
          {createError && <p className="mt-2 text-xs text-red-600">{createError}</p>}
        </Modal>
      )}

      {renamingSlug && (
        <Modal onClose={() => setRenamingSlug(null)}>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Rename form</h2>
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && confirmRename()}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenamingSlug(null)}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmRename}
              className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700"
            >
              Save
            </button>
          </div>
        </Modal>
      )}

      {toastError && (
        <p className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-md bg-red-600 px-4 py-2 text-sm text-white shadow-lg">
          {toastError}
        </p>
      )}
    </main>
  );
}

function FormCard({
  form,
  clientSlug,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onDelete,
  onDuplicate,
  onRename,
}: {
  form: FormDefinition;
  clientSlug: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onRename: () => void;
}) {
  const path = publicFormPath(clientSlug, form.slug);
  return (
    <div className="relative rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-gray-900">{form.name}</h3>
          <a
            href={path}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gray-500 hover:text-green-700 hover:underline"
          >
            {path} ↗
          </a>
        </div>
        <button
          type="button"
          onClick={onToggleMenu}
          aria-label="Form actions"
          className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          ⋮
        </button>
      </div>

      {form.enabled === false && (
        <span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
          Disabled
        </span>
      )}

      <div className="mt-4 flex gap-4 text-sm">
        <Link href={`/builder/${form.slug}`} className="font-medium text-gray-700 hover:text-green-700">
          Edit
        </Link>
        <Link href={`/builder/${form.slug}/share`} className="font-medium text-gray-700 hover:text-green-700">
          Share
        </Link>
        <Link href={`/builder/${form.slug}/responses`} className="font-medium text-gray-700 hover:text-green-700">
          Responses
        </Link>
      </div>

      {menuOpen && (
        <div
          className="absolute right-3 top-10 z-10 w-40 rounded-md border border-gray-200 bg-white py-1 text-sm shadow-lg"
          onMouseLeave={onCloseMenu}
        >
          <Link
            href={`/builder/${form.slug}/settings`}
            className="block px-3 py-1.5 text-gray-700 hover:bg-gray-50"
            onClick={onCloseMenu}
          >
            Settings
          </Link>
          <button
            type="button"
            onClick={onDuplicate}
            className="block w-full px-3 py-1.5 text-left text-gray-700 hover:bg-gray-50"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={onRename}
            className="block w-full px-3 py-1.5 text-left text-gray-700 hover:bg-gray-50"
          >
            Rename
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="block w-full px-3 py-1.5 text-left text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  // See the matching comment on AdminClients.tsx's Modal — the scrolling
  // has to live on this outer layer, not on the flex-centered one, or
  // content taller than the screen clips unreachable rather than scrolls.
  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-black/30">
      <div className="flex min-h-full items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
          {children}
        </div>
      </div>
      <button type="button" aria-label="Close" onClick={onClose} className="fixed inset-0 -z-10" />
    </div>
  );
}
