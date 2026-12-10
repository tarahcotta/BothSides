import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_record_checks_answer" AS ENUM('confirmed', 'disputed');
  CREATE TYPE "public"."enum__record_checks_v_version_answer" AS ENUM('confirmed', 'disputed');
  CREATE TABLE "record_checks" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"case_id" uuid NOT NULL,
  	"file_id" uuid NOT NULL,
  	"answer" "enum_record_checks_answer" NOT NULL,
  	"reviewer_response_id" uuid,
  	"checked_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "record_checks_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  CREATE TABLE "_record_checks_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_case_id" uuid NOT NULL,
  	"version_file_id" uuid NOT NULL,
  	"version_answer" "enum__record_checks_v_version_answer" NOT NULL,
  	"version_reviewer_response_id" uuid,
  	"version_checked_at" timestamp(3) with time zone NOT NULL,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_record_checks_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "record_checks_id" uuid;
  ALTER TABLE "record_checks" ADD CONSTRAINT "record_checks_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "record_checks" ADD CONSTRAINT "record_checks_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "record_checks" ADD CONSTRAINT "record_checks_reviewer_response_id_reviewer_responses_id_fk" FOREIGN KEY ("reviewer_response_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "record_checks_rels" ADD CONSTRAINT "record_checks_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."record_checks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "record_checks_rels" ADD CONSTRAINT "record_checks_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "record_checks_rels" ADD CONSTRAINT "record_checks_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_record_checks_v" ADD CONSTRAINT "_record_checks_v_parent_id_record_checks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."record_checks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_record_checks_v" ADD CONSTRAINT "_record_checks_v_version_case_id_cases_id_fk" FOREIGN KEY ("version_case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_record_checks_v" ADD CONSTRAINT "_record_checks_v_version_file_id_evidence_files_id_fk" FOREIGN KEY ("version_file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_record_checks_v" ADD CONSTRAINT "_record_checks_v_version_reviewer_response_id_revie_338e2764_fk" FOREIGN KEY ("version_reviewer_response_id") REFERENCES "public"."reviewer_responses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_record_checks_v_rels" ADD CONSTRAINT "_record_checks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_record_checks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_record_checks_v_rels" ADD CONSTRAINT "_record_checks_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_record_checks_v_rels" ADD CONSTRAINT "_record_checks_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "record_checks_case_idx" ON "record_checks" USING btree ("case_id");
  CREATE INDEX "record_checks_file_idx" ON "record_checks" USING btree ("file_id");
  CREATE INDEX "record_checks_reviewer_response_idx" ON "record_checks" USING btree ("reviewer_response_id");
  CREATE INDEX "record_checks_updated_at_idx" ON "record_checks" USING btree ("updated_at");
  CREATE INDEX "record_checks_created_at_idx" ON "record_checks" USING btree ("created_at");
  CREATE INDEX "record_checks_rels_order_idx" ON "record_checks_rels" USING btree ("order");
  CREATE INDEX "record_checks_rels_parent_idx" ON "record_checks_rels" USING btree ("parent_id");
  CREATE INDEX "record_checks_rels_path_idx" ON "record_checks_rels" USING btree ("path");
  CREATE INDEX "record_checks_rels_admins_id_idx" ON "record_checks_rels" USING btree ("admins_id");
  CREATE INDEX "record_checks_rels_users_id_idx" ON "record_checks_rels" USING btree ("users_id");
  CREATE INDEX "_record_checks_v_parent_idx" ON "_record_checks_v" USING btree ("parent_id");
  CREATE INDEX "_record_checks_v_version_version_case_idx" ON "_record_checks_v" USING btree ("version_case_id");
  CREATE INDEX "_record_checks_v_version_version_file_idx" ON "_record_checks_v" USING btree ("version_file_id");
  CREATE INDEX "_record_checks_v_version_version_reviewer_response_idx" ON "_record_checks_v" USING btree ("version_reviewer_response_id");
  CREATE INDEX "_record_checks_v_version_version_updated_at_idx" ON "_record_checks_v" USING btree ("version_updated_at");
  CREATE INDEX "_record_checks_v_version_version_created_at_idx" ON "_record_checks_v" USING btree ("version_created_at");
  CREATE INDEX "_record_checks_v_created_at_idx" ON "_record_checks_v" USING btree ("created_at");
  CREATE INDEX "_record_checks_v_updated_at_idx" ON "_record_checks_v" USING btree ("updated_at");
  CREATE INDEX "_record_checks_v_rels_order_idx" ON "_record_checks_v_rels" USING btree ("order");
  CREATE INDEX "_record_checks_v_rels_parent_idx" ON "_record_checks_v_rels" USING btree ("parent_id");
  CREATE INDEX "_record_checks_v_rels_path_idx" ON "_record_checks_v_rels" USING btree ("path");
  CREATE INDEX "_record_checks_v_rels_admins_id_idx" ON "_record_checks_v_rels" USING btree ("admins_id");
  CREATE INDEX "_record_checks_v_rels_users_id_idx" ON "_record_checks_v_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_record_checks_fk" FOREIGN KEY ("record_checks_id") REFERENCES "public"."record_checks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_record_checks_id_idx" ON "payload_locked_documents_rels" USING btree ("record_checks_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "record_checks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "record_checks_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_record_checks_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_record_checks_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "record_checks" CASCADE;
  DROP TABLE "record_checks_rels" CASCADE;
  DROP TABLE "_record_checks_v" CASCADE;
  DROP TABLE "_record_checks_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_record_checks_fk";
  
  DROP INDEX "payload_locked_documents_rels_record_checks_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "record_checks_id";
  DROP TYPE "public"."enum_record_checks_answer";
  DROP TYPE "public"."enum__record_checks_v_version_answer";`)
}
