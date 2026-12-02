import { requireUser } from "@/lib/auth";
import { listForms } from "@/lib/formsStore";
import { getOrAssignUserSlug, getUserById } from "@/lib/usersStore";
import Dashboard from "./Dashboard";

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const params = await searchParams;
  const clientId = typeof params?.client === "string" ? params.client : undefined;

  const viewingClient = user.role === "admin" && clientId ? await getUserById(clientId) : null;
  const owner = viewingClient ?? user;

  const forms = await listForms(owner.id);
  // Every form on this dashboard belongs to the same account, so one slug
  // (not a per-form lookup) is enough to build every "Open" link.
  const clientSlug = await getOrAssignUserSlug(owner);

  return (
    <Dashboard
      initialForms={forms}
      ownerQuery={viewingClient ? `?client=${viewingClient.id}` : ""}
      viewingClientName={viewingClient?.name}
      clientSlug={clientSlug}
      catalogEnabled={owner.catalogEnabled ?? false}
    />
  );
}
