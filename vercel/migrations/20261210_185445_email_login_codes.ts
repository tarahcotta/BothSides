import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "email_login_codes" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"email" varchar NOT NULL,
  	"code_hash" varchar NOT NULL,
  	"ip_hash" varchar,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"attempts" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "email_login_codes_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" uuid,
  	"users_id" uuid
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "email_login_codes_id" uuid;
  ALTER TABLE "email_login_codes_rels" ADD CONSTRAINT "email_login_codes_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."email_login_codes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "email_login_codes_rels" ADD CONSTRAINT "email_login_codes_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "email_login_codes_rels" ADD CONSTRAINT "email_login_codes_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "email_login_codes_email_idx" ON "email_login_codes" USING btree ("email");
  CREATE INDEX "email_login_codes_ip_hash_idx" ON "email_login_codes" USING btree ("ip_hash");
  CREATE INDEX "email_login_codes_expires_at_idx" ON "email_login_codes" USING btree ("expires_at");
  CREATE INDEX "email_login_codes_updated_at_idx" ON "email_login_codes" USING btree ("updated_at");
  CREATE INDEX "email_login_codes_created_at_idx" ON "email_login_codes" USING btree ("created_at");
  CREATE INDEX "email_login_codes_rels_order_idx" ON "email_login_codes_rels" USING btree ("order");
  CREATE INDEX "email_login_codes_rels_parent_idx" ON "email_login_codes_rels" USING btree ("parent_id");
  CREATE INDEX "email_login_codes_rels_path_idx" ON "email_login_codes_rels" USING btree ("path");
  CREATE INDEX "email_login_codes_rels_admins_id_idx" ON "email_login_codes_rels" USING btree ("admins_id");
  CREATE INDEX "email_login_codes_rels_users_id_idx" ON "email_login_codes_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_email_login_codes_fk" FOREIGN KEY ("email_login_codes_id") REFERENCES "public"."email_login_codes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_email_login_codes_id_idx" ON "payload_locked_documents_rels" USING btree ("email_login_codes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "email_login_codes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "email_login_codes_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "email_login_codes" CASCADE;
  DROP TABLE "email_login_codes_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_email_login_codes_fk";
  
  DROP INDEX "payload_locked_documents_rels_email_login_codes_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "email_login_codes_id";`)
}
