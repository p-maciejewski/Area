import type { NodeType } from '@area/shared'
import { inputClass, nodeTypeKey } from './workflowBuilderModel'

export function PublishedValues({ nodeType, nodeName }: { nodeType: NodeType; nodeName: string }) {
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

export function ParameterFields({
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

export function NodeTypeSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: NodeType[]
  value: string
  onChange: (key: string) => void
}) {
  const selectedNodeType = options.find((option) => nodeTypeKey(option) === value)

  return (
    <label className="flex flex-col gap-2 text-sm">
      <span className="font-medium text-[#f2f3f5]">{label}</span>
      <select
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        {options.map((option) => (
          <option key={nodeTypeKey(option)} value={nodeTypeKey(option)}>
            {option.service} · {option.action}
          </option>
        ))}
      </select>
      {selectedNodeType && (
        <span className="text-xs text-[#949ba4]">{selectedNodeType.description}</span>
      )}
      {selectedNodeType?.needs_subscription && (
        <span className="text-xs text-[#f2d18b]">
          Abonnement requis : {selectedNodeType.service}
        </span>
      )}
    </label>
  )
}
