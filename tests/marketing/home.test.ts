// Spec 0019 AC-3, AC-4: the homepage copy helpers and the trial numbers the copy is filled from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fill, splitHighlight } from "../../src/lib/marketing/home.ts";

test("fill inserts each value exactly as stored", () => {
  assert.equal(
    fill("Free for {freeDays} days, then TZS {tzsYear} a year.", { freeDays: 21, tzsYear: "300,000" }),
    "Free for 21 days, then TZS 300,000 a year.",
  );
  assert.equal(fill("${usdYear} a year", { usdYear: "399" }), "$399 a year");
});

test("fill throws on a placeholder with no value", () => {
  assert.throws(() => fill("Decide by day {removedOnDay}", {}), /removedOnDay/);
});

test("splitHighlight finds the one highlighted word", () => {
  assert.deepEqual(splitHighlight("Your stock and sales, always *current*"), [
    "Your stock and sales, always ",
    "current",
    "",
  ]);
  assert.deepEqual(splitHighlight("Stop dreading your books. Start *trusting* them."), [
    "Stop dreading your books. Start ",
    "trusting",
    " them.",
  ]);
  assert.deepEqual(splitHighlight("No highlight"), ["No highlight", "", ""]);
});

// Spec 0019 AC-3, AC-4, AC-7, AC-9, AC-10: the copy filled from the real constants, in both versions.
import { homeCopy, type HomeCopy } from "../../src/constants/home.ts";
import { AppConfig } from "../../src/constants/index.ts";
import { hostedPlan, quickStartTZS } from "../../src/constants/pricing.ts";
import { hasQuote, homeValues, shotName } from "../../src/lib/marketing/home.ts";

const values = homeValues({
  trial: { freeDays: 21, payFromDay: 22, readOnlyFromDay: 26, removedOnDay: 30 },
  hostedPlan,
  quickStartTZS,
  offer: AppConfig.offer,
  emails: { supportEmail: "support@rarebooks.cc" },
  urls: { docsHomePath: "/getting-started/getting-started-with-rarebooks/" },
});

// Every string in a version, filled, so a missing placeholder value throws here instead of on the page.
function allText(copy: HomeCopy): string {
  const strings: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") strings.push(fill(value, values));
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(copy);
  return strings.join("\n");
}

test("every placeholder in both versions has a value", () => {
  assert.doesNotThrow(() => allText(homeCopy.local));
  assert.doesNotThrow(() => allText(homeCopy.abroad));
});

test("no 30 day trial wording, and the FAQ gives the four trial days", () => {
  for (const copy of [homeCopy.local, homeCopy.abroad]) {
    assert.doesNotMatch(allText(copy), /30 days? (free|trial)/i);
    const ends = fill(copy.faq.items[1].answer, values);
    for (const day of ["21 days", "day 22", "day 26", "day 30"]) assert.match(ends, new RegExp(day));
    assert.equal(fill(copy.trial.steps[2].title, values), "Decide by day 30");
  }
});

// Spec 0036 AC-1, AC-2: the two heroes, word for word with the values filled in.
test("Tanzania gets the Funga Daftari hero, abroad the switch hero (spec 0036 AC-1, AC-2)", () => {
  const local = homeCopy.local.hero;
  assert.equal(fill(local.title, values), "Funga daftari. Know your *shop* from your phone in 3 days.");
  assert.equal(
    fill(local.lead, values),
    "We type in your items, your stock and who owes you, so you're selling on RareBooks by day 3. If your shelf doesn't match your screen after 60 days, you get your money back.",
  );
  assert.equal(
    fill(local.priceLine, values),
    "Free for 21 days, then TZS 300,000 a year, about TZS 822 a day. Setup is free when you pay for the year by day 21.",
  );
  const abroad = homeCopy.abroad.hero;
  assert.equal(fill(abroad.title, values), "Switch your shop's books in a *weekend*");
  assert.equal(
    fill(abroad.lead, values),
    "Accounting, stock and point of sale in one place, for your whole team at one flat price. Take the yearly plan during your trial and we move your history over for you.",
  );
  assert.equal(
    fill(abroad.priceLine, values),
    "Free for 21 days, then USD 399 a year or USD 39 a month. Yearly comes with a 60 day money back guarantee.",
  );
  // Spec 0019 parts the hero keeps.
  for (const hero of [local, abroad]) {
    assert.equal(hero.overline, "For shops and small businesses");
    assert.equal(hero.primary, "Start free trial");
    assert.equal(hero.demo, "Watch the demo");
  }
});

test("trial step 2 and the existing records answer offer setup only with the year (spec 0036 AC-10)", () => {
  assert.equal(
    fill(homeCopy.local.trial.steps[1].text, values),
    "Do it yourself, or pay for the year by day 21 and we set up your shop free: your items, opening stock and the customers who owe you.",
  );
  assert.equal(
    fill(homeCopy.abroad.trial.steps[1].text, values),
    "Do it yourself, or take the yearly plan during your trial and we import your data from QuickBooks, Sage, Tally or your spreadsheets and set up your point of sale.",
  );
  assert.equal(
    fill(homeCopy.local.faq.items[2].answer, values),
    "Yes. Pay for the year by day 21 and we enter your items, opening stock and the customers who owe you, free (on its own it's TZS 75,000). We can also type in your old notebooks; ask us for a price.",
  );
  assert.equal(
    fill(homeCopy.abroad.faq.items[2].answer, values),
    "Yes. Take the yearly plan during your trial and we import your data from QuickBooks, Sage, Tally or your spreadsheets, free, and set up your point of sale for you.",
  );
  for (const copy of [homeCopy.local, homeCopy.abroad]) {
    assert.equal(copy.trial.steps[1].title, "Get set up");
    assert.equal(copy.faq.items[2].question, "Can I bring my existing records?");
    assert.equal(copy.faq.items.length, 5);
  }
});

test("the features keep their order and pick the screenshot set by country", () => {
  assert.deepEqual(
    homeCopy.local.features.rows.map((row) => row.shot),
    ["home-balances", "home-pos", "home-stock", "home-profit"],
  );
  assert.equal(shotName("home-pos", true), "home-pos-tzs");
  assert.equal(shotName("home-pos", false), "home-pos-usd");
});

test("the quote shows only when quote, name and business are all filled", () => {
  assert.equal(hasQuote({ quote: "", name: "", business: "" }), false);
  assert.equal(hasQuote({ quote: "Great", name: "Asha", business: "" }), false);
  assert.equal(hasQuote({ quote: "Great", name: "Asha", business: " " }), false);
  assert.equal(hasQuote({ quote: "Great", name: "Asha", business: "Asha Pharmacy" }), true);
});
