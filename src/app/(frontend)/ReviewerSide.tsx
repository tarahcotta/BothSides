import { ArrowRight, ChevronDown, MessageSquareReply, UserCheck } from "lucide-react"
import type { ReviewPlatform, ReviewerReply } from "@/lib/case-types"

/**
 * The reviewer's side, shown under their review on a case page. Either their
 * confirmed reply, or a plain notice that they haven't replied, because a
 * reader can't judge a one-sided record without knowing it's one-sided.
 */
export function ReviewerSide({
  reply,
  reviewer,
  platform,
  slug,
  idSuffix = "",
}: {
  reply: ReviewerReply | null | undefined
  reviewer: string
  platform: ReviewPlatform
  /** Unset for sample cases, which nobody can reply to. */
  slug?: string
  /** Keeps heading ids unique when the case page renders this twice. */
  idSuffix?: string
}) {
  const titleId = `reviewer-side-title${idSuffix ? `-${idSuffix}` : ""}`
  if (!reply) {
    return (
      <section
        id="reviewer-side"
        aria-labelledby="reviewer-side-title"
        aria-labelledby={titleId}
        className="mt-6 rounded-[var(--radius-card)] border border-dashed border-border bg-card p-5"
      >
        <div className="flex items-start gap-3">
          <MessageSquareReply
            aria-hidden="true"
            className="mt-0.5 size-5 flex-none text-muted-foreground"
          />
          <div className="grid gap-1.5">
            <h2 id={titleId} className="text-sm font-bold">
              {reviewer} hasn’t replied here
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Only the business wrote this case. BothSides doesn’t contact
              reviewers, so they may not know this page exists.
            </p>
            {slug && (
              <a
                href={`/cases/${slug}/respond`}
                className="mt-1 inline-flex min-h-[var(--hit-area)] items-center gap-2 self-start text-sm font-bold text-primary underline underline-offset-4"
              >
                Wrote this review? Add your side
                <ArrowRight aria-hidden="true" className="size-4" />
              </a>
            )}
            {slug && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                To reply, you’ll add a short code to your{" "}
                {platform === "Other" ? "" : `${platform} `}review to
                show it’s yours. We check it, usually within two working days,
                before your reply goes public.
              </p>
            )}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      id="reviewer-side"
      aria-labelledby="reviewer-side-title"
      aria-labelledby={titleId}
      className="mt-6 rounded-[var(--radius-card)] border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-sm font-bold">
          {reviewer}’s reply
        </h2>
        <span className="text-xs text-muted-foreground">
          Posted {reply.published}
          {reply.updated && <> · Updated {reply.updated}</>}
        </span>
      </div>
      <p className="mt-3 whitespace-pre-line leading-relaxed">
        {reply.response}
      </p>
      <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-card)] bg-surface-subtle p-3 text-xs leading-relaxed text-muted-foreground">
        <UserCheck aria-hidden="true" className="mt-px size-4 flex-none" />
        <span>
          <strong className="text-foreground">Confirmed as the reviewer.</strong>{" "}
          They added a code from BothSides to their {platform} review, which
          only its author can edit. BothSides hasn’t checked what they say.
        </span>
      </p>
      {reply.revisions.length > 0 && (
        <details className="group mt-3">
          <summary className="flex min-h-[var(--hit-area)] cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Earlier versions of this reply ({reply.revisions.length})
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform group-open:rotate-180"
            />
          </summary>
          <ol className="mt-2 grid gap-2">
            {reply.revisions.map((revision) => (
              <li
                key={revision.id}
                className="rounded-[var(--radius-card)] bg-surface-subtle p-3 text-sm"
              >
                <span className="block text-xs text-muted-foreground">
                  Shown until {revision.replaced}
                </span>
                <p className="mt-1 whitespace-pre-line">{revision.response}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
