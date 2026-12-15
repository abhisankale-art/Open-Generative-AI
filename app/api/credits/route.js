import { NextResponse } from 'next/server';
import { createClient as createSupabaseServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  let { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('email,credits')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json({ error: 'Unable to load credits' }, { status: 500 });
  }

  if (!profile) {
    const { data: createdProfile, error: createError } = await admin
      .from('profiles')
      .upsert({ id: user.id, email: user.email, credits: 10 }, { onConflict: 'id' })
      .select('email,credits')
      .single();

    if (createError) {
      return NextResponse.json({ error: 'Unable to initialize credits' }, { status: 500 });
    }
    profile = createdProfile;
  }

  return NextResponse.json({
    email: profile.email || user.email,
    credits: profile.credits ?? 0,
  });
}
