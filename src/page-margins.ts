export const DEFAULT_MARGIN_CM = 2.54;
export const MIN_MARGIN_CM = 1;
export const MAX_MARGIN_CM = 5;
export const PAGE_MARGIN_SIDES = ["top", "right", "bottom", "left"] as const;

export type PageMarginSide = typeof PAGE_MARGIN_SIDES[number];

export function pageMarginKey(side: PageMarginSide): string {
  return "margin_" + side + "_cm";
}

export function validMarginCm(value: number): boolean {
  return value >= MIN_MARGIN_CM && value <= MAX_MARGIN_CM;
}

export function pageMarginsCm(config: Record<string, unknown> = {}) {
  const legacy = Number(config.margin_cm);
  const fallback = validMarginCm(legacy) ? legacy : DEFAULT_MARGIN_CM;
  return Object.fromEntries(PAGE_MARGIN_SIDES.map(side => {
    const value = Number(config[pageMarginKey(side)]);
    return [side, validMarginCm(value) ? value : fallback];
  })) as Record<PageMarginSide, number>;
}
