import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cases_revisions_platform" AS ENUM('Google', 'Yelp', 'Other');
  CREATE TYPE "public"."enum__cases_v_version_revisions_platform" AS ENUM('Google', 'Yelp', 'Other');
  CREATE TABLE "cases_revisions_evidence" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"file_id" uuid
  );
  
  CREATE TABLE "cases_revisions" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"replaced_at" timestamp(3) with time zone NOT NULL,
  	"platform" "enum_cases_revisions_platform",
  	"rating" numeric,
  	"reviewer" varchar,
  	"review" varchar,
  	"review_url" varchar,
  	"statement" varchar,
  	"timeline" varchar
  );
  
  CREATE TABLE "_cases_v_version_revisions_evidence" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"label" varchar,
  	"file_id" uuid,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_cases_v_version_revisions" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"replaced_at" timestamp(3) with time zone NOT NULL,
  	"platform" "enum__cases_v_version_revisions_platform",
  	"rating" numeric,
  	"reviewer" varchar,
  	"review" varchar,
  	"review_url" varchar,
  	"statement" varchar,
  	"timeline" varchar,
  	"_uuid" varchar
  );
  
  ALTER TABLE "cases" ADD COLUMN "edited_at" timestamp(3) with time zone;
  ALTER TABLE "_cases_v" ADD COLUMN "version_edited_at" timestamp(3) with time zone;
  ALTER TABLE "cases_revisions_evidence" ADD CONSTRAINT "cases_revisions_evidence_file_id_evidence_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cases_revisions_evidence" ADD CONSTRAINT "cases_revisions_evidence_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cases_revisions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cases_revisions" ADD CONSTRAINT "cases_revisions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_cases_v_version_revisions_evidence" ADD CONSTRAINT "_cases_v_version_revisions_evidence_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cases_v_version_revisions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_cases_v_version_revisions_evidence" ADD CONSTRAINT "_cases_v_version_revisions_evidence_file_id_evidenc_9574eb45_fk" FOREIGN KEY ("file_id") REFERENCES "public"."evidence_files"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_cases_v_version_revisions" ADD CONSTRAINT "_cases_v_version_revisions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cases_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "cases_revisions_evidence_order_idx" ON "cases_revisions_evidence" USING btree ("_order");
  CREATE INDEX "cases_revisions_evidence_parent_id_idx" ON "cases_revisions_evidence" USING btree ("_parent_id");
  CREATE INDEX "cases_revisions_evidence_file_idx" ON "cases_revisions_evidence" USING btree ("file_id");
  CREATE INDEX "cases_revisions_order_idx" ON "cases_revisions" USING btree ("_order");
  CREATE INDEX "cases_revisions_parent_id_idx" ON "cases_revisions" USING btree ("_parent_id");
  CREATE INDEX "_cases_v_version_revisions_evidence_order_idx" ON "_cases_v_version_revisions_evidence" USING btree ("_order");
  CREATE INDEX "_cases_v_version_revisions_evidence_parent_id_idx" ON "_cases_v_version_revisions_evidence" USING btree ("_parent_id");
  CREATE INDEX "_cases_v_version_revisions_evidence_file_idx" ON "_cases_v_version_revisions_evidence" USING btree ("file_id");
  CREATE INDEX "_cases_v_version_revisions_order_idx" ON "_cases_v_version_revisions" USING btree ("_order");
  CREATE INDEX "_cases_v_version_revisions_parent_id_idx" ON "_cases_v_version_revisions" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cases_revisions_evidence" CASCADE;
  DROP TABLE "cases_revisions" CASCADE;
  DROP TABLE "_cases_v_version_revisions_evidence" CASCADE;
  DROP TABLE "_cases_v_version_revisions" CASCADE;
  ALTER TABLE "cases" DROP COLUMN "edited_at";
  ALTER TABLE "_cases_v" DROP COLUMN "version_edited_at";
  DROP TYPE "public"."enum_cases_revisions_platform";
  DROP TYPE "public"."enum__cases_v_version_revisions_platform";`)
}
