import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://aruqajvwpilrwnhihpgh.supabase.co'
const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFydXFhanZ3cGlscnduaGlocGdoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTA4OTU3OCwiZXhwIjoyMDk2NjY1NTc4fQ.HkzhpzLhuvXgfMI70Ge8zrnXOeEG1XCDpJ1o0oGud9Q'

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false }
})

console.log('Checking tables...')

// Check if tables exist
const { data: tables, error } = await supabase
  .from('user_profiles')
  .select('*')
  .limit(1)

if (error) {
  console.error('Error:', error.message)
  process.exit(1)
}

console.log('✓ user_profiles table exists')

// Try to query other tables
const tablesToCheck = ['shared_analysis', 'progress_entries', 'payments']

for (const table of tablesToCheck) {
  const { error } = await supabase.from(table).select('*').limit(1)
  if (error) {
    console.log(` ${table}: ${error.message}`)
  } else {
    console.log(`✓ ${table} exists`)
  }
}

console.log('\nDone')
