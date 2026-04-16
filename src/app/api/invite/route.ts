import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

export async function POST(request: Request) {
  // verify the caller is an admin
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { email, full_name, role, unit_number } = await request.json()

  // step 1 — send the invite email
  const { data: inviteData, error: inviteError } =
    await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      data: { full_name, role, unit_number },
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/set-password`,
    })

  if (inviteError) {
    return NextResponse.json({ error: inviteError.message }, { status: 400 })
  }

  // step 2 — create the profile row immediately using the new user's id
  // we don't wait for them to click the link — we create it now
  // so it exists as soon as they log in
  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: inviteData.user.id,
      full_name,
      role,
      unit_number: unit_number ?? null,
    })

  if (profileError) {
    // profile creation failed — still return success for the invite
    // but log the error so you know to manually fix it
    console.error('Profile creation failed:', profileError.message)
    return NextResponse.json({
      success: true,
      warning: 'Invite sent but profile creation failed: ' + profileError.message,
    })
  }

  return NextResponse.json({ success: true })
}