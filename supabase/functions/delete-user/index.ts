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
  // Встроенный секрет Supabase — SUPABASE_SERVICE_ROLE_KEY;
  // SUPABASE_SERVICE_KEY — legacy-fallback (нестандартный, мог быть задан вручную).
  const supabaseServiceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_KEY');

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

  // Токен передаём явно. Клиент с service-ключом и чужим заголовком
  // Authorization — смешение прав, от которого легко ошибиться при правках.
  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));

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

    // Delete shared analyses
    const { error: sharedErr } = await adminClient.from('shared_analysis').delete().eq('created_by', user.id);
    if (sharedErr) errors.push(`shared_analysis: ${sharedErr.message}`);

    // Delete user profile
    const { error: profileErr } = await adminClient.from('user_profiles').delete().eq('user_id', user.id);
    if (profileErr) errors.push(`user_profiles: ${profileErr.message}`);

    // If any data deletions failed, do NOT delete the auth user —
    // this preserves the ability to retry and ensures GDPR compliance
    if (errors.length > 0) {
      console.error('Data deletion errors for user', user.id, errors);
      return new Response(JSON.stringify({
        error: 'Partial deletion failure',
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
      return new Response(JSON.stringify({ error: 'Auth delete failed' }), {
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
    return new Response(JSON.stringify({ error: 'Unexpected error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
