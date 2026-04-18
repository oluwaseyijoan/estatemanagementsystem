'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Profile, VisitRequest } from '@/types/database'

interface VisitRequestWithLog extends VisitRequest {
  visit_logs: {
    checked_in_at: string
    checked_out_at: string | null
  }[]
}

export default function ResidentPage() {
  const router = useRouter()
  const supabase = createClient()

  const [profile, setProfile] = useState<Profile | null>(null)
  const [visits, setVisits] = useState<VisitRequestWithLog[]>([])
  const [loading, setLoading] = useState(true)

  const [visitorName, setVisitorName] = useState('')
  const [visitorPhone, setVisitorPhone] = useState('')
  const [duration, setDuration] = useState('1')

  const [generating, setGenerating] = useState(false)
  const [generatedPin, setGeneratedPin] = useState<string | null>(null)
  const [formError, setFormError] = useState('')
  const [tab, setTab] = useState<'generate' | 'history'>('generate')

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)

    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return router.push('/login')

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileData?.role !== 'resident') return router.push('/login')

    setProfile(profileData)

    const { data: visitsData } = await supabase
      .from('visit_requests')
      .select(`
        *,
        visit_logs (
          checked_in_at,
          checked_out_at
        )
      `)
      .eq('resident_id', user.id)
      .order('created_at', { ascending: false })

    setVisits((visitsData as VisitRequestWithLog[]) ?? [])
    setLoading(false)
  }

  function generateRandomPin() {
    return String(Math.floor(100000 + Math.random() * 900000))
  }

  function getExpiryDate(days: string) {
    const d = new Date()
    d.setDate(d.getDate() + parseInt(days))
    return d.toISOString()
  }

  async function handleGeneratePin() {
    setFormError('')
    setGeneratedPin(null)

    if (!visitorName.trim() || !visitorPhone.trim()) {
      setFormError('Please fill in all fields')
      return
    }

    setGenerating(true)

    const pin = generateRandomPin()

    const { data, error } = await supabase
      .from('visit_requests')
      .insert({
        resident_id: profile!.id,
        visitor_name: visitorName.trim(),
        visitor_phone: visitorPhone.trim(),
        pin_code: pin,
        status: 'active',
        expires_at: getExpiryDate(duration),
      })
      .select(`
        *,
        visit_logs (
          checked_in_at,
          checked_out_at
        )
      `)
      .single()

    if (error) {
      setFormError('Unable to generate PIN')
      setGenerating(false)
      return
    }

    setVisits((prev) => [data as VisitRequestWithLog, ...prev])
    setGeneratedPin(pin)
    setVisitorName('')
    setVisitorPhone('')
    setDuration('1')
    setGenerating(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-700">Loading dashboard...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-green-100 overflow-x-hidden">

      


{/* HEADER */}
<div className="relative bg-gradient-to-r from-green-900 via-green-800 to-green-900 text-white border-b border-green-800">

  <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_left,_rgba(34,197,94,0.4),transparent_60%)]" />

  <div className="relative px-6 py-4 flex items-center justify-between">

    {/* LEFT */}
    <div>
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-green-300 animate-pulse" />
        <h1 className="text-sm font-semibold tracking-wide">
          Greenland estate VMS
        </h1>
      </div>

      <p className="text-xs text-green-100 mt-1">
        Resident Portal · {profile?.unit_number}
      </p>
    </div>

    {/* RIGHT */}
    <div className="hidden md:block text-right">
      <p className="text-sm font-medium text-white">
        {profile?.full_name}
      </p>
      <p className="text-xs text-green-100">
        Active resident
      </p>
    </div>

    {/* MOBILE SIGN OUT */}
    <button
      onClick={() => supabase.auth.signOut().then(() => router.push('/login'))}
      className="md:hidden text-xs text-green-100 border border-green-700 px-3 py-1.5 rounded-lg"
    >
      Sign out
    </button>

  </div>
</div>

      {/* TABS */}
      <div className="bg-white border-b border-gray-200 px-6 flex gap-1">
        {['generate', 'history'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t as any)}
            className={`px-4 py-3 text-sm border-b-2 -mb-px capitalize ${
              tab === t
                ? 'border-gray-900 text-gray-900 font-medium'
                : 'border-transparent text-gray-700 hover:text-black'
            }`}
          >
            {t === 'generate' ? 'Generate PIN' : 'Visitor History'}
          </button>
        ))}
      </div>

      <div className="max-w-2xl mx-auto px-6 py-6 space-y-4">

        {/* GENERATE */}
        {tab === 'generate' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">

            <h2 className="text-sm font-semibold text-gray-900 mb-4">
              Create Visitor Access
            </h2>

            {formError && (
              <div className="mb-4 text-xs text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">
                {formError}
              </div>
            )}

            {generatedPin && (
              <div className="mb-4 text-center bg-green-50 border border-green-200 rounded-xl p-4">
                <p className="text-xs text-green-700 font-medium">
                  Share this PIN
                </p>
                <p className="text-4xl font-mono tracking-widest text-green-800 mt-1">
                  {generatedPin}
                </p>
              </div>
            )}

            <div className="space-y-3">

              <input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Visitor name"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder:text-gray-500 outline-none focus:border-gray-900"
              />

              <input
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                placeholder="Visitor phone"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder:text-gray-500 outline-none focus:border-gray-900"
              />

              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white outline-none focus:border-gray-900"
              >
                <option value="1">1 day</option>
                <option value="3">3 days</option>
                <option value="7">1 week</option>
              </select>

              <button
                onClick={handleGeneratePin}
                disabled={generating}
                className="w-full bg-gray-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-gray-800 transition"
              >
                {generating ? 'Generating...' : 'Generate PIN'}
              </button>

            </div>
          </div>
        )}

        {/* HISTORY */}
        {tab === 'history' && (
          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">

            {visits.length === 0 ? (
              <p className="text-sm text-gray-700 text-center py-10">
                No visitor records yet
              </p>
            ) : (
              visits.map((visit) => {
                const log = visit.visit_logs?.[0]

                return (
                  <div
                    key={visit.id}
                    className="border-b border-gray-100 last:border-0 p-5"
                  >
                    <p className="text-sm font-medium text-gray-900">
                      {visit.visitor_name}
                    </p>

                    <p className="text-xs text-gray-700">
                      {visit.visitor_phone}
                    </p>

                    <p className="text-xs text-gray-700 mt-1">
                      PIN: <span className="font-mono">{visit.pin_code}</span>
                    </p>

                    {log && (
                      <div className="mt-2 text-xs text-gray-800 bg-gray-50 p-2 rounded-lg inline-block">
                        {log.checked_out_at ? 'Completed visit' : 'Currently inside'}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}