import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_evidence" ADD COLUMN "description" varchar;
  ALTER TABLE "cases_revisions_evidence" ADD COLUMN "description" varchar;
  ALTER TABLE "_cases_v_version_evidence" ADD COLUMN "description" varchar;
  ALTER TABLE "_cases_v_version_revisions_evidence" ADD COLUMN "description" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_evidence" DROP COLUMN "description";
  ALTER TABLE "cases_revisions_evidence" DROP COLUMN "description";
  ALTER TABLE "_cases_v_version_evidence" DROP COLUMN "description";
  ALTER TABLE "_cases_v_version_revisions_evidence" DROP COLUMN "description";`)
}
