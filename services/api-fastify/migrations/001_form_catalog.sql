CREATE TABLE IF NOT EXISTS form_definitions (
  form_id VARCHAR(120) PRIMARY KEY,
  title VARCHAR(240) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  schema_json JSONB NOT NULL,
  active_for_inventory BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS form_submissions (
  id BIGSERIAL PRIMARY KEY,
  form_id VARCHAR(120) NOT NULL REFERENCES form_definitions(form_id) ON DELETE CASCADE,
  values_json JSONB NOT NULL,
  inventory_item_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_form_id ON form_submissions(form_id);
CREATE INDEX IF NOT EXISTS idx_form_definitions_active ON form_definitions(active_for_inventory) WHERE active_for_inventory = TRUE;
