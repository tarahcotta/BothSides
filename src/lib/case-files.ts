import type { PayloadRequest, Where } from "payload"

/**
 * Cases readers can see: everything moderators haven't hidden and the
 * business hasn't unpublished.
 */
export const VISIBLE_CASES: Where = {
  and: [
    {
      or: [
        { moderationStatus: { equals: "visible" } },
        { moderationStatus: { exists: false } },
      ],
    },
    {
      or: [
        { ownerStatus: { equals: "published" } },
        { ownerStatus: { exists: false } },
      ],
    },
  ],
}

type FileId = string | number

const idOf = (value: unknown): FileId | null => {
  const id =
    value && typeof value === "object"
      ? (value as { id?: FileId }).id
      : (value as FileId | null | undefined)
  return id ?? null
}

type Rows = { file?: unknown }[] | null | undefined
type CaseFilesShape = {
  evidence?: Rows
  events?: Rows
  revisions?: { evidence?: Rows; events?: Rows }[] | null
}

/**
 * Every evidence file a case points at: its records, its timeline, and the
 * records and timeline of its public "Earlier versions".
 */
export function fileIdsOfCase(doc: CaseFilesShape | null | undefined) {
  if (!doc) return []
  const rows = [
    ...(doc.evidence ?? []),
    ...(doc.events ?? []),
    ...(doc.revisions ?? []).flatMap((revision) => [
      ...(revision?.evidence ?? []),
      ...(revision?.events ?? []),
    ]),
  ]
  const ids = rows
    .map((row) => idOf(row?.file))
    .filter((id): id is FileId => id != null)
  return [...new Set(ids)]
}

/** Cases (other than `exceptCaseId`) that point at any of these files. */
async function casesUsing(
  fileIds: FileId[],
  req: PayloadRequest,
  extra?: Where,
) {
  if (!fileIds.length) return []
  const usesFile: Where = {
    or: [
      { "evidence.file": { in: fileIds } },
      { "events.file": { in: fileIds } },
      { "revisions.evidence.file": { in: fileIds } },
      { "revisions.events.file": { in: fileIds } },
    ],
  }
  const found = await req.payload.find({
    collection: "cases",
    where: extra ? { and: [usesFile, extra] } : usesFile,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { evidence: true, events: true, revisions: true },
    req,
  })
  return found.docs as CaseFilesShape[]
}

/**
 * Sets `attached` on these files: true only while a case readers can see
 * uses them. That flag is what makes a file public (see EvidenceFiles), so
 * unpublishing or hiding a case also stops its files being served to
 * readers, and publishing again brings them back.
 */
export async function refreshFileVisibility(
  fileIds: FileId[],
  req: PayloadRequest,
) {
  const ids = [...new Set(fileIds)]
  if (!ids.length) return
  const visible = await casesUsing(ids, req, VISIBLE_CASES)
  const inUse = new Set(visible.flatMap(fileIdsOfCase).map(String))
  const show = ids.filter((id) => inUse.has(String(id)))
  const hide = ids.filter((id) => !inUse.has(String(id)))
  for (const [group, attached] of [
    [show, true],
    [hide, false],
  ] as const) {
    if (!group.length) continue
    await req.payload.update({
      collection: "evidence-files",
      where: {
        and: [
          { id: { in: group } },
          { attached: attached ? { not_equals: true } : { equals: true } },
        ],
      },
      data: { attached },
      depth: 0,
      overrideAccess: true,
      req,
    })
  }
}

/**
 * Removes what only makes sense next to the case: the reviewer's replies and
 * their record and date answers. Runs before the case row goes, because
 * those rows require a case. Reports stay as the moderation record; their
 * case link is cleared by the database.
 */
export async function deleteCaseRows(caseId: FileId, req: PayloadRequest) {
  // Answers first: they point at the replies.
  for (const collection of [
    "record-checks",
    "date-checks",
    "reviewer-responses",
  ] as const) {
    await req.payload.delete({
      collection,
      where: { case: { equals: caseId } },
      depth: 0,
      overrideAccess: true,
      req,
    })
  }
}

/**
 * Deletes the evidence files a deleted case used, including files only its
 * earlier versions showed. Deleting the file record also deletes the stored
 * file (public and private Blob stores, or Figma storage). A file another
 * case still uses is kept, and its visibility follows that case.
 */
export async function deleteCaseFiles(
  doc: CaseFilesShape & { id: FileId },
  req: PayloadRequest,
) {
  const ids = fileIdsOfCase(doc)
  if (!ids.length) return
  const others = await casesUsing(ids, req, { id: { not_equals: doc.id } })
  const shared = new Set(others.flatMap(fileIdsOfCase).map(String))
  const keep = ids.filter((id) => shared.has(String(id)))
  const remove = ids.filter((id) => !shared.has(String(id)))
  if (remove.length) {
    const result = await req.payload.delete({
      collection: "evidence-files",
      where: { id: { in: remove } },
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (result.errors.length) {
      // The case is gone either way; say loudly which files still need a
      // manual delete rather than undo the whole delete.
      req.payload.logger.error({
        msg: `Deleted case ${doc.id} but could not delete some of its files`,
        errors: result.errors,
      })
    }
  }
  await refreshFileVisibility(keep, req)
}
