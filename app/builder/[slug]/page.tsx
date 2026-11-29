import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { allowedFieldTypes, hasConditionalLogic } from "@/lib/features";
import { getForm } from "@/lib/formsStore";
import { getUserById } from "@/lib/usersStore";
import Builder, { type BuilderEntitlements } from "./Builder";

export default async function BuilderPage({
  params,
}: PageProps<"/builder/[slug]">) {
  const { slug } = await params;
  const form = await getForm(slug);

  if (!form) {
    notFound();
  }

  // An admin always gets the full field-type palette and every builder
  // feature, regardless of what the form's owning client is entitled to —
  // the entitlement limits are a "client-side" restriction (see
  // lib/features.ts), not a cap on what staff can do while building or
  // demoing a client's form. A client editing their own form is limited to
  // their own account's enabledFeatures.
  const viewer = await getCurrentUser();
  const isAdmin = viewer?.role === "admin";
  const owner = !isAdmin && form.ownerId ? await getUserById(form.ownerId) : null;

  let entitlements: BuilderEntitlements;
  if (isAdmin) {
    entitlements = { allFieldTypes: true, conditionalLogic: true };
  } else {
    entitlements = {
      allFieldTypes: false,
      fieldTypes: allowedFieldTypes(owner?.enabledFeatures ?? []),
      conditionalLogic: hasConditionalLogic(owner?.enabledFeatures ?? []),
    };
  }

  return <Builder initialForm={form} entitlements={entitlements} />;
}
