import { NextRequest, NextResponse } from "next/server";
import { canAccessForm, getCurrentUser } from "@/lib/auth";
import { withApiError } from "@/lib/apiRoute";
import { duplicateForm, getForm, listForms } from "@/lib/formsStore";
import { getUserById } from "@/lib/usersStore";

export const POST = withApiError(async (
  _request: NextRequest,
  context: RouteContext<"/api/forms/[slug]/duplicate">
) => {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { slug } = await context.params;
  const existing = await getForm(slug);
  if (!existing || !canAccessForm(user, existing)) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  // Same form-limit rule as creating a new form outright — duplicating is
  // just another way to end up with one more form on the same account.
  if (existing.ownerId) {
    const owner = await getUserById(existing.ownerId);
    if (owner?.role === "client" && owner.formLimit > 0) {
      const count = (await listForms(existing.ownerId)).length;
      if (count >= owner.formLimit) {
        return NextResponse.json(
          {
            error: `This account's plan allows up to ${owner.formLimit} form${owner.formLimit === 1 ? "" : "s"}. Ask your admin to raise the limit to duplicate this one.`,
          },
          { status: 403 }
        );
      }
    }
  }

  const copy = await duplicateForm(slug);
  if (!copy) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, form: copy }, { status: 201 });
});
