/**
 * Unit economics: user price = Vidu cost × (1 + MARKUP).
 * Default markup 50% → user pays 1.5× API cost.
 */

/** Vidu (or blended) cost per billed minute, in cents */
export function viduCostCentsPerMin(): number {
  return Number(process.env.VIDU_COST_CENTS_PER_MIN ?? 30);
}

/** Markup fraction on top of cost. 0.5 = +50% */
export function priceMarkup(): number {
  return Number(process.env.PRICE_MARKUP ?? 0.5);
}

/** What we charge the user per minute (cents), rounded up */
export function sellCentsPerMin(): number {
  const override = process.env.CREDIT_PRICE_CENTS;
  if (override && Number(override) > 0) return Number(override);
  return Math.ceil(viduCostCentsPerMin() * (1 + priceMarkup()));
}

/** Cost for billed seconds (round up to whole minutes), user charge */
export function chargeCentsForSeconds(billedSeconds: number): number {
  const minutes = Math.max(0, Math.ceil(billedSeconds / 60));
  return minutes * sellCentsPerMin();
}

/** Estimated Vidu cost for the same window (for margin dashboards) */
export function viduCostCentsForSeconds(billedSeconds: number): number {
  const minutes = Math.max(0, Math.ceil(billedSeconds / 60));
  return minutes * viduCostCentsPerMin();
}
