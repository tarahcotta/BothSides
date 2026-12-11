import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cases_events_type" AS ENUM('service', 'contact', 'review', 'reply', 'refund', 'resolution', 'other');
  CREATE TYPE "public"."enum_cases_revisions_events_type" AS ENUM('service', 'contact', 'review', 'reply', 'refund', 'resolution', 'other');
  CREATE TYPE "public"."enum__cases_v_version_events_type" AS ENUM('service', 'contact', 'review', 'reply', 'refund', 'resolution', 'other');
  CREATE TYPE "public"."enum__cases_v_version_revisions_events_type" AS ENUM('service', 'contact', 'review', 'reply', 'refund', 'resolution', 'other');
  CREATE TYPE "public"."enum_date_checks_answer" AS ENUM('confirmed', 'disputed');
  CREATE TYPE "public"."enum__date_checks_v_version_answer" AS ENUM('confirmed', 'disputed');
  CREATE TABLE "cases_events" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_cases_events_type" NOT NULL,
  	"date" varchar NOT NULL,
  	"note" varchar,
  	"file_id" uuid
  );
  
  CREATE TABLE "cases_revisions_events" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_cases_revisions_events_type",
  	"date" varchar,
  	"note" varchar,
  	"file_id" uuid
  );
  
  CREATE TABLE "_cases_v_version_events" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"type" "enum__cases_v_version_events_type" NOT NULL,
  	"date" varchar NOT NULL,
  	"note" varchar,
  	"file_id" uuid,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_cases_v_version_revisions_events" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"type" "enum__cases_v_version_revisions_events_type",
  	"date" varchar,
  	"note" varchar,
  	"file_id" uuid,
  	"_uuid" varchar
  );
  
  CREATE TABLE "date_checks" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"case_id" uuid NOT NULL,
  	"event_id" varchar NOT NULL,
  	"date" varchar NOT NULL,
  	"answer" "enum_date_checks_answer" NOT NULL,
  	"reviewer_response_id" uuid,
  	"checked_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "date_checks_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  CREATE TABLE "_date_checks_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_case_id" uuid NOT NULL,
  	"version_event_id" varchar NOT NULL,
  	"version_date" varchar NOT NULL,
  	"version_answer" "enum__date_checks_v_version_answer" NOT NULL,
  	"version_reviewer_response_id" uuid,
  	"version_checked_at" timestamp(3) with time zone NOT NULL,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_date_checks_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "date_checks_id" uuid;
  ALTER TABLE "cases_events" ADD CONSTRAINT "cases_events_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cases_events" ADD CONSTRAINT "cases_events_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cases_revisions_events" ADD CONSTRAINT "cases_revisions_events_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cases_revisions_events" ADD CONSTRAINT "cases_revisions_events_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cases_revisions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_cases_v_version_events" ADD CONSTRAINT "_cases_v_version_events_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_cases_v_version_events" ADD CONSTRAINT "_cases_v_version_events_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cases_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_cases_v_version_revisions_events" ADD CONSTRAINT "_cases_v_version_revisions_events_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_cases_v_version_revisions_events" ADD CONSTRAINT "_cases_v_version_revisions_events_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cases_v_version_revisions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "date_checks" ADD CONSTRAINT "date_checks_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "date_checks" ADD CONSTRAINT "date_checks_reviewer_response_id_reviewer_responses_id_fk" FOREIGN KEY ("reviewer_response_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "date_checks_rels" ADD CONSTRAINT "date_checks_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."date_checks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "date_checks_rels" ADD CONSTRAINT "date_checks_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "date_checks_rels" ADD CONSTRAINT "date_checks_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_date_checks_v" ADD CONSTRAINT "_date_checks_v_parent_id_date_checks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."date_checks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_date_checks_v" ADD CONSTRAINT "_date_checks_v_version_case_id_cases_id_fk" FOREIGN KEY ("version_case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_date_checks_v" ADD CONSTRAINT "_date_checks_v_version_reviewer_response_id_reviewe_1debdaaf_fk" FOREIGN KEY ("version_reviewer_response_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_date_checks_v_rels" ADD CONSTRAINT "_date_checks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_date_checks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_date_checks_v_rels" ADD CONSTRAINT "_date_checks_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_date_checks_v_rels" ADD CONSTRAINT "_date_checks_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "cases_events_order_idx" ON "cases_events" USING btree ("_order");
  CREATE INDEX "cases_events_parent_id_idx" ON "cases_events" USING btree ("_parent_id");
  CREATE INDEX "cases_events_file_idx" ON "cases_events" USING btree ("file_id");
  CREATE INDEX "cases_revisions_events_order_idx" ON "cases_revisions_events" USING btree ("_order");
  CREATE INDEX "cases_revisions_events_parent_id_idx" ON "cases_revisions_events" USING btree ("_parent_id");
  CREATE INDEX "cases_revisions_events_file_idx" ON "cases_revisions_events" USING btree ("file_id");
  CREATE INDEX "_cases_v_version_events_order_idx" ON "_cases_v_version_events" USING btree ("_order");
  CREATE INDEX "_cases_v_version_events_parent_id_idx" ON "_cases_v_version_events" USING btree ("_parent_id");
  CREATE INDEX "_cases_v_version_events_file_idx" ON "_cases_v_version_events" USING btree ("file_id");
  CREATE INDEX "_cases_v_version_revisions_events_order_idx" ON "_cases_v_version_revisions_events" USING btree ("_order");
  CREATE INDEX "_cases_v_version_revisions_events_parent_id_idx" ON "_cases_v_version_revisions_events" USING btree ("_parent_id");
  CREATE INDEX "_cases_v_version_revisions_events_file_idx" ON "_cases_v_version_revisions_events" USING btree ("file_id");
  CREATE INDEX "date_checks_case_idx" ON "date_checks" USING btree ("case_id");
  CREATE INDEX "date_checks_event_id_idx" ON "date_checks" USING btree ("event_id");
  CREATE INDEX "date_checks_reviewer_response_idx" ON "date_checks" USING btree ("reviewer_response_id");
  CREATE INDEX "date_checks_updated_at_idx" ON "date_checks" USING btree ("updated_at");
  CREATE INDEX "date_checks_created_at_idx" ON "date_checks" USING btree ("created_at");
  CREATE INDEX "date_checks_rels_order_idx" ON "date_checks_rels" USING btree ("order");
  CREATE INDEX "date_checks_rels_parent_idx" ON "date_checks_rels" USING btree ("parent_id");
  CREATE INDEX "date_checks_rels_path_idx" ON "date_checks_rels" USING btree ("path");
  CREATE INDEX "date_checks_rels_admins_id_idx" ON "date_checks_rels" USING btree ("admins_id");
  CREATE INDEX "date_checks_rels_users_id_idx" ON "date_checks_rels" USING btree ("users_id");
  CREATE INDEX "_date_checks_v_parent_idx" ON "_date_checks_v" USING btree ("parent_id");
  CREATE INDEX "_date_checks_v_version_version_case_idx" ON "_date_checks_v" USING btree ("version_case_id");
  CREATE INDEX "_date_checks_v_version_version_event_id_idx" ON "_date_checks_v" USING btree ("version_event_id");
  CREATE INDEX "_date_checks_v_version_version_reviewer_response_idx" ON "_date_checks_v" USING btree ("version_reviewer_response_id");
  CREATE INDEX "_date_checks_v_version_version_updated_at_idx" ON "_date_checks_v" USING btree ("version_updated_at");
  CREATE INDEX "_date_checks_v_version_version_created_at_idx" ON "_date_checks_v" USING btree ("version_created_at");
  CREATE INDEX "_date_checks_v_created_at_idx" ON "_date_checks_v" USING btree ("created_at");
  CREATE INDEX "_date_checks_v_updated_at_idx" ON "_date_checks_v" USING btree ("updated_at");
  CREATE INDEX "_date_checks_v_rels_order_idx" ON "_date_checks_v_rels" USING btree ("order");
  CREATE INDEX "_date_checks_v_rels_parent_idx" ON "_date_checks_v_rels" USING btree ("parent_id");
  CREATE INDEX "_date_checks_v_rels_path_idx" ON "_date_checks_v_rels" USING btree ("path");
  CREATE INDEX "_date_checks_v_rels_admins_id_idx" ON "_date_checks_v_rels" USING btree ("admins_id");
  CREATE INDEX "_date_checks_v_rels_users_id_idx" ON "_date_checks_v_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_date_checks_fk" FOREIGN KEY ("date_checks_id") REFERENCES "public"."date_checks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_date_checks_id_idx" ON "payload_locked_documents_rels" USING btree ("date_checks_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cases_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "cases_revisions_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_cases_v_version_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_cases_v_version_revisions_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "date_checks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "date_checks_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_date_checks_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_date_checks_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "cases_events" CASCADE;
  DROP TABLE "cases_revisions_events" CASCADE;
  DROP TABLE "_cases_v_version_events" CASCADE;
  DROP TABLE "_cases_v_version_revisions_events" CASCADE;
  DROP TABLE "date_checks" CASCADE;
  DROP TABLE "date_checks_rels" CASCADE;
  DROP TABLE "_date_checks_v" CASCADE;
  DROP TABLE "_date_checks_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_date_checks_fk";
  
  DROP INDEX "payload_locked_documents_rels_date_checks_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "date_checks_id";
  DROP TYPE "public"."enum_cases_events_type";
  DROP TYPE "public"."enum_cases_revisions_events_type";
  DROP TYPE "public"."enum__cases_v_version_events_type";
  DROP TYPE "public"."enum__cases_v_version_revisions_events_type";
  DROP TYPE "public"."enum_date_checks_answer";
  DROP TYPE "public"."enum__date_checks_v_version_answer";`)
}
