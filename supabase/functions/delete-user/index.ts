// @ts-nocheck
// Supabase Edge Function: Secure user deletion (GDPR right to be forgotten)
// Deploy: supabase functions deploy delete-user

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_KEY');

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Only accept POST requests for deletion
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify the user's JWT from the request
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    global: { headers: { Authorization: authHeader } },
  });

  // Get the authenticated user
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Delete user's data from all tables (RLS would normally block this,
    // but service_role bypasses RLS)
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const errors: string[] = [];

    // Delete progress entries
    const { error: progressErr } = await adminClient.from('progress_entries').delete().eq('user_id', user.id);
    if (progressErr) errors.push(`progress_entries: ${progressErr.message}`);

    // Delete analysis history
    const { error: historyErr } = await adminClient.from('analysis_history').delete().eq('user_id', user.id);
    if (historyErr) errors.push(`analysis_history: ${historyErr.message}`);

    // Delete payments
    const { error: paymentsErr } = await adminClient.from('payments').delete().eq('user_id', user.id);
    if (paymentsErr) errors.push(`payments: ${paymentsErr.message}`);

    // Delete profile
    const { error: profileErr } = await adminClient.from('profiles').delete().eq('id', user.id);
    if (profileErr) errors.push(`profiles: ${profileErr.message}`);

    // If any data deletions failed, do NOT delete the auth user —
    // this preserves the ability to retry and ensures GDPR compliance
    if (errors.length > 0) {
      console.error('Data deletion errors for user', user.id, errors);
      return new Response(JSON.stringify({
        error: 'Partial deletion failure',
        details: errors,
        message: 'Auth account preserved for retry. Contact support if this persists.',
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // All data deleted — now delete auth user (critical GDPR step)
    let authDeleteError: string | null = null;
    try {
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);
      if (deleteError) authDeleteError = deleteError.message;
    } catch (authErr: any) {
      authDeleteError = authErr.message || 'Auth admin delete failed';
    }

    if (authDeleteError) {
      console.error('Auth deletion failed for user', user.id, authDeleteError);
      return new Response(JSON.stringify({ error: `Auth delete failed: ${authDeleteError}` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('User fully deleted:', user.id);
    return new Response(JSON.stringify({
      success: true,
      message: 'User and all data deleted',
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('Unexpected deletion error for user', user.id, err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
