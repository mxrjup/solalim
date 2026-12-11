-- The unique index on "name" already serves lookups by name.
DROP INDEX "Network_name_idx";

-- Store the object key instead of a full URL bound to one host.
-- Rename (not drop + add) so existing rows keep their image.
ALTER TABLE "Network" RENAME COLUMN "imageUrl" TO "imageKey";
UPDATE "Network" SET "imageKey" = regexp_replace("imageKey", '^.*/', '');
