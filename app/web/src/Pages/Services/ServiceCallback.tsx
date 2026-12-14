import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, TOKEN_KEY } from '../../api'

const pendingStateKey = (service: string) => `area-service-oauth-state:${service}`

function ServiceCallback() {
  const navigate = useNavigate()
  const { service = '' } = useParams()
  const [searchParams] = useSearchParams()
  const [error, setError] = useState(() => {
    if (!sessionStorage.getItem(TOKEN_KEY)) {
      return 'Ta session AREA a expiré. Reconnecte-toi puis relance la connexion au service.'
    }
    if (searchParams.get('error')) {
      return searchParams.get('error_description') || 'La connexion au service a été refusée.'
    }
    const state = searchParams.get('state')
    if (
      !searchParams.get('code') ||
      !state ||
      !sessionStorage.getItem(pendingStateKey(service)) ||
      state !== sessionStorage.getItem(pendingStateKey(service))
    ) {
      return 'La réponse OAuth est invalide ou a expiré. Relance la connexion au service.'
    }
    return ''
  })
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const token = sessionStorage.getItem(TOKEN_KEY)
    const code = searchParams.get('code')
    const returnedState = searchParams.get('state')
    const expectedState = sessionStorage.getItem(pendingStateKey(service))
    const providerError = searchParams.get('error')

    if (!token || error || providerError) {
      sessionStorage.removeItem(pendingStateKey(service))
      return
    }
    if (!code || !returnedState || !expectedState || returnedState !== expectedState) {
      sessionStorage.removeItem(pendingStateKey(service))
      return
    }

    api.completeServiceAuthorization(token, service, code, returnedState)
      .then(() => {
        sessionStorage.removeItem(pendingStateKey(service))
        sessionStorage.setItem('area-service-notice', `${service} est connecté.`)
        navigate('/home', { replace: true })
      })
      .catch((cause: unknown) => {
        sessionStorage.removeItem(pendingStateKey(service))
        setError(cause instanceof Error ? cause.message : 'La connexion au service a échoué.')
      })
  }, [error, navigate, searchParams, service])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#1e1f22] px-5 text-[#dbdee1]">
      <div className="w-full max-w-lg rounded-md border border-[#3f4147] bg-[#2b2d31] p-6">
        <h1 className="text-xl font-semibold text-[#f2f3f5]">Connexion du service</h1>
        {error ? (
          <>
            <p role="alert" className="mt-4 text-sm text-red-200">{error}</p>
            <Link to="/home" className="mt-5 inline-block text-sm text-[#949cf7] hover:underline">
              Retour aux workflows
            </Link>
          </>
        ) : (
          <p role="status" className="mt-4 text-sm text-[#b5bac1]">
            Finalisation de la connexion à {service}…
          </p>
        )}
      </div>
    </main>
  )
}

export default ServiceCallback
