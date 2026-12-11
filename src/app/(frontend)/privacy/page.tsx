import type { Metadata } from "next"
import { SitePage } from "../BothSidesApp"
import { LegalPage } from "../LegalPage"

export const metadata: Metadata = {
  title: "Privacy (draft) | BothSides",
  description:
    "What BothSides stores, which cookies it sets, and how ads on the site work.",
}

export default function PrivacyPage() {
  return (
    <SitePage>
      <LegalPage
        kicker="PRIVACY"
        title="Privacy"
        updated="December 11, 2026"
        intro={
          <p>
            BothSides keeps as little about you as it can. This page explains
            what it stores, the cookies it sets, and how the ads on the site
            work.
          </p>
        }
      >
        <section>
          <h2>1. If you read cases</h2>
          <ul>
            <li>You don’t need an account, and we don’t ask who you are.</li>
            <li>
              We count page visits with Vercel Web Analytics, which doesn’t use
              cookies or follow you to other sites.
            </li>
          </ul>
        </section>

        <section>
          <h2>2. If you publish cases</h2>
          <ul>
            <li>
              To sign in we use your email address, or your Google account if
              you choose Google. A sign-in cookie keeps you signed in.
            </li>
            <li>
              Your business profile and the cases you publish are public. Files
              you attach are shown on the case, after the privacy check you run
              before upload.
            </li>
            <li>
              Unfinished cases are saved in your own browser, not on our
              servers, and are cleared when you sign out.
            </li>
          </ul>
        </section>

        <section id="ads">
          <h2>3. Ads</h2>
          <ul>
            <li>
              BothSides is free. Some pages may show ads from Google AdSense to
              help pay for it.
            </li>
            <li>
              Ads appear only on the home page and the About page. They never
              appear on case pages, forms, or the page where a reviewer
              replies, so an ad can’t sit next to a dispute.
            </li>
            <li>
              We ask Google for non-personalized ads only. Google picks them
              from the page and your rough location, not from your browsing
              history.
            </li>
            <li>
              Google still uses cookies or similar storage on those pages to
              limit how often you see an ad, count views and stop fraud. In the
              EU, UK and Switzerland, Google asks for your consent first.
            </li>
            <li>
              We block ads for reputation-management and review-removal
              services where Google lets us. We don’t choose individual ads,
              and showing one doesn’t mean we endorse it.
            </li>
            <li>
              Learn more, or turn off personalized ads everywhere, at{" "}
              <a href="https://policies.google.com/technologies/ads">
                Google’s ads policy page
              </a>
              .
            </li>
          </ul>
        </section>

        <section>
          <h2>4. Who else handles data</h2>
          <p>
            Vercel hosts the site and its files. Resend sends sign-in emails.
            Google handles Google sign-in and ads. [Full list of processors,
            data retention periods and your rights to be written with a
            lawyer.]
          </p>
        </section>

        <section>
          <h2>5. Changes and contact</h2>
          <p>
            We’ll post changes here and update the date above. Questions:
            [contact email to be added].
          </p>
        </section>
      </LegalPage>
    </SitePage>
  )
}
