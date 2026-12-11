# Designing against misuse

_Portfolio section for the BothSides case study. Each row says what the product does today, so the table stays honest as the product changes._

My three validation conversations were all with owners who were in the right. The bigger risk to BothSides is an owner who isn't. I modeled four abuse cases:

| Abuse case | Guardrail | Status |
| --- | --- | --- |
| Proof written after the fact | Every record carries a provenance label, and the owner must choose one before publishing. Owner-written records say so plainly. Anything stronger reads as the business's claim ("Business says: customer-signed · unconfirmed") until the reviewer, once their identity is checked, confirms or disputes it. Records with no file show "not shown". The case summary counts how many records come from outside the business | Built. Provenance answers *who*, not *when*: a real record written days later still passes. The sourced timeline in the next row narrows this: a date tied to a record can be checked against that record. |
| Showing the intake form and hiding the missed deadlines | A case can't publish without two anchor dates (service, and review posted). Every date carries its source: from a record on the case, "Business says", or recorded by BothSides (publish, edits, reviewer reply, which the owner can't edit). The time between events is drawn as a plain measurement ("47 days"), without comment. The server rejects future dates and a review dated before the service. "I only know the month" is accepted, because a forced exact day invites invented ones. Date edits stay in the public version history, and the verified reviewer can confirm or dispute each date | Built. The gap is stated, not interpreted: the owner is the paying user, so the label stays neutral and readers judge. The anchor is the service date, not a completion date; a case can still leave out the outcome. |
| Retaliatory publishing of customer PII | Every file is checked before upload: an automatic text scan finds likely private details, the owner blacks them out, and unchecked files can't publish. Reviewer names show in short form. Anyone can use **Report this case**, and moderators can hide a case or take files down | Built. The takedown response time is still a placeholder in the draft policy. |
| Tone polish that hides bad conduct | Tone fixes change only capitals, punctuation and line breaks. A check rejects any fix that would add, remove or change a word. The public page notes "Edited for tone", and later edits can't remove that note | Built. |

**Not yet tested:** none of these guardrails has been tested with a bad-faith owner, and I haven't tested whether readers understand the labels. Next, I'd run two studies:

- **Adversarial walkthrough:** give participants an at-fault case and ask them to build the most persuasive file they can.
- **Label comprehension test:** show readers a case for five seconds, then ask "Who confirmed this record was signed?" Any answer of "BothSides" or "the customer" for an unconfirmed record means the label is failing.
