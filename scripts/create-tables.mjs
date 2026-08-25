import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://aruqajvwpilrwnhihpgh.supabase.co'
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFydXFhanZ3cGlscnduaGlocGdoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTA4OTU3OCwiZXhwIjoyMDk2NjY1NTc4fQ.HkzhpzLhuvXgfMI70Ge8zrnXOeEG1XCDpJ1o0oGud9Q'

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false }
})

console.log('Creating missing tables...')

// Create shared_analysis table
const { error: err1 } = await supabase.rpc('exec_sql', {
  query: `
    CREATE TABLE IF NOT EXISTS public.shared_analysis (
      share_id    TEXT PRIMARY KEY,
      created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
      analysis_data JSONB NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at  TIMESTAMPTZ
    );
    
    CREATE INDEX IF NOT EXISTS idx_shared_analysis_created_at ON public.shared_analysis (created_at DESC);
    
    ALTER TABLE public.shared_analysis ENABLE ROW LEVEL SECURITY;
    
    CREATE POLICY "shared_analysis_public_read"
      ON public.shared_analysis FOR SELECT TO anon, authenticated
      USING (true);
    
    CREATE POLICY "shared_analysis_owner_insert"
      ON public.shared_analysis FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = created_by);
    
    CREATE POLICY "shared_analysis_owner_update"
      ON public.shared_analysis FOR UPDATE TO authenticated
      USING (auth.uid() = created_by)
      WITH CHECK (auth.uid() = created_by);
  `
})

if (err1) {
  console.log('shared_analysis:', err1.message)
} else {
  console.log('✓ shared_analysis created')
}

// Create progress_entries table
const { error: err2 } = await supabase.rpc('exec_sql', {
  query: `
    CREATE TABLE IF NOT EXISTS public.progress_entries (
      id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE,
      client_id     TEXT NOT NULL,
      analysis_id   TEXT,
      mood_score    SMALLINT,
      symptom_level SMALLINT,
      note          TEXT DEFAULT '',
      photo_url     TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    
    CREATE INDEX IF NOT EXISTS idx_progress_entries_user_id ON public.progress_entries (user_id);
    CREATE INDEX IF NOT EXISTS idx_progress_entries_client_id ON public.progress_entries (client_id);
    CREATE INDEX IF NOT EXISTS idx_progress_entries_created_at ON public.progress_entries (created_at DESC);
    
    ALTER TABLE public.progress_entries ENABLE ROW LEVEL SECURITY;
    
    CREATE POLICY "progress_entries_select_own"
      ON public.progress_entries FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
    
    CREATE POLICY "progress_entries_insert_own"
      ON public.progress_entries FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = user_id);
    
    CREATE POLICY "progress_entries_delete_own"
      ON public.progress_entries FOR DELETE TO authenticated
      USING (auth.uid() = user_id);
  `
})

if (err2) {
  console.log('progress_entries:', err2.message)
} else {
  console.log('✓ progress_entries created')
}

// Create payments table
const { error: err3 } = await supabase.rpc('exec_sql', {
  query: `
    CREATE TABLE IF NOT EXISTS public.payments (
      id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
      telegram_user_id  BIGINT,
      amount            INTEGER NOT NULL,
      currency          TEXT NOT NULL DEFAULT 'XTR',
      status            TEXT NOT NULL DEFAULT 'completed',
      provider_charge_id TEXT NOT NULL UNIQUE,
      payload           TEXT,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    
    CREATE INDEX IF NOT EXISTS idx_payments_user_id ON public.payments (user_id);
    CREATE INDEX IF NOT EXISTS idx_payments_provider_charge_id ON public.payments (provider_charge_id);
    
    ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
    
    CREATE POLICY "payments_select_own"
      ON public.payments FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  `
})

if (err3) {
  console.log('payments:', err3.message)
} else {
  console.log('✓ payments created')
}

console.log('\nDone')
