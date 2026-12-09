// The Refunds section of /terms, word for word from spec 0036 *Terms copy* (AC-11), one string per bullet.
// `{name}` placeholders are filled by `fill` with `refundValues` (src/lib/marketing/offers.ts). Bump
// `AppConfig.legal.updated` whenever this wording changes.
export const termsRefunds: string[] = [
  "Yearly plans paid with ClickPesa or Lipa Namba (the Duka Linalingana guarantee): if you count your stock within {guaranteeDays} days of your payment, and your stock on screen doesn't match your shelf and we can't fix it within {stockFixDays} days of you telling us, we refund the year in full.",
  "Yearly plans paid with PayPal (the Switch Back Free guarantee): if you ask within {guaranteeDays} days of your payment, we refund the year in full, for any reason.",
  "To ask, email {supportEmail} or message us through the chat on our site, within {guaranteeDays} days of the payment. We pay the refund back the way you paid (mobile money or PayPal) within {refundPayoutDays} days of agreeing it.",
  "A refund ends your plan. Your site turns read only the same day, we email the owner a download of all the site's records, and we remove the site {refundRemovalDays} days later.",
  "Monthly plans, and services you paid for separately (such as typing in past notebooks), are not covered by these guarantees.",
];
