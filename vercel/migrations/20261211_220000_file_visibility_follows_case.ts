import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Data only, no schema change. Evidence files are public while `attached` is
 * true. Before this, unpublishing or hiding a case left its files attached,
 * so they stayed readable by direct link. Recompute the flag: a file is
 * attached only while a case readers can see uses it (records, timeline, or
 * earlier versions). Matches refreshFileVisibility in src/lib/case-files.ts.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  WITH visible_cases AS (
    SELECT id FROM cases
    WHERE (moderation_status = 'visible' OR moderation_status IS NULL)
      AND (owner_status = 'published' OR owner_status IS NULL)
  ),
  used AS (
    SELECT file_id FROM cases_evidence WHERE _parent_id IN (SELECT id FROM visible_cases)
    UNION
    SELECT file_id FROM cases_events WHERE _parent_id IN (SELECT id FROM visible_cases)
    UNION
    SELECT e.file_id FROM cases_revisions_evidence e
      JOIN cases_revisions r ON r.id = e._parent_id
      WHERE r._parent_id IN (SELECT id FROM visible_cases)
    UNION
    SELECT e.file_id FROM cases_revisions_events e
      JOIN cases_revisions r ON r.id = e._parent_id
      WHERE r._parent_id IN (SELECT id FROM visible_cases)
  )
  UPDATE evidence_files
  SET attached = (id IN (SELECT file_id FROM used WHERE file_id IS NOT NULL))
  WHERE attached IS DISTINCT FROM (id IN (SELECT file_id FROM used WHERE file_id IS NOT NULL));`)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Nothing to undo: the old rule can't be rebuilt, and the next case save
  // recomputes these flags anyway.
}
