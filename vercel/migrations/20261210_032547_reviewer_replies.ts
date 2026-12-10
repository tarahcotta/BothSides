import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_reviewer_responses_status" AS ENUM('pending', 'published', 'declined');
  CREATE TYPE "public"."enum__reviewer_responses_v_version_status" AS ENUM('pending', 'published', 'declined');
  CREATE TABLE "reviewer_responses_revisions" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"replaced_at" timestamp(3) with time zone NOT NULL,
  	"response" varchar
  );
  
  CREATE TABLE "reviewer_responses" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"case_id" uuid NOT NULL,
  	"author_id" uuid,
  	"status" "enum_reviewer_responses_status" DEFAULT 'pending' NOT NULL,
  	"claim_code" varchar,
  	"code_added_at" timestamp(3) with time zone,
  	"decline_reason" varchar,
  	"response" varchar NOT NULL,
  	"published_at" timestamp(3) with time zone,
  	"edited_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "reviewer_responses_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  CREATE TABLE "_reviewer_responses_v_version_revisions" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"replaced_at" timestamp(3) with time zone NOT NULL,
  	"response" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_reviewer_responses_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_case_id" uuid NOT NULL,
  	"version_author_id" uuid,
  	"version_status" "enum__reviewer_responses_v_version_status" DEFAULT 'pending' NOT NULL,
  	"version_claim_code" varchar,
  	"version_code_added_at" timestamp(3) with time zone,
  	"version_decline_reason" varchar,
  	"version_response" varchar NOT NULL,
  	"version_published_at" timestamp(3) with time zone,
  	"version_edited_at" timestamp(3) with time zone,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_reviewer_responses_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "reviewer_responses_id" uuid;
  ALTER TABLE "reviewer_responses_revisions" ADD CONSTRAINT "reviewer_responses_revisions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "reviewer_responses" ADD CONSTRAINT "reviewer_responses_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "reviewer_responses" ADD CONSTRAINT "reviewer_responses_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "reviewer_responses_rels" ADD CONSTRAINT "reviewer_responses_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "reviewer_responses_rels" ADD CONSTRAINT "reviewer_responses_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "reviewer_responses_rels" ADD CONSTRAINT "reviewer_responses_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v_version_revisions" ADD CONSTRAINT "_reviewer_responses_v_version_revisions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_reviewer_responses_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v" ADD CONSTRAINT "_reviewer_responses_v_parent_id_reviewer_responses_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v" ADD CONSTRAINT "_reviewer_responses_v_version_case_id_cases_id_fk" FOREIGN KEY ("version_case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v" ADD CONSTRAINT "_reviewer_responses_v_version_author_id_users_id_fk" FOREIGN KEY ("version_author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v_rels" ADD CONSTRAINT "_reviewer_responses_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_reviewer_responses_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v_rels" ADD CONSTRAINT "_reviewer_responses_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_reviewer_responses_v_rels" ADD CONSTRAINT "_reviewer_responses_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "reviewer_responses_revisions_order_idx" ON "reviewer_responses_revisions" USING btree ("_order");
  CREATE INDEX "reviewer_responses_revisions_parent_id_idx" ON "reviewer_responses_revisions" USING btree ("_parent_id");
  CREATE INDEX "reviewer_responses_case_idx" ON "reviewer_responses" USING btree ("case_id");
  CREATE INDEX "reviewer_responses_author_idx" ON "reviewer_responses" USING btree ("author_id");
  CREATE INDEX "reviewer_responses_status_idx" ON "reviewer_responses" USING btree ("status");
  CREATE INDEX "reviewer_responses_claim_code_idx" ON "reviewer_responses" USING btree ("claim_code");
  CREATE INDEX "reviewer_responses_updated_at_idx" ON "reviewer_responses" USING btree ("updated_at");
  CREATE INDEX "reviewer_responses_created_at_idx" ON "reviewer_responses" USING btree ("created_at");
  CREATE INDEX "reviewer_responses_rels_order_idx" ON "reviewer_responses_rels" USING btree ("order");
  CREATE INDEX "reviewer_responses_rels_parent_idx" ON "reviewer_responses_rels" USING btree ("parent_id");
  CREATE INDEX "reviewer_responses_rels_path_idx" ON "reviewer_responses_rels" USING btree ("path");
  CREATE INDEX "reviewer_responses_rels_admins_id_idx" ON "reviewer_responses_rels" USING btree ("admins_id");
  CREATE INDEX "reviewer_responses_rels_users_id_idx" ON "reviewer_responses_rels" USING btree ("users_id");
  CREATE INDEX "_reviewer_responses_v_version_revisions_order_idx" ON "_reviewer_responses_v_version_revisions" USING btree ("_order");
  CREATE INDEX "_reviewer_responses_v_version_revisions_parent_id_idx" ON "_reviewer_responses_v_version_revisions" USING btree ("_parent_id");
  CREATE INDEX "_reviewer_responses_v_parent_idx" ON "_reviewer_responses_v" USING btree ("parent_id");
  CREATE INDEX "_reviewer_responses_v_version_version_case_idx" ON "_reviewer_responses_v" USING btree ("version_case_id");
  CREATE INDEX "_reviewer_responses_v_version_version_author_idx" ON "_reviewer_responses_v" USING btree ("version_author_id");
  CREATE INDEX "_reviewer_responses_v_version_version_status_idx" ON "_reviewer_responses_v" USING btree ("version_status");
  CREATE INDEX "_reviewer_responses_v_version_version_claim_code_idx" ON "_reviewer_responses_v" USING btree ("version_claim_code");
  CREATE INDEX "_reviewer_responses_v_version_version_updated_at_idx" ON "_reviewer_responses_v" USING btree ("version_updated_at");
  CREATE INDEX "_reviewer_responses_v_version_version_created_at_idx" ON "_reviewer_responses_v" USING btree ("version_created_at");
  CREATE INDEX "_reviewer_responses_v_created_at_idx" ON "_reviewer_responses_v" USING btree ("created_at");
  CREATE INDEX "_reviewer_responses_v_updated_at_idx" ON "_reviewer_responses_v" USING btree ("updated_at");
  CREATE INDEX "_reviewer_responses_v_rels_order_idx" ON "_reviewer_responses_v_rels" USING btree ("order");
  CREATE INDEX "_reviewer_responses_v_rels_parent_idx" ON "_reviewer_responses_v_rels" USING btree ("parent_id");
  CREATE INDEX "_reviewer_responses_v_rels_path_idx" ON "_reviewer_responses_v_rels" USING btree ("path");
  CREATE INDEX "_reviewer_responses_v_rels_admins_id_idx" ON "_reviewer_responses_v_rels" USING btree ("admins_id");
  CREATE INDEX "_reviewer_responses_v_rels_users_id_idx" ON "_reviewer_responses_v_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_reviewer_responses_fk" FOREIGN KEY ("reviewer_responses_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_reviewer_responses_id_idx" ON "payload_locked_documents_rels" USING btree ("reviewer_responses_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "reviewer_responses_revisions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "reviewer_responses" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "reviewer_responses_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_reviewer_responses_v_version_revisions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_reviewer_responses_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_reviewer_responses_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "reviewer_responses_revisions" CASCADE;
  DROP TABLE "reviewer_responses" CASCADE;
  DROP TABLE "reviewer_responses_rels" CASCADE;
  DROP TABLE "_reviewer_responses_v_version_revisions" CASCADE;
  DROP TABLE "_reviewer_responses_v" CASCADE;
  DROP TABLE "_reviewer_responses_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_reviewer_responses_fk";
  
  DROP INDEX "payload_locked_documents_rels_reviewer_responses_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "reviewer_responses_id";
  DROP TYPE "public"."enum_reviewer_responses_status";
  DROP TYPE "public"."enum__reviewer_responses_v_version_status";`)
}
