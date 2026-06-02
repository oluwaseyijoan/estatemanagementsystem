'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function SetPasswordPage() {
  const router = useRouter()
  const supabase = createClient()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    async function handleToken() {
      const hash = window.location.hash
      const params = new URLSearchParams(hash.substring(1))

      const errorCode = params.get('error_code')
      if (errorCode) {
        setCheckingSession(false)
        return
      }

      const accessToken = params.get('access_token')
      const refreshToken = params.get('refresh_token')

      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })

        if (error) {
          setCheckingSession(false)
          return
        }

        setSessionReady(true)
        setCheckingSession(false)
        window.history.replaceState(null, '', '/set-password')
        return
      }

      const { data: { session } } = await supabase.auth.getSession()
      if (session) {
        setSessionReady(true)
      }

      setCheckingSession(false)
    }

    handleToken()
  }, [])

  async function handleSetPassword() {
    setError('')

    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }

    if (password !== confirm) {
      setError('Passwords do not match')
      return
    }

    setLoading(true)

    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    await supabase.auth.signOut()
    router.push('/login')
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-sm text-gray-700">Verifying your invite link...</p>
      </div>
    )
  }

  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-2xl border border-gray-200 w-full max-w-sm text-center">
          <p className="text-gray-900 font-semibold mb-2">Invalid or expired link</p>
          <p className="text-sm text-gray-700 mb-4">
            This invite link has expired or already been used.
          </p>
          <a href="/login" className="text-sm text-gray-900 underline">
            Go to login
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="bg-white p-8 rounded-2xl border border-gray-200 w-full max-w-sm">
        <h1 className="text-xl font-semibold text-gray-900 mb-1">Set your password</h1>
        <p className="text-sm text-gray-700 mb-6">
          Welcome to the estate portal. Set a password to activate your account.
        </p>

        {error && (
          <div className="bg-red-50 border border-red-300 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-4">
          {/* Password */}
          <div>
            <label className="text-xs text-gray-700 mb-1 block font-medium">
              New password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="min. 6 characters"
                className="w-full border border-gray-300 text-black bg-gray-50 rounded-lg px-3 py-2 pr-12 text-sm outline-none focus:border-black focus:bg-white transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-600 hover:text-black"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="text-xs text-gray-700 mb-1 block font-medium">
              Confirm password
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="repeat password"
                className="w-full border border-gray-300 text-black bg-gray-50 rounded-lg px-3 py-2 pr-12 text-sm outline-none focus:border-black focus:bg-white transition"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-600 hover:text-black"
              >
                {showConfirm ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button
            onClick={handleSetPassword}
            disabled={loading}
            className="bg-gray-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-gray-700 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Activate account'}
          </button>
        </div>
      </div>
    </div>
  )
}