import 'server-only';

import { createClient as createSupabaseServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getGenerationPricing } from '@/lib/pricing';

export { FIXED_MODEL_COSTS } from '@/lib/pricing';

export async function getGenerationCreditCost(modelSlug, requestBody = {}) {
  const pricing = await getGenerationPricing(modelSlug, requestBody);
  return pricing.requiredCredits;
}

export function isNewGenerationRequest(pathname, method = 'GET') {
  if (method.toUpperCase() !== 'POST') return false;

  const path = pathname.toLowerCase();
  if (
    path.includes('/predictions/') ||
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

export async function requireCredits(required = 1) {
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

  const remaining = profile.credits ?? 0;
  if (remaining < required) {
    return {
      ok: false,
      status: 402,
      body: { error: 'Insufficient credits', required, remaining },
    };
  }

  return { ok: true, user, profile, admin };
}

export async function deductCredits(userId, amount) {
  const required = Number(amount);
  if (!Number.isFinite(required) || required < 0) {
    throw new Error('Credit deduction amount must be a non-negative number');
  }
  if (required === 0) return { ok: true, remaining: null, required };

  const admin = createAdminClient();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('credits')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) throw profileError;
    const remaining = profile?.credits ?? 0;
    if (remaining < required) return { ok: false, remaining, required };

    const { data, error } = await admin
      .from('profiles')
      .update({ credits: remaining - required })
      .eq('id', userId)
      .eq('credits', remaining)
      .gte('credits', required)
      .select('credits')
      .maybeSingle();

    if (error) throw error;
    if (data) return { ok: true, remaining: data.credits ?? 0, required };
  }

  const { data: profile, error } = await admin
    .from('profiles')
    .select('credits')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return { ok: false, remaining: profile?.credits ?? 0, required };
}

export async function deductOneCredit(userId, currentCredits, admin) {
  const { data, error } = await admin
    .from('profiles')
    .update({ credits: currentCredits - 1 })
    .eq('id', userId)
    .eq('credits', currentCredits)
    .gte('credits', 1)
    .select('credits')
    .maybeSingle();
  return !error && Boolean(data);
}
