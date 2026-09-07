// =============================================================================
// Shared Telegram Stars (XTR) pricing — SINGLE SOURCE OF TRUTH.
// =============================================================================
// Imported by BOTH Edge Functions:
//   - telegram-miniapp  : creates invoices (createInvoiceLink) with these prices
//   - telegram-webhook  : validates incoming payments against these prices
// Keeping the numbers here prevents the two functions from drifting, which
// would otherwise let a real payment be rejected (amount mismatch) or, worse,
// accepted at the wrong price. Deploy note: `supabase functions deploy <name>`
// bundles this file via the relative import from each function.

/** Telegram Stars currency code. Fiat providers are NOT used. */
export const EXPECTED_CURRENCY = 'XTR';

/**
 * Expected amount, in Stars, per invoice payload.
 * Шаг 11: единый платный тариф — Premium (Pro упразднён).
 */
export const PRICE_MAP: Record<string, number> = {
  premium_month: 99,
  premium_year: 990,
};

export const VALID_PAYLOADS = Object.keys(PRICE_MAP);

export function isValidPayload(payload: string): boolean {
  return VALID_PAYLOADS.includes(payload);
}

export function isValidAmount(payload: string, amount: number): boolean {
  return PRICE_MAP[payload] === amount;
}

/** Subscription length (in months) granted for a given payload. */
export function monthsForPayload(payload: string): number {
  return payload.includes('year') ? 12 : 1;
}
