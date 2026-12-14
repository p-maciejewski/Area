import { useState, type FormEvent } from 'react'
import type {
  NodeType,
  ServiceSubscription,
  WorkflowInput,
} from '@area/shared'
import {
  NodeTypeSelect,
  ParameterFields,
  PublishedValues,
} from './WorkflowBuilderFields'
import {
  buildWorkflowInput,
  emptyParameters,
  inputClass,
  nodeTypeKey,
} from './workflowBuilderModel'

const panelClass = 'rounded-md border border-[#3f4147] bg-[#2b2d31] p-5'

function WorkflowBuilder({
  nodeTypes,
  subscriptions,
  saving,
  onSubmit,
  onError,
}: {
  nodeTypes: NodeType[]
  subscriptions: ServiceSubscription[]
  saving: boolean
  onSubmit: (workflow: WorkflowInput) => Promise<boolean>
  onError: (message: string) => void
}) {
  const [name, setName] = useState('')
  const [triggerKey, setTriggerKey] = useState(() => {
    const trigger = nodeTypes.find((nodeType) => nodeType.kind === 'trigger')
    return trigger ? nodeTypeKey(trigger) : ''
  })
  const [conditionKey, setConditionKey] = useState(() => {
    const condition = nodeTypes.find((nodeType) => nodeType.kind === 'condition')
    return condition ? nodeTypeKey(condition) : ''
  })
  const [reactionKey, setReactionKey] = useState(() => {
    const reaction = nodeTypes.find((nodeType) => nodeType.kind === 'reaction')
    return reaction ? nodeTypeKey(reaction) : ''
  })
  const [falseReactionKey, setFalseReactionKey] = useState(() => {
    const reaction = nodeTypes.find((nodeType) => nodeType.kind === 'reaction')
    return reaction ? nodeTypeKey(reaction) : ''
  })
  const [useCondition, setUseCondition] = useState(false)
  const [parameters, setParameters] = useState<Record<string, Record<string, string>>>(() => {
    const trigger = nodeTypes.find((nodeType) => nodeType.kind === 'trigger')
    const condition = nodeTypes.find((nodeType) => nodeType.kind === 'condition')
    const reaction = nodeTypes.find((nodeType) => nodeType.kind === 'reaction')
    return {
      ...(trigger ? { trigger: emptyParameters(trigger) } : {}),
      ...(condition ? { condition: emptyParameters(condition) } : {}),
      ...(reaction
        ? { reaction: emptyParameters(reaction), falseReaction: emptyParameters(reaction) }
        : {}),
    }
  })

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

  function updateParameter(group: string, field: string, value: string) {
    setParameters((current) => ({
      ...current,
      [group]: { ...current[group], [field]: value },
    }))
  }

  function createWorkflow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trigger = getNodeType(triggerKey)
    const condition = useCondition ? getNodeType(conditionKey) : undefined
    const reaction = getNodeType(reactionKey)
    const falseReaction = useCondition ? getNodeType(falseReactionKey) : undefined
    if (!trigger || !reaction || (useCondition && (!condition || !falseReaction))) {
      onError('Choisis un déclencheur et une réaction valides.')
      return
    }

    const workflow = buildWorkflowInput({ name, trigger, condition, reaction, falseReaction, parameters })
    void onSubmit(workflow).then((created) => {
      if (created) setName('')
    })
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

  if (reactionTypes.length === 0) return null

  return (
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
        <NodeTypeSelect
          label="Déclencheur"
          options={triggerTypes}
          value={triggerKey}
          onChange={(key) => selectNodeType('trigger', setTriggerKey, key)}
        />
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
          <NodeTypeSelect
            label="Condition"
            options={conditionTypes}
            value={conditionKey}
            onChange={(key) => selectNodeType('condition', setConditionKey, key)}
          />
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
        <NodeTypeSelect
          label={useCondition ? 'Réaction si vrai' : 'Réaction'}
          options={reactionTypes}
          value={reactionKey}
          onChange={(key) => selectNodeType('reaction', setReactionKey, key)}
        />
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
          <NodeTypeSelect
            label="Réaction si faux"
            options={reactionTypes}
            value={falseReactionKey}
            onChange={(key) => selectNodeType('falseReaction', setFalseReactionKey, key)}
          />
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
  )
}

export default WorkflowBuilder
