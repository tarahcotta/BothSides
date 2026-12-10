// Only the edit-reason columns. Payload also generated `description` columns
// because the previous snapshot (reports_moderation_reviewer_privacy) was
// made before evidence_descriptions merged; that migration already adds them.
// This file's snapshot (.json) is complete, so later migrations diff cleanly.
// IF NOT EXISTS: this migration was first merged as 20261210_003910_edit_reason,
// so databases that already ran it under that name have the columns.
import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_revisions" ADD COLUMN IF NOT EXISTS "reason" varchar;
  ALTER TABLE "_cases_v_version_revisions" ADD COLUMN IF NOT EXISTS "reason" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_revisions" DROP COLUMN IF EXISTS "reason";
  ALTER TABLE "_cases_v_version_revisions" DROP COLUMN IF EXISTS "reason";`)
}
