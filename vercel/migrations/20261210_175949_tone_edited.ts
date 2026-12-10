// Only the tone_edited columns. Payload also generated the reviewer_responses
// tables because the previous snapshot (edit_reason) was made before
// reviewer_replies merged; that migration already creates them. This file's
// snapshot (.json) is the full schema, so later migrations diff cleanly.
import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases" ADD COLUMN IF NOT EXISTS "tone_edited" boolean DEFAULT false;
  ALTER TABLE "_cases_v" ADD COLUMN IF NOT EXISTS "version_tone_edited" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases" DROP COLUMN IF EXISTS "tone_edited";
  ALTER TABLE "_cases_v" DROP COLUMN IF EXISTS "version_tone_edited";`)
}
