CREATE UNIQUE INDEX "equipment_name_lower_idx" ON "equipment" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_site_name_lower_idx" ON "rooms" USING btree ("site_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "sites_name_lower_idx" ON "sites" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_capacity_positive" CHECK ("rooms"."capacity" > 0);--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_hours_valid" CHECK ("rooms"."open_from" < "rooms"."open_to");