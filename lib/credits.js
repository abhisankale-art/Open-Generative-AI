import 'server-only';

import { createClient as createSupabaseServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export function isNewGenerationRequest(pathname, method = 'GET') {
  if (method.toUpperCase() !== 'POST') return false;

  const path = pathname.toLowerCase();
  if (
    path.includes('/status') ||
    path.includes('/poll') ||
    path.includes('/history') ||
    path.includes('/upload') ||
    path.includes('/estimate-cost') ||
    path.includes('/interest') ||
    path.includes('/interests')
  ) {
    return false;
  }

  if (path.startsWith('/api/v1/') && !path.startsWith('/api/v1/creative-agent')) return true;
  if (path.startsWith('/api/v1/creative-agent')) {
    return path.includes('/chat') || path.includes('/generate') || path.includes('/execute');
  }
  if (path.startsWith('/api/workflow')) {
    return path.includes('/api-execute') || path.includes('/execute') || path.includes('/run');
  }
  if (path.startsWith('/api/app')) {
    return path.includes('/generate') || path.includes('/execute') || path.includes('/run');
  }
  if (path.startsWith('/api/api/v1')) return true;
  if (path.startsWith('/api/agents')) {
    return path.includes('/chat');
  }
  return false;
}

export async function requireCredits() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return { ok: false, status: 401, body: { error: 'Unauthorized' } };
  }

  const admin = createAdminClient();
  let { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id,email,credits')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return { ok: false, status: 500, body: { error: 'Unable to load credits' } };
  }

  if (!profile) {
    const { data: createdProfile, error: createError } = await admin
      .from('profiles')
      .upsert({ id: user.id, email: user.email, credits: 10 }, { onConflict: 'id' })
      .select('id,email,credits')
      .single();

    if (createError) {
      return { ok: false, status: 500, body: { error: 'Unable to initialize credits' } };
    }
    profile = createdProfile;
  }

  if ((profile.credits ?? 0) < 1) {
    return { ok: false, status: 402, body: { error: 'Out of credits' } };
  }

  return { ok: true, user, profile, admin };
}

export async function deductOneCredit(userId, currentCredits, admin) {
  const { data, error } = await admin
    .from('profiles')
    .update({ credits: currentCredits - 1 })
    .eq('id', userId)
    .gte('credits', 1)
    .select('credits')
    .maybeSingle();

  if (error || !data) return false;
  return true;
}
