// The user docs for location tracking, per user POS profiles and push notifications (spec 0032). These lock in
// the parts of the contract that stay true as the wording is polished: the pages and their titles, the bold UI
// labels and event titles a reader looks for, the links from every page the features touch, the sentences the
// POS rewrite removed, the four screenshots and their size, and the capture script's local only guard.
// Tags say `spec 0032 AC-n`, since a bare AC-n in this folder means spec 0024.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import GithubSlugger from "github-slugger";

const DOCS = "src/content/docs";
const IMAGES = "public/images/docs";
const SCRIPT = "scripts/docs-screenshots.mjs";

const read = (page: string) => readFileSync(join(DOCS, `${page}.mdx`), "utf8");
/** The page text on one line, so a check does not depend on where the source wraps. */
const flat = (page: string) => read(page).replace(/\s+/g, " ");
const title = (page: string) => read(page).match(/^title:\s*"?(.*?)"?\s*$/m)?.[1];

const LOCATION_PAGE = "settings/location-tracking";
const NOTIFICATIONS_PAGE = "settings/notifications";
const POS_PAGE = "transactions/point-of-sale";

const SHOTS = [
  { file: "books-docs-location-tracking-1-dashboard-picker-v4.png", page: LOCATION_PAGE },
  { file: "books-docs-location-tracking-2-location-users-v4.png", page: LOCATION_PAGE },
  { file: "books-docs-transactional-entries-6-profile-picker-v4.png", page: POS_PAGE },
  { file: "books-docs-notifications-1-settings-tab-v4.png", page: NOTIFICATIONS_PAGE },
];

const TOUCHED = [
  LOCATION_PAGE,
  NOTIFICATIONS_PAGE,
  POS_PAGE,
  "financial-reports/profit-and-loss-statement",
  "financial-reports/general-ledger",
  "financial-reports/balance-sheet",
  "financial-reports/trial-balance",
  "basics/dashboard",
  "transactions/journal-entries",
  "transactions/payments",
  "transactions/sales-invoice",
  "getting-started/roles-and-permissions",
  "getting-started/using-rarebooks-on-a-phone",
  "settings/settings",
  "masters/items",
  // The online store pages, and the pages that link to them.
  "online-store/set-up-your-store",
  "online-store/publish-items",
  "online-store/delivery-and-payments",
  "online-store/online-orders",
  "online-store/ad-pixels",
  "masters/price-list",
  "settings/number-series",
];

function missing(page: string, needles: string[]): string[] {
  const text = flat(page);
  return needles.filter((needle) => !text.includes(needle));
}

/** The heading slugs of a page, made the way Starlight makes them. */
function anchors(page: string): Set<string> {
  const slugger = new GithubSlugger();
  return new Set([...read(page).matchAll(/^#{2,6}\s+(.+?)\s*$/gm)].map(([, heading]) => slugger.slug(heading)));
}

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(join(IMAGES, file));
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", `${file} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test("the Location Tracking page exists with its title and the labels it explains", () => {
  // covers: spec 0032 AC-1
  assert.equal(title(LOCATION_PAGE), "Location Tracking");
  assert.deepEqual(
    missing(LOCATION_PAGE, [
      "**Track income and expenses by location**",
      "**General**",
      "**Location**",
      "All locations",
      "No location",
      "**Users**",
      "**Default**",
      "Duplicate",
      "Administrator",
      "Balance Sheet",
      "Trial Balance",
      "Account balances",
    ]),
    [],
  );
});

test("every page the location feature touches links to Location Tracking", () => {
  // covers: spec 0032 AC-2, AC-5
  const pages = [
    "financial-reports/profit-and-loss-statement",
    "financial-reports/general-ledger",
    "financial-reports/balance-sheet",
    "financial-reports/trial-balance",
    "basics/dashboard",
    "transactions/journal-entries",
    "transactions/payments",
    "transactions/sales-invoice",
    "getting-started/roles-and-permissions",
    "settings/settings",
    POS_PAGE,
  ];
  assert.deepEqual(
    // A link may point at a section of the page, such as /settings/location-tracking/#dashboard.
    pages.filter((page) => !/\]\(\/settings\/location-tracking\/(#[^)]+)?\)/.test(read(page))),
    [],
  );
});

test("the Point of Sale page names the profile labels of the rewrite", () => {
  // covers: spec 0032 AC-3, AC-4
  assert.deepEqual(
    missing(POS_PAGE, [
      "**Users**",
      "**Counter Cash Account**",
      "**Inventory**",
      "**Choose a POS profile**",
      "**Switch profile**",
      "**POS Profile**",
      "**Open POS shift**",
    ]),
    [],
  );
});

test("the Point of Sale page has none of the sentences the rewrite removed", () => {
  // covers: spec 0032 AC-4
  const text = flat(POS_PAGE).toLowerCase();
  const removed = [
    "each user has their own shift",
    "a user can have only one open shift",
    "each cashier selects a profile when they open a shift",
    // The cart of a return shows negative amounts, not negative quantities (rarebooks-site 7e62329).
    "negative quantities",
  ];
  assert.deepEqual(
    removed.filter((sentence) => text.includes(sentence)),
    [],
  );
});

test("the Notifications page exists with its menu items, events and settings tab", () => {
  // covers: spec 0032 AC-6
  assert.equal(title(NOTIFICATIONS_PAGE), "Notifications");
  assert.deepEqual(
    missing(NOTIFICATIONS_PAGE, [
      "**Turn on notifications**",
      "**Turn off notifications**",
      "Payment received",
      "Low stock",
      "Daily low stock reminder",
      "Subscription",
      "08:00",
      "90 days",
      "Books Manager",
      "System Manager",
      "](/getting-started/using-rarebooks-on-a-phone/",
    ]),
    [],
  );
});

test("the Notifications page never mentions Firebase or site config keys", () => {
  // covers: spec 0032 AC-6
  assert.doesNotMatch(read(NOTIFICATIONS_PAGE), /firebase|books_fcm|set-config|site.?config/i);
});

test("the Items page documents Reorder level and links to Notifications, and so does the phone page", () => {
  // covers: spec 0032 AC-7
  assert.match(read("masters/items"), /^### Reorder Level$/m);
  assert.deepEqual(missing("masters/items", ["**Reorder level**", "**Track Inventory**", "`0`"]), []);
  for (const page of ["masters/items", "getting-started/using-rarebooks-on-a-phone"]) {
    assert.ok(read(page).includes("](/settings/notifications/)"), `${page} does not link to Notifications`);
  }
});

test("the four new screenshots follow the docs name pattern and are 1600 by 1000", () => {
  // covers: spec 0032 AC-9
  for (const { file } of SHOTS) {
    assert.match(file, /^books-docs-[a-z-]+-\d+-[a-z-]+-v4\.png$/);
    assert.ok(existsSync(join(IMAGES, file)), `${file} is missing`);
    assert.deepEqual(pngSize(file), { width: 1600, height: 1000 }, file);
  }
});

test("each new screenshot is used on its page with alt text", () => {
  // covers: spec 0032 AC-9
  for (const { file, page } of SHOTS) {
    const alt = read(page).match(new RegExp(`!\\[([^\\]]*)\\]\\(/images/docs/${file.replace(/\./g, "\\.")}\\)`))?.[1];
    assert.ok(alt !== undefined, `${page} does not show ${file}`);
    assert.ok(alt.trim().length > 20, `${file} on ${page} has no real alt text`);
  }
});

test("the docs head snapshot holds both new pages", () => {
  // covers: spec 0032 AC-12
  const snapshot = JSON.parse(readFileSync("tests/docs/docs-head-snapshot.json", "utf8"));
  for (const route of ["/settings/location-tracking/", "/settings/notifications/"]) {
    assert.equal(snapshot[route]?.canonical, `https://rarebooks.cc${route}`, `${route} is not in the snapshot`);
  }
});

test("the new pages sit in the settings folder, which the sidebar fills on its own", () => {
  // covers: spec 0032 AC-12
  assert.match(readFileSync("astro.config.mjs", "utf8"), /autogenerate:\s*\{\s*directory:\s*"settings"/);
});

test("every docs link and anchor in the touched pages leads to a page and heading that exist", () => {
  // covers: spec 0032 AC-2, AC-5, AC-6, AC-7
  const broken: string[] = [];
  for (const page of TOUCHED) {
    for (const [, target, anchor] of read(page).matchAll(/\]\(\/((?!images\/)[^)#]*?)\/?(?:#([^)]+))?\)/g)) {
      if (!existsSync(join(DOCS, `${target}.mdx`))) {
        broken.push(`${page}: /${target}/ has no page`);
      } else if (anchor && !anchors(target).has(anchor)) {
        broken.push(`${page}: /${target}/#${anchor} has no heading`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test("every image the touched pages show exists", () => {
  // covers: spec 0032 AC-9
  const gone: string[] = [];
  for (const page of TOUCHED) {
    for (const [, file] of read(page).matchAll(/\]\(\/images\/docs\/([^)]+)\)/g)) {
      if (!existsSync(join(IMAGES, file))) gone.push(`${page}: ${file}`);
    }
  }
  assert.deepEqual(gone, []);
});

// The capture script imports Playwright first, so without it the script fails before its guard runs. The checks
// read the guard's own message, never the exit code alone, so a missing module can't pass for a refusal.
const noPlaywright = existsSync("node_modules/playwright") ? false : "playwright is not installed: run `npm install`";
const SECRET = "spec-0032-secret-password";

function runScript(env: Record<string, string>) {
  const { PATH = "", HOME = "" } = process.env;
  // A clean environment, so a password or address set in this shell can't leak into the run. The cast is needed
  // because worker-configuration.d.ts marks the Worker's secrets as required on ProcessEnv.
  const clean = { PATH, HOME, ...env } as unknown as NodeJS.ProcessEnv;
  return spawnSync(process.execPath, [SCRIPT], { env: clean, encoding: "utf8", timeout: 30_000 });
}

test("the capture script stops when BOOKS_SHOTS_PASSWORD is not set", { skip: noPlaywright }, () => {
  // covers: spec 0032 AC-8
  const run = runScript({});
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Set BOOKS_SHOTS_PASSWORD/);
});

test("the capture script refuses any site that is not localhost or a *.localhost host", { skip: noPlaywright }, () => {
  // covers: spec 0032 AC-8
  for (const address of [
    "https://demo-us.rarebooks.cc",
    "http://localhost.example.com:8000",
    "http://shots-usd.localhost.evil.com",
    "http://127.0.0.1:8000",
  ]) {
    const run = runScript({ BOOKS_SHOTS_PASSWORD: SECRET, BOOKS_SHOTS_USD_URL: address });
    assert.equal(run.status, 1, address);
    assert.match(run.stderr, /Refusing to run against/, address);
    assert.ok(!`${run.stdout}${run.stderr}`.includes(SECRET), `the password was printed for ${address}`);
  }
});

test("the capture script refuses an address it cannot read", { skip: noPlaywright }, () => {
  // covers: spec 0032 AC-8
  const run = runScript({ BOOKS_SHOTS_PASSWORD: SECRET, BOOKS_SHOTS_USD_URL: "not an address" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /not a valid address/);
  assert.ok(!`${run.stdout}${run.stderr}`.includes(SECRET));
});
