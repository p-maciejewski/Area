import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type {
  NodeType,
  ServiceSubscription,
  User,
  Workflow,
  WorkflowExecution,
  WorkflowInput,
} from '@area/shared'
import { api, TOKEN_KEY } from '../../api'
import WorkflowBuilder from './WorkflowBuilder'
import { pendingStateKey } from '../Services/serviceOAuth'

const panelClass = 'rounded-md border border-[#3f4147] bg-[#2b2d31] p-5'
const services = [
  { id: 'github', name: 'GitHub', permissions: 'Accès aux dépôts (issues et commentaires).' },
  { id: 'google', name: 'Google', permissions: 'Accès à Gmail (lecture et envoi de messages).' },
] as const

function WorkflowDashboard() {
  const navigate = useNavigate()
  const [token] = useState(() => sessionStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState<User | null>(null)
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [subscriptions, setSubscriptions] = useState<ServiceSubscription[]>([])
  const [nodeTypes, setNodeTypes] = useState<NodeType[]>([])
  const [executions, setExecutions] = useState<Record<number, WorkflowExecution[]>>({})
  const [loadingHistoryId, setLoadingHistoryId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState(() => {
    const message = sessionStorage.getItem('area-service-notice')
    sessionStorage.removeItem('area-service-notice')
    return message
  })
  const [connectingService, setConnectingService] = useState<string | null>(null)
  const [disconnectingService, setDisconnectingService] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      navigate('/login', { replace: true })
      return
    }

    let active = true
    Promise.all([
      api.getMe(token),
      api.listWorkflows(token),
      api.listNodeTypes(token),
      api.listSubscriptions(token),
    ])
      .then(([currentUser, currentWorkflows, availableNodeTypes, currentSubscriptions]) => {
        if (!active) return
        setUser(currentUser)
        setWorkflows(currentWorkflows)
        setNodeTypes(availableNodeTypes)
        setSubscriptions(currentSubscriptions)
      })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof Error && 'status' in cause && cause.status === 401) {
          sessionStorage.removeItem(TOKEN_KEY)
          navigate('/login', { replace: true })
          return
        }
        setError(cause instanceof Error ? cause.message : 'Impossible de charger les données.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [navigate, token])

  async function createWorkflow(workflow: WorkflowInput): Promise<boolean> {
    if (!token) return false
    setSaving(true)
    setError(null)
    try {
      const created = await api.createWorkflow(token, workflow)
      setWorkflows((current) => [created, ...current])
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le workflow n’a pas pu être créé.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function toggleWorkflow(workflow: Workflow) {
    if (!token) return
    setError(null)
    try {
      const updated = await api.updateWorkflow(token, workflow.id, { enabled: !workflow.enabled })
      setWorkflows((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le workflow n’a pas pu être modifié.')
    }
  }

  async function loadHistory(workflow: Workflow) {
    if (!token) return
    setError(null)
    setLoadingHistoryId(workflow.id)
    try {
      const history = await api.listWorkflowExecutions(token, workflow.id)
      setExecutions((current) => ({ ...current, [workflow.id]: history }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible de charger l’historique.')
    } finally {
      setLoadingHistoryId(null)
    }
  }

  async function deleteWorkflow(workflow: Workflow) {
    if (!token) return
    setError(null)
    try {
      await api.deleteWorkflow(token, workflow.id)
      setWorkflows((current) => current.filter((item) => item.id !== workflow.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le workflow n’a pas pu être supprimé.')
    }
  }

  async function logout() {
    if (!token) return
    setError(null)
    try {
      await api.logout(token)
      sessionStorage.removeItem(TOKEN_KEY)
      navigate('/login', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'La déconnexion a échoué.')
    }
  }

  async function connectService(service: string) {
    if (!token) return
    setError(null)
    setNotice(null)
    setConnectingService(service)
    try {
      const redirectUri = `${window.location.origin}/services/callback/${encodeURIComponent(service)}`
      const authorization = await api.authorizeService(token, service, redirectUri)
      sessionStorage.setItem(pendingStateKey(service), authorization.state)
      window.location.assign(authorization.authorization_url)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Impossible de connecter ${service}.`)
      setConnectingService(null)
    }
  }

  async function disconnectService(service: string) {
    if (!token) return
    setError(null)
    setDisconnectingService(service)
    try {
      await api.disconnectService(token, service)
      setSubscriptions((current) => current.filter((subscription) => subscription.service !== service))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Impossible de déconnecter ${service}.`)
    } finally {
      setDisconnectingService(null)
    }
  }

  const triggerCount = nodeTypes.filter((nodeType) => nodeType.kind === 'trigger').length
  const conditionCount = nodeTypes.filter((nodeType) => nodeType.kind === 'condition').length
  const reactionCount = nodeTypes.filter((nodeType) => nodeType.kind === 'reaction').length

  return (
    <main className="min-h-dvh bg-[#1e1f22] text-[#dbdee1] antialiased">
      <header className="border-b border-[#3f4147]">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-5 sm:px-8">
          <a href="/home" className="text-lg font-black tracking-[0.2em] text-[#949cf7]">AREA</a>
          <span className="text-sm text-[#949ba4]">Workflows</span>
          <div className="ml-auto flex items-center gap-4 text-sm">
            {user && <span>{user.username}</span>}
            <button type="button" onClick={logout} className="text-[#b5bac1] hover:text-white">
              Se déconnecter
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 sm:px-8">
        <div>
          <h1 className="text-2xl font-semibold text-[#f2f3f5]">Construire un workflow</h1>
          <p className="mt-2 text-sm text-[#b5bac1]">
            Les déclencheurs, conditions et réactions sont chargés depuis le serveur AREA. Utilise
            {' '}<code>{'{{ nœud.clé }}'}</code> dans un paramètre pour réutiliser une valeur publiée par un nœud précédent.
          </p>
          <p className="mt-2 text-xs text-[#949ba4]">
            Les workflows GitHub ne réagissent qu’aux issues ouvertes après leur création. Le déclenchement automatique
            peut prendre jusqu’à une minute ; ouvre une issue puis actualise l’historique pour une démo.
          </p>
        </div>

        {error && (
          <p role="alert" className="whitespace-pre-line rounded border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded border border-[#23a559]/40 bg-[#23a559]/10 px-4 py-3 text-sm text-[#b8f1cc]">
            {notice}
          </p>
        )}

        {loading ? (
          <p role="status" className="text-sm text-[#b5bac1]">Chargement du serveur…</p>
        ) : (
          <>
            {reactionCount === 0 && (
              <p role="status" className="rounded border border-[#f0b232]/40 bg-[#f0b232]/10 px-4 py-3 text-sm text-[#f2d18b]">
                Le serveur ne propose actuellement aucune réaction. Il expose {triggerCount} déclencheur(s)
                et {conditionCount} condition(s), mais il faut au moins une réaction pour enregistrer
                un workflow. Le formulaire sera disponible dès qu’une réaction sera ajoutée au backend.
              </p>
            )}

            {reactionCount > 0 && triggerCount === 0 && (
              <p role="alert" className="text-sm text-red-200">
                Le serveur ne propose aucun déclencheur, le workflow ne peut pas être créé.
              </p>
            )}

            {reactionCount > 0 && triggerCount > 0 && (
              <WorkflowBuilder
                nodeTypes={nodeTypes}
                subscriptions={subscriptions}
                saving={saving}
                onSubmit={createWorkflow}
                onError={setError}
              />
            )}

            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#f2f3f5]">Mes services connectés</h2>
                <p className="mt-1 text-sm text-[#949ba4]">
                  Autorise AREA à utiliser tes comptes pour les actions des workflows. Les jetons restent côté serveur.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {services.map((service) => {
                  const subscription = subscriptions.find((item) => item.service === service.id)
                  const busy = connectingService === service.id || disconnectingService === service.id
                  return (
                    <article key={service.id} className={`${panelClass} flex flex-wrap items-center gap-4`}>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium text-[#f2f3f5]">{service.name}</h3>
                        <p className="mt-1 text-xs text-[#949ba4]">{service.permissions}</p>
                        <p className={`mt-2 text-xs ${subscription ? 'text-[#6ee7a1]' : 'text-[#949ba4]'}`}>
                          {subscription ? 'Connecté' : 'Non connecté'}
                        </p>
                        {subscription?.scope && (
                          <p className="mt-1 break-words text-xs text-[#777a83]">
                            Autorisations : {subscription.scope}
                          </p>
                        )}
                      </div>
                      {subscription ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => disconnectService(service.id)}
                          className="rounded border border-red-500/40 px-3 py-2 text-sm text-red-200 hover:bg-red-500/10 disabled:opacity-60"
                        >
                          {disconnectingService === service.id ? 'Déconnexion…' : 'Déconnecter'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => connectService(service.id)}
                          className="rounded bg-[#5865f2] px-3 py-2 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
                        >
                          {connectingService === service.id ? 'Connexion…' : `Connecter ${service.name}`}
                        </button>
                      )}
                    </article>
                  )
                })}
              </div>
              <p className="text-xs text-[#777a83]">
                La disponibilité dépend de la configuration OAuth du serveur. Si un service n’est pas activé côté serveur,
                son API indiquera qu’il n’est pas disponible.
              </p>
            </section>

            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#f2f3f5]">Mes workflows</h2>
                <p className="mt-1 text-sm text-[#949ba4]">
                  Données enregistrées sur le serveur. Les événements survenus pendant une pause ne seront pas rejoués après réactivation.
                </p>
              </div>
              {workflows.length === 0 ? (
                <div className={panelClass}>
                  <p className="text-sm text-[#b5bac1]">Aucun workflow enregistré.</p>
                </div>
              ) : (
                workflows.map((workflow) => (
                  <article key={workflow.id} className={`${panelClass} space-y-4`}>
                    <div className="flex flex-wrap items-center gap-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-[#f2f3f5]">{workflow.name}</h3>
                      <p className="mt-1 text-xs text-[#949ba4]">
                        {workflow.nodes.length} nœud(s) · {workflow.enabled ? 'Activé' : 'Désactivé'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleWorkflow(workflow)}
                      className="rounded border border-[#4e5058] px-3 py-2 text-sm hover:bg-[#3f4147]"
                    >
                      {workflow.enabled ? 'Désactiver' : 'Activer'}
                    </button>
                    <button
                      type="button"
                      disabled={loadingHistoryId === workflow.id}
                      onClick={() => loadHistory(workflow)}
                      className="rounded border border-[#4e5058] px-3 py-2 text-sm hover:bg-[#3f4147] disabled:opacity-60"
                    >
                      {loadingHistoryId === workflow.id ? 'Chargement…' : 'Actualiser l’historique'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteWorkflow(workflow)}
                      className="rounded border border-red-500/40 px-3 py-2 text-sm text-red-200 hover:bg-red-500/10"
                    >
                      Supprimer
                    </button>
                    </div>
                    {executions[workflow.id] && (
                      <div className="space-y-3 border-t border-[#3f4147] pt-4">
                        {executions[workflow.id].length === 0 ? (
                          <p className="text-sm text-[#949ba4]">Aucune exécution pour le moment.</p>
                        ) : (
                          executions[workflow.id].map((execution) => (
                            <div key={execution.id} className="rounded border border-[#3f4147] p-3">
                              <p className="text-sm font-medium text-[#f2f3f5]">
                                Exécution #{execution.id} · {execution.status}
                                {execution.started_at ? ` · ${new Date(execution.started_at).toLocaleString()}` : ''}
                              </p>
                              <ol className="mt-3 space-y-2">
                                {execution.steps.map((step) => (
                                  <li key={`${execution.id}-${step.position}`} className="text-xs text-[#b5bac1]">
                                    <p className="font-medium">{step.node_name} · {step.status}</p>
                                    {step.error && <p className="mt-1 text-red-200">{step.error}</p>}
                                    <p className="mt-1 break-words">Entrées : {JSON.stringify(step.inputs)}</p>
                                    <p className="break-words">Sorties : {JSON.stringify(step.outputs)}</p>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}

export default WorkflowDashboard
