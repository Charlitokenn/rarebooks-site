// The two named offers, word for word from spec 0036 *Page copy*: Funga Daftari for Tanzania (`local`) and
// The Weekend Switch for everyone else (`abroad`). The homepage offer band (HomeOffer) and the /pricing setup
// section (PricingSetup) both render them through MkOffer, so the two pages can't drift apart. Change the
// words in the spec first, then here: every promise is checked in the spec's verify.md (AC-12).
//
// No number is typed into a string (AC-6): `{name}` placeholders are filled by `fillOffer` from
// `homeValues`, and `*word*` in a title is its one MkHighlight word.

export interface OfferItem {
  name: string;
  text: string;
  /** Only where the thing is really sold on its own, or the plan itself (AC-7). */
  price?: string;
}

export interface OfferCopy {
  name: string;
  overline: string;
  /** The homepage band's heading; /pricing uses its own setup title. */
  title: string;
  lead: string;
  items: OfferItem[];
  /** The footnote shown right after item 4 (the last setup item). */
  setupNote: string;
  guarantee: { name: string; text: string };
  /** Tanzania only. */
  capacity?: string;
  primary: string;
  more: string;
  talk: string;
}

const buttons = { primary: "Start free trial", more: "See full pricing", talk: "Talk to us" };

// Spec 0036 AC-12: if a typical import can't be confirmed as done within a weekend, the name becomes
// "The Easy Switch" here and the abroad hero title in home.ts becomes "Switch your shop's books the *easy* way".
const abroadName = "The Weekend Switch";

export const offers: { local: OfferCopy; abroad: OfferCopy } = {
  local: {
    name: "Funga Daftari",
    overline: "Funga Daftari",
    title: "Close the notebook for *good*",
    lead: "A year of RareBooks, with your shop set up for you.",
    items: [
      {
        name: "RareBooks for a year",
        text: "Point of sale, stock, invoices, credit and reports, for every user and every device.",
        price: "TZS {tzsYear}",
      },
      { name: "Shop setup done for you", text: "We enter your items, prices, opening stock and your cashier." },
      { name: "Madeni transfer", text: "We enter every customer who owes you, with their balance." },
      {
        name: "Two calls with us",
        text: "Your first sales with us on day {firstCallDay}, then your first report on day {reportCallDay}.",
      },
      {
        name: "Balance match promise",
        text: "Any balance that doesn't match your notebook, we fix free for {balanceFixDays} days.",
      },
      {
        name: "Consistency reward",
        text: "Record sales on {salesDays} of your first {ofDays} days and share a WhatsApp status, and we add {rewardMonths} months to your year.",
        price: "worth TZS {threeMonths}",
      },
    ],
    setupNote:
      "Items 2 to 4 are our Quick Start, sold on its own for {quickStart}. They're free when you pay for the year by day {freeDays} of your trial.",
    guarantee: {
      name: "The Duka Linalingana guarantee",
      text: "Count your stock within {guaranteeDays} days of paying. If your stock on screen doesn't match your shelf and we can't fix it within {stockFixDays} days, we refund your year in full. Your records stay yours as CSV files.",
    },
    capacity:
      "We set up {setupsPerMonth} shops a month, in the order they pay. If this month is full, we tell you the week your setup starts.",
    ...buttons,
  },
  abroad: {
    name: abroadName,
    overline: abroadName,
    title: "Move your whole shop, *history* included",
    lead: "The yearly plan, with the hard parts of switching done for you.",
    items: [
      {
        name: "RareBooks for a year",
        text: "Accounting, stock and point of sale, with unlimited users and devices.",
        price: "USD {usdYear}",
      },
      {
        name: "History moved for you",
        text: "We import your data from QuickBooks, Sage, Tally or your spreadsheets.",
      },
      { name: "POS and barcode setup", text: "We set up your items, price lists and cashier." },
      { name: "Clean books check", text: "We review your first month end with you on a call." },
    ],
    setupNote: "Items 2 to 4 come free with the yearly plan when you take it during your {freeDays} day trial.",
    guarantee: {
      name: "The Switch Back Free guarantee",
      text: "If RareBooks isn't right for you within {guaranteeDays} days of paying for the year, we refund you in full and hand you every record as CSV files, ready to import anywhere.",
    },
    ...buttons,
  },
};

/** The item the setup footnote follows: item 4, the last of the setup items 2 to 4. */
export const setupNoteAfter = 3;
