// Takes the docs screenshots for location tracking, POS profiles and notifications (spec 0032 AC-8 to AC-10), for
// POS discounts (spec 0050 AC-21), and for the online store.
//
//   BOOKS_SHOTS_PASSWORD=<admin password> npm run screenshots:docs
//   BOOKS_SHOTS_PASSWORD=<admin password> npm run screenshots:docs -- online-store
//
// With a word after `--`, only the shots with that word in their file name are taken.
//
// Runs only against the local seeded USD demo site, BOOKS_SHOTS_USD_URL (default http://shots-usd.localhost:8000),
// never a customer site: any address that is not localhost or a *.localhost host is refused before signing in.
// Seed the site first, in rarebooks-web: `bench --site shots-usd.localhost execute frappe_books.demo.shop.seed
// --kwargs "{'currency': 'USD'}"`.
//
// Before it captures, the script makes, only when missing, a second location "Branch", a second POS profile
// "Branch Counter" at Branch, a demo user listed on Branch's Users table, and a Books Manager user
// docs.manager@example.test whose password is BOOKS_SHOTS_PASSWORD, then turns location tracking on. An existing
// manager user only gets its missing role or enabled flag; its password is never changed.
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
// Push is never on for Administrator, so the Notifications shot is taken last, signed in as
// docs.manager@example.test in its own browser session (spec 0032 AC-10). Without the placeholders, or when that
// user can't sign in, the shot is skipped with a message naming the cause and the other shots are still written.
//
// The online store shots turn the demo site's store on, publish the seeded items in three item groups and place one
// order as a buyer, each only when missing. The settings shot shows the site's own address, so give the capture site a
// made up one first: `bench --site shots-usd.localhost set-config host_name https://kilima-hardware.example`,
// and turn its developer mode off after the seed, or Frappe adds the port to that address.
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
// Takes the Notifications shot: push is never on for Administrator (spec 0026 AC-2), and @example.test counts as a
// real email (only @example.com is refused), so this Books Manager gets push and can read the tab (spec 0032 AC-10).
const MANAGER_USER = "docs.manager@example.test";
const MANAGER_ROLE = "Books Manager";

const STORE = "Books Store Settings";
const DELIVERY_ITEM = "Local delivery";
// The seeded items that go on the store, by the item group the store home shows them under.
const STORE_GROUPS = {
  Building: ["Cement 50kg bag", "Iron sheet 3m gauge 30", "Steel bar 12mm 12m", "Tile adhesive 20kg"],
  Electrical: ["Electric cable 2.5mm 100m", "LED bulb 9W", "Socket outlet double"],
  Paint: ["Emulsion paint white 4L", "Gloss paint red 1L", "Paint brush 3 inch"],
};

// Profile fields that are not copied to the Branch profile: Frappe's own, and the ones the script sets.
const NOT_COPIED = new Set([
  "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx", "doctype",
  "inventory", "cash_account", "users",
]);

// Made up, like every name on the demo site. 555 01xx numbers are kept for fiction.
const BUYER = { name: "Neema Mushi", phone: "+1 202 555 0143", area: "12 Harbour Road", note: "Please call before you come." };

// Phone shots are 780 by 1688 pixels, twice the size of the screen they are taken on.
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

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
    file: "books-docs-transactional-entries-1-pos-settings-v4.png",
    route: "/books/settings?tab=POSSettings",
    async ready(page) {
      await prepareDiscounts(page);
      // The app drops this address once the dialog is open, so open it again rather than reload.
      await page.goto(`${SITE}/books/settings?tab=POSSettings`, { waitUntil: "networkidle", timeout: TIMEOUT });
      const maximum = page.getByRole("dialog").getByText("Maximum Discount Amount", { exact: true });
      await maximum.waitFor({ timeout: TIMEOUT });
      await maximum.evaluate((label) => label.scrollIntoView({ block: "center" }));
      await settle(page);
    },
  },
  {
    file: "books-docs-transactional-entries-7-sale-discount-v4.png",
    route: "/books/pos",
    async ready(page) {
      await fillCart(page);
      await page.getByRole("button", { name: "Add sale discount" }).click({ timeout: TIMEOUT });
      const dialog = page.getByRole("dialog", { name: "Sale discount" });
      await dialog.getByRole("button", { name: "10%" }).click({ timeout: TIMEOUT });
      await dialog.getByRole("button", { name: "Remove discount" }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-transactional-entries-8-discount-warning-v4.png",
    route: "/books/pos",
    async ready(page) {
      await fillCart(page, 2);
      await page.getByRole("button", { name: "Add sale discount" }).click({ timeout: TIMEOUT });
      const dialog = page.getByRole("dialog", { name: "Sale discount" });
      await dialog.getByRole("button", { name: "10%" }).click({ timeout: TIMEOUT });
      await dialog.getByRole("button", { name: "Done" }).click({ timeout: TIMEOUT });
      // The percent grows past the maximum with the cart.
      for (let extra = 0; extra < 2; extra++) {
        await page.getByText("Claw hammer", { exact: true }).first().click({ timeout: TIMEOUT });
      }
      await page.getByRole("status").getByText("The maximum is").waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-transactional-entries-5-phone-cart-v4.png",
    route: "/books/pos",
    asPhone: true,
    async ready(page) {
      await fillCart(page);
      await page.getByRole("button", { name: /items/ }).last().click({ timeout: TIMEOUT });
      await page.getByRole("button", { name: "Add sale discount" }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-online-store-1-settings-v4.png",
    route: "/books/online-store",
    store: true,
    async ready(page) {
      await page.getByText("Store is on", { exact: true }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-online-store-2-store-home-v4.png",
    route: "/",
    store: true,
    asBuyer: true,
    async ready(page) {
      await page.getByRole("heading", { name: "Building" }).waitFor({ timeout: TIMEOUT });
    },
  },
  {
    file: "books-docs-online-store-3-publish-items-v4.png",
    route: "/books/list/Item",
    store: true,
    async ready(page) {
      await page.getByRole("button", { name: "Select", exact: true }).click({ timeout: TIMEOUT });
      for (const item of ["Wheelbarrow", "Claw hammer"]) {
        await page.getByRole("row").filter({ hasText: item }).getByRole("checkbox").check({ timeout: TIMEOUT });
      }
      await page.getByRole("button", { name: "Online store", exact: true }).click({ timeout: TIMEOUT });
      await page.getByRole("menuitem", { name: "Publish on store" }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-online-store-4-order-v4.png",
    route: "/books/list/OnlineOrder",
    store: true,
    async ready(page) {
      await page.getByRole("row").filter({ hasText: BUYER.name }).first().click({ timeout: TIMEOUT });
      await page.getByRole("button", { name: "Copy order link" }).waitFor({ timeout: TIMEOUT });
      await settle(page);
    },
  },
  {
    file: "books-docs-notifications-1-settings-tab-v4.png",
    route: "/books/settings?tab=NotificationSettings",
    asManager: true,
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

const only = process.argv[2] ?? "";
const picked = SHOTS.filter(({ file }) => file.includes(only));
if (!picked.length) {
  console.error(`No shot has "${only}" in its file name.`);
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const skipped = [];
try {
  const context = await newShotContext();
  const page = await context.newPage();
  const adminStatus = await signIn(page, "Administrator");
  if (adminStatus !== 200) {
    throw new Error(`Could not sign in to ${SITE} (HTTP ${adminStatus}); check BOOKS_SHOTS_PASSWORD.`);
  }
  const managerSkip = picked.some(({ store }) => !store) ? await prepareDemoData(page) : null;
  if (picked.some(({ store }) => store)) await prepareStore(page);

  for (const shot of picked) {
    const target = `${SITE}${shot.route}`;
    // The manager's and the buyer's shots get their own session, so the other shots stay as Administrator.
    const shotContext =
      shot.asManager || shot.asBuyer || shot.asPhone ? await newShotContext(shot.asPhone ? PHONE : {}) : null;
    try {
      const shotPage = shotContext ? await shotContext.newPage() : page;
      if (shot.asManager) await signInManager(shotPage, managerSkip);
      if (shot.asPhone) await signIn(shotPage, "Administrator");
      const response = await shotPage.goto(target, { waitUntil: "networkidle", timeout: TIMEOUT });
      if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
      await shot.ready(shotPage);
      if (await shotPage.getByTestId("subscription-banner").count()) {
        throw new Error("a subscription banner is showing; use an unmanaged demo site");
      }
      await shotPage.screenshot({ path: join(OUT, shot.file) });
      console.log(`${shot.file}: ${target}`);
    } catch (error) {
      if (error instanceof SkipShot) {
        skipped.push(shot.file);
        console.warn(`Skipped ${shot.file}: ${error.message}`);
        continue;
      }
      throw new Error(`${shot.file} failed at ${target}: ${error.message.split("\n")[0]}`);
    } finally {
      await shotContext?.close();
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

/** A browser session for shots: 1600 by 1000, with the support chat widget blocked (it would cover the shot). */
async function newShotContext(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
    ...options,
  });
  await context.route(/embed\.tawk\.to/, (route) => route.abort());
  return context;
}

// Signs in from the page: Chromium resolves *.localhost to this machine, Node's own requests don't. Opens the site
// first, so the request has an origin, and returns the login status for the caller to judge.
async function signIn(page, usr) {
  await page.goto(`${SITE}/api/method/ping`, { timeout: TIMEOUT });
  const status = await page.evaluate(
    ({ usr, pwd }) =>
      fetch("/api/method/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usr, pwd }),
      }).then((response) => response.status),
    { usr, pwd: PASSWORD },
  );
  // /books sets the session's CSRF token, which every write below sends.
  if (status === 200) await page.goto(`${SITE}/books/`, { waitUntil: "networkidle", timeout: TIMEOUT });
  return status;
}

/** Signs in as the manager for the Notifications shot, or skips it with the cause (spec 0032 AC-10). */
async function signInManager(page, managerSkip) {
  if (managerSkip) throw new SkipShot(managerSkip);
  const status = await signIn(page, MANAGER_USER);
  if (status === 401) throw new SkipShot(`could not sign in as ${MANAGER_USER} (it may have another password).`);
  if (status !== 200) throw new Error(`Could not sign in as ${MANAGER_USER} (HTTP ${status}).`);
}

/** Lets the seeded counter give discounts, up to 20% and `amount` a sale (spec 0050); its settings are read when a page loads. */
async function prepareDiscounts(page, amount = 50) {
  await write(page, "PUT", "Books Accounting Settings", "Books Accounting Settings", { enable_discounting: 1 });
  const allowed = { can_edit_discount: 1, max_discount_percent: 20, max_discount_amount: amount };
  await write(page, "PUT", "Books Pos Settings", "Books Pos Settings", allowed);
  await write(page, "PUT", "Books Pos Profile", SEED_PROFILE, allowed);
}

/** Two items in the cart of the seeded counter, with discounts allowed up to `amount` a sale. */
async function fillCart(page, amount) {
  await prepareDiscounts(page, amount);
  await page.reload({ waitUntil: "networkidle", timeout: TIMEOUT });
  const picker = page.getByTestId("pos-profile-picker");
  if (await picker.count()) await picker.getByText(SEED_PROFILE).first().click({ timeout: TIMEOUT });
  for (const item of ["Claw hammer", "Paint brush 3 inch"]) {
    await page.getByText(item, { exact: true }).first().click({ timeout: TIMEOUT });
  }
  await settle(page);
}

/**
 * The second location, its profile and user, the manager user, and tracking on; each step only when missing (AC-8).
 * Returns why the Notifications shot can't be taken, or null.
 */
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

  const managerSkip = await prepareManager(page);

  const settings = await get(page, "Books Accounting Settings", "Books Accounting Settings");
  if (!settings.enable_location_tracking) {
    await write(page, "PUT", "Books Accounting Settings", "Books Accounting Settings", {
      enable_location_tracking: 1,
    });
    console.log("Turned location tracking on.");
  }
  return managerSkip;
}

/**
 * The Books Manager who takes the Notifications shot. A new one gets BOOKS_SHOTS_PASSWORD; an existing one only gets
 * its missing role or enabled flag, never a new password (spec 0032 AC-8). Returns a skip cause, or null.
 */
async function prepareManager(page) {
  const manager = await get(page, "User", MANAGER_USER);
  if (!manager) {
    const { status, body } = await call(page, "POST", "User", "", {
      email: MANAGER_USER,
      first_name: "Docs",
      last_name: "Manager",
      enabled: 1,
      send_welcome_email: 0,
      new_password: PASSWORD,
      roles: [{ role: MANAGER_ROLE }],
    });
    // Frappe answers 417 when the site's password policy refuses the password.
    if (status === 417) return "the site's password policy refused BOOKS_SHOTS_PASSWORD.";
    if (status !== 200) {
      throw new Error(`Could not save User ${MANAGER_USER} (HTTP ${status}): ${serverMessage(body)}`);
    }
    console.log(`Made the user ${MANAGER_USER}.`);
    return null;
  }

  const roles = manager.roles || [];
  const hasRole = roles.some((row) => row.role === MANAGER_ROLE);
  if (!hasRole || !manager.enabled) {
    await write(page, "PUT", "User", MANAGER_USER, {
      enabled: 1,
      ...(hasRole ? {} : { roles: [...roles, { role: MANAGER_ROLE }] }),
    });
    console.log(`Gave ${MANAGER_USER} the ${MANAGER_ROLE} role and turned it on.`);
  }
  return null;
}

/** The demo shop's online store: on, with items in groups and one order, each step only when missing. */
async function prepareStore(page) {
  const accounting = await get(page, "Books Accounting Settings", "Books Accounting Settings");
  if (!accounting.enableitem_group) {
    await write(page, "PUT", "Books Accounting Settings", "Books Accounting Settings", { enableitem_group: 1 });
  }
  for (const [group, items] of Object.entries(STORE_GROUPS)) {
    if (!(await get(page, "Books Item Group", group))) await write(page, "POST", "Books Item Group", "", { name: group });
    for (const name of items) {
      const item = await get(page, "Books Item", name);
      if (!item) throw new Error(`The demo item ${name} is missing; seed the site first.`);
      if (!item.show_in_store || item.item_group !== group) {
        await write(page, "PUT", "Books Item", name, { item_group: group, show_in_store: 1 });
      }
    }
  }
  if (!(await get(page, "Books Item", DELIVERY_ITEM))) {
    await write(page, "POST", "Books Item", "", { name: DELIVERY_ITEM, item_type: "Service", item_usage: "Sales" });
  }

  const store = await get(page, STORE, STORE);
  if (!store.store_enabled) {
    await write(page, "PUT", STORE, STORE, {
      store_enabled: 1,
      store_name: "Kilima Hardware",
      store_tagline: "Tools, paint and building supplies",
      brand_color: "#0f766e",
      offer_delivery: 1,
      delivery_location: "Stores",
      delivery_fee: 5,
      delivery_fee_item: DELIVERY_ITEM,
      offer_pickup: 1,
      pickup_points: [
        { label: "Main shop", address: "4 Market Street", opening_hours: "Monday to Saturday, 8 to 6", location: "Stores" },
      ],
      payment_options: [
        { label: "Bank transfer", instructions: "Kilima Bank, account 0100 200 300", payment_method: "Bank" },
      ],
      pay_on_delivery: 1,
      pay_on_delivery_method: "Cash",
      whatsapp_number: "12025550143",
      email: "shop@kilima-hardware.example",
      return_policy: "Bring it back unused within 7 days, with your order number.",
    });
    console.log("Turned the online store on.");
  }

  const { body } = await call(page, "GET", "Books Online Order", "");
  if (!body.data?.length) await placeOrder();
}

/** Orders two bags of cement as a buyer would, with no account. */
async function placeOrder() {
  const context = await newShotContext();
  try {
    const page = await context.newPage();
    await page.goto(`${SITE}/item/${encodeURIComponent("Cement 50kg bag")}`, { timeout: TIMEOUT });
    await page.getByRole("button", { name: "Add to cart" }).click({ timeout: TIMEOUT });
    await page.goto(`${SITE}/cart`, { timeout: TIMEOUT });
    await page.getByRole("button", { name: "One more" }).click({ timeout: TIMEOUT });
    await page.getByRole("radio", { name: "Delivery" }).check({ timeout: TIMEOUT });
    await page.getByRole("link", { name: "Checkout" }).click({ timeout: TIMEOUT });
    await page.getByLabel("Name", { exact: true }).fill(BUYER.name, { timeout: TIMEOUT });
    await page.getByLabel("Phone", { exact: true }).fill(BUYER.phone);
    await page.getByLabel("Area or street").fill(BUYER.area);
    await page.getByLabel(/note/i).fill(BUYER.note);
    await page.getByRole("radio", { name: "Bank transfer" }).check({ timeout: TIMEOUT });
    await page.getByRole("button", { name: "Place order" }).click({ timeout: TIMEOUT });
    await page.getByRole("heading", { name: "Thank you" }).waitFor({ timeout: TIMEOUT });
    console.log("Placed one order as a buyer.");
  } finally {
    await context.close();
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
