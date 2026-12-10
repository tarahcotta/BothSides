import type { Metadata } from "next"
import { SitePage } from "../BothSidesApp"
import { LegalPage } from "../LegalPage"

export const metadata: Metadata = {
  title: "Takedown policy (draft) | BothSides",
  description:
    "What BothSides removes, how to ask for a case or file to come down, and what happens next.",
}

export default function TakedownPage() {
  return (
    <SitePage>
      <LegalPage
        kicker="TAKEDOWN POLICY"
        title="Getting a case or file taken down"
        updated="December 10, 2026"
        intro={
          <>
            <p>
              If a case on BothSides shows your private information, uses your
              file or photo, or targets you, you can ask us to take it down.
              You don’t need an account.
            </p>
            <a className="btn btn-primary" href="/report">
              Report a case
            </a>
          </>
        }
      >
        <section>
          <h2>What we take down</h2>
          <ul>
            <li>
              <strong>Private information.</strong> Card or bank numbers, home
              addresses, phone numbers, email addresses, ID numbers,
              signatures and health details. We take down the file, or hide
              the case if the details are in its text.
            </li>
            <li>
              <strong>A reviewer’s identifying details.</strong> We already
              shorten reviewer names. If a case shows more than the original
              review did, such as your photo or where you work, we remove it.
            </li>
            <li>
              <strong>Files that aren’t the business’s to share.</strong>{" "}
              Your photos, your documents, or copyrighted work posted without
              permission.
            </li>
            <li>
              <strong>Harassment and threats.</strong> Cases that threaten or
              target someone, or urge readers to contact them.
            </li>
          </ul>
        </section>

        <section>
          <h2>What we usually don’t take down</h2>
          <ul>
            <li>
              A case only because you disagree with the business’s account.
              BothSides shows both sides; it doesn’t decide who is right.
            </li>
            <li>
              Claims you say are false, unless you can show they are (for
              example, with a court decision or a record that clearly
              contradicts them). Tell us what’s wrong and we’ll look.
            </li>
          </ul>
        </section>

        <section>
          <h2>How to ask</h2>
          <ol>
            <li>
              Open the case and choose <strong>Report this case</strong> at
              the bottom, or paste its link on the{" "}
              <a href="/report">report page</a>.
            </li>
            <li>
              Choose what’s wrong, tick any files that should come down, and
              say what the problem is.
            </li>
            <li>
              Leave an email if you want a reply. The business never sees
              your email or who reported the case.
            </li>
          </ol>
        </section>

        <section>
          <h2>What happens next</h2>
          <ul>
            <li>
              A person reviews every report. We aim to respond within
              [2 business days], and faster for private information.
            </li>
            <li>
              If the report is upheld, we hide the case or take down the
              files. Readers see “File removed by BothSides after a report” in
              place of a removed file.
            </li>
            <li>
              Taking down a file stops BothSides showing it straight away.
              [Permanent deletion of the stored copy within X days.]
            </li>
          </ul>
        </section>

        <section>
          <h2>If you’re the business</h2>
          <ul>
            <li>
              You’ll see “Hidden by BothSides after a report” on your business
              page, and “File removed” on any removed file.
            </li>
            <li>
              Edit the case to fix the problem. Your edit sends it back to a
              moderator, who can restore it. Earlier versions stay public as
              usual.
            </li>
          </ul>
        </section>

        <section>
          <h2>Copyright notices</h2>
          <p>
            If you own the copyright in a file or photo, a formal notice
            should include: the work, where it appears on BothSides (the case
            link), your contact details, a statement that you believe in good
            faith the use isn’t authorized, and a statement that your notice
            is accurate and that you own the rights or act for the owner, with
            your signature. [Designated copyright agent and address to be
            added.]
          </p>
        </section>

        <section>
          <h2>Legal requests and contact</h2>
          <p>
            Court orders and other legal requests: [contact email to be
            added]. We remove accounts that repeatedly break our{" "}
            <a href="/terms">terms</a>.
          </p>
        </section>
      </LegalPage>
    </SitePage>
  )
}
