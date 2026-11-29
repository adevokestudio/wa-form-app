import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getForm } from "@/lib/formsStore";
import { getUserBySlug } from "@/lib/usersStore";
import { PublicForm, publicFormMetadata } from "@/app/f/[slug]/PublicForm";

/**
 * The canonical public, respondent-facing form link:
 * whatsform.me/<client-slug>/<form-slug> — the client's own name instead of
 * the generic "f" (see lib/usersStore.ts's getOrAssignUserSlug). Form slugs
 * themselves stay globally unique and keyed exactly as before (every other
 * route — the builder, /api/forms/[slug]/..., submissions, orders — still
 * looks a form up the same way); this route only adds an owner check on
 * top, so a link can't be reused to reach a different client's form under
 * the wrong name.
 */

export async function generateMetadata({
  params,
}: PageProps<"/[clientSlug]/[formSlug]">): Promise<Metadata> {
  const { formSlug } = await params;
  const form = await getForm(formSlug);
  return form ? publicFormMetadata(form) : {};
}

export default async function ClientPublicFormPage({
  params,
}: PageProps<"/[clientSlug]/[formSlug]">) {
  const { clientSlug, formSlug } = await params;

  const owner = await getUserBySlug(clientSlug);
  if (!owner) notFound();

  const form = await getForm(formSlug);
  if (!form || form.ownerId !== owner.id) notFound();

  return <PublicForm form={form} />;
}
