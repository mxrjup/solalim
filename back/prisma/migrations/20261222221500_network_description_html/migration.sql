-- ADR 0008, section 9: the long description of a network is now cleaned HTML.
-- The old texts are plain text: escape them, one paragraph per blank line, <br /> per line break.
UPDATE "Network"
SET "description" = CASE
  WHEN btrim("description", E' \t\r\n') = '' THEN NULL
  ELSE '<p>' || replace(
    regexp_replace(
      replace(replace(replace(replace(btrim("description", E' \t\r\n'), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\r\n', E'\n'),
      E'\n{2,}', '</p><p>', 'g'),
    E'\n', '<br />') || '</p>'
END
WHERE "description" IS NOT NULL;
