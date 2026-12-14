import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, TOKEN_KEY } from '../../api'

const stateKey = (provider: string) => `area-login-oauth-state:${provider}`

function AuthCallback() {
  const navigate = useNavigate()
  const { provider = '' } = useParams()
  const [searchParams] = useSearchParams()
  const [error, setError] = useState(() => {
    if (!['google', 'github'].includes(provider)) return 'Ce fournisseur de connexion n’est pas pris en charge.'
    if (searchParams.get('error')) {
      return searchParams.get('error_description') || 'La connexion a été refusée.'
    }
    const state = searchParams.get('state')
    if (
      !searchParams.get('code') ||
      !state ||
      !sessionStorage.getItem(stateKey(provider)) ||
      state !== sessionStorage.getItem(stateKey(provider))
    ) {
      return 'La réponse OAuth est invalide ou a expiré. Recommence la connexion.'
    }
    return ''
  })
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const returnedState = searchParams.get('state')
    const code = searchParams.get('code')
    if (error || !returnedState || !code) {
      sessionStorage.removeItem(stateKey(provider))
      return
    }

    api.completeLogin(provider, code, returnedState)
      .then((result) => {
        sessionStorage.removeItem(stateKey(provider))
        sessionStorage.setItem(TOKEN_KEY, result.token)
        navigate('/home', { replace: true })
      })
      .catch((cause: unknown) => {
        sessionStorage.removeItem(stateKey(provider))
        setError(cause instanceof Error ? cause.message : 'La connexion a échoué.')
      })
  }, [error, navigate, provider, searchParams])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#1e1f22] px-5 text-[#dbdee1]">
      <div className="w-full max-w-lg rounded-md border border-[#3f4147] bg-[#2b2d31] p-6 text-center">
        <h1 className="text-xl font-semibold text-[#f2f3f5]">Connexion avec {provider}</h1>
        {error ? (
          <>
            <p role="alert" className="mt-4 text-sm text-red-200">{error}</p>
            <Link to="/login" className="mt-5 inline-block text-sm text-[#949cf7] hover:underline">
              Retour à la connexion
            </Link>
          </>
        ) : (
          <p role="status" className="mt-4 text-sm text-[#b5bac1]">
            Finalisation de la connexion…
          </p>
        )}
      </div>
    </main>
  )
}

export default AuthCallback
