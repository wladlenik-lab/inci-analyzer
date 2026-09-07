import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
dotenv.config()

const supabaseUrl = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_KEY

if (!supabaseUrl || !serviceKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_KEY in .env')
  process.exit(1)
}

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
