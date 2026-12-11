import type { Metadata } from "next"
import { SitePage } from "../BothSidesApp"
import { LegalPage } from "../LegalPage"

export const metadata: Metadata = {
  title: "Terms of Use (draft) | BothSides",
  description: "The rules for publishing and reading case files on BothSides.",
}

export default function TermsPage() {
  return (
    <SitePage>
      <LegalPage
        kicker="TERMS OF USE"
        title="Terms of Use"
        updated="December 10, 2026"
        intro={
          <p>
            BothSides lets a business publish its side of a customer review,
            next to the review itself. These terms cover everyone who uses the
            site: businesses that publish cases, and anyone who reads or
            reports them. By using BothSides you agree to them.
          </p>
        }
      >
        <section>
          <h2>1. What BothSides is, and isn’t</h2>
          <ul>
            <li>
              Cases are written and published by businesses. BothSides doesn’t
              write them, check the records attached to them, or decide who is
              right.
            </li>
            <li>
              Labels like “Records attached” describe what a business shared.
              They don’t mean BothSides verified anything.
            </li>
            <li>
              BothSides isn’t connected to Google, Yelp or any review platform,
              and can’t change or remove reviews posted there.
            </li>
          </ul>
        </section>

        <section>
          <h2>2. Publishing a case</h2>
          <p>To publish a case you must:</p>
          <ul>
            <li>
              Own the business, or be allowed to speak for it, and sign in
              with your own account.
            </li>
            <li>Paste the customer’s review exactly as it was posted.</li>
            <li>
              Only state facts you believe are true, and only attach records
              you have the right to share.
            </li>
            <li>
              Check every file for private details before you publish, and
              black them out. You are responsible for what you upload.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. What you must not post</h2>
          <ul>
            <li>
              Anyone’s private information: card or bank numbers, home
              addresses, phone numbers, email addresses, ID numbers,
              signatures, health details, or photos of people who haven’t
              agreed to be shown.
            </li>
            <li>
              Anything that threatens, harasses or targets the reviewer or
              anyone else, or encourages others to contact or confront them.
            </li>
            <li>Statements you know are false or misleading.</li>
            <li>
              Files, photos or text that you don’t own or don’t have
              permission to share.
            </li>
            <li>
              Offers, demands or threats aimed at getting a review changed or
              removed.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. Reviewer names</h2>
          <p>
            BothSides shows a shortened form of the reviewer’s name, such as
            “Dana K.”, even if you enter it in full. We only show a full name
            if the reviewer asks us to.
          </p>
        </section>

        <section>
          <h2>5. Your content</h2>
          <ul>
            <li>
              You keep ownership of what you publish. You give BothSides
              permission to host, display and share it on the site and in
              links to it, for as long as it’s published, plus the time needed
              to keep the edit history and handle reports.
            </li>
            <li>
              When you edit a published case, earlier versions stay public so
              readers can see what changed.
            </li>
          </ul>
        </section>

        <section>
          <h2>6. Reports and moderation</h2>
          <ul>
            <li>
              Anyone can report a case using the Report button on it. A person
              reviews every report.
            </li>
            <li>
              We may hide a case, take down a file, or remove an account if it
              breaks these terms or the law, or if we get a valid legal
              request. We may act without warning when someone’s safety or
              private information is at risk.
            </li>
            <li>
              If we hide your case, you’ll see that on your business page. Fix
              the problem by editing the case, and it goes back to a moderator
              to review.
            </li>
            <li>
              Sending false reports to get a fair case removed breaks these
              terms.
            </li>
          </ul>
          <p>
            Our <a href="/takedown">takedown policy</a> explains what we
            remove and how to ask.
          </p>
        </section>

        <section>
          <h2>7. Accounts</h2>
          <p>
            Businesses sign in with Google. Keep your account secure. You’re
            responsible for cases published from it. We may suspend accounts
            that repeatedly break these terms.
          </p>
        </section>

        <section>
          <h2>8. No guarantees</h2>
          <p>
            BothSides is provided as it is. We don’t promise the site will
            always be available, or that cases are accurate. [Limitation of
            liability, indemnity and governing law to be written with a
            lawyer.]
          </p>
        </section>

        <section>
          <h2>9. Ads</h2>
          <p>
            BothSides may show ads from Google on the home and About pages,
            never on case pages. Advertisers don’t pay to affect what a case
            says or how it’s shown, and an ad isn’t an endorsement. See{" "}
            <a href="/privacy#ads">Privacy</a> for how ads use cookies.
          </p>
        </section>

        <section>
          <h2>10. Changes and contact</h2>
          <p>
            We’ll post changes to these terms here and update the date above.
            Questions: [contact email to be added].
          </p>
        </section>
      </LegalPage>
    </SitePage>
  )
}
