/**
 * The field types the drag-and-drop builder supports.
 *
 * "Basic" set (from the plan doc, minus Address/Location pin which still
 * need a maps library): text, choice, checkbox, dropdown, number, rating,
 * date, email, phone, title, image, video.
 *
 * "Advanced" set: file, voice, signature, booking, calculation, quote,
 * payment — each maps to one row of the plan doc's Advanced table.
 *
 * "image" and "video" are dedicated media-answer types alongside the
 * generic "file" (Advanced) — same underlying upload mechanism, just
 * scoped to one media kind and surfaced in Basic since attaching a photo or
 * clip is common enough not to need the Advanced tab.
 */
export type FieldType =
  | "text"
  | "paragraph"
  | "choice"
  | "checkbox"
  | "dropdown"
  | "number"
  | "rating"
  | "date"
  | "email"
  | "phone"
  | "title"
  | "image"
  | "video"
  | "file"
  | "voice"
  | "signature"
  | "booking"
  | "appointment"
  | "calculation"
  | "quote"
  | "payment";

export interface FieldTypeMeta {
  type: FieldType;
  label: string;
  /** Short one-line description shown on its "add a field" card in the
   * builder (Basic and Advanced tabs render these the same way). */
  description: string;
  hasOptions: boolean;
  isAnswerField: boolean; // false for "title", which is display-only
  advanced?: boolean;
}

export const FIELD_TYPES: FieldTypeMeta[] = [
  {
    type: "text",
    label: "Text Input",
    description: "A single-line text answer.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "paragraph",
    label: "Paragraph",
    description: "A multi-line paragraph answer for longer responses.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "choice",
    label: "Multiple Choice",
    description: "Respondent picks one option from a list.",
    hasOptions: true,
    isAnswerField: true,
  },
  {
    type: "checkbox",
    label: "Checkbox",
    description: "Respondent picks any number of options.",
    hasOptions: true,
    isAnswerField: true,
  },
  {
    type: "dropdown",
    label: "Dropdown",
    description: "Respondent picks one option from a dropdown.",
    hasOptions: true,
    isAnswerField: true,
  },
  {
    type: "number",
    label: "Number",
    description: "Collects a numeric answer.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "rating",
    label: "Rating",
    description: "A star rating scale.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "date",
    label: "Date",
    description: "Collects a date.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "email",
    label: "Email",
    description: "Collects an email address.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "phone",
    label: "Phone",
    description: "Collects a phone number.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "title",
    label: "Title / Heading",
    description: "A heading or section title — no answer collected.",
    hasOptions: false,
    isAnswerField: false,
  },
  {
    type: "image",
    label: "Image",
    description: "Lets the respondent attach a photo as their answer.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "video",
    label: "Video",
    description: "Lets the respondent attach a short video clip as their answer.",
    hasOptions: false,
    isAnswerField: true,
  },
  {
    type: "file",
    label: "File Upload",
    description: "Lets the respondent attach a file or photo as their answer.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "voice",
    label: "Voice Note",
    description: "Lets the respondent record and attach a short voice note.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "signature",
    label: "E-Signature",
    description: "Draw a signature for waivers and consent forms.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "booking",
    label: "Booking",
    description: "Check-in/check-out dates (nights auto-calculated), rooms, adults and children — for a stay or reservation.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "appointment",
    label: "Appointment",
    description: "Respondent picks a date and time from a real schedule you set — slots fill up automatically as they're booked.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "calculation",
    label: "Calculation",
    description: "Computes a value from other fields (e.g. nights × rate).",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "quote",
    label: "Live Quote Calculator",
    description: "Like Calculation, styled as a prominent running total with a currency prefix.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
  {
    type: "payment",
    label: "Payment Link",
    description: "Attach a Stripe/PayHere payment link, optionally with the amount appended.",
    hasOptions: false,
    isAnswerField: true,
    advanced: true,
  },
];

/** Field types where a sample-format placeholder actually helps (plain
 * single-value text inputs) — not choice/checkbox/dropdown (options speak
 * for themselves), not date/rating (native picker / stars need no hint),
 * and not the upload/signature/formula/payment Advanced types. A new field
 * of one of these types is pre-filled from DEFAULT_PLACEHOLDERS below, and
 * the builder only shows a "Placeholder" input for these types. */
export const PLACEHOLDER_FIELD_TYPES: FieldType[] = ["text", "paragraph", "number", "email", "phone"];

/** Default "input guide" shown greyed-out inside the field until the
 * respondent starts typing — e.g. "Name" shows "John Doe" so it's obvious
 * what format is expected. Only a starting point: the builder lets each one
 * be edited or cleared per field via FormField.placeholder, which always
 * wins over this default when set. */
export const DEFAULT_PLACEHOLDERS: Partial<Record<FieldType, string>> = {
  text: "John Doe",
  paragraph: "Type your message here…",
  number: "e.g. 2",
  email: "name@example.com",
  phone: "07X XXX XXXX",
};

export type ConditionOperator = "equals" | "not_equals" | "contains";

/** Shows this field only when another field's answer matches. Powers
 * Conditional Logic. */
export interface FieldCondition {
  fieldId: string;
  operator: ConditionOperator;
  value: string;
}

/** Config for the "appointment" field type — a real weekly schedule rather
 * than hand-typed slot labels. Deliberately simple for a first version: one
 * shared schedule (no per-staff calendars), the server's own timezone, and
 * a plain "days ahead" horizon instead of a full calendar UI. */
export interface AppointmentSchedule {
  /** Which weekdays this is bookable on, 0 = Sunday .. 6 = Saturday. */
  daysOfWeek: number[];
  /** "09:00", 24-hour. */
  startTime: string;
  /** "17:00", 24-hour — the last slot starts strictly before this. */
  endTime: string;
  /** Length of one slot, in minutes. */
  slotMinutes: number;
  /** How many separate bookings one slot can hold at once. Most
   * businesses want 1 (one appointment at a time); a higher number suits
   * e.g. a class or group session. */
  capacityPerSlot: number;
  /** How many days ahead this is open for booking. */
  horizonDays: number;
}

export const DEFAULT_APPOINTMENT_SCHEDULE: AppointmentSchedule = {
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: "09:00",
  endTime: "17:00",
  slotMinutes: 30,
  capacityPerSlot: 1,
  horizonDays: 30,
};

/** Config for the "booking" field type — just the upper bound each stepper
 * (Rooms / Adults / Add Kids) can reach. Kept deliberately small, matching
 * the Appointment schedule's "simple first version" philosophy — no
 * per-field child age-range override yet (fixed at 0–17, see
 * lib/bookingField.ts). Falls back to DEFAULT_BOOKING_CONFIG when unset
 * (e.g. a field added before this was configurable). */
export interface BookingConfig {
  /** Highest value the Rooms stepper can reach. */
  maxRooms: number;
  /** Highest value the Adults stepper can reach. */
  maxAdults: number;
  /** Most children that can be added via "Add Kids". */
  maxKids: number;
}

export const DEFAULT_BOOKING_CONFIG: BookingConfig = {
  maxRooms: 10,
  maxAdults: 10,
  maxKids: 6,
};

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  /** A short optional line shown under the label on the public form — e.g.
   * "Include your order number if you have one." Entirely optional: most
   * fields won't have one, and leaving it blank shows nothing extra. */
  description?: string;
  required?: boolean;
  placeholder?: string;
  /** Choices for choice / checkbox / dropdown fields. */
  options?: string[];
  /** Conditional Logic: hide this field unless the condition matches. */
  condition?: FieldCondition;
  /** For "calculation" / "quote": an expression like "{f1} * {f2}",
   * referencing other fields by id. See lib/formula.ts. */
  formula?: string;
  /** For "quote": a currency prefix shown before the computed total, e.g. "Rs. ". */
  currencyPrefix?: string;
  /** For "payment": the payment link URL (a Stripe/PayHere payment link
   * created in their dashboard — no API keys needed here). */
  paymentUrl?: string;
  /** For "payment": optionally append "?amount=<value>" from a
   * calculation/quote field's live value. */
  appendAmountFromFieldId?: string;
  /** For "appointment": the weekly schedule this field books against.
   * Falls back to DEFAULT_APPOINTMENT_SCHEDULE when unset (e.g. a field
   * added before this was configured). */
  appointmentSchedule?: AppointmentSchedule;
  /** For "booking": upper bounds for the Rooms/Adults/Add Kids steppers.
   * Falls back to DEFAULT_BOOKING_CONFIG when unset. */
  bookingConfig?: BookingConfig;
}

/** Conditional WhatsApp Routing: send to a different number when a rule
 * matches, evaluated top to bottom; the form's own whatsappNumber is the
 * fallback when nothing matches. */
export interface RoutingRule {
  id: string;
  fieldId: string;
  operator: ConditionOperator;
  value: string;
  whatsappNumber: string;
}

/**
 * Post-submission integrations — these act on a response after it's
 * captured, rather than collecting part of the answer (see the
 * "Integrations (Advanced tab)" section of the plan doc). Google Sheet is
 * the first one wired up; Webhook / Google Analytics / Meta Pixel are
 * captured in the plan but not built yet.
 */
export interface FormIntegrations {
  googleSheet?: {
    enabled: boolean;
    /** The Apps Script Web App URL the user deploys on their own Sheet. */
    webAppUrl: string;
  };
}

/** Settings → SEO: real, wired into the public form page's <head> via
 * generateMetadata — not a stub. */
export interface FormSeoSettings {
  /** Whether search engines are allowed to index this form. Defaults to
   * false (most WhatsApp forms are shared via direct link, not search). */
  indexable?: boolean;
  metaTitle?: string;
  metaDescription?: string;
  /** An absolute or root-relative image URL used for social/link previews. */
  metaImageUrl?: string;
}

/** Settings → Notifications: not built yet (would need a WhatsApp Business
 * API integration for outbound messages, and an email provider) — the
 * toggles save their state but the panel is presented as "Coming soon" in
 * the UI so this isn't overstated. */
export interface FormNotificationSettings {
  whatsapp?: boolean;
  email?: boolean;
}

/** Settings → Team: which destination-number strategy is active. "single"
 * uses the form's whatsappNumber for everyone; "conditional" uses
 * routingRules (Conditional WhatsApp Routing, already built); "distribute"
 * (round-robin across a team) isn't built yet. */
export type TeamMode = "single" | "distribute" | "conditional";

/** One pickable attribute for a product — e.g. "Size" with options
 * ["Small", "Medium", "Large"], or "Colour" with ["Red", "Yellow"]. A
 * product with variant groups needs one option from each group chosen
 * before it can be added to the cart (see app/f/[slug]/Catalog.tsx); every
 * combination shares the product's one price — this is a selector, not
 * per-variant pricing or stock tracking. */
export interface CatalogVariantGroup {
  id: string;
  name: string;
  options: string[];
}

export function makeVariantGroupId(): string {
  return `vg_${Math.random().toString(36).slice(2, 10)}`;
}

/** One item in a form's WhatsApp Catalogue/Cart (the premium shopping-cart
 * feature — see lib/ordersStore.ts for the order side of it). */
export interface CatalogProduct {
  id: string;
  name: string;
  description?: string;
  /** Always in `catalog.currency` — a product doesn't carry its own. */
  price: number;
  imageUrl?: string;
  /** Hides it from the public catalogue without losing it / its past
   * orders — same "soft disable" pattern as FormDefinition.enabled. */
  active: boolean;
  /** Optional variant option groups (e.g. Size, Colour) — when set and
   * non-empty, a respondent must choose one option from every group before
   * adding this product to their cart (e.g. a clothing item's Size +
   * Colour). Left unset/empty, the product behaves exactly as before
   * (plain quantity stepper, no selection step). */
  variantGroups?: CatalogVariantGroup[];
}

export type CatalogPaymentMethod = "paypal" | "payhere" | "cod" | "bank_transfer";

/** Settings → Catalogue (only reachable at all when the owning client's
 * account has the feature switched on by an admin — see User.catalogEnabled
 * in lib/usersStore.ts). Turns a form into a product catalogue with a cart
 * and checkout, alongside (not instead of) its regular fields. */
export interface CatalogSettings {
  enabled: boolean;
  currency: string;
  products: CatalogProduct[];
  /** Which of the account's configured payment methods this particular
   * form offers at checkout — a subset of what the owner has actually set
   * up (see lib/usersStore.ts's payment fields); the public page further
   * filters this down to whichever are actually configured, in case the
   * owner removes a method's details after enabling it here. */
  paymentMethods: CatalogPaymentMethod[];
}

export function makeProductId(): string {
  return `prod_${Math.random().toString(36).slice(2, 10)}`;
}

/** Starting point for a brand-new catalogue — either one turned on inside
 * an existing form's Catalogue tab, or one created directly via the
 * dashboard's "+ New Catalogue" button (see createCatalogForm in
 * lib/formsStore.ts), which also flips `enabled` on immediately. */
export const DEFAULT_CATALOG_SETTINGS: CatalogSettings = {
  enabled: false,
  currency: "LKR",
  products: [],
  paymentMethods: ["cod"],
};

export interface FormDefinition {
  slug: string;
  name: string;
  /** The client account this form belongs to — scopes it to that client's
   * dashboard. Older forms created before multi-client accounts existed
   * don't have one on disk; formsStore migrates them to the admin account
   * the first time the store loads. */
  ownerId?: string;
  whatsappNumber: string;
  fields: FormField[];
  integrations?: FormIntegrations;
  /** Conditional WhatsApp Routing rules (Advanced tab / Settings → Team). */
  routingRules?: RoutingRule[];
  /** QR Handoff (Desktop Fallback): show a QR code linking to the wa.me
   * chat when WhatsApp doesn't open automatically. Defaults to true. */
  showQrFallback?: boolean;
  /** Settings → General: when false, the public form page shows a "not
   * accepting responses" state instead of the form. Defaults to true. */
  enabled?: boolean;
  /** Settings → General: label on the public form's submit button.
   * Defaults to "Send via WhatsApp". */
  submitButtonText?: string;
  seo?: FormSeoSettings;
  notifications?: FormNotificationSettings;
  teamMode?: TeamMode;
  /** Settings → Catalogue (premium feature, see CatalogSettings above). */
  catalog?: CatalogSettings;
}

export function fieldTypeMeta(type: FieldType): FieldTypeMeta {
  // The `?? ` fallback is defensive only — every FieldType has an entry
  // above — so it's found by type ("text") rather than array position,
  // which would silently break if FIELD_TYPES is ever reordered again.
  return FIELD_TYPES.find((f) => f.type === type) ?? FIELD_TYPES.find((f) => f.type === "text") ?? FIELD_TYPES[0];
}

export function makeFieldId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function makeRuleId(): string {
  return `rule_${Math.random().toString(36).slice(2, 10)}`;
}

/** Evaluates a single Conditional Logic / routing condition against the
 * current answer values (all compared as strings, case-insensitively for
 * "contains"). */
export function evaluateCondition(
  condition: { fieldId: string; operator: ConditionOperator; value: string },
  values: Record<string, string | string[] | undefined>
): boolean {
  const raw = values[condition.fieldId];
  const actual = Array.isArray(raw) ? raw.join(", ") : raw ?? "";

  switch (condition.operator) {
    case "equals":
      return actual.trim().toLowerCase() === condition.value.trim().toLowerCase();
    case "not_equals":
      return actual.trim().toLowerCase() !== condition.value.trim().toLowerCase();
    case "contains":
      return actual.toLowerCase().includes(condition.value.toLowerCase());
    default:
      return true;
  }
}
