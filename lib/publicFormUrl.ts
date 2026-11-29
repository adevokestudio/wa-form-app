/**
 * Builds the public, respondent-facing link for a form — previously always
 * `/f/<form-slug>`, now `/<client-slug>/<form-slug>` once the owning
 * account has a slug (see getOrAssignUserSlug in lib/usersStore.ts). The
 * old `/f/<form-slug>` path still works — app/f/[slug]/page.tsx redirects
 * it to this same path — so anything already sharing/printing an old link
 * keeps working.
 */
export function publicFormPath(ownerSlug: string | null | undefined, formSlug: string): string {
  if (!ownerSlug) return `/f/${formSlug}`;
  return `/${ownerSlug}/${formSlug}`;
}
