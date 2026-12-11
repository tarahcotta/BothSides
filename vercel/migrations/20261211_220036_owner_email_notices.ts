import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_owner_notices_kind" AS ENUM('reply-published', 'reply-edited', 'reviewer-answer', 'case-reported', 'moderation');
  CREATE TYPE "public"."enum_owner_notices_status" AS ENUM('sent', 'skipped', 'failed');
  CREATE TABLE "owner_notices" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"subject" varchar,
  	"kind" "enum_owner_notices_kind" NOT NULL,
  	"throttle_group" varchar,
  	"status" "enum_owner_notices_status" NOT NULL,
  	"detail" varchar,
  	"owner_id" uuid,
  	"case_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "owner_notices_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "users" ADD COLUMN "reviewer_emails" boolean DEFAULT true;
  ALTER TABLE "_users_v" ADD COLUMN "version_reviewer_emails" boolean DEFAULT true;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "owner_notices_id" uuid;
  ALTER TABLE "owner_notices" ADD CONSTRAINT "owner_notices_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owner_notices" ADD CONSTRAINT "owner_notices_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owner_notices_rels" ADD CONSTRAINT "owner_notices_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."owner_notices"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "owner_notices_rels" ADD CONSTRAINT "owner_notices_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "owner_notices_rels" ADD CONSTRAINT "owner_notices_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "owner_notices_kind_idx" ON "owner_notices" USING btree ("kind");
  CREATE INDEX "owner_notices_throttle_group_idx" ON "owner_notices" USING btree ("throttle_group");
  CREATE INDEX "owner_notices_status_idx" ON "owner_notices" USING btree ("status");
  CREATE INDEX "owner_notices_owner_idx" ON "owner_notices" USING btree ("owner_id");
  CREATE INDEX "owner_notices_case_idx" ON "owner_notices" USING btree ("case_id");
  CREATE INDEX "owner_notices_updated_at_idx" ON "owner_notices" USING btree ("updated_at");
  CREATE INDEX "owner_notices_created_at_idx" ON "owner_notices" USING btree ("created_at");
  CREATE INDEX "owner_notices_rels_order_idx" ON "owner_notices_rels" USING btree ("order");
  CREATE INDEX "owner_notices_rels_parent_idx" ON "owner_notices_rels" USING btree ("parent_id");
  CREATE INDEX "owner_notices_rels_path_idx" ON "owner_notices_rels" USING btree ("path");
  CREATE INDEX "owner_notices_rels_admins_id_idx" ON "owner_notices_rels" USING btree ("admins_id");
  CREATE INDEX "owner_notices_rels_users_id_idx" ON "owner_notices_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_owner_notices_fk" FOREIGN KEY ("owner_notices_id") REFERENCES "public"."owner_notices"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_owner_notices_id_idx" ON "payload_locked_documents_rels" USING btree ("owner_notices_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "owner_notices" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "owner_notices_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "owner_notices" CASCADE;
  DROP TABLE "owner_notices_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_owner_notices_fk";
  
  DROP INDEX "payload_locked_documents_rels_owner_notices_id_idx";
  ALTER TABLE "users" DROP COLUMN "reviewer_emails";
  ALTER TABLE "_users_v" DROP COLUMN "version_reviewer_emails";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "owner_notices_id";
  DROP TYPE "public"."enum_owner_notices_kind";
  DROP TYPE "public"."enum_owner_notices_status";`)
}
