-- ========================================================
-- lendNborrow: Migration 004 - Lender Facebook Profile Link
-- Adds optional facebook_url column to public.items
-- ========================================================

ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS facebook_url TEXT NULL;

-- Normalize any blank strings to NULL without touching existing records
UPDATE public.items
SET facebook_url = NULL
WHERE facebook_url IS NOT NULL
  AND btrim(facebook_url) = '';

-- Enforce safe HTTP(S) scheme at the database level when provided
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'items_facebook_url_scheme_check'
  ) THEN
    ALTER TABLE public.items
      ADD CONSTRAINT items_facebook_url_scheme_check
      CHECK (
        facebook_url IS NULL
        OR facebook_url ~* '^https?://'
      );
  END IF;
END
$$;
