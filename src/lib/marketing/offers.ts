// Filling the two offers and the terms' Refunds section (spec 0036). Relative imports with their `.ts`
// extension only (no path aliases), so `node --test` runs this file as it is.
import type { OfferCopy } from "../../constants/offers.ts";
import { fill } from "./home.ts";

/**
 * Every string of an offer with its `{name}` placeholders filled (AC-6). The title keeps its `*word*` for
 * `splitHighlight`. A placeholder with no value throws, as `fill` does.
 */
export function fillOffer(copy: OfferCopy, values: Record<string, string | number>): OfferCopy {
  const text = (template: string) => fill(template, values);
  return {
    name: text(copy.name),
    overline: text(copy.overline),
    title: text(copy.title),
    lead: text(copy.lead),
    items: copy.items.map((item) => ({
      name: text(item.name),
      text: text(item.text),
      ...(item.price === undefined ? {} : { price: text(item.price) }),
    })),
    setupNote: text(copy.setupNote),
    guarantee: { name: text(copy.guarantee.name), text: text(copy.guarantee.text) },
    ...(copy.capacity === undefined ? {} : { capacity: text(copy.capacity) }),
    primary: text(copy.primary),
    more: text(copy.more),
    talk: text(copy.talk),
  };
}

/** The constants the Refunds section of /terms is filled from (AC-11). */
export interface RefundSources {
  offer: { guaranteeDays: number; stockFixDays: number; refundPayoutDays: number; refundRemovalDays: number };
  emails: { supportEmail: string };
}

/** Every `{name}` in `termsRefunds`. The support email is plain text; terms.astro makes it a link. */
export function refundValues(sources: RefundSources): Record<string, string | number> {
  const { offer, emails } = sources;
  return {
    guaranteeDays: offer.guaranteeDays,
    stockFixDays: offer.stockFixDays,
    refundPayoutDays: offer.refundPayoutDays,
    refundRemovalDays: offer.refundRemovalDays,
    supportEmail: emails.supportEmail,
  };
}
