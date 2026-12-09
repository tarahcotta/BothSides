"use server"

import { ValidationError } from "payload"
import { BUSINESS_CATEGORIES } from "@/collections/BusinessProfiles"
import { REVIEW_PLATFORMS } from "@/collections/Cases"
import { isSafeHttpUrl, newEditKey } from "@/lib/case-utils"
import type {
  ActionResult,
  BusinessProfile,
  CaseFile,
  FieldErrors,
} from "@/lib/case-types"
import { toCaseFile } from "@/lib/cases"
import { getPayloadClient } from "@/lib/payload"

type ProfileAuth = { id: string | number; editKey: string }

function text(input: Record<string, unknown>, key: string, max: number) {
  const value = input[key]
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function requireText(
  errors: FieldErrors,
  key: string,
  value: string,
  label: string,
) {
  if (!value) errors[key] = `${label} is required.`
}

function optionalUrl(errors: FieldErrors, key: string, value: string) {
  if (value && !isSafeHttpUrl(value)) {
    errors[key] = "Enter a full link starting with https://"
  }
}

/** Turn Payload/unknown errors into something the form can show. */
function toFailure(error: unknown): {
  ok: false
  error: string
  fieldErrors?: FieldErrors
} {
  if (error instanceof ValidationError) {
    const fieldErrors: FieldErrors = {}
    for (const item of error.data?.errors ?? []) {
      fieldErrors[item.path] = item.message
    }
    return { ok: false, error: "Some fields need attention.", fieldErrors }
  }
  const status = (error as { status?: number })?.status
  if (status === 403) {
    return {
      ok: false,
      error:
        "This browser can't edit that business profile. Set up the profile again on this device.",
    }
  }
  console.error(error)
  return {
    ok: false,
    error: "Something went wrong saving to the server. Try again.",
  }
}

export async function saveBusinessProfile(
  input: Record<string, unknown>,
  auth?: ProfileAuth | null,
): Promise<ActionResult<{ profile: BusinessProfile; editKey: string }>> {
  const errors: FieldErrors = {}
  const data = {
    name: text(input, "name", 120),
    category: text(input, "category", 40),
    city: text(input, "city", 80),
    state: text(input, "state", 40),
    ownerName: text(input, "ownerName", 120),
    reviewLink: text(input, "reviewLink", 500),
    instagramUrl: text(input, "instagramUrl", 500),
    facebookUrl: text(input, "facebookUrl", 500),
    tiktokUrl: text(input, "tiktokUrl", 500),
  }
  requireText(errors, "name", data.name, "Business name")
  requireText(errors, "city", data.city, "City")
  requireText(errors, "state", data.state, "State")
  requireText(errors, "ownerName", data.ownerName, "Owner name")
  if (!(BUSINESS_CATEGORIES as readonly string[]).includes(data.category)) {
    errors.category = "Choose a category."
  }
  for (const key of [
    "reviewLink",
    "instagramUrl",
    "facebookUrl",
    "tiktokUrl",
  ] as const) {
    optionalUrl(errors, key, data[key])
  }
  if (Object.keys(errors).length) {
    return {
      ok: false,
      error: "Some fields need attention.",
      fieldErrors: errors,
    }
  }

  const payload = await getPayloadClient()
  try {
    const typedData = data as typeof data & {
      category: (typeof BUSINESS_CATEGORIES)[number]
    }
    if (auth?.id && auth.editKey) {
      await payload.update({
        collection: "business-profiles",
        id: auth.id as string,
        data: typedData,
        overrideAccess: false,
        context: { profileKey: auth.editKey },
      })
      return {
        ok: true,
        profile: { ...data, id: auth.id },
        editKey: auth.editKey,
      }
    }
    const editKey = newEditKey()
    const doc = await payload.create({
      collection: "business-profiles",
      data: typedData,
      overrideAccess: false,
      context: { viaApp: true, newEditKey: editKey },
    })
    return { ok: true, profile: { ...data, id: doc.id }, editKey }
  } catch (error) {
    return toFailure(error)
  }
}

export async function publishCaseFile(
  input: Record<string, unknown>,
  auth: ProfileAuth,
): Promise<ActionResult<{ caseFile: CaseFile }>> {
  const errors: FieldErrors = {}
  const platform = text(input, "platform", 20)
  const rating = Number(input.rating)
  const reviewer = text(input, "reviewer", 120)
  const review = text(input, "review", 5000)
  const reviewUrl = text(input, "reviewUrl", 500)
  const statement = text(input, "statement", 5000)
  const timeline = text(input, "timeline", 500)
  const evidence = (Array.isArray(input.evidence) ? input.evidence : [])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 20)

  if (!(REVIEW_PLATFORMS as readonly string[]).includes(platform)) {
    errors.platform = "Choose where the review was posted."
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = "Choose a star rating from 1 to 5."
  }
  requireText(errors, "reviewer", reviewer, "Reviewer name")
  requireText(errors, "review", review, "The review")
  requireText(errors, "statement", statement, "Your statement")
  optionalUrl(errors, "reviewUrl", reviewUrl)
  if (!auth?.id || !auth.editKey) {
    return {
      ok: false,
      error: "Set up your business profile before publishing.",
    }
  }
  if (Object.keys(errors).length) {
    return {
      ok: false,
      error: "Some fields need attention.",
      fieldErrors: errors,
    }
  }

  const payload = await getPayloadClient()
  try {
    const doc = await payload.create({
      collection: "cases",
      data: {
        business: auth.id as string,
        platform: platform as (typeof REVIEW_PLATFORMS)[number],
        rating,
        reviewer,
        review,
        reviewUrl: reviewUrl || undefined,
        statement,
        timeline: timeline || undefined,
        evidence: (evidence.length ? evidence : ["Owner statement"]).map(
          (label) => ({ label }),
        ),
      },
      overrideAccess: false,
      depth: 1,
      context: { viaApp: true, profileKey: auth.editKey },
    })
    return { ok: true, caseFile: toCaseFile(doc) }
  } catch (error) {
    return toFailure(error)
  }
}
