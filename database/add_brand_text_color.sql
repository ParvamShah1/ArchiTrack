-- Adds brand_text_color to tenants so each tenant can pick black or white text
-- on top of buttons that use their brand color background. Defaults to white.
--
-- Run this migration once in Supabase SQL Editor.

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS brand_text_color TEXT NOT NULL DEFAULT 'white'
  CHECK (brand_text_color IN ('white', 'black'));
