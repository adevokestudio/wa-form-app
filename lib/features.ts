import type { FieldType } from "./formSchema";

/**
 * Client plan tiers — Free / Basic / Advanced / Pro / Premium. A tier is
 * just a convenient preset: picking one in the admin panel fills in a
 * starting set of features and a form limit, but every client's actual
 * entitlements are the individual features stored on their account
 * (`User.enabledFeatures`), which the admin can still fine-tune afterwards.
 * So two "Pro" clients can end up with different bundles if the admin
 * customizes one of them — that's intentional ("bundle features per
 * client"), not a bug.
 */
export type ClientTier = "free" | "basic" | "advanced" | "pro" | "premium";

export const CLIENT_TIERS: { value: ClientTier; label: string }[] = [
  { value: "free", label: "Free" },
  { value: "basic", label: "Basic" },
  { value: "advanced", label: "Advanced" },
  { value: "pro", label: "Pro" },
  { value: "premium", label: "Premium" },
];

export type FeatureGroup = "basic" | "advanced" | "pro";

export interface FeatureDef {
  id: string;
  label: string;
  description: string;
  group: FeatureGroup;
  /** Set when this feature is really "can this client add this one
   * drag-and-drop field type to a form" — lets the builder resolve the
   * palette from the same list instead of keeping a second one in sync. */
  fieldType?: FieldType;
}

/**
 * Every individually-toggleable client-side feature, grouped Basic /
 * Advanced / Pro. (The WhatsApp Catalogue/Cart is deliberately not in
 * here — it's the one Premium-only feature, and it already has its own
 * dedicated `catalogEnabled` switch wired through the whole app, so it
 * keeps using that rather than a parallel on/off flag here.)
 */
export const FEATURE_CATALOG: FeatureDef[] = [
  // --- Basic: the everyday question types. ---
  { id: "field:title", label: "Title / Heading", description: "A heading or section title.", group: "basic", fieldType: "title" },
  { id: "field:text", label: "Text Input", description: "A single-line text answer.", group: "basic", fieldType: "text" },
  { id: "field:paragraph", label: "Paragraph", description: "A multi-line paragraph answer.", group: "basic", fieldType: "paragraph" },
  { id: "field:choice", label: "Multiple Choice", description: "Pick one option from a list.", group: "basic", fieldType: "choice" },
  { id: "field:checkbox", label: "Checkbox", description: "Pick any number of options.", group: "basic", fieldType: "checkbox" },
  { id: "field:dropdown", label: "Dropdown", description: "Pick one option from a dropdown.", group: "basic", fieldType: "dropdown" },
  { id: "field:number", label: "Number", description: "A numeric answer.", group: "basic", fieldType: "number" },
  { id: "field:rating", label: "Rating", description: "A star rating scale.", group: "basic", fieldType: "rating" },
  { id: "field:date", label: "Date", description: "A date picker.", group: "basic", fieldType: "date" },
  { id: "field:email", label: "Email", description: "An email address.", group: "basic", fieldType: "email" },
  { id: "field:phone", label: "Phone", description: "A phone number.", group: "basic", fieldType: "phone" },
  { id: "field:image", label: "Image", description: "Attach a photo as the answer.", group: "basic", fieldType: "image" },
  { id: "field:video", label: "Video", description: "Attach a short video clip as the answer.", group: "basic", fieldType: "video" },

  // --- Advanced: richer answer types. ---
  { id: "field:file", label: "File Upload", description: "Attach any file as the answer.", group: "advanced", fieldType: "file" },
  { id: "field:voice", label: "Voice Note", description: "Record and attach a short voice note.", group: "advanced", fieldType: "voice" },
  { id: "field:signature", label: "E-Signature", description: "Draw a signature for waivers/consent.", group: "advanced", fieldType: "signature" },
  { id: "field:booking", label: "Booking", description: "Check-in/check-out, nights, rooms and guests — for a stay or reservation.", group: "advanced", fieldType: "booking" },
  { id: "field:appointment", label: "Appointment", description: "Pick a date and time from a real schedule you set.", group: "advanced", fieldType: "appointment" },
  { id: "field:calculation", label: "Calculation", description: "Compute a value from other fields.", group: "advanced", fieldType: "calculation" },
  { id: "field:quote", label: "Live Quote Calculator", description: "A running total with a currency prefix.", group: "advanced", fieldType: "quote" },
  { id: "field:payment", label: "Payment Link", description: "Attach a Stripe/PayHere payment link.", group: "advanced", fieldType: "payment" },

  // --- Pro: builder intelligence, not a field type on its own. ---
  {
    id: "conditionalLogic",
    label: "Conditional Logic",
    description: "Lets a client show or hide a question based on another field's answer (\"Show only if…\").",
    group: "pro",
  },
];

export function featureDefsByGroup(group: FeatureGroup): FeatureDef[] {
  return FEATURE_CATALOG.filter((f) => f.group === group);
}

export function fieldTypeFeatureId(type: FieldType): string {
  return `field:${type}`;
}

/** Every feature id that exists — used to "unlock everything" for
 * grandfathered accounts and for admin's own unrestricted view. */
export function allFeatureIds(): string[] {
  return FEATURE_CATALOG.map((f) => f.id);
}

/**
 * Tier presets — what picking a tier in the admin panel fills in. Each
 * preset's `features` list is cumulative (every tier includes everything
 * the one below it has) so upgrading a client always adds, never removes,
 * unless the admin deliberately unchecks something afterwards.
 */
const BASIC_FIELD_IDS = featureDefsByGroup("basic").map((f) => f.id);
const ADVANCED_FIELD_IDS = featureDefsByGroup("advanced").map((f) => f.id);
const PRO_IDS = featureDefsByGroup("pro").map((f) => f.id);

/** A trial-sized subset of Basic — enough to try the product, not the
 * whole Basic tab. */
const FREE_FIELD_IDS = [
  "field:title",
  "field:text",
  "field:choice",
  "field:email",
  "field:phone",
].filter((id) => BASIC_FIELD_IDS.includes(id));

export interface TierPreset {
  features: string[];
  /** Max forms the account can create; 0 means unlimited. */
  formLimit: number;
}

export const TIER_PRESETS: Record<ClientTier, TierPreset> = {
  free: { features: FREE_FIELD_IDS, formLimit: 1 },
  basic: { features: BASIC_FIELD_IDS, formLimit: 3 },
  advanced: { features: [...BASIC_FIELD_IDS, ...ADVANCED_FIELD_IDS], formLimit: 10 },
  pro: { features: [...BASIC_FIELD_IDS, ...ADVANCED_FIELD_IDS, ...PRO_IDS], formLimit: 25 },
  // Premium's own distinguishing feature is the WhatsApp Catalogue, which
  // rides on the separate catalogEnabled switch rather than this list —
  // feature-wise a Premium client otherwise has everything Pro has.
  premium: { features: [...BASIC_FIELD_IDS, ...ADVANCED_FIELD_IDS, ...PRO_IDS], formLimit: 0 },
};

export function tierLabel(tier: ClientTier): string {
  return CLIENT_TIERS.find((t) => t.value === tier)?.label ?? tier;
}

/** The field types a CLIENT (not an admin) is allowed to add to a form,
 * resolved from their account's `enabledFeatures`. Always includes "title"
 * implicitly isn't assumed — it only appears if "field:title" is enabled,
 * same as every other field, so a fully-locked-down Free account can still
 * be given exactly the handful it's meant to have. */
export function allowedFieldTypes(enabledFeatures: string[]): FieldType[] {
  const enabled = new Set(enabledFeatures);
  return FEATURE_CATALOG.filter((f) => f.fieldType && enabled.has(f.id)).map((f) => f.fieldType as FieldType);
}

export function hasConditionalLogic(enabledFeatures: string[]): boolean {
  return enabledFeatures.includes("conditionalLogic");
}
