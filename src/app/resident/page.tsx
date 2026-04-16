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

    if (!user) {
      router.push('/login')
      return
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileData?.role !== 'resident') {
      router.push('/login')
      return
    }

    setProfile(profileData)

    // fetch visit requests and join visit_logs to get check in/out times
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

  function generateRandomPin(): string {
    return String(Math.floor(100000 + Math.random() * 900000))
  }

  function getExpiryDate(days: string): string {
    const date = new Date()
    date.setDate(date.getDate() + parseInt(days))
    return date.toISOString()
  }

  async function handleGeneratePin() {
    setFormError('')
    setGeneratedPin(null)

    if (!visitorName.trim()) {
      setFormError('Please enter the visitor name')
      return
    }
    if (!visitorPhone.trim()) {
      setFormError('Please enter the visitor phone number')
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
      setFormError('Something went wrong. Please try again.')
      setGenerating(false)
      return
    }

    setGeneratedPin(pin)
    setVisits((prev) => [data as VisitRequestWithLog, ...prev])
    setVisitorName('')
    setVisitorPhone('')
    setDuration('1')
    setGenerating(false)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  function formatTime(dateString: string) {
    return new Date(dateString).toLocaleTimeString('en-NG', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function getStatusStyle(status: string) {
    switch (status) {
      case 'active': return 'bg-green-50 text-green-700 border border-green-200'
      case 'used': return 'bg-gray-100 text-gray-700 border border-gray-200'
      case 'expired': return 'bg-red-50 text-red-600 border border-red-200'
      default: return ''
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-base font-medium text-gray-900">Resident portal</h1>
          <p className="text-xs text-gray-600 mt-0.5">
            {profile?.full_name} · {profile?.unit_number}
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="text-xs text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
        >
          Sign out
        </button>
      </div>

      {/* tabs */}
      <div className="bg-white border-b border-gray-200 px-6 flex gap-1">
        {([
          { key: 'generate', label: 'Generate PIN' },
          { key: 'history', label: 'Visitor history' },
        ] as { key: 'generate' | 'history'; label: string }[]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-3 text-sm border-b-2 -mb-px ${
              tab === t.key
                ? 'border-gray-900 font-medium text-gray-900'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="max-w-2xl mx-auto px-6 py-6 flex flex-col gap-4">

        {/* generate pin tab */}
        {tab === 'generate' && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <h2 className="text-sm font-medium text-gray-900 mb-4">
              Generate visitor PIN
            </h2>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-xs px-4 py-3 rounded-lg mb-4">
                {formError}
              </div>
            )}

            {generatedPin && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 text-center">
                <p className="text-xs text-green-700 mb-1 font-medium">
                  PIN generated — share with your visitor
                </p>
                <p className="text-4xl font-mono font-medium tracking-widest text-green-800">
                  {generatedPin}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div>
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Visitor name
                </label>
                <input
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="e.g. Tunde Adeyemi"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-400 text-gray-900"
                />
              </div>

              <div>
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Visitor phone
                </label>
                <input
                  type="tel"
                  value={visitorPhone}
                  onChange={(e) => setVisitorPhone(e.target.value)}
                  placeholder="e.g. 08012345678"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-400 text-gray-900"
                />
              </div>

              <div>
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Valid for
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-400 bg-white text-gray-900"
                >
                  <option value="1">1 day</option>
                  <option value="3">3 days</option>
                  <option value="7">1 week</option>
                </select>
              </div>

              <button
                onClick={handleGeneratePin}
                disabled={generating}
                className="bg-gray-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-gray-700 disabled:opacity-50 mt-1"
              >
                {generating ? 'Generating...' : 'Generate PIN'}
              </button>
            </div>
          </div>
        )}

        {/* visitor history tab */}
        {tab === 'history' && (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            {visits.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-10">
                No visitors yet.
              </p>
            ) : (
              visits.map((visit) => {
                const log = visit.visit_logs?.[0]
                return (
                  <div
                    key={visit.id}
                    className="px-5 py-4 border-b border-gray-100 last:border-0"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {visit.visitor_name}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {visit.visitor_phone}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          PIN: <span className="font-mono">{visit.pin_code}</span>
                          {' · '}expires {formatDate(visit.expires_at)}
                        </p>

                        {/* check in / out times */}
                        {log ? (
                          <div className="mt-2 bg-gray-50 rounded-lg px-3 py-2 inline-block">
                            <p className="text-xs text-gray-700">
                              Arrived: <span className="font-medium">{formatTime(log.checked_in_at)}</span>
                              {' · '}{formatDate(log.checked_in_at)}
                            </p>
                            {log.checked_out_at ? (
                              <p className="text-xs text-gray-700 mt-0.5">
                                Left: <span className="font-medium">{formatTime(log.checked_out_at)}</span>
                                {' · '}{formatDate(log.checked_out_at)}
                              </p>
                            ) : (
                              <p className="text-xs text-green-700 mt-0.5 font-medium">
                                Still inside
                              </p>
                            )}
                          </div>
                        ) : (
                          visit.status === 'active' && (
                            <p className="text-xs text-gray-500 mt-1">
                              Not arrived yet
                            </p>
                          )
                        )}
                      </div>

                      <span className={`text-xs px-2 py-1 rounded-full shrink-0 ml-3 ${getStatusStyle(visit.status)}`}>
                        {visit.status}
                      </span>
                    </div>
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