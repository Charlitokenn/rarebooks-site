// Every landing page passes through the middleware that sets `rb_attr` (spec 0037 AC-2). A page served as a
// static file skips the Worker, so its layout would need the fallback partial `AttributionCookie.astro`; today
// no layout does, so the partial does not exist. The build check reads dist/client; with no build it is
// skipped, with a message saying so.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";

import { CLIENT_DIR, SNAPSHOT_FILE } from "../../scripts/docs-head-snapshot.mjs";

const root = join(new URL(".", import.meta.url).pathname, "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const PARTIAL = "AttributionCookie";
// The landing paths AC-2 names; none of them may be a static file.
const LANDING = ["/", "/pricing/", "/auth/sign-up/", "/welcome/", "/compare/", "/alternatives/"];

function files(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, found);
    else found.push(path);
  }
  return found;
}

/** The layouts in src/layouts/ that a prerendered page uses: they skip the middleware. */
function layoutsSkippingTheMiddleware(): string[] {
  const layouts = readdirSync(join(root, "src/layouts")).map((name) => name.replace(/\.astro$/, ""));
  const skipping = new Set<string>();
  for (const page of files(join(root, "src/pages")).filter((path) => path.endsWith(".astro"))) {
    const source = readFileSync(page, "utf8");
    if (!/export const prerender = true/.test(source)) continue;
    for (const layout of layouts) {
      if (new RegExp(`from ["'][^"']*layouts/${layout}\\.astro["']`).test(source)) skipping.add(layout);
    }
  }
  return [...skipping];
}

test("a layout that serves a prerendered page carries the fallback partial", () => {
  // covers: AC-2
  for (const layout of layoutsSkippingTheMiddleware()) {
    assert.match(read(`src/layouts/${layout}.astro`), new RegExp(PARTIAL), `${layout} skips the middleware`);
  }
});

test("the guard finds a prerendered page's layout", () => {
  // covers: AC-2
  const source = 'import Layout from "../layouts/Layout.astro";\nexport const prerender = true;';
  assert.ok(/export const prerender = true/.test(source) && /from ["'][^"']*layouts\/Layout\.astro["']/.test(source));
});

const built = existsSync(CLIENT_DIR);
const skip = built ? false : "no build in dist/client: run `npm run build` first";

test("only Starlight docs pages are static files, and no landing path is", { skip }, () => {
  // covers: AC-2 (the docs and blog skip the middleware; whether tagged links may point there is an open question in spec 0037)
  const docs = new Set(Object.keys(JSON.parse(readFileSync(SNAPSHOT_FILE, "utf8"))));
  const pages = files(CLIENT_DIR)
    .filter((path) => path.endsWith("index.html"))
    .map((path) => `/${relative(CLIENT_DIR, path).replace(/index\.html$/, "")}`);
  for (const path of LANDING) assert.ok(!pages.includes(path), `${path} is a static file`);
  for (const path of pages) assert.ok(docs.has(path), `${path} is static and not a docs page`);
});
