-- ADR 0008, section 9: the long description of a network is now cleaned HTML.
-- The old texts are plain text: escape them, one paragraph per blank line, <br /> per line break.
UPDATE "Network"
SET "description" = CASE
  WHEN btrim("description") = '' THEN NULL
  ELSE '<p>' || replace(replace(
    replace(replace(replace(replace(btrim("description"), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\r\n', E'\n'),
    E'\n\n', '</p><p>'), E'\n', '<br />') || '</p>'
END
WHERE "description" IS NOT NULL;
