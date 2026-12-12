import * as React from "react";
import { ButtonGroup, ButtonGroupText } from "@components/components/ui/button-group";
import { Field, FieldDescription } from "@components/components/ui/field";
import { Input } from "@components/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@components/components/ui/input-group";
import { Label } from "@components/components/ui/label";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { AppConfig } from "../../constants";
import { welcomePath } from "../../constants/welcome.ts";

// The start form (spec 0014 AC-1 to AC-3): a company name, a subdomain with its live check, and Turnstile.
// The owner's email and name come from Clerk on the server, never from this form. The company name is a ReUI
// Field (c-label-10) and the address a ReUI input group between its https:// and domain cells
// (c-input-group-27). Colors come from the mk tokens through welcome.css.

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

type Check =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "refused"; reason: string }
  | { state: "slow" }
  | { state: "error" };

const DEBOUNCE_MS = 400;

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function StartForm({ turnstileSiteKey }: { turnstileSiteKey: string }) {
  const [subdomain, setSubdomain] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [check, setCheck] = React.useState<Check>({ state: "idle" });
  const [token, setToken] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<{ message: string; field?: string } | null>(null);
  const widget = React.useRef<HTMLDivElement>(null);
  const widgetId = React.useRef<string | undefined>(undefined);

  // Turnstile renders once its script has loaded (it loads with `render=explicit`).
  React.useEffect(() => {
    let cancelled = false;
    const mount = () => {
      if (cancelled || !widget.current || widgetId.current !== undefined) {
        return;
      }
      if (!window.turnstile) {
        window.setTimeout(mount, 200);
        return;
      }
      widgetId.current = window.turnstile.render(widget.current, {
        sitekey: turnstileSiteKey,
        callback: (value: string) => setToken(value),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };
    mount();
    return () => {
      cancelled = true;
    };
  }, [turnstileSiteKey]);

  // The live check, debounced 400 ms (AC-2).
  React.useEffect(() => {
    const label = subdomain.trim().toLowerCase();
    if (!label) {
      setCheck({ state: "idle" });
      return;
    }
    setCheck({ state: "checking" });
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/onboarding/check-subdomain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subdomain: label }),
          signal: controller.signal,
        });
        if (response.status === 429) {
          setCheck({ state: "slow" });
          return;
        }
        const data = (await response.json()) as { available?: boolean; reason?: string };
        if (!response.ok) {
          setCheck({ state: "error" });
        } else if (data.available) {
          setCheck({ state: "available" });
        } else {
          setCheck({ state: "refused", reason: data.reason || "taken" });
        }
      } catch (caught) {
        if ((caught as Error).name !== "AbortError") {
          setCheck({ state: "error" });
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [subdomain]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/onboarding/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subdomain: subdomain.trim().toLowerCase(),
          company_name: company.trim(),
          time_zone: browserZone(),
          turnstile_token: token,
        }),
      });
      if (response.ok) {
        // Spec 0023 AC-6: the server renders the waiting card, with the address, on the reload.
        window.location.assign(welcomePath);
        return;
      }
      const data = (await response.json().catch(() => ({}))) as { message?: string; field?: string };
      setError({ message: data.message || "Something went wrong. Try again.", field: data.field });
      window.turnstile?.reset(widgetId.current);
      setToken("");
    } catch {
      setError({ message: "We couldn't reach the server. Try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const trimmedCompany = company.trim();
  const canSubmit =
    !submitting && Boolean(subdomain.trim()) && trimmedCompany.length > 0 && trimmedCompany.length <= 140 && Boolean(token);

  const refused = check.state === "refused" || error?.field === "subdomain";

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex w-full max-w-lg flex-col gap-7 rounded-mk-card border border-mk-border bg-mk-surface p-6 shadow-mk-card sm:p-8"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <h1 className="font-mk-serif text-mk-h2 text-mk-ink">Create your RareBooks site</h1>
        <p className="text-mk-body text-mk-subtle">
          Name your company and pick your address. Your {AppConfig.trial.freeDays} day trial starts when your site
          is ready.
        </p>
      </div>

      <Field>
        <div className="flex flex-col gap-1">
          <Label htmlFor="company_name" className="text-sm font-semibold text-mk-ink">
            Company name
          </Label>
          <FieldDescription id="company_name-help" className="text-sm text-mk-subtle">
            The name on your invoices and receipts.
          </FieldDescription>
        </div>
        <Input
          id="company_name"
          name="company_name"
          autoComplete="organization"
          maxLength={140}
          value={company}
          onChange={(event) => setCompany(event.target.value)}
          aria-invalid={error?.field === "company_name"}
          aria-describedby="company_name-help"
          className="h-11 bg-mk-surface px-3 text-base md:text-sm"
        />
      </Field>

      <Field>
        <div className="flex flex-col gap-1">
          <Label htmlFor="subdomain" className="text-sm font-semibold text-mk-ink">
            Your address
          </Label>
          <FieldDescription className="text-sm text-mk-subtle">
            Letters, numbers and hyphens. You open your site here.
          </FieldDescription>
        </div>
        <ButtonGroup className="w-full">
          <ButtonGroupText className="px-3 text-sm text-mk-subtle">
            https://
          </ButtonGroupText>
          <InputGroup className="h-11 flex-1 bg-mk-surface">
            <InputGroupInput
              id="subdomain"
              name="subdomain"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={40}
              placeholder="yourshop"
              value={subdomain}
              onChange={(event) => setSubdomain(event.target.value)}
              aria-invalid={refused}
              aria-describedby="subdomain-status"
              className="px-3 text-base md:text-sm"
            />
            <InputGroupAddon align="inline-end" aria-hidden="true">
              <StatusIcon check={check} refused={refused} />
            </InputGroupAddon>
          </InputGroup>
          <ButtonGroupText className="px-3 text-sm text-mk-subtle">.{AppConfig.onboarding.siteDomain}</ButtonGroupText>
        </ButtonGroup>
        <p id="subdomain-status" className="min-h-5 text-sm" aria-live="polite">
          {check.state === "checking" && <span className="text-mk-subtle">Checking…</span>}
          {check.state === "available" && <span className="font-medium text-mk-brand">Available</span>}
          {check.state === "refused" && <span className="text-destructive">{check.reason}</span>}
          {check.state === "slow" && <span className="text-mk-subtle">Slow down</span>}
          {check.state === "error" && <span className="text-mk-subtle">We couldn't check that name just now.</span>}
          {error?.field === "subdomain" && check.state !== "refused" && (
            <span className="text-destructive">{error.message}</span>
          )}
        </p>
      </Field>

      <div ref={widget} />

      {error && error.field !== "subdomain" && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}

      <button
        type="submit"
        disabled={!canSubmit}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-mk-pill bg-mk-brand px-6 font-mk-sans text-mk-body font-bold text-mk-on-dark hover:bg-mk-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mk-focus disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-mk"
      >
        {submitting ? "Creating your site…" : "Create my site"}
      </button>
    </form>
  );
}

// The live check's state as an icon at the end of the address field. Decorative: the text below says it.
function StatusIcon({ check, refused }: { check: Check; refused: boolean }) {
  if (refused) {
    return <HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} className="size-4 text-destructive" />;
  }
  if (check.state === "checking") {
    return <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} className="size-4 text-mk-subtle motion-safe:animate-spin" />;
  }
  if (check.state === "available") {
    return <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-4 text-mk-brand" />;
  }
  return null;
}
