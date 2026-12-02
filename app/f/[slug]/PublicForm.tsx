import type { Metadata } from "next";
import { DEFAULT_APPOINTMENT_SCHEDULE, type CatalogPaymentMethod, type FormDefinition } from "@/lib/formSchema";
import { computeAppointmentAvailability, type AppointmentDaySlots } from "@/lib/bookingsStore";
import { getUserById } from "@/lib/usersStore";
import Catalog from "./Catalog";
import DynamicForm from "./DynamicForm";

/**
 * The actual public, respondent-facing form — shared by both
 * app/f/[slug]/page.tsx (the legacy path, now a redirect) and
 * app/[clientSlug]/[formSlug]/page.tsx (the canonical path, built around
 * the owning client's own name instead of the generic "f"). Keeping the
 * real rendering in one place means the two routes can never drift apart.
 */

/** Settings → SEO, wired for real: title/description/robots come from the
 * form owner's SEO settings rather than being hardcoded or ignored. Takes
 * the already-fetched form rather than re-fetching by slug, since both
 * callers already have it in hand. */
export function publicFormMetadata(form: FormDefinition): Metadata {
  const seo = form.seo ?? {};
  return {
    title: seo.metaTitle?.trim() || form.name,
    description: seo.metaDescription?.trim() || undefined,
    robots: seo.indexable ? undefined : { index: false, follow: false },
    openGraph: seo.metaImageUrl ? { images: [seo.metaImageUrl] } : undefined,
  };
}

export async function PublicForm({ form }: { form: FormDefinition }) {
  if (form.enabled === false) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-gray-50 px-4 text-center">
        <h1 className="text-xl font-semibold text-gray-900">This form isn&apos;t accepting responses</h1>
        <p className="text-sm text-gray-500">Check back later, or contact whoever shared this link with you.</p>
      </main>
    );
  }

  // The "appointment" field type: real schedule math against actual
  // booking records (see lib/bookingsStore.ts) instead of guessed text.
  const appointmentAvailability: Record<string, AppointmentDaySlots[]> = {};
  for (const field of form.fields) {
    if (field.type === "appointment") {
      appointmentAvailability[field.id] = await computeAppointmentAvailability(
        form.slug,
        field.id,
        field.appointmentSchedule ?? DEFAULT_APPOINTMENT_SCHEDULE
      );
    }
  }

  // Catalogue/Cart (premium): only actually shows up when the owning
  // account still has the feature switched on AND has the payment methods
  // it was configured with — re-checked here (not just trusted from the
  // form's own saved settings) in case an admin later turns the feature
  // off, or the client removes a payment method's details, after a form
  // was already set up to offer it.
  const owner = form.ownerId ? await getUserById(form.ownerId) : null;
  const activeProducts = form.catalog?.products.filter((p) => p.active) ?? [];
  const showCatalog = Boolean(form.catalog?.enabled && owner?.catalogEnabled && activeProducts.length > 0);

  const offeredPaymentMethods: CatalogPaymentMethod[] =
    showCatalog && owner
      ? (form.catalog?.paymentMethods ?? []).filter((method) => {
          if (method === "cod") return true;
          if (method === "paypal") return Boolean(owner.paypalMeUsername);
          if (method === "payhere") return Boolean(owner.payHereMerchantId) && Boolean(owner.payHereMerchantSecret);
          if (method === "bank_transfer") return Boolean(owner.bankTransferDetails);
          return false;
        })
      : [];

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-gray-50 px-4 py-16">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-gray-900">{form.name}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {showCatalog
            ? "Add items to your cart, then check out below."
            : "Fill this in and it'll open WhatsApp with your message ready to send."}
        </p>
      </div>

      {showCatalog && offeredPaymentMethods.length > 0 && (
        <Catalog
          formSlug={form.slug}
          currency={form.catalog?.currency || "LKR"}
          products={activeProducts}
          paymentMethods={offeredPaymentMethods}
        />
      )}

      {/* The Catalogue's own "Place order" flow is a complete checkout on
       * its own (name/phone/address/payment, posted to /api/orders) — it
       * doesn't read anything from the regular field list below. Showing
       * the plain form's fields and its own "Send via WhatsApp" button
       * underneath a catalogue just duplicates that with nothing useful
       * left to submit (most catalogue forms have only the decorative
       * Title field createCatalogForm starts them with), so it's skipped
       * whenever the catalogue is the one actually showing. A form whose
       * catalogue isn't currently showing (e.g. no payment method is set
       * up yet) still gets its regular fields rendered as a fallback. */}
      {!showCatalog && (
        <DynamicForm
          formSlug={form.slug}
          formName={form.name}
          destinationNumber={form.whatsappNumber}
          fields={form.fields}
          routingRules={form.routingRules}
          showQrFallback={form.showQrFallback ?? true}
          appointmentAvailability={appointmentAvailability}
          submitButtonText={form.submitButtonText}
        />
      )}
    </main>
  );
}
