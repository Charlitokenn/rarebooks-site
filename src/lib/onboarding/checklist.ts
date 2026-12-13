// The /welcome checklist (spec 0023 AC-5, AC-7, amended by spec 0038 AC-15): which of the three steps is current
// for a sign up, and the state each step shows. Pure, so the mapping is unit tested.

import { welcomeSteps } from "../../constants/welcome.ts";
import type { SignupStatus } from "./address.ts";

export type StepState = "Done" | "In progress" | "Waiting" | "Failed";

export interface ChecklistStep {
  title: (typeof welcomeSteps)[number];
  state: StepState;
  current: boolean;
}

/**
 * The index of the current step. Queued or Claiming: Getting your site. Preparing, whatever the step: Making your
 * account, since a sign up is Ready once its owner exists and its address is set up after (spec 0038 AC-15).
 * Failed: Making your account for any step (`Owner`, `Domain` or an unknown one), Getting your site for none.
 */
export function currentStep(status: SignupStatus, step: string | null): number {
  if (status === "Failed") {
    return step ? 2 : 1;
  }
  return status === "Preparing" ? 2 : 1;
}

/** The three steps with their states. Steps before the current one are done, steps after it wait. */
export function checklist(status: SignupStatus, step: string | null): ChecklistStep[] {
  const current = currentStep(status, step);
  return welcomeSteps.map((title, index) => {
    let state: StepState = "Waiting";
    if (index < current) state = "Done";
    else if (index === current) state = status === "Failed" ? "Failed" : "In progress";
    return { title, state, current: index === current };
  });
}
