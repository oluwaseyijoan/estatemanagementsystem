'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Profile, VisitRequest } from '@/types/database'

interface VisitRequestWithResident extends VisitRequest {
  profiles: Profile
}

interface VisitLogWithDetails {
  id: string
  checked_in_at: string
  checked_out_at: string | null
  visit_requests: VisitRequestWithResident
}

type Tab = 'verify' | 'inside' | 'log'

export default function GuardPage() {
  const router = useRouter()
  const supabase = createClient()

  const [guard, setGuard] = useState<Profile | null>(null)
  const [tab, setTab] = useState<Tab>('verify')
  const [loading, setLoading] = useState(true)

  // verify pin state
  const [pin, setPin] = useState('')
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const [foundVisit, setFoundVisit] = useState<VisitRequestWithResident | null>(null)
  const [checkedIn, setCheckedIn] = useState(false)

  // inside + log state
  const [insideVisitors, setInsideVisitors] = useState<VisitLogWithDetails[]>([])
  const [todayLog, setTodayLog] = useState<VisitLogWithDetails[]>([])
  const [logLoading, setLogLoading] = useState(false)
  const [checkingOut, setCheckingOut] = useState<string | null>(null)

  useEffect(() => {
    loadGuard()
  }, [])

  useEffect(() => {
    if (tab === 'inside' || tab === 'log') {
      loadLog()
    }
  }, [tab])

  async function loadGuard() {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'guard') {
      router.push('/login')
      return
    }

    setGuard(profile)
    setLoading(false)
  }

  async function loadLog() {
    setLogLoading(true)

    // get start of today
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const { data } = await supabase
      .from('visit_logs')
      .select(`
        id,
        checked_in_at,
        checked_out_at,
        visit_requests (
          id,
          visitor_name,
          visitor_phone,
          pin_code,
          status,
          expires_at,
          created_at,
          resident_id,
          profiles!visit_requests_resident_id_fkey (
            full_name,
            unit_number,
            id,
            role,
            created_at
          )
        )
      `)
      .gte('checked_in_at', todayStart.toISOString())
      .order('checked_in_at', { ascending: false })

    const logs = (data as unknown as VisitLogWithDetails[]) ?? []

    // split into currently inside and full log
    setInsideVisitors(logs.filter(l => !l.checked_out_at))
    setTodayLog(logs)
    setLogLoading(false)
  }

  function resetState() {
    setPin('')
    setCheckError('')
    setFoundVisit(null)
    setCheckedIn(false)
  }

  async function handleVerifyPin() {
    if (pin.length !== 6) {
      setCheckError('PIN must be 6 digits')
      return
    }

    setChecking(true)
    setCheckError('')
    setFoundVisit(null)

    const { data, error } = await supabase
      .from('visit_requests')
      .select(`
        *,
        profiles!visit_requests_resident_id_fkey (
          full_name,
          unit_number,
          id,
          role,
          created_at
        )
      `)
      .eq('pin_code', pin)
      .single()

    if (error || !data) {
      setCheckError('PIN not found. Please check and try again.')
      setChecking(false)
      return
    }

    if (data.status === 'used') {
      setCheckError('This PIN has already been used.')
      setChecking(false)
      return
    }

    if (data.status === 'expired' || new Date(data.expires_at) < new Date()) {
      await supabase
        .from('visit_requests')
        .update({ status: 'expired' })
        .eq('id', data.id)
      setCheckError('This PIN has expired.')
      setChecking(false)
      return
    }

    setFoundVisit(data)
    setChecking(false)
  }

  async function handleCheckIn() {
    if (!foundVisit || !guard) return
    setChecking(true)

    const { error: updateError } = await supabase
      .from('visit_requests')
      .update({ status: 'used' })
      .eq('id', foundVisit.id)

    if (updateError) {
      setCheckError('Check in failed. Please try again.')
      setChecking(false)
      return
    }

    const { error: logError } = await supabase
      .from('visit_logs')
      .insert({
        visit_request_id: foundVisit.id,
        guard_id: guard.id,
        checked_in_at: new Date().toISOString(),
      })

    if (logError) {
      setCheckError('Visitor marked as arrived but log failed.')
      setChecking(false)
      return
    }

    setCheckedIn(true)
    setChecking(false)

    setTimeout(() => resetState(), 5000)
  }

  async function handleCheckOut(logId: string) {
    setCheckingOut(logId)

    const { error } = await supabase
      .from('visit_logs')
      .update({ checked_out_at: new Date().toISOString() })
      .eq('id', logId)

    if (error) {
      alert('Checkout failed. Please try again.')
      setCheckingOut(null)
      return
    }

    // refresh the log
    await loadLog()
    setCheckingOut(null)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  function formatTime(dateString: string) {
    return new Date(dateString).toLocaleTimeString('en-NG', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
    })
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
          <h1 className="text-base font-medium text-gray-900">Guard station</h1>
          <p className="text-xs text-gray-600 mt-0.5">{guard?.full_name}</p>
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
          { key: 'verify', label: 'Verify PIN' },
          { key: 'inside', label: `Inside (${insideVisitors.length})` },
          { key: 'log', label: "Today's log" },
        ] as { key: Tab; label: string }[]).map((t) => (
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

      <div className="max-w-md mx-auto px-6 py-6 flex flex-col gap-4">

        {/* verify pin tab */}
        {tab === 'verify' && (
          <>
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-sm font-medium text-gray-900 mb-4">
                Verify visitor PIN
              </h2>

              <div className="mb-4">
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Enter 6-digit PIN
                </label>
                <input
                  key={pin.length === 0 ? 'empty' : 'filled'}
                  type="text"
                  value={pin}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 6)
                    setPin(val)
                    setFoundVisit(null)
                    setCheckError('')
                    setCheckedIn(false)
                  }}
                  placeholder="_ _ _ _ _ _"
                  className="w-full border border-gray-200 rounded-lg px-3 py-3 text-2xl font-mono tracking-widest text-center outline-none focus:border-gray-400 text-gray-900"
                />
              </div>

              {/* numpad */}
              <div className="grid grid-cols-3 gap-2 mb-4">
                {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((key, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      if (key === '⌫') {
                        setPin((p) => p.slice(0, -1))
                        setFoundVisit(null)
                        setCheckError('')
                        setCheckedIn(false)
                      } else if (key !== '') {
                        const newPin = (pin + key).slice(0, 6)
                        setPin(newPin)
                        setFoundVisit(null)
                        setCheckError('')
                        setCheckedIn(false)
                      }
                    }}
                    className={`py-3 rounded-xl text-lg font-medium border border-gray-200
                      ${key === '' ? 'invisible' : 'hover:bg-gray-50 active:bg-gray-100'}
                      ${key === '⌫' ? 'text-gray-600 text-base' : 'text-gray-900'}
                    `}
                  >
                    {key}
                  </button>
                ))}
              </div>

              <button
                onClick={handleVerifyPin}
                disabled={checking || pin.length !== 6}
                className="w-full bg-gray-900 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-gray-700 disabled:opacity-40"
              >
                {checking ? 'Checking...' : 'Verify PIN'}
              </button>
            </div>

            {/* error */}
            {checkError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-4 rounded-2xl">
                <p className="font-medium">Access denied</p>
                <p className="text-xs mt-0.5 text-red-600">{checkError}</p>
              </div>
            )}

            {/* visitor found */}
            {foundVisit && !checkedIn && (
              <div className="bg-white rounded-2xl border border-green-300 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-2 h-2 rounded-full bg-green-500"></div>
                  <p className="text-sm font-medium text-green-700">PIN verified</p>
                </div>
                <div className="flex flex-col gap-0 mb-5">
                  {[
                    { label: 'Visitor', value: foundVisit.visitor_name },
                    { label: 'Phone', value: foundVisit.visitor_phone },
                    { label: 'Host', value: foundVisit.profiles?.full_name },
                    { label: 'Unit', value: foundVisit.profiles?.unit_number },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center py-2 border-b border-gray-100">
                      <span className="text-xs text-gray-600 font-medium">{row.label}</span>
                      <span className="text-sm text-gray-900">{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleCheckIn}
                    disabled={checking}
                    className="flex-1 bg-green-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {checking ? 'Processing...' : 'Allow entry'}
                  </button>
                  <button
                    onClick={resetState}
                    className="px-4 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* checked in confirmation */}
            {checkedIn && (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center">
                <p className="text-3xl mb-2">✓</p>
                <p className="text-sm font-medium text-green-800">
                  {foundVisit?.visitor_name} checked in
                </p>
                <p className="text-xs text-green-700 mt-1">
                  Visiting {foundVisit?.profiles?.full_name} · {foundVisit?.profiles?.unit_number}
                </p>
                <p className="text-xs text-green-600 mt-3">
                  Resetting in 5 seconds...
                </p>
              </div>
            )}
          </>
        )}

        {/* currently inside tab */}
        {tab === 'inside' && (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            {logLoading ? (
              <p className="text-sm text-gray-600 text-center py-10">Loading...</p>
            ) : insideVisitors.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-10">
                No visitors currently inside.
              </p>
            ) : (
              insideVisitors.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between px-5 py-4 border-b border-gray-100 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {log.visit_requests?.visitor_name}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {log.visit_requests?.profiles?.unit_number}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      Arrived {formatTime(log.checked_in_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleCheckOut(log.id)}
                    disabled={checkingOut === log.id}
                    className="text-xs bg-gray-900 text-white px-3 py-1.5 rounded-lg hover:bg-gray-700 disabled:opacity-40"
                  >
                    {checkingOut === log.id ? 'Checking out...' : 'Check out'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* today's log tab */}
        {tab === 'log' && (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            {logLoading ? (
              <p className="text-sm text-gray-600 text-center py-10">Loading...</p>
            ) : todayLog.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-10">
                No visitors today yet.
              </p>
            ) : (
              todayLog.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between px-5 py-4 border-b border-gray-100 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {log.visit_requests?.visitor_name}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      Visiting {log.visit_requests?.profiles?.full_name} · {log.visit_requests?.profiles?.unit_number}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      In {formatTime(log.checked_in_at)}
                      {log.checked_out_at
                        ? ` · Out ${formatTime(log.checked_out_at)}`
                        : ' · Still inside'}
                    </p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                    log.checked_out_at
                      ? 'bg-gray-100 text-gray-700'
                      : 'bg-green-50 text-green-700'
                  }`}>
                    {log.checked_out_at ? 'left' : 'inside'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

      </div>
    </div>
  )
}