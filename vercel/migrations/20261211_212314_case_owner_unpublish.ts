import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cases_owner_status" AS ENUM('published', 'unpublished');
  CREATE TYPE "public"."enum__cases_v_version_owner_status" AS ENUM('published', 'unpublished');
  ALTER TABLE "cases" ADD COLUMN "owner_status" "enum_cases_owner_status" DEFAULT 'published';
  ALTER TABLE "cases" ADD COLUMN "unpublished_at" timestamp(3) with time zone;
  ALTER TABLE "_cases_v" ADD COLUMN "version_owner_status" "enum__cases_v_version_owner_status" DEFAULT 'published';
  ALTER TABLE "_cases_v" ADD COLUMN "version_unpublished_at" timestamp(3) with time zone;
  CREATE INDEX "cases_owner_status_idx" ON "cases" USING btree ("owner_status");
  CREATE INDEX "_cases_v_version_version_owner_status_idx" ON "_cases_v" USING btree ("version_owner_status");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "cases_owner_status_idx";
  DROP INDEX "_cases_v_version_version_owner_status_idx";
  ALTER TABLE "cases" DROP COLUMN "owner_status";
  ALTER TABLE "cases" DROP COLUMN "unpublished_at";
  ALTER TABLE "_cases_v" DROP COLUMN "version_owner_status";
  ALTER TABLE "_cases_v" DROP COLUMN "version_unpublished_at";
  DROP TYPE "public"."enum_cases_owner_status";
  DROP TYPE "public"."enum__cases_v_version_owner_status";`)
}
