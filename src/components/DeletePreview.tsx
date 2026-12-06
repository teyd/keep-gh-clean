import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSession } from '../lib/session'
import { fetchDeletePreviews, type DeletePreview, type Repo } from '../lib/queries'
import { formatCount, formatSize } from '../lib/format'

const th = 'px-2 py-1.5 text-right font-medium first:pl-3'
const td = 'px-2 py-1.5 text-right tabular-nums first:pl-3 first:text-left'

function Row({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div title={title}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-0.5 text-sm tabular-nums">{value}</dd>
    </div>
  )
}

function Summary({
  previews,
  missing,
  count,
}: {
  previews: DeletePreview[]
  missing: number
  count: number
}) {
  const total = (pick: (p: DeletePreview) => number) =>
    previews.reduce((sum, p) => sum + pick(p), 0)
  const anyForkWithStars = previews.some((p) => p.fork && p.stars > 0)
  const one = count === 1

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        This permanently deletes {one ? 'the repository' : 'these repositories'} and everything in{' '}
        {one ? 'it' : 'them'}. It cannot be undone.
        {missing > 0 && ` ${missing} could not be inspected and will be deleted without a preview.`}
      </p>
      <dl className="grid grid-cols-2 gap-3 rounded-md border border-zinc-200 p-3 sm:grid-cols-4 dark:border-zinc-700">
        <Row label="Commits" value={formatCount(total((p) => p.commits))} />
        <Row label="Open issues" value={formatCount(total((p) => p.openIssues))} />
        <Row label="Open pull requests" value={formatCount(total((p) => p.openPullRequests))} />
        <Row label="Releases" value={formatCount(total((p) => p.releases))} />
        <Row label="Stars" value={formatCount(total((p) => p.stars))} />
        <Row label="Forks" value={formatCount(total((p) => p.forks))} />
        <Row label="Watchers" value={formatCount(total((p) => p.watchers))} />
        <Row label="Size" value={formatSize(total((p) => p.sizeKb))} />
      </dl>
      {anyForkWithStars && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          Some are forks with stars of their own, which people will lose access to.
        </p>
      )}
      <p className="text-xs text-zinc-500">
        Stars and watchers on forks of {one ? 'this repository' : 'these repositories'} stay with
        the fork; local clones keep working but can no longer push.
      </p>
    </div>
  )
}

function RepoTable({ previews }: { previews: DeletePreview[] }) {
  return (
    <div className="max-h-64 overflow-auto rounded-md border border-zinc-200 dark:border-zinc-700">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-zinc-50 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          <tr>
            <th className={th}>Repository</th>
            <th className={th}>Commits</th>
            <th className={th}>Issues</th>
            <th className={th}>PRs</th>
            <th className={th}>Releases</th>
            <th className={th}>Stars</th>
            <th className={th}>Size</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {previews.map((p) => (
            <tr key={p.fullName}>
              <td className={`${td} font-medium`}>
                {p.fullName}
                {p.archived && <span className="ml-1 text-zinc-500">(archived)</span>}
              </td>
              <td className={td}>{formatCount(p.commits)}</td>
              <td className={td}>{formatCount(p.openIssues)}</td>
              <td className={td}>{formatCount(p.openPullRequests)}</td>
              <td className={td}>{formatCount(p.releases)}</td>
              <td className={td}>{formatCount(p.stars)}</td>
              <td className={td}>{formatSize(p.sizeKb)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const confirmText = (repos: Repo[]) =>
  repos.length === 1 ? repos[0].fullName : `delete ${repos.length} repos`

/**
 * Loads what deleting `repos` would destroy before asking for confirmation, so a
 * delete can't be confirmed without seeing the issues, PRs and stars it takes with it.
 */
export function DeletePreviewDialog({
  repos,
  onClose,
}: {
  repos: Repo[] | null
  onClose: (confirmed: boolean) => void
}) {
  const { gh } = useSession()
  const ref = useRef<HTMLDialogElement>(null)
  const [typed, setTyped] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ['delete-preview', repos?.map((r) => r.fullName)],
    queryFn: () => fetchDeletePreviews(gh, repos ?? []),
    enabled: repos !== null,
    staleTime: 60_000,
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (repos && !dialog.open) {
      setTyped('')
      setAcknowledged(false)
      dialog.showModal()
    } else if (!repos && dialog.open) {
      dialog.close()
    }
  }, [repos])

  const expected = repos ? confirmText(repos) : ''
  const loaded = !isPending && !isFetching
  const ready = loaded && !error && acknowledged && typed === expected
  const previews = repos ? repos.flatMap((r) => data?.get(r.fullName) ?? []) : []
  const missing = repos ? repos.length - previews.length : 0

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose(false)
      }}
      className="m-auto w-full max-w-2xl rounded-lg border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      {repos && (
        <form
          method="dialog"
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (ready) onClose(true)
          }}
        >
          <h2 className="text-lg font-semibold">
            Delete {repos.length === 1 ? repos[0].fullName : `${repos.length} repositories`}?
          </h2>

          {error ? (
            <div className="space-y-3">
              <p className="text-sm text-red-600">{error.message}</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Try again
              </button>
            </div>
          ) : !loaded ? (
            <p className="text-sm text-zinc-500">
              Inspecting {repos.length === 1 ? 'the repository' : `${repos.length} repositories`}…
            </p>
          ) : (
            <>
              <Summary previews={previews} missing={missing} count={repos.length} />
              {repos.length > 1 && <RepoTable previews={previews} />}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5"
                />
                <span>I understand this cannot be undone.</span>
              </label>
              <label className="block text-sm">
                Type{' '}
                <code className="rounded bg-zinc-100 px-1 font-semibold dark:bg-zinc-800">
                  {expected}
                </code>{' '}
                to confirm
                <input
                  autoFocus
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={!acknowledged}
                  className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onClose(false)}
              className="rounded-md px-3 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!ready}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
            >
              Delete permanently
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}

/** Promise-based wrapper, mirroring `useConfirm`: `if (await confirmDelete(repos)) doIt()`. */
export function useDeleteConfirm() {
  const [state, setState] = useState<{ repos: Repo[]; resolve: (ok: boolean) => void } | null>(null)

  const confirmDelete = (repos: Repo[]) =>
    new Promise<boolean>((resolve) => setState({ repos, resolve }))

  const dialog = (
    <DeletePreviewDialog
      repos={state?.repos ?? null}
      onClose={(ok) => {
        state?.resolve(ok)
        setState(null)
      }}
    />
  )

  return { confirmDelete, dialog }
}
