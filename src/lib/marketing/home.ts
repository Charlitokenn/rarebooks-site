// Helpers for the homepage copy (spec 0019). No imports or path aliases, so `node --test` runs them as
// they are.

/**
 * Fills each `{name}` in `template` with `values[name]`, inserted exactly as stored (AC-3). A placeholder
 * with no value throws, so a typo fails the build instead of showing braces to a visitor.
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    if (!(name in values)) throw new Error(`No value for {${name}} in "${template}"`);
    return String(values[name]);
  });
}

/**
 * Splits a headline at its one `*word*` (the MkHighlight word): `[before, word, after]`. With no star pair
 * the word is empty.
 */
export function splitHighlight(text: string): [string, string, string] {
  const match = /^(.*?)\*([^*]+)\*(.*)$/.exec(text);
  return match ? [match[1], match[2], match[3]] : [text, "", ""];
}

/** Whole shillings with en-US thousands commas: 300000 → "300,000" (spec 0036 AC-6). */
export function formatTZS(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** The yearly price per day, rounded half up to a whole shilling (spec 0036 AC-6): 300000 → 822. */
export function perDay(yearly: number): number {
  return Math.round(yearly / 365);
}

/** What `months` of a yearly price are worth, rounded half up (spec 0036 AC-6): 300000, 3 → 75000. */
export function monthsValue(yearly: number, months: number): number {
  return Math.round((yearly * months) / 12);
}

/** The constants the copy's placeholders are filled from (specs 0019 and 0036, Value sourcing). */
export interface HomeSources {
  trial: { freeDays: number; payFromDay: number; readOnlyFromDay: number; removedOnDay: number };
  hostedPlan: {
    priceTZS: { yearly: string };
    priceTZSYearly: number;
    priceUSD: { monthly: string; yearly: string; yearlySaving: string };
  };
  quickStartTZS: number;
  offer: {
    guaranteeDays: number;
    balanceFixDays: number;
    stockFixDays: number;
    setupsPerMonth: number;
    firstCallDay: number;
    reportCallDay: number;
    consistency: { salesDays: number; ofDays: number; rewardMonths: number };
  };
  emails: { supportEmail: string };
  urls: { docsHomePath: string };
}

/**
 * Every `{name}` the homepage copy uses (hero, offer band, trial band, FAQ), each from the one constant
 * specs 0019 and 0036 name for it.
 */
export function homeValues(sources: HomeSources): Record<string, string | number> {
  const { trial, hostedPlan, quickStartTZS, offer, emails, urls } = sources;
  return {
    freeDays: trial.freeDays,
    payFromDay: trial.payFromDay,
    readOnlyFromDay: trial.readOnlyFromDay,
    removedOnDay: trial.removedOnDay,
    tzsYear: hostedPlan.priceTZS.yearly,
    usdYear: hostedPlan.priceUSD.yearly,
    usdMonth: hostedPlan.priceUSD.monthly,
    usdSaving: hostedPlan.priceUSD.yearlySaving,
    // The Quick Start price with its currency ("TZS 75,000"); the per day and 3 month values are bare
    // numbers that the copy puts its own "TZS" in front of.
    quickStart: `TZS ${formatTZS(quickStartTZS)}`,
    tzsPerDay: formatTZS(perDay(hostedPlan.priceTZSYearly)),
    threeMonths: formatTZS(monthsValue(hostedPlan.priceTZSYearly, offer.consistency.rewardMonths)),
    guaranteeDays: offer.guaranteeDays,
    balanceFixDays: offer.balanceFixDays,
    stockFixDays: offer.stockFixDays,
    setupsPerMonth: offer.setupsPerMonth,
    firstCallDay: offer.firstCallDay,
    reportCallDay: offer.reportCallDay,
    salesDays: offer.consistency.salesDays,
    ofDays: offer.consistency.ofDays,
    rewardMonths: offer.consistency.rewardMonths,
    supportEmail: emails.supportEmail,
    docsHomePath: urls.docsHomePath,
  };
}

/** The `-tzs` screenshot set for the Tanzania version, `-usd` for everyone else (AC-8). */
export function shotName<T extends string>(name: T, local: boolean): `${T}-tzs` | `${T}-usd` {
  return local ? `${name}-tzs` : `${name}-usd`;
}

/** The trust row's quote shows only once its quote, name and business are all filled in (AC-7). */
export function hasQuote(testimonial: { quote: string; name: string; business: string }): boolean {
  return [testimonial.quote, testimonial.name, testimonial.business].every((part) => part.trim() !== "");
}
