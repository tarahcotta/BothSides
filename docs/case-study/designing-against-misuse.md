# Designing against misuse

_Portfolio section for the BothSides case study. Each row says what the product does today, so the table stays honest as the product changes._

My three validation conversations were all with owners who were in the right. The bigger risk to BothSides is an owner who isn't. I modeled four abuse cases:

| Abuse case | Guardrail | Status |
| --- | --- | --- |
| Proof written after the fact | Records carry a provenance label, either Customer-signed / third-party or Owner-written, and owner notes can never show as verified | Partly built. The case page already labels what was shared ("Records attached", "Records named, not shown", "Owner statement only"), says BothSides hasn't checked the records, and never says "Verified". Per-record provenance labels are designed, not built. |
| Showing the intake form and hiding the missed deadlines | A case can't publish without a completion or outcome timestamp, and gaps in the timeline are shown publicly | Designed, not built. |
| Retaliatory publishing of customer PII | Every file is checked before upload: an automatic text scan finds likely private details, the owner blacks them out, and unchecked files can't publish. Reviewer names show in short form. Anyone can use **Report this case**, and moderators can hide a case or take files down | Built. The takedown response time is still a placeholder in the draft policy. |
| Tone polish that hides bad conduct | Tone fixes change only capitals, punctuation and line breaks. A check rejects any fix that would add, remove or change a word. The public page notes "Edited for tone", and later edits can't remove that note | Built. |

**Not yet tested:** none of these guardrails has been tested with a bad-faith owner. Next, I'd run an adversarial walkthrough: give participants an at-fault case and ask them to build the most persuasive file they can.
