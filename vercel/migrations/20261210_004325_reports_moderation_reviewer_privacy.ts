import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import { maskReviewerName } from '../../src/lib/moderation'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cases_moderation_status" AS ENUM('visible', 'hidden');
  CREATE TYPE "public"."enum__cases_v_version_moderation_status" AS ENUM('visible', 'hidden');
  CREATE TYPE "public"."enum_case_reports_status" AS ENUM('open', 'resolved', 'dismissed');
  CREATE TYPE "public"."enum_case_reports_decision" AS ENUM('none', 'hide-case', 'remove-files', 'hide-case-and-remove-files', 'restore');
  CREATE TYPE "public"."enum_case_reports_reason" AS ENUM('private-info', 'reviewer-privacy', 'not-theirs', 'harassment', 'false', 'other');
  CREATE TYPE "public"."enum_case_reports_reporter_role" AS ENUM('reviewer', 'named', 'business', 'rights-holder', 'reader');
  CREATE TYPE "public"."enum__case_reports_v_version_status" AS ENUM('open', 'resolved', 'dismissed');
  CREATE TYPE "public"."enum__case_reports_v_version_decision" AS ENUM('none', 'hide-case', 'remove-files', 'hide-case-and-remove-files', 'restore');
  CREATE TYPE "public"."enum__case_reports_v_version_reason" AS ENUM('private-info', 'reviewer-privacy', 'not-theirs', 'harassment', 'false', 'other');
  CREATE TYPE "public"."enum__case_reports_v_version_reporter_role" AS ENUM('reviewer', 'named', 'business', 'rights-holder', 'reader');
  CREATE TABLE "case_reports" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"summary" varchar,
  	"status" "enum_case_reports_status" DEFAULT 'open',
  	"decision" "enum_case_reports_decision" DEFAULT 'none',
  	"case_id" uuid,
  	"reason" "enum_case_reports_reason" NOT NULL,
  	"details" varchar NOT NULL,
  	"reporter_role" "enum_case_reports_reporter_role" NOT NULL,
  	"reporter_email" varchar,
  	"good_faith" boolean DEFAULT false NOT NULL,
  	"moderator_note" varchar,
  	"resolved_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "case_reports_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"evidence_files_id" uuid,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  CREATE TABLE "_case_reports_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_summary" varchar,
  	"version_status" "enum__case_reports_v_version_status" DEFAULT 'open',
  	"version_decision" "enum__case_reports_v_version_decision" DEFAULT 'none',
  	"version_case_id" uuid,
  	"version_reason" "enum__case_reports_v_version_reason" NOT NULL,
  	"version_details" varchar NOT NULL,
  	"version_reporter_role" "enum__case_reports_v_version_reporter_role" NOT NULL,
  	"version_reporter_email" varchar,
  	"version_good_faith" boolean DEFAULT false NOT NULL,
  	"version_moderator_note" varchar,
  	"version_resolved_at" timestamp(3) with time zone,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_case_reports_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"evidence_files_id" uuid,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "cases" ADD COLUMN "reviewer_display" varchar;
  ALTER TABLE "cases" ADD COLUMN "show_full_reviewer_name" boolean DEFAULT false;
  ALTER TABLE "cases" ADD COLUMN "moderation_status" "enum_cases_moderation_status" DEFAULT 'visible';
  ALTER TABLE "cases" ADD COLUMN "moderation_note" varchar;
  ALTER TABLE "cases" ADD COLUMN "hidden_at" timestamp(3) with time zone;
  ALTER TABLE "_cases_v" ADD COLUMN "version_reviewer_display" varchar;
  ALTER TABLE "_cases_v" ADD COLUMN "version_show_full_reviewer_name" boolean DEFAULT false;
  ALTER TABLE "_cases_v" ADD COLUMN "version_moderation_status" "enum__cases_v_version_moderation_status" DEFAULT 'visible';
  ALTER TABLE "_cases_v" ADD COLUMN "version_moderation_note" varchar;
  ALTER TABLE "_cases_v" ADD COLUMN "version_hidden_at" timestamp(3) with time zone;
  ALTER TABLE "evidence_files" ADD COLUMN "taken_down" boolean DEFAULT false;
  ALTER TABLE "evidence_files" ADD COLUMN "takedown_note" varchar;
  ALTER TABLE "_evidence_files_v" ADD COLUMN "version_taken_down" boolean DEFAULT false;
  ALTER TABLE "_evidence_files_v" ADD COLUMN "version_takedown_note" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "case_reports_id" uuid;
  ALTER TABLE "case_reports" ADD CONSTRAINT "case_reports_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_reports_rels" ADD CONSTRAINT "case_reports_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."case_reports"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_reports_rels" ADD CONSTRAINT "case_reports_rels_evidence_files_fk" FOREIGN KEY ("evidence_files_id") REFERENCES "public"."evidence_files"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_reports_rels" ADD CONSTRAINT "case_reports_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_reports_rels" ADD CONSTRAINT "case_reports_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_reports_v" ADD CONSTRAINT "_case_reports_v_parent_id_case_reports_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."case_reports"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_reports_v" ADD CONSTRAINT "_case_reports_v_version_case_id_cases_id_fk" FOREIGN KEY ("version_case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_reports_v_rels" ADD CONSTRAINT "_case_reports_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_case_reports_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_reports_v_rels" ADD CONSTRAINT "_case_reports_v_rels_evidence_files_fk" FOREIGN KEY ("evidence_files_id") REFERENCES "public"."evidence_files"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_reports_v_rels" ADD CONSTRAINT "_case_reports_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_reports_v_rels" ADD CONSTRAINT "_case_reports_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "case_reports_status_idx" ON "case_reports" USING btree ("status");
  CREATE INDEX "case_reports_case_idx" ON "case_reports" USING btree ("case_id");
  CREATE INDEX "case_reports_updated_at_idx" ON "case_reports" USING btree ("updated_at");
  CREATE INDEX "case_reports_created_at_idx" ON "case_reports" USING btree ("created_at");
  CREATE INDEX "case_reports_rels_order_idx" ON "case_reports_rels" USING btree ("order");
  CREATE INDEX "case_reports_rels_parent_idx" ON "case_reports_rels" USING btree ("parent_id");
  CREATE INDEX "case_reports_rels_path_idx" ON "case_reports_rels" USING btree ("path");
  CREATE INDEX "case_reports_rels_evidence_files_id_idx" ON "case_reports_rels" USING btree ("evidence_files_id");
  CREATE INDEX "case_reports_rels_admins_id_idx" ON "case_reports_rels" USING btree ("admins_id");
  CREATE INDEX "case_reports_rels_users_id_idx" ON "case_reports_rels" USING btree ("users_id");
  CREATE INDEX "_case_reports_v_parent_idx" ON "_case_reports_v" USING btree ("parent_id");
  CREATE INDEX "_case_reports_v_version_version_status_idx" ON "_case_reports_v" USING btree ("version_status");
  CREATE INDEX "_case_reports_v_version_version_case_idx" ON "_case_reports_v" USING btree ("version_case_id");
  CREATE INDEX "_case_reports_v_version_version_updated_at_idx" ON "_case_reports_v" USING btree ("version_updated_at");
  CREATE INDEX "_case_reports_v_version_version_created_at_idx" ON "_case_reports_v" USING btree ("version_created_at");
  CREATE INDEX "_case_reports_v_created_at_idx" ON "_case_reports_v" USING btree ("created_at");
  CREATE INDEX "_case_reports_v_updated_at_idx" ON "_case_reports_v" USING btree ("updated_at");
  CREATE INDEX "_case_reports_v_rels_order_idx" ON "_case_reports_v_rels" USING btree ("order");
  CREATE INDEX "_case_reports_v_rels_parent_idx" ON "_case_reports_v_rels" USING btree ("parent_id");
  CREATE INDEX "_case_reports_v_rels_path_idx" ON "_case_reports_v_rels" USING btree ("path");
  CREATE INDEX "_case_reports_v_rels_evidence_files_id_idx" ON "_case_reports_v_rels" USING btree ("evidence_files_id");
  CREATE INDEX "_case_reports_v_rels_admins_id_idx" ON "_case_reports_v_rels" USING btree ("admins_id");
  CREATE INDEX "_case_reports_v_rels_users_id_idx" ON "_case_reports_v_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_case_reports_fk" FOREIGN KEY ("case_reports_id") REFERENCES "public"."case_reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "cases_moderation_status_idx" ON "cases" USING btree ("moderation_status");
  CREATE INDEX "_cases_v_version_version_moderation_status_idx" ON "_cases_v" USING btree ("version_moderation_status");
  CREATE INDEX "evidence_files_taken_down_idx" ON "evidence_files" USING btree ("taken_down");
  CREATE INDEX "_evidence_files_v_version_version_taken_down_idx" ON "_evidence_files_v" USING btree ("version_taken_down");
  CREATE INDEX "payload_locked_documents_rels_case_reports_id_idx" ON "payload_locked_documents_rels" USING btree ("case_reports_id");`)

  // Existing cases: readers should see the short name from now on, and every
  // case starts visible.
  const existing = await db.execute(sql`SELECT "id", "reviewer" FROM "cases"`)
  for (const row of existing.rows as { id: string; reviewer: string | null }[]) {
    await db.execute(sql`
      UPDATE "cases"
      SET "reviewer_display" = ${maskReviewerName(row.reviewer)},
          "moderation_status" = COALESCE("moderation_status", 'visible')
      WHERE "id" = ${row.id}`)
  }
  await db.execute(sql`UPDATE "evidence_files" SET "taken_down" = false WHERE "taken_down" IS NULL`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "case_reports" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "case_reports_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_reports_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_reports_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "case_reports" CASCADE;
  DROP TABLE "case_reports_rels" CASCADE;
  DROP TABLE "_case_reports_v" CASCADE;
  DROP TABLE "_case_reports_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_case_reports_fk";
  
  DROP INDEX "cases_moderation_status_idx";
  DROP INDEX "_cases_v_version_version_moderation_status_idx";
  DROP INDEX "evidence_files_taken_down_idx";
  DROP INDEX "_evidence_files_v_version_version_taken_down_idx";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_case_reports_id_idx";
  ALTER TABLE "cases" DROP COLUMN "reviewer_display";
  ALTER TABLE "cases" DROP COLUMN "show_full_reviewer_name";
  ALTER TABLE "cases" DROP COLUMN "moderation_status";
  ALTER TABLE "cases" DROP COLUMN "moderation_note";
  ALTER TABLE "cases" DROP COLUMN "hidden_at";
  ALTER TABLE "_cases_v" DROP COLUMN "version_reviewer_display";
  ALTER TABLE "_cases_v" DROP COLUMN "version_show_full_reviewer_name";
  ALTER TABLE "_cases_v" DROP COLUMN "version_moderation_status";
  ALTER TABLE "_cases_v" DROP COLUMN "version_moderation_note";
  ALTER TABLE "_cases_v" DROP COLUMN "version_hidden_at";
  ALTER TABLE "evidence_files" DROP COLUMN "taken_down";
  ALTER TABLE "evidence_files" DROP COLUMN "takedown_note";
  ALTER TABLE "_evidence_files_v" DROP COLUMN "version_taken_down";
  ALTER TABLE "_evidence_files_v" DROP COLUMN "version_takedown_note";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "case_reports_id";
  DROP TYPE "public"."enum_cases_moderation_status";
  DROP TYPE "public"."enum__cases_v_version_moderation_status";
  DROP TYPE "public"."enum_case_reports_status";
  DROP TYPE "public"."enum_case_reports_decision";
  DROP TYPE "public"."enum_case_reports_reason";
  DROP TYPE "public"."enum_case_reports_reporter_role";
  DROP TYPE "public"."enum__case_reports_v_version_status";
  DROP TYPE "public"."enum__case_reports_v_version_decision";
  DROP TYPE "public"."enum__case_reports_v_version_reason";
  DROP TYPE "public"."enum__case_reports_v_version_reporter_role";`)
}
