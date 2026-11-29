/**
 * Progressive band arithmetic, shared by every contribution type.
 *
 * Azerbaijani payroll charges are all expressed the same way — "X% up to a
 * threshold, then a fixed amount plus Y% of the excess" — so income tax, social
 * insurance and medical insurance differ only in their numbers, not their shape.
 * One evaluator keeps them from drifting apart.
 */

export interface Band {
  /** Inclusive lower bound of the band, in currency units. */
  from: number;
  /** Exclusive upper bound; null means "and everything above". */
  to: number | null;
  /** Fixed amount charged on everything below `from`. */
  base: number;
  /** Rate applied to the portion of the amount above `from`. */
  rate: number;
}

/** Round to whole minor units (qəpik). Payroll must not carry float dust. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Charge `amount` against a band table.
 *
 * Bands must be sorted ascending and contiguous; the last one must have
 * `to: null`. A negative or zero amount is charged nothing rather than
 * producing a negative contribution.
 */
export function applyBands(amount: number, bands: Band[]): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  for (const band of bands) {
    const withinUpper = band.to === null || amount <= band.to;
    if (amount > band.from && withinUpper) {
      return round2(band.base + (amount - band.from) * band.rate);
    }
  }

  // Only reachable if the table is malformed (no open-ended final band).
  const last = bands[bands.length - 1];
  if (!last) return 0;
  return round2(last.base + Math.max(0, amount - last.from) * last.rate);
}
