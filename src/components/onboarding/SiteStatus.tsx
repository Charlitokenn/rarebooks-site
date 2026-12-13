import * as React from "react";
import { Frame, FramePanel } from "@components/reui/frame";
import { IconTile } from "@components/reui/icon-tile";
import {
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperPanel,
  StepperTitle,
} from "@components/reui/stepper";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Globe02Icon,
  MailReceive01Icon,
  Tick02Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { AppConfig } from "../../constants";
import { welcomeDocs, welcomeOpenPath, welcomeSteps } from "../../constants/welcome.ts";
import { checklist, currentStep, type StepState } from "../../lib/onboarding/checklist.ts";
import { StartForm } from "./StartForm";

// The /welcome cards (spec 0023 AC-3 to AC-7): waiting, failed, Ready and loading. The server renders the
// starting state as props, so a waiting card makes no first fetch and shows no loading flash (AC-5). While the
// sign up is Queued, Claiming or Preparing the card polls every 3 seconds for the first 5 minutes from page
// load, then every 15 seconds. A visitor who watches the site turn Ready is taken straight to it (AC-6); a
// Ready card rendered by the server never redirects by itself (AC-4).

type Status = "Queued" | "Claiming" | "Preparing" | "Ready" | "Failed";

export interface SiteState {
  status: Status;
  step: string | null;
  address: string | null;
}

interface Props {
  turnstileSiteKey: string;
  firstName: string;
  /** The server's read, or null when the control site couldn't be reached in time (the loading card). */
  initial: SiteState | null;
  /** `?open=retry` at Ready: the last open failed (AC-4). */
  retry?: boolean;
}

const FAST_MS = 3_000;
const SLOW_MS = 15_000;
const FAST_FOR_MS = 5 * 60 * 1000;
const WAITING: Status[] = ["Queued", "Claiming", "Preparing"];

const card =
  "mx-auto flex w-full max-w-lg flex-col gap-6 rounded-mk-card border border-mk-border bg-mk-surface p-6 text-mk-ink shadow-mk-card sm:p-8";
const primaryButton =
  "inline-flex min-h-11 w-full items-center justify-center rounded-mk-pill bg-mk-brand px-6 font-mk-sans text-mk-body font-bold text-mk-on-dark no-underline hover:bg-mk-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mk-focus motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-mk";

function bareAddress(address: string): string {
  return address.replace(/^https:\/\//, "");
}

export function SiteStatus({ turnstileSiteKey, firstName, initial, retry = false }: Props) {
  const [site, setSite] = React.useState<SiteState | null>(initial);
  const [none, setNone] = React.useState(false);
  const [unreachable, setUnreachable] = React.useState(false);

  React.useEffect(() => {
    // Only a waiting or unknown state polls; Ready and Failed are final on this page.
    if (initial && !WAITING.includes(initial.status)) {
      return;
    }
    const started = Date.now();
    let timer: number | undefined;
    let stopped = false;
    // AC-6: a server rendered waiting card counts as watching, so even the first poll's Ready jumps.
    let sawWaiting = Boolean(initial);

    function next() {
      if (!stopped) {
        timer = window.setTimeout(poll, Date.now() - started < FAST_FOR_MS ? FAST_MS : SLOW_MS);
      }
    }

    async function poll() {
      try {
        const response = await fetch("/api/onboarding/status", { cache: "no-store" });
        if (response.status === 404) {
          setNone(true);
          return;
        }
        if (response.ok) {
          const data = (await response.json()) as SiteState;
          setUnreachable(false);
          if (WAITING.includes(data.status)) {
            sawWaiting = true;
            setSite(data);
          } else {
            if (sawWaiting && data.status === "Ready" && !stopped) {
              window.location.assign(welcomeOpenPath);
              return;
            }
            setSite(data);
            return;
          }
        } else {
          setUnreachable(true);
        }
      } catch {
        setUnreachable(true);
      }
      next();
    }

    if (initial) next();
    else poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (none) {
    return <StartForm turnstileSiteKey={turnstileSiteKey} />;
  }
  if (!site) {
    return (
      <div className={`${card} text-sm text-mk-subtle`} aria-live="polite">
        {unreachable ? "We couldn't read your site's status just now. We'll keep trying." : "Loading your site…"}
      </div>
    );
  }
  if (site.status === "Ready") {
    return <ReadyCard firstName={firstName} address={site.address} retry={retry} />;
  }
  if (site.status === "Failed") {
    return <FailedCard step={site.step} />;
  }
  return <WaitingCard firstName={firstName} site={site} unreachable={unreachable} />;
}

function Greeting({ firstName }: { firstName: string }) {
  return <h1 className="font-mk-serif text-mk-h2 text-mk-ink">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>;
}

function WaitingCard({ firstName, site, unreachable }: { firstName: string; site: SiteState; unreachable: boolean }) {
  return (
    <section className={card}>
      <div className="flex flex-col gap-2">
        <Greeting firstName={firstName} />
        {site.address && (
          <p className="text-mk-body text-mk-subtle">
            Your site will be at <span className="font-semibold text-mk-ink">{bareAddress(site.address)}</span>
          </p>
        )}
      </div>

      <div aria-live="polite">
        <Checklist status={site.status} step={site.step} />
      </div>

      <p className="text-sm text-mk-subtle">
        This usually takes a few minutes. Keep this page open and we'll take you to your site as soon as it's
        ready, or close it and we'll email you.
      </p>
      {unreachable && (
        <p className="text-sm text-mk-subtle" role="status">
          We couldn't read your site's status just now. We'll keep trying.
        </p>
      )}

      <div className="flex flex-col gap-2 border-t border-mk-border pt-5">
        <h2 className="text-sm font-bold text-mk-ink">While you wait</h2>
        <ul className="space-y-1.5 text-sm">
          {welcomeDocs.map((doc) => (
            <li key={doc.href}>
              <a className="font-semibold text-mk-brand underline-offset-4 hover:underline" href={doc.href} target="_blank" rel="noopener">
                {doc.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FailedCard({ step }: { step: string | null }) {
  // AC-7: the step it stopped at, from the server's `step`. Never `failed_reason`, never the address.
  return (
    <section className={card}>
      <h1 className="font-mk-serif text-mk-h2 text-mk-ink">Something went wrong</h1>
      <Checklist status="Failed" step={step} />
      <p className="text-sm">
        We hit a problem setting up your site. We're on it and will email you. Questions? Write to{" "}
        <a className="font-semibold text-mk-brand underline underline-offset-4" href={`mailto:${AppConfig.emails.supportEmail}`}>
          {AppConfig.emails.supportEmail}
        </a>
        .
      </p>
    </section>
  );
}

function ReadyCard({ firstName, address, retry }: { firstName: string; address: string | null; retry: boolean }) {
  return (
    <section className={card}>
      <div className="flex flex-col gap-2">
        <Greeting firstName={firstName} />
        {/* Spec 0038 AC-16: Ready comes before the address is set up, so the address is the one it will have. */}
        <p className="text-mk-body text-mk-subtle">
          Your site is ready.
          {address && (
            <>
              {" "}
              Its address will be <span className="font-semibold text-mk-ink">{bareAddress(address)}</span>.
            </>
          )}
        </p>
      </div>
      {retry && (
        <p className="text-sm text-destructive" role="alert">
          We couldn't open your site just now. Try again in a moment.
        </p>
      )}
      <a href={welcomeOpenPath} className={primaryButton}>
        Open your site
      </a>
    </section>
  );
}

// The checklist is ReUI's c-stepper-24 (Frame rows with an IconTile, a title, a subtitle and a status marker),
// made read only: it shows where the build is, so the rows are list items, not tabs, and nothing is clickable.
// AC-5: each step's state is visible text (the subtitle), not colour alone, and the current row has
// aria-current="step". Colours are mk tokens.

const stepIcons = [MailReceive01Icon, Globe02Icon, UserAdd01Icon];

const stepDetails: Record<(typeof welcomeSteps)[number], string> = {
  "Request received": "We have your company name and address.",
  "Getting your site": "We're taking a fresh site for you.",
  "Making your account": "We're creating your owner account on your site.",
};

const stateText: Record<StepState, string> = {
  Done: "text-mk-brand",
  "In progress": "text-mk-ink font-semibold",
  Waiting: "text-mk-subtle",
  Failed: "text-destructive font-semibold",
};

const doneMark = (
  <span className="flex size-4 items-center justify-center rounded-full border border-mk-brand bg-mk-tint text-mk-brand">
    <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-3" aria-hidden="true" />
  </span>
);

const failedMark = (
  <span className="flex size-4 items-center justify-center text-destructive">
    <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4" aria-hidden="true" />
  </span>
);

// A ring cut into dashes; the waiting rows show it still, the current row adds a spinning arc that holds
// still under reduced motion.
function Ring({ spin = false }: { spin?: boolean }) {
  return (
    <span className="relative block size-3.5">
      <span className="absolute -inset-[0.8px] rounded-full border-[1.6px] border-mk-subtle/50 mask-[repeating-conic-gradient(from_36deg,#000_0_calc(270deg/11),transparent_0_calc(360deg/11))]" />
      {spin && (
        <span className="absolute -inset-[0.8px] rounded-full border-[1.6px] border-mk-brand mask-[conic-gradient(from_-28deg,#000_139deg,transparent_0)] motion-safe:animate-spin" />
      )}
    </span>
  );
}

const indicators = { completed: doneMark, inactive: <Ring />, loading: <Ring spin />, active: failedMark };

function Checklist({ status, step }: { status: Status; step: string | null }) {
  const steps = checklist(status, step);
  const failed = status === "Failed";
  // The stepper counts from 1; checklist() and currentStep() count from 0.
  const active = currentStep(status, step) + 1;

  return (
    <Stepper value={active} orientation="vertical" indicators={indicators} role={undefined}>
      <div className="flex flex-col gap-4">
        <Frame variant="ghost" spacing="xs" stacked role="list" aria-label="Setting up your site">
          {steps.map((item, index) => (
            <FramePanel
              key={item.title}
              role="listitem"
              aria-current={item.current ? "step" : undefined}
              className={item.current ? "bg-mk-tint" : undefined}
            >
              <StepperItem step={index + 1} loading={!failed}>
                <div className="flex w-full items-center gap-3 text-start">
                  <IconTile
                    variant="frame"
                    size="sm"
                    className={[
                      "border-transparent bg-mk-canvas text-mk-subtle after:border-mk-border after:bg-mk-surface after:shadow-sm [--icon-tile-icon-size:--spacing(3.5)] [--icon-tile-size:--spacing(8.5)]",
                      item.state === "Done" && "bg-mk-tint text-mk-on-dark after:border-mk-brand after:bg-mk-brand",
                      item.state === "In progress" && "bg-mk-tint text-mk-brand",
                      item.state === "Failed" && "text-destructive",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-hidden="true"
                  >
                    <HugeiconsIcon icon={stepIcons[index]} strokeWidth={2} />
                  </IconTile>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <StepperTitle className={item.state === "Waiting" ? "text-mk-subtle" : "text-mk-ink"}>
                      {item.title}
                    </StepperTitle>
                    <StepperDescription className={`text-xs ${stateText[item.state]}`}>{item.state}</StepperDescription>
                  </div>
                  <StepperIndicator className="size-3.5 overflow-visible bg-transparent data-[state=active]:bg-transparent data-[state=completed]:size-4 data-[state=completed]:bg-transparent" />
                </div>
              </StepperItem>
            </FramePanel>
          ))}
        </Frame>

        {!failed && (
          <StepperPanel className="flex flex-col gap-1 px-2 text-start">
            {steps.map((item, index) => (
              <StepperContent key={item.title} value={index + 1}>
                <p className="text-xs text-mk-subtle">
                  Step {index + 1} of {steps.length}
                </p>
                <p className="text-sm text-mk-ink">{stepDetails[item.title]}</p>
              </StepperContent>
            ))}
          </StepperPanel>
        )}
      </div>
    </Stepper>
  );
}
