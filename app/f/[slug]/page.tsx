import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getForm } from "@/lib/formsStore";
import { publicFormPath } from "@/lib/publicFormUrl";
import { getOrAssignUserSlug, getUserById } from "@/lib/usersStore";
import { PublicForm, publicFormMetadata } from "./PublicForm";

/**
 * Legacy public-form route. The canonical public link is now
 * /<client-slug>/<form-slug> (app/[clientSlug]/[formSlug]/page.tsx) — this
 * route is kept, not deleted, and permanently redirects to that path so
 * links already shared, printed, or bookmarked under the old "/f/" prefix
 * keep working, including in-flight PayHere return/cancel URLs (the query
 * string is preserved through the redirect).
 */

export async function generateMetadata({
  params,
}: PageProps<"/f/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const form = await getForm(slug);
  return form ? publicFormMetadata(form) : {};
}

export default async function LegacyPublicFormPage({
  params,
  searchParams,
}: PageProps<"/f/[slug]">) {
  const { slug } = await params;
  const form = await getForm(slug);

  if (!form) {
    notFound();
  }

  const owner = form.ownerId ? await getUserById(form.ownerId) : null;
  if (owner) {
    const ownerSlug = await getOrAssignUserSlug(owner);

    const resolvedSearchParams = await searchParams;
    const query = new URLSearchParams();
    for (const [key, raw] of Object.entries(resolvedSearchParams ?? {})) {
      if (Array.isArray(raw)) {
        for (const v of raw) query.append(key, v);
      } else if (raw !== undefined) {
        query.append(key, raw);
      }
    }
    const qs = query.toString();

    redirect(`${publicFormPath(ownerSlug, form.slug)}${qs ? `?${qs}` : ""}`);
  }

  // No owner to resolve a client slug from — shouldn't normally happen
  // (lib/formsStore.ts folds ownerless forms into the admin account the
  // first time it loads), but render the form directly here rather than
  // redirect somewhere that can't be built.
  return <PublicForm form={form} />;
}
