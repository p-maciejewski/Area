import { useEffect, useState, type FormEvent } from 'react'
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

const panelClass = 'rounded-md border border-[#3f4147] bg-[#2b2d31] p-5'
const inputClass =
  'w-full rounded border border-[#3f4147] bg-[#1e1f22] px-3 py-2 text-sm text-[#dbdee1] outline-none focus:border-[#00a8fc]'
const services = [
  { id: 'github', name: 'GitHub', permissions: 'Accès aux dépôts (issues et commentaires).' },
  { id: 'google', name: 'Google', permissions: 'Accès à Gmail (lecture et envoi de messages).' },
] as const
const pendingStateKey = (service: string) => `area-service-oauth-state:${service}`

function nodeTypeKey(nodeType: NodeType) {
  return `${nodeType.service}.${nodeType.action}`
}

function emptyParameters(nodeType: NodeType) {
  return Object.fromEntries(Object.keys(nodeType.parameters).map((name) => [name, '']))
}

function PublishedValues({ nodeType, nodeName }: { nodeType: NodeType; nodeName: string }) {
  const outputs = Object.entries(nodeType.publishes)
  if (outputs.length === 0) return null

  return (
    <div className="mt-3 rounded border border-[#3f4147] bg-[#1e1f22] p-3 text-xs">
      <p className="font-medium text-[#dbdee1]">Valeurs publiées</p>
      <ul className="mt-2 space-y-1">
        {outputs.map(([key, description]) => (
          <li key={key} className="text-[#949ba4]">
            <code className="text-[#b5bac1]">{`{{ ${nodeName}.${key} }}`}</code>
            {description ? ` · ${description}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}

function ParameterFields({
  nodeType,
  values,
  onChange,
}: {
  nodeType: NodeType
  values: Record<string, string>
  onChange: (name: string, value: string) => void
}) {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      {Object.entries(nodeType.parameters).map(([name, description]) => (
        <label key={name} className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-[#f2f3f5]">{name}</span>
          <span className="text-xs text-[#949ba4]">{description}</span>
          <input
            required
            value={values[name] ?? ''}
            onChange={(event) => onChange(name, event.target.value)}
            className={inputClass}
          />
        </label>
      ))}
    </div>
  )
}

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
  const [name, setName] = useState('')
  const [triggerKey, setTriggerKey] = useState('')
  const [conditionKey, setConditionKey] = useState('')
  const [reactionKey, setReactionKey] = useState('')
  const [falseReactionKey, setFalseReactionKey] = useState('')
  const [useCondition, setUseCondition] = useState(false)
  const [parameters, setParameters] = useState<Record<string, Record<string, string>>>({})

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
        const trigger = availableNodeTypes.find((nodeType) => nodeType.kind === 'trigger')
        const condition = availableNodeTypes.find((nodeType) => nodeType.kind === 'condition')
        const reaction = availableNodeTypes.find((nodeType) => nodeType.kind === 'reaction')
        if (trigger) {
          setTriggerKey(nodeTypeKey(trigger))
          setParameters((current) => ({ ...current, trigger: emptyParameters(trigger) }))
        }
        if (condition) {
          setConditionKey(nodeTypeKey(condition))
          setParameters((current) => ({ ...current, condition: emptyParameters(condition) }))
        }
        if (reaction) {
          setReactionKey(nodeTypeKey(reaction))
          setFalseReactionKey(nodeTypeKey(reaction))
          setParameters((current) => ({
            ...current,
            reaction: emptyParameters(reaction),
            falseReaction: emptyParameters(reaction),
          }))
        }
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

  const triggerTypes = nodeTypes.filter((nodeType) => nodeType.kind === 'trigger')
  const conditionTypes = nodeTypes.filter((nodeType) => nodeType.kind === 'condition')
  const reactionTypes = nodeTypes.filter((nodeType) => nodeType.kind === 'reaction')

  function getNodeType(key: string) {
    return nodeTypes.find((nodeType) => nodeTypeKey(nodeType) === key)
  }

  function selectNodeType(
    group: string,
    setKey: (key: string) => void,
    key: string,
  ) {
    const nodeType = getNodeType(key)
    if (!nodeType) return
    setKey(key)
    setParameters((current) => ({ ...current, [group]: emptyParameters(nodeType) }))
  }

  function updateParameter(group: string, name: string, value: string) {
    setParameters((current) => ({
      ...current,
      [group]: { ...current[group], [name]: value },
    }))
  }

  function typeSelect(
    label: string,
    options: NodeType[],
    value: string,
    group: string,
    setKey: (key: string) => void,
  ) {
    return (
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium text-[#f2f3f5]">{label}</span>
        <select
          required
          value={value}
          onChange={(event) => selectNodeType(group, setKey, event.target.value)}
          className={inputClass}
        >
          {options.map((nodeType) => (
            <option key={nodeTypeKey(nodeType)} value={nodeTypeKey(nodeType)}>
              {nodeType.service} · {nodeType.action}
            </option>
          ))}
        </select>
        {getNodeType(value) && (
          <span className="text-xs text-[#949ba4]">{getNodeType(value)?.description}</span>
        )}
        {getNodeType(value)?.needs_subscription && (
          <span className="text-xs text-[#f2d18b]">Abonnement requis : {getNodeType(value)?.service}</span>
        )}
      </label>
    )
  }

  async function createWorkflow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    const trigger = getNodeType(triggerKey)
    const condition = useCondition ? getNodeType(conditionKey) : undefined
    const reaction = getNodeType(reactionKey)
    const falseReaction = useCondition ? getNodeType(falseReactionKey) : undefined
    if (!trigger || !reaction || (useCondition && (!condition || !falseReaction))) {
      setError('Choisis un déclencheur et une réaction valides.')
      return
    }

    const workflow: WorkflowInput = {
      name: name.trim(),
      enabled: true,
      nodes: [
        { name: 'trigger', service: trigger.service, action: trigger.action, parameters: parameters.trigger ?? {} },
        ...(condition
          ? [{ name: 'check', service: condition.service, action: condition.action, parameters: parameters.condition ?? {} }]
          : []),
        {
          name: condition ? 'when_true' : 'reaction',
          service: reaction.service,
          action: reaction.action,
          parameters: parameters.reaction ?? {},
        },
        ...(falseReaction
          ? [{
              name: 'when_false',
              service: falseReaction.service,
              action: falseReaction.action,
              parameters: parameters.falseReaction ?? {},
            }]
          : []),
      ],
      edges: condition
        ? [
            { source: 'trigger', target: 'check', branch: '' },
            { source: 'check', target: 'when_true', branch: 'true' },
            { source: 'check', target: 'when_false', branch: 'false' },
          ]
        : [{ source: 'trigger', target: 'reaction', branch: '' }],
    }

    setSaving(true)
    setError(null)
    try {
      const created = await api.createWorkflow(token, workflow)
      setWorkflows((current) => [created, ...current])
      setName('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le workflow n’a pas pu être créé.')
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

  const selectedTrigger = getNodeType(triggerKey)
  const selectedCondition = getNodeType(conditionKey)
  const selectedReaction = getNodeType(reactionKey)
  const selectedFalseReaction = getNodeType(falseReactionKey)
  const selectedNodeTypes = [
    selectedTrigger,
    ...(useCondition ? [selectedCondition, selectedFalseReaction] : []),
    selectedReaction,
  ].filter((nodeType): nodeType is NodeType => Boolean(nodeType))
  const missingSubscriptions = [...new Set(
    selectedNodeTypes
      .filter((nodeType) => nodeType.needs_subscription)
      .map((nodeType) => nodeType.service)
      .filter((service) => !subscriptions.some((subscription) => subscription.service === service)),
  )]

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
            {reactionTypes.length === 0 && (
              <p role="status" className="rounded border border-[#f0b232]/40 bg-[#f0b232]/10 px-4 py-3 text-sm text-[#f2d18b]">
                Le serveur ne propose actuellement aucune réaction. Il expose {triggerTypes.length} déclencheur(s)
                et {conditionTypes.length} condition(s), mais il faut au moins une réaction pour enregistrer
                un workflow. Le formulaire sera disponible dès qu’une réaction sera ajoutée au backend.
              </p>
            )}

            {reactionTypes.length > 0 && triggerTypes.length === 0 && (
              <p role="alert" className="text-sm text-red-200">
                Le serveur ne propose aucun déclencheur, le workflow ne peut pas être créé.
              </p>
            )}

            {reactionTypes.length > 0 && triggerTypes.length > 0 && (
              <form onSubmit={createWorkflow} className={`${panelClass} space-y-6`}>
                <label className="flex flex-col gap-2 text-sm">
                  <span className="font-medium text-[#f2f3f5]">Nom du workflow</span>
                  <input
                    required
                    maxLength={255}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className={inputClass}
                  />
                </label>

                <section>
                  {typeSelect('Déclencheur', triggerTypes, triggerKey, 'trigger', setTriggerKey)}
                  {selectedTrigger && (
                    <>
                      <ParameterFields
                        nodeType={selectedTrigger}
                        values={parameters.trigger ?? {}}
                        onChange={(field, value) => updateParameter('trigger', field, value)}
                      />
                      <PublishedValues nodeType={selectedTrigger} nodeName="trigger" />
                    </>
                  )}
                </section>

                {conditionTypes.length > 0 && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={useCondition}
                      onChange={(event) => setUseCondition(event.target.checked)}
                    />
                    Ajouter une condition avec deux branches
                  </label>
                )}

                {useCondition && conditionTypes.length > 0 && (
                  <section>
                    {typeSelect('Condition', conditionTypes, conditionKey, 'condition', setConditionKey)}
                    {selectedCondition && (
                      <>
                        <ParameterFields
                          nodeType={selectedCondition}
                          values={parameters.condition ?? {}}
                          onChange={(field, value) => updateParameter('condition', field, value)}
                        />
                        <PublishedValues nodeType={selectedCondition} nodeName="check" />
                      </>
                    )}
                  </section>
                )}

                <section>
                  {typeSelect(useCondition ? 'Réaction si vrai' : 'Réaction', reactionTypes, reactionKey, 'reaction', setReactionKey)}
                  {selectedReaction && (
                    <>
                      <ParameterFields
                        nodeType={selectedReaction}
                        values={parameters.reaction ?? {}}
                        onChange={(field, value) => updateParameter('reaction', field, value)}
                      />
                      <PublishedValues nodeType={selectedReaction} nodeName={useCondition ? 'when_true' : 'reaction'} />
                    </>
                  )}
                </section>

                {useCondition && (
                  <section>
                    {typeSelect('Réaction si faux', reactionTypes, falseReactionKey, 'falseReaction', setFalseReactionKey)}
                    {selectedFalseReaction && (
                      <>
                        <ParameterFields
                          nodeType={selectedFalseReaction}
                          values={parameters.falseReaction ?? {}}
                          onChange={(field, value) => updateParameter('falseReaction', field, value)}
                        />
                        <PublishedValues nodeType={selectedFalseReaction} nodeName="when_false" />
                      </>
                    )}
                  </section>
                )}

                {missingSubscriptions.length > 0 && (
                  <p role="alert" className="rounded border border-[#f0b232]/40 bg-[#f0b232]/10 px-4 py-3 text-sm text-[#f2d18b]">
                    Abonne-toi d’abord à {missingSubscriptions.join(', ')} dans « Mes services connectés » pour créer ce workflow.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={saving || missingSubscriptions.length > 0}
                  className="rounded bg-[#5865f2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
                >
                  {saving ? 'Enregistrement…' : 'Créer le workflow'}
                </button>
              </form>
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
