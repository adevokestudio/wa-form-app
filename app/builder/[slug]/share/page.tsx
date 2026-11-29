import { notFound } from "next/navigation";
import { getForm } from "@/lib/formsStore";
import { getOrAssignUserSlug, getUserById } from "@/lib/usersStore";
import ShareView from "./ShareView";

export default async function SharePage({
  params,
}: PageProps<"/builder/[slug]/share">) {
  const { slug } = await params;
  const form = await getForm(slug);

  if (!form) {
    notFound();
  }

  const owner = form.ownerId ? await getUserById(form.ownerId) : null;
  const clientSlug = owner ? await getOrAssignUserSlug(owner) : null;

  return <ShareView slug={form.slug} clientSlug={clientSlug} enabled={form.enabled ?? true} />;
}
