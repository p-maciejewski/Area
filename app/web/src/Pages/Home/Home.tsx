import { useState, type FormEvent, type ReactNode } from 'react'

type PreviewResult =
    | { kind: 'bug'; title: string; message: string }
    | { kind: 'triage'; labels: string[] }

const panelClass = 'rounded-md border border-[#3f4147] bg-[#2b2d31]'

const inputClass =
    'w-full rounded border border-transparent bg-[#1e1f22] px-3 py-2 text-sm text-[#dbdee1] outline-none transition-colors placeholder:text-[#6d6f78] focus:border-[#00a8fc] focus:ring-1 focus:ring-[#00a8fc]'

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a8fc]'

function Service({ name }: { name: 'GitHub' | 'Discord' | 'Client web' }) {
    const tone =
        name === 'Discord'
            ? 'bg-[#5865f2]/20 text-[#c9cdfb]'
            : 'bg-[#4e5058]/60 text-[#dbdee1]'
    return (
        <span
            className={`inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-xs font-medium ${tone}`}
        >
            {name}
        </span>
    )
}

function Action({
    service,
    title,
    children,
}: {
    service: 'GitHub' | 'Discord' | 'Client web'
    title: string
    children?: ReactNode
}) {
    return (
        <div className="flex items-start gap-3">
            <Service name={service} />
            <div className="min-w-0 text-sm">
                <p className="font-medium text-[#f2f3f5]">{title}</p>
                {children && <div className="mt-1 text-[#b5bac1]">{children}</div>}
            </div>
        </div>
    )
}

function Home() {
    const [workflowName, setWorkflowName] = useState('Triage des nouvelles issues')
    const [repository, setRepository] = useState('')
    const [discordChannel, setDiscordChannel] = useState('')
    const [created, setCreated] = useState(false)
    const [issueTitle, setIssueTitle] = useState('Le bouton de connexion ne répond plus')
    const [issueLabels, setIssueLabels] = useState('bug')
    const [preview, setPreview] = useState<PreviewResult | null>(null)

    function createWorkflow(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setCreated(true)
        setPreview(null)
    }

    function simulateIssue() {
        const labels = issueLabels
            .split(',')
            .map((label) => label.trim())
            .filter(Boolean)

        if (labels.some((label) => label.toLowerCase() === 'bug')) {
            setPreview({
                kind: 'bug',
                title: issueTitle.trim() || 'Issue sans titre',
                message: `Nouveau bug : ${issueTitle.trim() || 'Issue sans titre'}`,
            })
            return
        }

        const updatedLabels = labels.some(
            (label) => label.toLowerCase() === 'triage',
        )
            ? labels
            : [...labels, 'triage']
        setIssueLabels(updatedLabels.join(', '))
        setPreview({ kind: 'triage', labels: updatedLabels })
    }

    return (
        <div className="min-h-dvh bg-[#1e1f22] text-[#dbdee1] antialiased">
            <header className="border-b border-[#3f4147]">
                <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-5 sm:px-8">
                    <a
                        href="/home"
                        className={`text-lg font-black tracking-[0.2em] text-[#949cf7] ${focusRing}`}
                    >
                        AREA
                    </a>

                    <nav
                        aria-label="Fil d’Ariane"
                        className="hidden min-w-0 items-center gap-2 text-sm sm:flex"
                    >
                        <span className="h-5 w-px bg-[#3f4147]" aria-hidden="true" />
                        <span className="text-[#949ba4]">Workflows</span>
                        <span className="text-[#4e5058]" aria-hidden="true">
                            /
                        </span>
                        <span className="truncate font-medium text-[#f2f3f5]">
                            {workflowName || 'Sans titre'}
                        </span>
                    </nav>

                    <div className="ml-auto flex items-center gap-4">
                        <span className="hidden items-center gap-2 text-sm text-[#b5bac1] md:flex">
                            <span className="h-2 w-2 rounded-full bg-[#f0b232]" aria-hidden="true" />
                            Brouillon
                        </span>
                        <button
                            type="submit"
                            form="workflow-form"
                            className={`rounded px-4 py-2 text-sm font-medium text-white transition-colors ${created
                                    ? 'bg-[#248046] hover:bg-[#1a6334]'
                                    : 'bg-[#5865f2] hover:bg-[#4752c4]'
                                } ${focusRing}`}
                        >
                            {created ? 'Brouillon créé' : 'Créer mon workflow'}
                        </button>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
                <div className="mb-10 max-w-2xl">
                    <h1 className="text-2xl font-semibold tracking-tight text-[#f2f3f5] sm:text-3xl">
                        Les bugs remontent, le tri se fait tout seul.
                    </h1>
                    <p className="mt-3 text-base leading-7 text-[#b5bac1]">
                        Relie l’ouverture d’une issue GitHub à Discord et prépare les issues
                        sans label bug pour le triage.
                    </p>
                    {created && (
                        <p
                            role="status"
                            className="mt-5 border-l-2 border-[#23a559] bg-[#23a559]/10 px-3 py-2 text-sm text-[#dbdee1]"
                        >
                            « {workflowName} » est prêt à être prévisualisé.
                        </p>
                    )}
                </div>

                <form id="workflow-form" onSubmit={createWorkflow} className="space-y-10">
                    <section aria-labelledby="setup-title">
                        <h2 id="setup-title" className="text-base font-semibold text-[#f2f3f5]">
                            Configuration
                        </h2>
                        <p className="mb-4 mt-1 text-sm text-[#949ba4]">
                            Personnalise ton automatisation.
                        </p>

                        <div className={`${panelClass} divide-y divide-[#3f4147]`}>
                            <div className="grid items-start gap-2 px-5 py-4 md:grid-cols-[240px_1fr] md:gap-8">
                                <div>
                                    <label htmlFor="workflow-name" className="text-sm font-medium text-[#f2f3f5]">
                                        Nom du workflow
                                    </label>
                                    <p className="mt-0.5 text-xs text-[#949ba4]">
                                        Le nom affiché dans ta liste.
                                    </p>
                                </div>
                                <input
                                    id="workflow-name"
                                    required
                                    value={workflowName}
                                    onChange={(event) => {
                                        setWorkflowName(event.target.value)
                                        setCreated(false)
                                    }}
                                    className={`${inputClass} md:max-w-md`}
                                />
                            </div>

                            <div className="grid items-start gap-2 px-5 py-4 md:grid-cols-[240px_1fr] md:gap-8">
                                <div>
                                    <label htmlFor="repository" className="text-sm font-medium text-[#f2f3f5]">
                                        Dépôt GitHub
                                    </label>
                                    <p className="mt-0.5 text-xs text-[#949ba4]">
                                        Le dépôt dont les issues déclenchent le workflow.
                                    </p>
                                </div>
                                <input
                                    id="repository"
                                    required
                                    value={repository}
                                    onChange={(event) => {
                                        setRepository(event.target.value)
                                        setCreated(false)
                                    }}
                                    placeholder="organisation/mon-depot"
                                    className={`${inputClass} md:max-w-md`}
                                />
                            </div>

                            <div className="grid items-start gap-2 px-5 py-4 md:grid-cols-[240px_1fr] md:gap-8">
                                <div>
                                    <label htmlFor="discord-channel" className="text-sm font-medium text-[#f2f3f5]">
                                        Salon Discord
                                    </label>
                                    <p className="mt-0.5 text-xs text-[#949ba4]">
                                        Le salon où les bugs sont annoncés.
                                    </p>
                                </div>
                                <input
                                    id="discord-channel"
                                    required
                                    value={discordChannel}
                                    onChange={(event) => {
                                        setDiscordChannel(event.target.value)
                                        setCreated(false)
                                    }}
                                    placeholder="bugs"
                                    className={`${inputClass} md:max-w-md`}
                                />
                            </div>
                        </div>
                    </section>

                    <section aria-labelledby="flow-title">
                        <h2 id="flow-title" className="text-base font-semibold text-[#f2f3f5]">
                            Scénario
                        </h2>
                        <p className="mb-4 mt-1 text-sm text-[#949ba4]">
                            Quand une issue est ouverte, la suite dépend de son label.
                        </p>

                        <div className={`${panelClass} p-5 sm:p-6`}>
                            <ol className="relative space-y-7 border-l border-[#4e5058] pl-6">
                                <li className="relative">
                                    <span
                                        className="absolute -left-[29.5px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#00a8fc] ring-4 ring-[#2b2d31]"
                                        aria-hidden="true"
                                    />
                                    <Action service="GitHub" title="Une issue est ouverte">
                                        <span className={repository ? '' : 'text-[#949ba4]'}>
                                            {repository || 'Dépôt à renseigner'}
                                        </span>
                                    </Action>
                                </li>

                                <li className="relative">
                                    <span
                                        className="absolute -left-[29.5px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#f0b232] ring-4 ring-[#2b2d31]"
                                        aria-hidden="true"
                                    />
                                    <p className="text-sm font-medium text-[#f2f3f5]">
                                        L’issue comporte le label{' '}
                                        <span className="ml-1 rounded-sm bg-[#f0b232]/15 px-1.5 py-0.5 text-[#f0b232]">
                                            bug
                                        </span>
                                    </p>
                                </li>

                                <li className="relative">
                                    <span
                                        className="absolute -left-[29.5px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#4e5058] ring-4 ring-[#2b2d31]"
                                        aria-hidden="true"
                                    />
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <div className="rounded border-l-2 border-[#5865f2] bg-[#1e1f22] p-4">
                                            <p className="mb-4 text-sm font-semibold text-[#f2f3f5]">
                                                Si le label bug est présent
                                            </p>
                                            <div className="space-y-4">
                                                <Action
                                                    service="Discord"
                                                    title={`Publier dans #${discordChannel || 'salon'}`}
                                                >
                                                    <code className="block break-words rounded-sm bg-[#2b2d31] px-2 py-1 font-mono text-xs text-[#dbdee1]">
                                                        Nouveau bug : {'{{ trigger.title }}'}
                                                    </code>
                                                </Action>
                                                <Action service="GitHub" title="Commenter l’issue">
                                                    « Merci, on regarde »
                                                </Action>
                                            </div>
                                        </div>

                                        <div className="rounded border-l-2 border-[#23a559] bg-[#1e1f22] p-4">
                                            <p className="mb-4 text-sm font-semibold text-[#f2f3f5]">
                                                Sinon
                                            </p>
                                            <Action service="Client web" title="Ajouter le label triage">
                                                Ajouté uniquement dans l’aperçu du client web, sans modifier
                                                le dépôt GitHub.
                                            </Action>
                                        </div>
                                    </div>
                                </li>
                            </ol>
                        </div>
                    </section>
                </form>

                <section aria-labelledby="preview-title" className="mt-10">
                    <h2 id="preview-title" className="text-base font-semibold text-[#f2f3f5]">
                        Tester le scénario
                    </h2>
                    <p className="mb-4 mt-1 max-w-2xl text-sm leading-6 text-[#949ba4]">
                        Essaie un titre et des labels pour vérifier la logique dans le
                        navigateur. Les réactions Discord et GitHub ne sont pas exécutées.
                    </p>

                    <div className={panelClass}>
                        <div className="grid gap-4 p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
                            <div className="flex flex-col gap-2">
                                <label htmlFor="issue-title" className="text-sm font-medium text-[#f2f3f5]">
                                    Titre de l’issue
                                </label>
                                <input
                                    id="issue-title"
                                    value={issueTitle}
                                    onChange={(event) => {
                                        setIssueTitle(event.target.value)
                                        setPreview(null)
                                    }}
                                    className={inputClass}
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <label htmlFor="issue-labels" className="text-sm font-medium text-[#f2f3f5]">
                                    Labels, séparés par des virgules
                                </label>
                                <input
                                    id="issue-labels"
                                    value={issueLabels}
                                    onChange={(event) => {
                                        setIssueLabels(event.target.value)
                                        setPreview(null)
                                    }}
                                    placeholder="bug, urgent"
                                    className={inputClass}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={simulateIssue}
                                className={`rounded bg-[#4e5058] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#6d6f78] ${focusRing}`}
                            >
                                Simuler
                            </button>
                        </div>

                        {preview && (
                            <div className="border-t border-[#3f4147] p-5" aria-live="polite">
                                {preview.kind === 'bug' ? (
                                    <>
                                        <p className="text-sm font-semibold text-[#f2f3f5]">
                                            Branche « bug »
                                        </p>
                                        <p className="mt-0.5 text-sm text-[#949ba4]">
                                            Issue : {preview.title}
                                        </p>
                                        <div className="mt-4 space-y-4">
                                            <Action
                                                service="Discord"
                                                title={`Message dans #${discordChannel || 'salon'}`}
                                            >
                                                {preview.message}
                                            </Action>
                                            <Action service="GitHub" title="Commentaire">
                                                Merci, on regarde
                                            </Action>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <p className="text-sm font-semibold text-[#f2f3f5]">
                                            Branche « sans bug »
                                        </p>
                                        <p className="mt-0.5 text-sm text-[#949ba4]">
                                            Labels dans le client web
                                        </p>
                                        <div className="mt-4">
                                            <Action service="Client web" title="Labels de l’issue">
                                                <span className="flex flex-wrap gap-1.5">
                                                    {(preview.labels.length > 0 ? preview.labels : ['triage']).map(
                                                        (label) => (
                                                            <span
                                                                key={label}
                                                                className="rounded-sm bg-[#1e1f22] px-2 py-0.5 text-[#dbdee1]"
                                                            >
                                                                {label}
                                                            </span>
                                                        ),
                                                    )}
                                                </span>
                                            </Action>
                                        </div>
                                        <p className="mt-4 text-xs text-[#949ba4]">
                                            Cette simulation ne modifie pas l’issue GitHub.
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                <p className="mt-10 max-w-2xl text-xs leading-5 text-[#949ba4]">
                    Démonstration côté client uniquement : le serveur ne propose pas encore
                    d’API pour enregistrer ou exécuter des workflows.
                </p>
            </main>
        </div>
    )
}

export default Home
