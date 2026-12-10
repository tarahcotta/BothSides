"use server"

// "Suggest a description": drafts an evidence file's text alternative with
// an AI model through the Vercel AI Gateway. The draft goes back to the
// owner's form, never into the database; the owner edits it and decides
// whether to use it.
//
// Privacy rules this file keeps:
// - Only the stored copy of the file is sent. Files are stored after the
//   owner's privacy check, so that copy is the blacked-out one; the original
//   never leaves the owner's browser.
// - Only when the owner presses the button, and only for their own file.
// - The gateway is told to use providers with zero data retention and no
//   training on prompts. Nothing about the call is saved here either.

import { headers } from "next/headers"
import config from "@payload-config"
import { generateText } from "ai"
import { handleEndpoints } from "payload"
import {
  cleanSuggestion,
  DESCRIBE_INSTRUCTIONS,
  privateDetailsIn,
  UNREADABLE,
} from "@/lib/describe-file"
import { EVIDENCE_MAX_BYTES, EVIDENCE_MIME_TYPES } from "@/lib/evidence-rules"
import { getPayloadClient } from "@/lib/payload"

/** Fits images and short PDFs; override with AI_DESCRIPTION_MODEL. */
const DEFAULT_MODEL = "anthropic/claude-sonnet-5.5"

export type SuggestResult =
  | { ok: true; suggestion: string }
  | { ok: false; error: string; unavailable?: boolean }

const WRITE_IT_YOURSELF = "Write the description yourself for this one."

/**
 * Whether suggestions can work here. On Vercel the gateway signs in with the
 * deployment's OIDC token; anywhere else it needs AI_GATEWAY_API_KEY.
 * AI_DESCRIPTIONS=off turns the button off without a code change.
 */
export async function aiDescriptionsEnabled() {
  if (process.env.AI_DESCRIPTIONS === "off") return false
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL === "1")
}

/** Reads the stored file through Payload, so its read access applies. */
async function readStoredFile(filename: string, cookie: string) {
  const awaited = await config
  const path = `${awaited.routes.api}/evidence-files/file/${encodeURIComponent(filename)}`
  const response = await handleEndpoints({
    config,
    path,
    request: new Request(new URL(path, "http://localhost"), {
      headers: { cookie },
    }),
  })
  if (!response.ok) throw new Error(`Stored file returned ${response.status}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength > EVIDENCE_MAX_BYTES) throw new Error("Stored file too large")
  return bytes
}

export async function suggestEvidenceDescription(fileId: unknown): Promise<SuggestResult> {
  if (!(await aiDescriptionsEnabled())) {
    return { ok: false, error: "Suggestions aren’t available right now.", unavailable: true }
  }
  if (typeof fileId !== "string" && typeof fileId !== "number") {
    return { ok: false, error: WRITE_IT_YOURSELF }
  }

  const requestHeaders = await headers()
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: requestHeaders })
  if (!user || user.collection !== "users") {
    return { ok: false, error: "Your sign-in expired. Sign in again to get a suggestion." }
  }

  const doc = await payload
    .findByID({
      collection: "evidence-files",
      id: fileId,
      depth: 0,
      overrideAccess: false,
      user,
    })
    .catch(() => null)
  const ownerId = doc && (typeof doc.owner === "object" ? doc.owner?.id : doc.owner)
  // Read access also covers other owners' public files; only your own count.
  if (!doc || ownerId !== user.id || doc.takenDown || !doc.filename) {
    return { ok: false, error: "That file isn’t one of yours." }
  }
  const mediaType = doc.mimeType ?? ""
  if (!(EVIDENCE_MIME_TYPES as readonly string[]).includes(mediaType)) {
    return { ok: false, error: WRITE_IT_YOURSELF }
  }

  try {
    const data = await readStoredFile(doc.filename, requestHeaders.get("cookie") ?? "")
    const { text } = await generateText({
      model: process.env.AI_DESCRIPTION_MODEL || DEFAULT_MODEL,
      instructions: DESCRIBE_INSTRUCTIONS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this file." },
            { type: "file", mediaType, data },
          ],
        },
      ],
      maxOutputTokens: 400,
      maxRetries: 1,
      timeout: 45_000,
      providerOptions: {
        gateway: {
          zeroDataRetention: true,
          disallowPromptTraining: true,
          // A per-owner id (a hash, not the email) so providers can act on
          // one abusive account without blocking the whole site.
          safetyIdentifier: await ownerHash(String(user.id)),
          tags: ["feature:evidence-description"],
        },
      },
    })

    const suggestion = cleanSuggestion(text)
    if (!suggestion || suggestion.includes(UNREADABLE)) {
      return { ok: false, error: `The AI couldn’t tell what this file shows. ${WRITE_IT_YOURSELF}` }
    }
    const leaked = privateDetailsIn(suggestion)
    if (leaked.length) {
      // Don't show it at all: the owner might accept it without spotting it.
      return {
        ok: false,
        error: `The draft repeated private details (${leaked.join(", ").toLowerCase()}), so it was thrown away. ${WRITE_IT_YOURSELF}`,
      }
    }
    return { ok: true, suggestion }
  } catch (err) {
    // Log the kind of failure only: never the file or the model's reply.
    const name = (err as { name?: string })?.name ?? "Error"
    const status = (err as { statusCode?: number })?.statusCode
    payload.logger.warn({ msg: "Evidence description suggestion failed", name, status })
    if (status === 401 || status === 403) {
      return { ok: false, error: "Suggestions aren’t set up on this site yet.", unavailable: true }
    }
    if (status === 402) {
      return { ok: false, error: "Suggestions are paused right now.", unavailable: true }
    }
    return { ok: false, error: `Couldn’t get a suggestion. Try again, or write it yourself.` }
  }
}

async function ownerHash(id: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`bothsides:${id}`))
  return Buffer.from(digest).toString("hex").slice(0, 48)
}
