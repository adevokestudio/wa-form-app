import { notFound } from "next/navigation";
import { getForm } from "@/lib/formsStore";
import { getOrAssignUserSlug, getUserById } from "@/lib/usersStore";
import SettingsShell from "./SettingsShell";

export default async function SettingsPage({
  params,
}: PageProps<"/builder/[slug]/settings">) {
  const { slug } = await params;
  const form = await getForm(slug);

  if (!form) {
    notFound();
  }

  const owner = form.ownerId ? await getUserById(form.ownerId) : null;
  const clientSlug = owner ? await getOrAssignUserSlug(owner) : null;

  return <SettingsShell initialForm={form} clientSlug={clientSlug} />;
}
