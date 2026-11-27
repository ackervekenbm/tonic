DROP INDEX "attempts_user_id_id_idx";--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
CREATE INDEX "attempts_user_id_seq_idx" ON "attempts" USING btree ("user_id","seq");--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_seq_unique" UNIQUE("seq");