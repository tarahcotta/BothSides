import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cases_evidence_source" AS ENUM('owner', 'customer', 'third-party');
  CREATE TYPE "public"."enum_cases_revisions_evidence_source" AS ENUM('owner', 'customer', 'third-party');
  CREATE TYPE "public"."enum__cases_v_version_evidence_source" AS ENUM('owner', 'customer', 'third-party');
  CREATE TYPE "public"."enum__cases_v_version_revisions_evidence_source" AS ENUM('owner', 'customer', 'third-party');
  ALTER TABLE "cases_evidence" ADD COLUMN "source" "enum_cases_evidence_source";
  ALTER TABLE "cases_revisions_evidence" ADD COLUMN "source" "enum_cases_revisions_evidence_source";
  ALTER TABLE "_cases_v_version_evidence" ADD COLUMN "source" "enum__cases_v_version_evidence_source";
  ALTER TABLE "_cases_v_version_revisions_evidence" ADD COLUMN "source" "enum__cases_v_version_revisions_evidence_source";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_evidence" DROP COLUMN "source";
  ALTER TABLE "cases_revisions_evidence" DROP COLUMN "source";
  ALTER TABLE "_cases_v_version_evidence" DROP COLUMN "source";
  ALTER TABLE "_cases_v_version_revisions_evidence" DROP COLUMN "source";
  DROP TYPE "public"."enum_cases_evidence_source";
  DROP TYPE "public"."enum_cases_revisions_evidence_source";
  DROP TYPE "public"."enum__cases_v_version_evidence_source";
  DROP TYPE "public"."enum__cases_v_version_revisions_evidence_source";`)
}
