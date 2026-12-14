import { useState } from 'react'
import { api } from '../../api'

const stateKey = 'area-login-oauth-state:google'

export default function GoogleAuthButton() {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function connectWithGoogle() {
    setError('')
    setLoading(true)
    try {
      const redirectUri = `${window.location.origin}/auth/callback/google`
      const authorization = await api.authorizeLogin('google', redirectUri)
      sessionStorage.setItem(stateKey, authorization.state)
      window.location.assign(authorization.authorization_url)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'La connexion avec Google a échoué.')
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex w-2/3 flex-col items-center">
      <button
        type="button"
        disabled={loading}
        onClick={connectWithGoogle}
        className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#4285F4] px-5 py-3 text-center font-semibold text-white shadow-md transition-colors hover:bg-[#357AE8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285F4] disabled:cursor-wait disabled:opacity-70"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-6 w-6">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.05 46.98 31.84 46.98 24.55Z" />
          <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 0 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
        </svg>
        <span>{loading ? 'Connexion…' : 'Continuer avec Google'}</span>
      </button>
      {error && <p role="alert" className="mt-3 text-center text-sm text-red-200">{error}</p>}
    </div>
  )
}
