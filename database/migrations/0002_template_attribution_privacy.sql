-- CreMbed template attribution controls.
-- This migration is additive and is applied after 0001_initial_crembed.

ALTER TABLE templates
  ADD COLUMN IF NOT EXISTS show_creator boolean NOT NULL DEFAULT true;

ALTER TABLE templates
  ADD CONSTRAINT templates_published_share_code_check
  CHECK (
    (visibility = 'private' AND share_code IS NULL)
    OR (visibility <> 'private' AND (published_at IS NULL OR share_code IS NOT NULL))
  );

REVOKE ALL ON FUNCTION delete_nights_account(text) FROM PUBLIC;

INSERT INTO app_schema_migrations (version)
VALUES ('0002_template_attribution_privacy')
ON CONFLICT (version) DO NOTHING;
