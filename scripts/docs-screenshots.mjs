// Takes the docs screenshots for location tracking, POS profiles and notifications (spec 0032 AC-8 to AC-10).
//
//   BOOKS_SHOTS_PASSWORD=<admin password> npm run screenshots:docs
//
// Runs only against the local seeded USD demo site, BOOKS_SHOTS_USD_URL (default http://shots-usd.localhost:8000),
// never a customer site: any address that is not localhost or a *.localhost host is refused before signing in.
// Seed the site first, in rarebooks-web: `bench --site shots-usd.localhost execute frappe_books.demo.shop.seed
// --kwargs "{'currency': 'USD'}"`.
//
// Before it captures, the script makes, only when missing, a second location "Branch", a second POS profile
// "Branch Counter" at Branch, and a demo user listed on Branch's Users table, then turns location tracking on.
// Running it again creates nothing more. This changes how the site looks for `screenshots:home` (location
// columns and the dashboard picker show), so turn tracking off again before taking homepage shots.
//
// The Notifications tab shows only when push is set up. On the local capture site only, set placeholder values
// (never a real Firebase key) and restart the server:
//
//   bench --site shots-usd.localhost set-config books_fcm_service_account '{"placeholder": true}'
//   bench --site shots-usd.localhost set-config books_fcm_web_config '{"placeholder": true}'
//   bench --site shots-usd.localhost set-config books_fcm_vapid_key placeholder
//
// Without them, the Notifications shot is skipped with a message and the other shots are still written.
//
// Every shot is 1600 by 1000 pixels (deviceScaleFactor 1), like the other *-v4.png docs images, and is written
// to public/images/docs/.

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const SITE = process.env.BOOKS_SHOTS_USD_URL || "http://shots-usd.localhost:8000";
const PASSWORD = process.env.BOOKS_SHOTS_PASSWORD;
const OUT = "public/images/docs";
const TIMEOUT = 15_000;

// The demo seed's POS profile and its stock location (frappe_books/demo/shop.py `POS_PROFILE`).
const SEED_PROFILE = "Kilima Counter";
const BRANCH = "Branch";
const BRANCH_PROFILE = "Branch Counter";
const SHOTS_USER = "docs.shots@example.test";

// Profile fields that are not copied to the Branch profile: Frappe's own, and the ones the script sets.
const NOT_COPIED = new Set([
  "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx", "doctype",
  "inventory", "cash_account", "users",
]);

/** A shot that cannot be taken on this site, so it is skipped rather than failing the others. */
class SkipShot extends Error {}

const SHOTS = [
  {
    file: "books-docs-location-tracking-1-dashboard-picker-v4.png",
    route: "/books/",
    async ready(page) {
      await page.getByRole("combobox", { name: "Location" }).click({ timeout: TIMEOUT });
      await page.getByRole("option", { name: "All locations" }).waitFor({ timeout: TIMEOUT });
      await page.getByRole("option", { name: BRANCH, exact: true }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-location-tracking-2-location-users-v4.png",
    route: `/books/edit/Location/${encodeURIComponent(BRANCH)}`,
    async ready(page) {
      // The Users table shows the user in a link field, so the email is an input's value, not page text.
      await page.waitForFunction(
        (user) => Array.from(document.querySelectorAll("input")).some((input) => input.value === user),
        SHOTS_USER,
        { timeout: TIMEOUT },
      );
      await settle(page);
    },
  },
  {
    file: "books-docs-transactional-entries-6-profile-picker-v4.png",
    route: "/books/pos",
    async ready(page) {
      const picker = page.getByTestId("pos-profile-picker");
      await picker.waitFor({ timeout: TIMEOUT });
      await picker.getByText(BRANCH_PROFILE).waitFor({ timeout: TIMEOUT });
      await picker.getByText(SEED_PROFILE).first().waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-notifications-1-settings-tab-v4.png",
    route: "/books/settings?tab=NotificationSettings",
    async ready(page) {
      const pushOn = await page.evaluate(() => Boolean(window.frappe?.boot?.books?.push));
      if (!pushOn) {
        throw new SkipShot(
          "push is not set up on this site. Set the three placeholder books_fcm_* values described at the top of " +
            "this script, restart the server, and run it again.",
        );
      }
      await page.getByText("Daily low stock reminder", { exact: true }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
];

if (!PASSWORD) {
  console.error("Set BOOKS_SHOTS_PASSWORD to the Administrator password of the local demo site.");
  process.exit(1);
}
assertLocal(SITE);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const skipped = [];
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  // The support chat widget would cover part of every shot.
  await context.route(/embed\.tawk\.to/, (route) => route.abort());
  const page = await context.newPage();
  await signIn(page);
  await prepareDemoData(page);

  for (const shot of SHOTS) {
    const target = `${SITE}${shot.route}`;
    try {
      const response = await page.goto(target, { waitUntil: "networkidle", timeout: TIMEOUT });
      if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
      await shot.ready(page);
      if (await page.getByTestId("subscription-banner").count()) {
        throw new Error("a subscription banner is showing; use an unmanaged demo site");
      }
      await page.screenshot({ path: join(OUT, shot.file) });
      console.log(`${shot.file}: ${target}`);
    } catch (error) {
      if (error instanceof SkipShot) {
        skipped.push(shot.file);
        console.warn(`Skipped ${shot.file}: ${error.message}`);
        continue;
      }
      throw new Error(`${shot.file} failed at ${target}: ${error.message.split("\n")[0]}`);
    }
  }
  await context.close();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
if (!process.exitCode && skipped.length) {
  console.warn(`Done, with ${skipped.length} shot skipped: ${skipped.join(", ")}`);
}

/** Refuses anything but this machine, so a customer or public demo site is never touched (AC-8). */
function assertLocal(address) {
  let host;
  try {
    host = new URL(address).hostname;
  } catch {
    console.error(`BOOKS_SHOTS_USD_URL is not a valid address: ${address}`);
    process.exit(1);
  }
  if (host !== "localhost" && !host.endsWith(".localhost")) {
    console.error(`Refusing to run against ${host}: only localhost or a *.localhost demo site is allowed.`);
    process.exit(1);
  }
}

// Signs in from the page: Chromium resolves *.localhost to this machine, Node's own requests don't.
async function signIn(page) {
  await page.goto(`${SITE}/api/method/ping`, { timeout: TIMEOUT });
  const status = await page.evaluate(
    (pwd) =>
      fetch("/api/method/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usr: "Administrator", pwd }),
      }).then((response) => response.status),
    PASSWORD,
  );
  if (status !== 200) throw new Error(`Could not sign in to ${SITE} (HTTP ${status}); check BOOKS_SHOTS_PASSWORD.`);
  // /books sets the session's CSRF token, which every write below sends.
  await page.goto(`${SITE}/books/`, { waitUntil: "networkidle", timeout: TIMEOUT });
}

/** The second location, its profile and user, and tracking on; each step only when missing (AC-8). */
async function prepareDemoData(page) {
  if (!(await get(page, "Books Location", BRANCH))) {
    await write(page, "POST", "Books Location", "", { name: BRANCH });
    console.log(`Made the location ${BRANCH}.`);
  }

  if (!(await get(page, "Books Pos Profile", BRANCH_PROFILE))) {
    const seed = await get(page, "Books Pos Profile", SEED_PROFILE);
    if (!seed) throw new Error(`The demo POS profile ${SEED_PROFILE} is missing; seed the site first.`);
    const copied = Object.fromEntries(Object.entries(seed).filter(([key]) => !NOT_COPIED.has(key)));
    await write(page, "POST", "Books Pos Profile", "", { ...copied, name: BRANCH_PROFILE, inventory: BRANCH });
    console.log(`Made the POS profile ${BRANCH_PROFILE}.`);
  }

  if (!(await get(page, "User", SHOTS_USER))) {
    await write(page, "POST", "User", "", {
      email: SHOTS_USER,
      first_name: "Docs",
      last_name: "Shots",
      send_welcome_email: 0,
      roles: [{ role: "Books User" }],
    });
    console.log(`Made the user ${SHOTS_USER}.`);
  }

  const branch = await get(page, "Books Location", BRANCH);
  if (!(branch.users || []).some((row) => row.user === SHOTS_USER)) {
    await write(page, "PUT", "Books Location", BRANCH, {
      users: [...(branch.users || []), { user: SHOTS_USER, is_default: 1 }],
    });
    console.log(`Listed ${SHOTS_USER} on ${BRANCH}.`);
  }

  const settings = await get(page, "Books Accounting Settings", "Books Accounting Settings");
  if (!settings.enable_location_tracking) {
    await write(page, "PUT", "Books Accounting Settings", "Books Accounting Settings", {
      enable_location_tracking: 1,
    });
    console.log("Turned location tracking on.");
  }
}

/** A document, or null when it does not exist. */
async function get(page, doctype, name) {
  const { status, body } = await call(page, "GET", doctype, name);
  if (status === 404) return null;
  if (status !== 200) throw new Error(`Could not read ${doctype} ${name} (HTTP ${status}): ${serverMessage(body)}`);
  return body.data;
}

async function write(page, method, doctype, name, data) {
  const { status, body } = await call(page, method, doctype, name, data);
  if (status !== 200) {
    throw new Error(`Could not save ${doctype} ${name || data.name || ""} (HTTP ${status}): ${serverMessage(body)}`);
  }
  return body.data;
}

function call(page, method, doctype, name, data) {
  const path = `/api/resource/${encodeURIComponent(doctype)}${name ? `/${encodeURIComponent(name)}` : ""}`;
  return page.evaluate(
    async ({ method, path, data }) => {
      const response = await fetch(path, {
        method,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-Frappe-CSRF-Token": window.csrf_token,
        },
        body: data ? JSON.stringify(data) : undefined,
      });
      return { status: response.status, body: await response.json().catch(() => ({})) };
    },
    { method, path, data },
  );
}

/** Frappe's message for a refused call, without its HTML. */
function serverMessage(body) {
  let text = body.exception || body.message || "";
  try {
    const messages = JSON.parse(body._server_messages || "[]").map((raw) => JSON.parse(raw).message);
    if (messages.length) text = messages.join(" ");
  } catch {
    // Keep the exception text.
  }
  return String(text).replace(/<[^>]+>/g, "");
}

// Lets animations and charts finish before the shot.
async function settle(page) {
  const pulse = page.locator(".animate-pulse").first();
  if (await pulse.count()) await pulse.waitFor({ state: "detached", timeout: TIMEOUT });
  await page.waitForTimeout(800);
}
