-- ============================================================
-- JetContext - Database Schema Migration
-- Run this in Supabase SQL Editor (or any PostgreSQL client)
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Users ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    supabase_id VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(320),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_users_supabase_id ON users(supabase_id);

-- ─── Datasets ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS datasets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename VARCHAR(512) NOT NULL,
    file_path VARCHAR(1024) NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    row_count INTEGER,
    column_count INTEGER,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_datasets_user_id ON datasets(user_id);

-- ─── Dataset Profiles ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS dataset_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dataset_id UUID UNIQUE NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    columns_metadata JSONB NOT NULL DEFAULT '[]',
    sample_rows JSONB NOT NULL DEFAULT '[]',
    summary_text TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_dataset_profiles_dataset_id ON dataset_profiles(dataset_id);

-- ─── Queries ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS queries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dataset_id UUID NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    answer TEXT,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    total_tokens INTEGER DEFAULT 0,
    cost_usd DOUBLE PRECISION DEFAULT 0.0,
    model_used VARCHAR(64),
    latency_ms INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_queries_dataset_id ON queries(dataset_id);
CREATE INDEX IF NOT EXISTS ix_queries_user_id ON queries(user_id);

-- ─── Usage Logs ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(64) NOT NULL,
    tokens_used INTEGER DEFAULT 0,
    cost_usd DOUBLE PRECISION DEFAULT 0.0,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_usage_logs_user_id ON usage_logs(user_id);

-- JetContext API-only access. The browser uses Supabase for Auth only.
-- Existing installations can apply this section separately as the table owner.
BEGIN;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dataset_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;

-- Plain PostgreSQL installations may not have the Supabase client roles.
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON public.users, public.datasets, public.dataset_profiles,
            public.queries, public.usage_logs FROM anon;
    END IF;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON public.users, public.datasets, public.dataset_profiles,
            public.queries, public.usage_logs FROM authenticated;
    END IF;
END;
$$;
COMMIT;
