-- PostgreSQL initialization script
-- Runs once on first container start (only if data directory is empty)

-- Enable useful extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";   -- UUID generation
CREATE EXTENSION IF NOT EXISTS "pg_trgm";     -- Trigram matching for fuzzy search
CREATE EXTENSION IF NOT EXISTS "unaccent";    -- Accent-insensitive search (for INCI names)
CREATE EXTENSION IF NOT EXISTS "vector";      -- pgvector: vector similarity search

-- Set timezone
SET timezone = 'UTC';

-- Performance settings (можно переопределить через postgresql.conf)
ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';
ALTER SYSTEM SET pg_stat_statements.track = 'all';

-- Logging slow queries (>500ms)
ALTER SYSTEM SET log_min_duration_statement = 500;

SELECT pg_reload_conf();
