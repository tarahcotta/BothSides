"use server"

import { ValidationError } from "payload"
import type { ActionResult, FieldErrors } from "@/lib/case-types"
import {
  REPORTER_ROLES,
  REPORT_DETAILS_MAX,
  REPORT_DETAILS_MIN,
  REPORT_REASONS,
} from "@/lib/moderation"
import { getPayloadClient } from "@/lib/payload"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function text(input: Record<string, unknown>, key: string, max: number) {
  const value = input[key]
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

/**
 * Anyone can report a case. Every field is checked and allowlisted here;
 * the CaseReports collection checks again (files must belong to the case)
 * and keeps status and decisions admin-only.
 */
export async function reportCase(
  input: Record<string, unknown>,
): Promise<ActionResult<{ reference: string }>> {
  // Bots fill every field; people never see this one.
  if (text(input, "website", 200)) {
    return { ok: true, reference: "received" }
  }

  const errors: FieldErrors = {}
  const caseId = text(input, "caseId", 64)
  const reason = text(input, "reason", 40)
  const reporterRole = text(input, "reporterRole", 40)
  const details = text(input, "details", REPORT_DETAILS_MAX + 1)
  const reporterEmail = text(input, "reporterEmail", 200)
  const goodFaith = input.goodFaith === true
  const files = Array.isArray(input.files)
    ? input.files
        .filter((id): id is string => typeof id === "string" && id.length <= 64)
        .slice(0, 20)
    : []

  if (!caseId) errors.caseId = "Choose the case you’re reporting."
  if (!REPORT_REASONS.some((item) => item.value === reason)) {
    errors.reason = "Choose what’s wrong with this case."
  }
  if (!REPORTER_ROLES.some((item) => item.value === reporterRole)) {
    errors.reporterRole = "Tell us how you’re connected to this case."
  }
  if (details.length < REPORT_DETAILS_MIN) {
    errors.details = "Describe the problem in a sentence or two."
  } else if (details.length > REPORT_DETAILS_MAX) {
    errors.details = `Keep it under ${REPORT_DETAILS_MAX} characters.`
  }
  if (reporterEmail && !EMAIL.test(reporterEmail)) {
    errors.reporterEmail = "Check the email address, or leave it blank."
  }
  if (!goodFaith) {
    errors.goodFaith = "Confirm the report is accurate to send it."
  }
  if (Object.keys(errors).length) {
    return { ok: false, error: "Some answers need attention.", fieldErrors: errors }
  }

  try {
    const payload = await getPayloadClient()
    const report = await payload.create({
      collection: "case-reports",
      // Anonymous: the collection's public create access and field access
      // apply, so status and decision can't be set from here.
      overrideAccess: false,
      data: {
        case: caseId,
        reason: reason as never,
        reporterRole: reporterRole as never,
        details,
        reporterEmail: reporterEmail || undefined,
        files,
        goodFaith,
      },
      depth: 0,
    })
    return {
      ok: true,
      reference: String(report.id).replace(/-/g, "").slice(-8).toUpperCase(),
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      const fieldErrors: FieldErrors = {}
      for (const item of error.data?.errors ?? []) {
        fieldErrors[item.path] = item.message
      }
      return { ok: false, error: "Some answers need attention.", fieldErrors }
    }
    const status = (error as { status?: number })?.status
    if (status === 400) {
      return { ok: false, error: (error as Error).message }
    }
    console.error(error)
    return {
      ok: false,
      error: "We couldn’t send your report. Try again in a minute.",
    }
  }
}
