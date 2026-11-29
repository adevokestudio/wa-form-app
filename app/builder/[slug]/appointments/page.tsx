import { notFound } from "next/navigation";
import { listBookingsForForm } from "@/lib/bookingsStore";
import { getForm } from "@/lib/formsStore";
import AppointmentsTable from "./AppointmentsTable";

export default async function AppointmentsPage({
  params,
}: PageProps<"/builder/[slug]/appointments">) {
  const { slug } = await params;
  const form = await getForm(slug);
  if (!form) notFound();

  const bookings = (await listBookingsForForm(slug)).filter((b) => b.kind === "appointment");
  // Newest first.
  bookings.reverse();

  return <AppointmentsTable bookings={bookings} />;
}
