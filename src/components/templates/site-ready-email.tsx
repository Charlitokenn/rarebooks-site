import { Body, Button, Container, Head, Html, Link, Preview, Section, Tailwind, Text } from "react-email";
import { AppConfig } from "../../constants";

interface SiteReadyEmailProps {
  firstName?: string;
  /** `/welcome/open` on this site (spec 0023 AC-10). Never the password link itself (spec 0014 AC-6). */
  openUrl: string;
  /** The shop's own address, `https://<subdomain>.rarebooks.cc`, from the signed notice. Shown, never required. */
  address?: string;
}

/** The subject line. The inbox shows the preview text beside it, so the two never say the same thing. */
export const SITE_READY_SUBJECT = "Welcome to RareBooks 👋 Your site is ready";

export function siteReadyPreview(address: string | undefined, freeDays: number): string {
  const trial = `Set your password and start your ${freeDays} day free trial.`;
  return address ? `${new URL(address).host} is live. ${trial}` : trial;
}

export default function SiteReadyEmail({ firstName = "there", openUrl, address }: SiteReadyEmailProps) {
  const host = address ? new URL(address).host : undefined;
  return (
    <Html>
      <Head />
      <Preview>{siteReadyPreview(address, AppConfig.trial.freeDays)}</Preview>
      <Tailwind>
        <Body className="bg-white font-sans">
          <Container className="mx-auto px-4 py-5 max-w-[580px]">
            <Section className="mt-4">
              <Text className="text-base text-zinc-700 m-0">Hello {firstName} 👋</Text>
              <Text className="text-base text-zinc-700 mt-3">
                Your own {AppConfig.appName} site is ready, with your {AppConfig.trial.freeDays} day trial running. Open it to set
                your password and set up your company.
              </Text>
              {host && (
                <Text className="text-base text-zinc-700 mt-3">
                  Your site's address:{" "}
                  <Link href={address} className="font-semibold text-zinc-900 underline">
                    {host}
                  </Link>
                </Text>
              )}
            </Section>
            <Section className="mt-6">
              <Button
                className="bg-zinc-900 text-white rounded-md px-5 py-3 text-sm font-semibold"
                href={openUrl}
              >
                Open my site
              </Button>
            </Section>
            <Section className="mt-6">
              <Text className="text-sm text-zinc-500 m-0">
                The button opens your site. You may be asked to sign in first, so only you can open it.
                Questions? Write to {AppConfig.emails.supportEmail}.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
