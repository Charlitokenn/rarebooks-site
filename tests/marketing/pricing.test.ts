// The /pricing page (spec 0020): the copy filled from the real constants, what each visitor sees, and the
// structured data. The source checks hold what a render can't easily show (the header, the band order).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { AppConfig } from "../../src/constants/index.ts";
import { homeCopy } from "../../src/constants/home.ts";
import { offers } from "../../src/constants/offers.ts";
import { pricingCopy, type PricingCopy } from "../../src/constants/pricingPage.ts";
import { fill } from "../../src/lib/marketing/home.ts";
import { jsonLdText } from "../../src/lib/marketing/jsonLd.ts";
import { pricingJsonLd, pricingValues, pricingView } from "../../src/lib/marketing/pricing.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const values = pricingValues(AppConfig);

// Every string in a version, filled, so a placeholder with no value throws here instead of on the page.
function allText(copy: PricingCopy): string {
  const strings: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") strings.push(fill(value, values));
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(copy);
  return strings.join("\n");
}

test("every placeholder in both versions has a value (AC-17)", () => {
  const local = allText(pricingCopy.local);
  const abroad = allText(pricingCopy.abroad);
  for (const text of [local, abroad]) assert.doesNotMatch(text, /[{}]/);
  assert.match(local, /TZS 300,000/);
  assert.match(abroad, /USD 399 a year/);
  // Abroad prices name their currency, never a bare $ (CAD, AUD and others use $ too).
  for (const text of [local, abroad]) assert.doesNotMatch(text, /\$/);
  assert.match(abroad, /for 7 more days[\s\S]*60 days after that/);
  assert.throws(() => fill("{graceDay}", values), /graceDay/);
});

test("the yearly saving is twelve months less the yearly price (AC-17)", () => {
  const { monthly, yearly, yearlySaving } = AppConfig.hostedPlan.priceUSD;
  assert.equal(Number(yearlySaving), Number(monthly) * 12 - Number(yearly));
});

test("Tanzania gets one TZS plan, Funga Daftari and the Digitize upgrade (AC-3, AC-4, AC-6, AC-8; spec 0036 AC-8)", () => {
  const view = pricingView("TZ", false);
  assert.equal(view.local, true);
  assert.deepEqual(
    view.plans.cards.map((c) => [c.headingId, c.badge, c.price, c.period, c.featured]),
    [["pricing-plan-tz", "The plan", "TZS 300,000", "a year", false]],
  );
  assert.equal(view.plans.cards[0].extra, "Shop setup free when you pay by day 21, with a 60 day guarantee");
  assert.equal(view.plans.cards[0].features, AppConfig.hostedPlan.features);
  // Only shillings show to a Tanzania visitor: no dollar price anywhere in the body.
  assert.doesNotMatch(JSON.stringify(view), /\$|USD|PayPal/);
  assert.equal(view.setup.title, "Everything in Funga *Daftari*");
  assert.equal(view.setup.lead, "What you get when you pay for the year.");
  assert.equal(view.setup.offer.name, "Funga Daftari");
  assert.equal(view.setup.offer.items.length, 6);
  assert.ok(view.setup.offer.capacity);
  // The Quick start card is gone; Digitize stays as a paid upgrade under the offer.
  assert.deepEqual(view.setup.digitize?.title, "Have years of notebooks?");
  assert.deepEqual(view.setup.digitize?.lead, "We can type in your past records too. Priced by how many you have.");
  const card = view.setup.digitize!.card;
  assert.deepEqual([card.name, card.price, card.priceNote], ["Digitize your notebooks", "Ask us", "Priced by how many records you have"]);
  assert.deepEqual(card.features, [
    "Past sales, purchases and expenses",
    "Who owes you and who you owe",
    "Stock matched to a stock count",
    "Your first month end report reviewed with you",
  ]);
  assert.doesNotMatch(JSON.stringify(view), /Quick start"/);
  assert.equal(view.faq.items.length, 6);
  assert.equal(view.faq.items[4].question, "Is there a money back guarantee?");
  assert.equal(view.faq.items[3].question, "Can I cancel?");
  assert.equal(
    view.faq.items[4].answer,
    'Yes. Count your stock within 60 days of paying. If your stock on screen doesn\'t match your shelf and we can\'t fix it within 7 days, we refund your year in full by mobile money. Email support@rarebooks.cc or message us to ask. The full rules are in our <a href="/terms">terms</a>.',
  );
  assert.match(view.faq.items[1].answer, /ClickPesa/);
  assert.equal(view.cta, homeCopy.local.cta);
});

test("anywhere else, unknown included, gets Yearly then Monthly in USD only (AC-3, AC-5, AC-6, AC-8)", () => {
  for (const country of ["KE", "US", undefined]) {
    const view = pricingView(country, false);
    assert.equal(view.local, false);
    assert.deepEqual(
      view.plans.cards.map((c) => [c.headingId, c.name, c.price, c.period, c.featured]),
      [
        ["pricing-plan-yearly", "Yearly", "USD 399", "a year", true],
        ["pricing-plan-monthly", "Monthly", "USD 39", "a month", false],
      ],
    );
    assert.equal(view.plans.cards[0].badge, "Best value");
    assert.equal(
      view.plans.cards[0].extra,
      "History import and setup free during your trial, with a 60 day money back guarantee",
    );
    assert.equal(view.plans.cards[1].extra, undefined);
    // Only dollars show outside Tanzania: no shilling price anywhere in the body.
    assert.doesNotMatch(JSON.stringify(view), /TZS|mobile money/);
    // Spec 0036 AC-9: The Weekend Switch replaces the Free data import card, with no Digitize card.
    assert.equal(view.setup.title, "Everything in the yearly *plan*");
    assert.equal(view.setup.lead, "What you get when you take the yearly plan during your trial.");
    assert.equal(view.setup.offer.items.length, 4);
    assert.equal(view.setup.offer.capacity, undefined);
    assert.equal(view.setup.digitize, undefined);
    assert.doesNotMatch(JSON.stringify(view), /Free data import/);
    assert.equal(view.faq.items.length, 6);
    assert.equal(view.faq.items[4].question, "Is there a money back guarantee?");
    assert.equal(
      view.faq.items[4].answer,
      'Yes, on the yearly plan. If RareBooks isn\'t right for you within 60 days of paying, email support@rarebooks.cc or message us, and we refund you in full through PayPal. Monthly plans can be cancelled at any time instead. The full rules are in our <a href="/terms">terms</a>.',
    );
    assert.match(view.faq.items[1].answer, /PayPal/);
    assert.equal(view.cta, homeCopy.abroad.cta);
  }
});

test("plan buttons start sign up, or go to /welcome when signed in (AC-7, spec 0023 AC-10)", () => {
  const buttons = (country: string, signedIn: boolean) =>
    pricingView(country, signedIn).plans.cards.map((c) => c.button);

  assert.deepEqual(buttons("TZ", false), [
    { label: "Start free trial", href: "/auth/sign-up", ctaLocation: "pricing_page", planName: "RareBooks" },
  ]);
  assert.deepEqual(buttons("KE", false), [
    { label: "Start free trial", href: "/auth/sign-up", ctaLocation: "pricing_page", planName: "RareBooks Yearly" },
    { label: "Start free trial", href: "/auth/sign-up", ctaLocation: "pricing_page", planName: "RareBooks Monthly" },
  ]);
  for (const button of [...buttons("TZ", true), ...buttons("KE", true)]) {
    assert.equal(button.label, "Open your site");
    assert.equal(button.href, "/welcome");
    assert.equal(button.ctaLocation, "pricing_page");
  }
  // The offer section doesn't change for a signed in visitor.
  assert.deepEqual(pricingView("TZ", true).setup, pricingView("TZ", false).setup);
  assert.deepEqual(pricingView("KE", true).setup, pricingView("KE", false).setup);
});

test("the included list keeps its seven groups, and the card list stays at eight (AC-9)", () => {
  assert.deepEqual(
    AppConfig.hostedPlan.included.map((g) => g.title),
    ["Accounting", "Selling and buying", "Point of sale", "Stock", "Reports", "Your team and data", "Support"],
  );
  assert.equal(AppConfig.hostedPlan.features.length, 8);
});

test("the structured data lists the three prices, bare and in their currencies (AC-13)", () => {
  const data = pricingJsonLd(AppConfig);
  assert.equal(data["@type"], "SoftwareApplication");
  assert.equal(data.url, "https://rarebooks.cc/pricing");
  assert.deepEqual(
    data.offers.map((o) => [
      o.name,
      o.price,
      o.priceCurrency,
      o.url,
      o.priceSpecification.price,
      o.priceSpecification.priceCurrency,
      o.priceSpecification.referenceQuantity.value,
      o.priceSpecification.referenceQuantity.unitCode,
    ]),
    [
      ["RareBooks Yearly (TZS)", "300000", "TZS", data.url, "300000", "TZS", 1, "ANN"],
      ["RareBooks Monthly", "39", "USD", data.url, "39", "USD", 1, "MON"],
      ["RareBooks Yearly", "399", "USD", data.url, "399", "USD", 1, "ANN"],
    ],
  );
});

test("the structured data text can't close its script tag (AC-13)", () => {
  const text = jsonLdText({ name: "</script><script>alert(1)</script>" });
  assert.doesNotMatch(text, /</);
  assert.equal(JSON.parse(text).name, "</script><script>alert(1)</script>");
  assert.match(read("src/layouts/Layout.astro"), /<script type="application\/ld\+json" set:html=\{jsonLdText\(jsonLd\)\}/);
});

test("the page sends the private cache header and renders the five bands in order (AC-1, AC-12)", () => {
  const page = read("src/pages/pricing.astro");
  assert.match(page, /export const prerender = false/);
  assert.match(page, /headers\.set\("Cache-Control", "private, no-cache"\)/);
  const order = ["<PricingPlans", "<PricingSetup", "<PricingIncluded", "<PricingFaq", "<HomeCta"].map((tag) =>
    page.indexOf(tag),
  );
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), "bands in order");
  assert.match(page, /canonicalPath="\/pricing"/);
  assert.match(page, /jsonLd=\{pricingJsonLd\(AppConfig\)\}/);
  // Spec 0022 AC-4: the contact modal is gone; its Contact us links open the chat.
  assert.doesNotMatch(page, /ContactUsModal/);
});

test("the homepage offer band keeps id pricing and links to /pricing (AC-14, spec 0036 AC-3)", () => {
  const band = read("src/components/marketing/home/HomeOffer.astro");
  assert.match(band, /id="pricing"/);
  assert.match(band, /href="\/pricing" variant="link" data-cta-location="pricing_more"/);
  assert.equal(offers.local.more, "See full pricing");
  assert.equal(offers.abroad.more, "See full pricing");
});

test("the setup section renders the shared offer and adds no trial button (spec 0036 AC-8, AC-9, AC-13)", () => {
  const setup = read("src/components/marketing/pricing/PricingSetup.astro");
  assert.match(setup, /id="setup"/);
  assert.match(setup, /tone="tint"/);
  assert.match(setup, /<MkOffer offer=\{setup\.offer\}/);
  assert.doesNotMatch(setup, /signUpUrl|<script/);
});

test("the meta description and the page head don't change (spec 0036 AC-14)", () => {
  const description = fill(pricingCopy.abroad.description, values);
  assert.equal(
    description,
    "One plan with every feature: TZS 300,000 a year in Tanzania, or USD 39 a month or USD 399 a year elsewhere. Start with a 21 day free trial, no card needed.",
  );
  assert.equal(pricingCopy.local.description, pricingCopy.abroad.description);
  const home = read("src/pages/index.astro");
  assert.match(home, /title="RareBooks: accounting, stock and point of sale for small businesses"/);
  assert.match(home, /canonicalPath="\/"/);
  assert.match(home, /ogImage="\/og\/home\.jpg"/);
});
