CREATE TABLE "songs" (
	"user_id" text NOT NULL,
	"fingerprint" text NOT NULL,
	"title" text NOT NULL,
	"verified_key" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "songs_user_id_fingerprint_pk" PRIMARY KEY("user_id","fingerprint")
);
--> statement-breakpoint
ALTER TABLE "songs" ADD CONSTRAINT "songs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;