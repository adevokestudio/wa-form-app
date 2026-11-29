"use client";

import { useState } from "react";
import type { CatalogPaymentMethod, CatalogProduct } from "@/lib/formSchema";

const METHOD_LABELS: Record<CatalogPaymentMethod, string> = {
  paypal: "PayPal",
  payhere: "PayHere (cards & local bank)",
  cod: "Cash on delivery",
  bank_transfer: "Direct bank transfer",
};

/** One row in the cart. Plain products (no variant groups) always use a
 * line with `variants: undefined` keyed just by productId, so their
 * behavior is unchanged from before variants existed — the +/- stepper
 * below reads and writes that one line directly. A product with variant
 * groups (e.g. Size + Colour) gets one line per chosen combination, so
 * "Small/Red" and "Small/Yellow" sit in the cart as separate rows. */
type CartLine = {
  key: string;
  productId: string;
  variants?: Record<string, string>;
  variantLabel?: string;
  quantity: number;
};

function cartKey(productId: string, variants?: Record<string, string>): string {
  if (!variants) return productId;
  const sorted = Object.keys(variants)
    .sort()
    .map((groupId) => variants[groupId]);
  return `${productId}::${sorted.join("|")}`;
}

type OrderResult = {
  status: string;
  paymentLink?: string;
  bankTransferDetails?: string;
  whatsappLink: string;
};

export default function Catalog({
  formSlug,
  currency,
  products,
  paymentMethods,
}: {
  formSlug: string;
  currency: string;
  products: CatalogProduct[];
  paymentMethods: CatalogPaymentMethod[];
}) {
  const [cart, setCart] = useState<CartLine[]>([]);
  // In-progress variant picks for products that have variant groups —
  // keyed by productId, cleared once "Add to cart" is pressed for that
  // product. Plain (non-variant) products never touch this.
  const [variantPicks, setVariantPicks] = useState<Record<string, Record<string, string>>>({});
  // How many of the currently-picked variant combo to add at once — same
  // idea as plainQuantity, but scoped per-product since the combo itself
  // (and therefore the cart line it lands in) can change between clicks.
  const [variantQty, setVariantQty] = useState<Record<string, number>>({});
  const [checkingOut, setCheckingOut] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phone2, setPhone2] = useState("");
  const [address, setAddress] = useState("");
  const [billingSameAsDelivery, setBillingSameAsDelivery] = useState(true);
  const [billingAddress, setBillingAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [method, setMethod] = useState<CatalogPaymentMethod | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderResult | null>(null);

  const lineItems = cart
    .map((line) => ({ line, product: products.find((p) => p.id === line.productId) }))
    .filter((entry): entry is { line: CartLine; product: CatalogProduct } => Boolean(entry.product) && entry.line.quantity > 0);

  const total = lineItems.reduce((sum, { product, line }) => sum + product.price * line.quantity, 0);
  const cartCount = lineItems.reduce((sum, { line }) => sum + line.quantity, 0);

  /** Plain (non-variant) products only — the quick +/- stepper, unchanged
   * from before variants existed. */
  function plainQuantity(productId: string): number {
    return cart.find((l) => l.key === productId)?.quantity ?? 0;
  }

  function setPlainQuantity(productId: string, quantity: number) {
    const clamped = Math.max(0, Math.min(99, quantity));
    setCart((prev) => {
      const without = prev.filter((l) => l.key !== productId);
      return clamped > 0 ? [...without, { key: productId, productId, quantity: clamped }] : without;
    });
  }

  /** Variant products — adds (or increases) the line for whichever
   * combination is currently selected for this product. */
  function addVariantLine(product: CatalogProduct, selections: Record<string, string>, quantity: number) {
    const key = cartKey(product.id, selections);
    const variantLabel = (product.variantGroups ?? []).map((g) => selections[g.id]).join(" / ");
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(99, l.quantity + quantity) } : l));
      }
      return [...prev, { key, productId: product.id, variants: selections, variantLabel, quantity }];
    });
  }

  function removeLine(key: string) {
    setCart((prev) => prev.filter((l) => l.key !== key));
  }

  function getVariantQty(productId: string): number {
    return variantQty[productId] ?? 1;
  }

  function setVariantQtyFor(productId: string, quantity: number) {
    setVariantQty((prev) => ({ ...prev, [productId]: Math.max(1, Math.min(99, quantity)) }));
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!method || lineItems.length === 0) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formSlug,
          items: lineItems.map(({ product, line }) => ({
            productId: product.id,
            quantity: line.quantity,
            variants: line.variants,
          })),
          buyer: {
            name,
            phone,
            phone2: phone2 || undefined,
            address,
            billingSameAsDelivery,
            billingAddress: billingSameAsDelivery ? undefined : billingAddress,
            notes,
          },
          paymentMethod: method,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error || "Couldn't place that order — try again.");
        return;
      }

      // WhatsApp handoff first (opens a new tab, doesn't unload this page)
      // so it isn't lost if a PayHere payment then navigates this tab away.
      window.open(data.whatsappLink, "_blank", "noopener,noreferrer");

      if (method === "paypal" && data.paymentLink) {
        window.open(data.paymentLink, "_blank", "noopener,noreferrer");
      } else if (method === "payhere" && data.payhereFields && data.payhereActionUrl) {
        submitPayhereForm(data.payhereActionUrl, data.payhereFields);
        return; // navigating away — nothing left to show on this page
      }

      setResult({
        status: data.status,
        paymentLink: data.paymentLink,
        bankTransferDetails: data.bankTransferDetails,
        whatsappLink: data.whatsappLink,
      });
      setCart([]);
    } catch {
      setError("Something went wrong — check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="mx-auto w-full max-w-md rounded-lg border border-green-200 bg-green-50 p-5 text-sm text-green-900">
        <p className="mb-2 font-semibold">Order placed!</p>
        <p className="mb-2">We&apos;ve opened WhatsApp with your order details — tap Send to confirm it.</p>
        {result.paymentLink && (
          <p className="mb-2">
            Didn&apos;t see the payment tab open?{" "}
            <a href={result.paymentLink} target="_blank" rel="noopener noreferrer" className="underline">
              Pay now
            </a>
            .
          </p>
        )}
        {result.bankTransferDetails && (
          <div className="mb-2 rounded-md bg-white p-3 text-gray-800">
            <p className="mb-1 font-medium">Bank transfer details:</p>
            <pre className="whitespace-pre-wrap text-xs">{result.bankTransferDetails}</pre>
          </div>
        )}
        {result.status === "cod" && <p>Pay cash when your order arrives.</p>}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <div className="grid grid-cols-2 gap-3">
        {products.map((product) => {
          const groups = product.variantGroups ?? [];
          const hasVariants = groups.length > 0;
          const picks = variantPicks[product.id] ?? {};
          const allPicked = groups.every((g) => Boolean(picks[g.id]));
          const addedLines = cart.filter((l) => l.productId === product.id && l.variants);

          return (
            <div key={product.id} className="flex flex-col rounded-lg border border-gray-200 bg-white p-3">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.imageUrl} alt={product.name} className="mb-2 h-28 w-full rounded-md object-cover" />
              ) : (
                <div className="mb-2 h-28 w-full rounded-md bg-gray-100" />
              )}
              <p className="text-sm font-medium text-gray-900">{product.name}</p>
              {product.description && <p className="mb-1 text-xs text-gray-500">{product.description}</p>}
              <p className="mb-2 text-sm font-semibold text-gray-900">
                {currency} {product.price.toFixed(2)}
              </p>

              {hasVariants ? (
                <div className="mt-auto flex flex-col gap-2">
                  {groups.map((group) => (
                    <select
                      key={group.id}
                      value={picks[group.id] ?? ""}
                      onChange={(e) =>
                        setVariantPicks((prev) => ({
                          ...prev,
                          [product.id]: { ...prev[product.id], [group.id]: e.target.value },
                        }))
                      }
                      className="rounded-md border border-gray-300 px-2 py-1 text-xs"
                    >
                      <option value="" disabled>
                        {group.name}…
                      </option>
                      {group.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ))}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVariantQtyFor(product.id, getVariantQty(product.id) - 1)}
                      disabled={getVariantQty(product.id) <= 1}
                      className="rounded-md border border-gray-300 px-2 py-1 text-sm disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-sm">{getVariantQty(product.id)}</span>
                    <button
                      type="button"
                      onClick={() => setVariantQtyFor(product.id, getVariantQty(product.id) + 1)}
                      className="rounded-md border border-gray-300 px-2 py-1 text-sm"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={!allPicked}
                    onClick={() => {
                      addVariantLine(product, picks, getVariantQty(product.id));
                      setVariantPicks((prev) => ({ ...prev, [product.id]: {} }));
                      setVariantQty((prev) => ({ ...prev, [product.id]: 1 }));
                    }}
                    className="rounded-md border border-green-600 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-50 disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400"
                  >
                    + Add to cart
                  </button>

                  {addedLines.length > 0 && (
                    <ul className="flex flex-col gap-1 border-t border-gray-100 pt-1 text-[11px] text-gray-500">
                      {addedLines.map((line) => (
                        <li key={line.key} className="flex items-center justify-between gap-1">
                          <span className="truncate">
                            {line.variantLabel} ×{line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeLine(line.key)}
                            aria-label="Remove"
                            className="flex-shrink-0 text-gray-400 hover:text-red-600"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="mt-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlainQuantity(product.id, plainQuantity(product.id) - 1)}
                    disabled={!plainQuantity(product.id)}
                    className="rounded-md border border-gray-300 px-2 py-1 text-sm disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm">{plainQuantity(product.id)}</span>
                  <button
                    type="button"
                    onClick={() => setPlainQuantity(product.id, plainQuantity(product.id) + 1)}
                    className="rounded-md border border-gray-300 px-2 py-1 text-sm"
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {cartCount > 0 && !checkingOut && (
        <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-3 text-sm">
          <span>
            {cartCount} item{cartCount === 1 ? "" : "s"} — {currency} {total.toFixed(2)}
          </span>
          <button
            type="button"
            onClick={() => setCheckingOut(true)}
            className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700"
          >
            Checkout
          </button>
        </div>
      )}

      {checkingOut && cartCount > 0 && (
        <form onSubmit={handleCheckout} className="flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-sm text-gray-500">
            {lineItems.map(({ product, line }) => (
              <div key={line.key} className="flex justify-between">
                <span>
                  {product.name}
                  {line.variantLabel ? ` (${line.variantLabel})` : ""} x{line.quantity}
                </span>
                <span>
                  {currency} {(product.price * line.quantity).toFixed(2)}
                </span>
              </div>
            ))}
            <div className="mt-1 flex justify-between border-t border-gray-100 pt-1 font-semibold text-gray-900">
              <span>Total</span>
              <span>
                {currency} {total.toFixed(2)}
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Phone 1</span>
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07X XXX XXXX"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Phone 2 (optional)</span>
            <input
              type="tel"
              value={phone2}
              onChange={(e) => setPhone2(e.target.value)}
              placeholder="07X XXX XXXX"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Delivery address</span>
            <textarea
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">Billing address</span>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={billingSameAsDelivery}
                onChange={(e) => setBillingSameAsDelivery(e.target.checked)}
              />
              Same as delivery address
            </label>
            {!billingSameAsDelivery && (
              <textarea
                required
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                rows={2}
                placeholder="Enter billing address"
                className="rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            )}
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">Notes (optional)</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-gray-700">Payment method</span>
            {paymentMethods.map((m) => (
              <label key={m} className="flex items-center gap-2 text-sm text-gray-700">
                <input type="radio" name="method" required checked={method === m} onChange={() => setMethod(m)} />
                {METHOD_LABELS[m]}
              </label>
            ))}
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !method}
            className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
          >
            {submitting ? "Placing order…" : "Place order"}
          </button>
        </form>
      )}
    </div>
  );
}

/** PayHere's Checkout API is an actual browser form POST, not a redirect
 * with query parameters — this builds and submits that hidden form,
 * navigating the current tab to PayHere's hosted checkout page. */
function submitPayhereForm(actionUrl: string, fields: Record<string, string>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = actionUrl;
  for (const [key, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
