// Spec 0036: the two named offers, their derived values, the no typed number rule, the homepage band and the
// terms' Refunds section.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";

import { AppConfig } from "../../src/constants/index.ts";
import { homeCopy } from "../../src/constants/home.ts";
import { offers, type OfferCopy } from "../../src/constants/offers.ts";
import { hostedPlan } from "../../src/constants/pricing.ts";
import { pricingCopy } from "../../src/constants/pricingPage.ts";
import { termsRefunds } from "../../src/constants/terms.ts";
import { fill, formatTZS, homeValues, monthsValue, perDay } from "../../src/lib/marketing/home.ts";
import { fillOffer, refundValues } from "../../src/lib/marketing/offers.ts";
import { pricingValues } from "../../src/lib/marketing/pricing.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const values = homeValues(AppConfig);
const local = fillOffer(offers.local, values);
const abroad = fillOffer(offers.abroad, values);

// Every string inside a value, at any depth.
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

test("the per day and 3 month values round half up to a whole shilling (AC-6)", () => {
  // covers: AC-6
  assert.equal(perDay(300000), 822); // 821.9
  assert.equal(perDay(299800), 821); // 821.4
  assert.equal(monthsValue(300000, 3), 75000);
  assert.equal(monthsValue(300002, 3), 75001); // 75000.5
  assert.equal(formatTZS(300000), "300,000");
  assert.equal(formatTZS(822), "822");
  assert.equal(values.tzsPerDay, "822");
  assert.equal(values.threeMonths, "75,000");
  assert.equal(values.quickStart, "TZS 75,000");
});

test("the numeric yearly price agrees with the one the pages show (AC-6)", () => {
  // covers: AC-6
  assert.equal(formatTZS(hostedPlan.priceTZSYearly), hostedPlan.priceTZS.yearly);
});

test("every offer string fills with no placeholder left over (AC-6)", () => {
  // covers: AC-6
  for (const offer of [local, abroad]) {
    for (const text of strings(offer)) assert.doesNotMatch(text, /[{}]/, text);
  }
  assert.throws(() => fillOffer(offers.local, {}), /No value/);
});

test("no offer number is typed into the copy (AC-6)", () => {
  // covers: AC-6
  // The unfilled copy of spec 0036, plus the homepage and pricing copy it changes. `3` is left out: it reads
  // as a word in "Items 2 to 4" style text, and comes from `firstCallDay` once filled.
  const typed = ["300,000", "75,000", "822", "399", "39", "21", "60", "30", "15", "10", "14", "7"];
  const copy = [offers, termsRefunds, homeCopy, pricingCopy].flatMap(strings);
  const found = copy.flatMap((text) =>
    typed.filter((number) => new RegExp(`(^|[^\\w,])${number.replace(",", "\\,")}(?![\\w,]|\\.\\d)`).test(text)).map(
      (number) => `${number} in "${text}"`,
    ),
  );
  assert.deepEqual(found, []);
});

test("Funga Daftari shows its six items word for word (AC-1, AC-3, AC-6)", () => {
  // covers: AC-3, AC-6
  assert.equal(local.overline, "Funga Daftari");
  assert.equal(local.title, "Close the notebook for *good*");
  assert.equal(local.lead, "A year of RareBooks, with your shop set up for you.");
  assert.deepEqual(
    local.items.map((item) => [item.name, item.text, item.price]),
    [
      [
        "RareBooks for a year",
        "Point of sale, stock, invoices, credit and reports, for every user and every device.",
        "TZS 300,000",
      ],
      ["Shop setup done for you", "We enter your items, prices, opening stock and your cashier.", undefined],
      ["Madeni transfer", "We enter every customer who owes you, with their balance.", undefined],
      ["Two calls with us", "Your first sales with us on day 3, then your first report on day 14.", undefined],
      ["Balance match promise", "Any balance that doesn't match your notebook, we fix free for 30 days.", undefined],
      [
        "Consistency reward",
        "Record sales on 15 of your first 21 days and share a WhatsApp status, and we add 3 months to your year.",
        "worth TZS 75,000",
      ],
    ],
  );
  assert.equal(
    local.setupNote,
    "Items 2 to 4 are our Quick Start, sold on its own for TZS 75,000. They're free when you pay for the year by day 21 of your trial.",
  );
  assert.equal(local.guarantee.name, "The Duka Linalingana guarantee");
  assert.equal(
    local.guarantee.text,
    "Count your stock within 60 days of paying. If your stock on screen doesn't match your shelf and we can't fix it within 7 days, we refund your year in full. Your records stay yours as CSV files.",
  );
  assert.equal(
    local.capacity,
    "We set up 10 shops a month, in the order they pay. If this month is full, we tell you the week your setup starts.",
  );
  assert.deepEqual([local.primary, local.more, local.talk], ["Start free trial", "See full pricing", "Talk to us"]);
});

test("The Weekend Switch shows its four items and no capacity line (AC-2, AC-4)", () => {
  // covers: AC-4
  assert.equal(abroad.overline, abroad.name);
  assert.equal(abroad.title, "Move your whole shop, *history* included");
  assert.equal(abroad.lead, "The yearly plan, with the hard parts of switching done for you.");
  assert.deepEqual(
    abroad.items.map((item) => [item.name, item.price]),
    [
      ["RareBooks for a year", "USD 399"],
      ["History moved for you", undefined],
      ["POS and barcode setup", undefined],
      ["Clean books check", undefined],
    ],
  );
  assert.equal(
    abroad.setupNote,
    "Items 2 to 4 come free with the yearly plan when you take it during your 21 day trial.",
  );
  assert.equal(abroad.guarantee.name, "The Switch Back Free guarantee");
  assert.match(abroad.guarantee.text, /^If RareBooks isn't right for you within 60 days of paying for the year/);
  assert.equal(abroad.capacity, undefined);
});

test("a price shows only on the plan and the real standalone prices, with no total value (AC-7)", () => {
  // covers: AC-7
  const priced = (offer: OfferCopy) => offer.items.flatMap((item, i) => (item.price ? [i + 1] : []));
  assert.deepEqual(priced(local), [1, 6]);
  assert.deepEqual(priced(abroad), [1]);
  for (const text of [...strings(local), ...strings(abroad)]) assert.doesNotMatch(text, /total value/i);
});

test("each version names only its own currency and payment route (AC-9)", () => {
  // covers: AC-9
  const tz = strings(local).join("\n");
  const rest = strings(abroad).join("\n");
  assert.doesNotMatch(tz, /PayPal|USD|\$/);
  assert.doesNotMatch(rest, /TZS|mobile money/);
});

test("the homepage band replaces the teaser and keeps its anchor and CTA locations (AC-3, AC-5)", () => {
  // covers: AC-3, AC-5
  assert.throws(() => statSync(new URL("../../src/components/marketing/home/HomePricingTeaser.astro", import.meta.url)), /ENOENT/);
  const page = read("src/pages/index.astro");
  assert.match(page, /<HomeOffer copy=\{local \? offers\.local : offers\.abroad\} signedIn=\{signedIn\} \/>/);
  const order = ["<HomeHero", "<HomeTrust", "<HomeFeatures", "<HomeTrial", "<HomeOffer", "<HomeFaq", "<HomeCta"].map(
    (tag) => page.indexOf(tag),
  );
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), "bands in order");

  const band = read("src/components/marketing/home/HomeOffer.astro");
  assert.match(band, /id="pricing"/);
  assert.match(band, /<MkOffer offer=\{offer\}/);
  // Signed in, the primary button reads "Open your site" and goes where every signed in button goes.
  assert.match(band, /signedIn \? \(\s*<MkButton href=\{welcomePath\} size="lg" data-cta-location="pricing">\s*\{welcomeLabel\}/);
  const buttons = ['data-cta-location="pricing">', 'data-cta-location="pricing_more"', 'data-cta-location="pricing_setup"'].map(
    (attr) => band.lastIndexOf(attr),
  );
  assert.ok(buttons.every((at, i) => at > 0 && (i === 0 || at > buttons[i - 1])), "trial, pricing, talk in order");
  // No client script in the new parts (AC-13).
  for (const path of ["src/components/marketing/home/HomeOffer.astro", "src/components/marketing/MkOffer.astro"]) {
    assert.doesNotMatch(read(path), /<script/, path);
  }
});

test("pricing values carry every offer key the homepage does (AC-6)", () => {
  // covers: AC-6
  const pricing = pricingValues(AppConfig);
  for (const key of Object.keys(values)) assert.equal(pricing[key], values[key], key);
  assert.equal(pricing.stockFixDays, 7);
});

test("the terms Refunds section fills word for word and sits after Plans and renewal (AC-11)", () => {
  // covers: AC-11
  const bullets = termsRefunds.map((bullet) => fill(bullet, refundValues(AppConfig)));
  for (const bullet of bullets) assert.doesNotMatch(bullet, /[{}]/);
  assert.deepEqual(bullets, [
    "Yearly plans paid with ClickPesa or Lipa Namba (the Duka Linalingana guarantee): if you count your stock within 60 days of your payment, and your stock on screen doesn't match your shelf and we can't fix it within 7 days of you telling us, we refund the year in full.",
    "Yearly plans paid with PayPal (the Switch Back Free guarantee): if you ask within 60 days of your payment, we refund the year in full, for any reason.",
    "To ask, email support@rarebooks.cc or message us through the chat on our site, within 60 days of the payment. We pay the refund back the way you paid (mobile money or PayPal) within 14 days of agreeing it.",
    "A refund ends your plan. Your site turns read only the same day, we email the owner a download of all the site's records, and we remove the site 14 days later.",
    "Monthly plans, and services you paid for separately (such as typing in past notebooks), are not covered by these guarantees.",
  ]);
  const page = read("src/pages/terms.astro");
  const at = ["<h2>Plans and renewal</h2>", "<h2>Refunds</h2>", "<h2>Your data</h2>"].map((h) => page.indexOf(h));
  assert.ok(at.every((pos, i) => pos > 0 && (i === 0 || pos > at[i - 1])), "Refunds between the two sections");
  assert.match(page, /refunds\.map/);
  assert.equal(AppConfig.legal.updated, "2026-12-09");
});
