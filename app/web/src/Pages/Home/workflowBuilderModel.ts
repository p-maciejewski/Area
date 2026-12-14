import type { NodeType, WorkflowInput } from '@area/shared'

type WorkflowParameters = Record<string, Record<string, string>>

export const inputClass =
  'w-full rounded border border-[#3f4147] bg-[#1e1f22] px-3 py-2 text-sm text-[#dbdee1] outline-none focus:border-[#00a8fc]'

export function nodeTypeKey(nodeType: NodeType) {
  return `${nodeType.service}.${nodeType.action}`
}

export function emptyParameters(nodeType: NodeType) {
  return Object.fromEntries(Object.keys(nodeType.parameters).map((name) => [name, '']))
}

export function buildWorkflowInput({
  name,
  trigger,
  condition,
  reaction,
  falseReaction,
  parameters,
}: {
  name: string
  trigger: NodeType
  condition?: NodeType
  reaction: NodeType
  falseReaction?: NodeType
  parameters: WorkflowParameters
}): WorkflowInput {
  return {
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
}
