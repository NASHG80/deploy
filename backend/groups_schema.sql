-- =========================================================
-- Groups Feature Schema
-- Run this in your Supabase SQL Editor before testing!
-- =========================================================

-- Groups table
CREATE TABLE IF NOT EXISTS public.groups (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL,
  code        TEXT        NOT NULL UNIQUE,
  owner_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Group members junction table
-- UNIQUE(user_id) enforces the one-group-at-a-time rule at the DB level
CREATE TABLE IF NOT EXISTS public.group_members (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    UUID        NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id)     -- prevents a user from being in more than one group
);

-- Ensure profiles table has a 'name' column (used for username lookups)
-- If the column doesn't exist yet, add it:
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';

-- Enable Row Level Security (RLS) — optional but recommended for production
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

-- For dev convenience, allow service role to bypass RLS (default behavior).
-- Add policies later if needed for direct client-side Supabase access.
