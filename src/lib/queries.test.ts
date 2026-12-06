import { describe, expect, it } from 'vite-plus/test'
import type { GitHub } from '../lib/github'
import { fetchDeletePreviews, type Repo } from '../lib/queries'

function repo(fullName: string): Repo {
  const [owner, name] = fullName.split('/')
  return {
    id: fullName,
    name,
    owner,
    ownerAvatar: '',
    fullName,
    url: `https://github.com/${fullName}`,
    description: null,
    visibility: 'PRIVATE',
    archived: false,
    fork: false,
    parent: null,
    template: false,
    stars: 0,
    forks: 0,
    language: null,
    languageColor: null,
    sizeKb: 0,
    createdAt: '2024-01-01T00:00:00Z',
    pushedAt: null,
    updatedAt: '2024-01-01T00:00:00Z',
    defaultBranch: 'main',
  }
}

/** A node as GitHub returns it, with every field the preview reads. */
function node(fullName: string) {
  return {
    nameWithOwner: fullName,
    visibility: 'PRIVATE',
    isArchived: false,
    isFork: false,
    diskUsage: 100,
    stargazerCount: 3,
    forkCount: 1,
    watchers: { totalCount: 2 },
    issues: { totalCount: 4 },
    pullRequests: { totalCount: 5 },
    releases: { totalCount: 6 },
    defaultBranchRef: { target: { history: { totalCount: 7 } } },
  }
}

/** Records the queries a fake client is asked to run, answering from `titles`. */
function fakeClient(titles: Set<string>) {
  const calls: { query: string; variables: Record<string, string> }[] = []
  const gh = {
    graphql: async (query: string, variables: Record<string, string>) => {
      calls.push({ query, variables })
      const data: Record<string, unknown> = {}
      for (const key of Object.keys(variables).filter((k) => k.endsWith('owner'))) {
        const alias = key.replace(/owner$/, '')
        const fullName = `${variables[`${alias}owner`]}/${variables[`${alias}name`]}`
        data[alias] = titles.has(fullName) ? node(fullName) : null
      }
      return data
    },
  } as unknown as GitHub
  return { gh, calls }
}

describe('fetchDeletePreviews', () => {
  const names = (n: number, prefix = 'org') =>
    Array.from({ length: n }, (_, i) => `${prefix}/repo-${i}`)

  it('maps the fields it reads and defaults a missing history and size to zero', async () => {
    const { gh } = fakeClient(new Set(['org/one']))
    const previews = await fetchDeletePreviews(gh, [repo('org/one')])
    expect(previews.get('org/one')).toEqual({
      fullName: 'org/one',
      visibility: 'PRIVATE',
      archived: false,
      fork: false,
      commits: 7,
      openIssues: 4,
      openPullRequests: 5,
      releases: 6,
      stars: 3,
      forks: 1,
      watchers: 2,
      sizeKb: 100,
    })
  })

  it('batches 25 repos per request', async () => {
    const all = names(60)
    const { gh, calls } = fakeClient(new Set(all))
    const previews = await fetchDeletePreviews(gh, all.map(repo))
    expect(previews.size).toBe(60)
    expect(calls.map((c) => Object.keys(c.variables).length / 2)).toEqual([25, 25, 10])
  })

  it('aliases each repo into its own variable pair', async () => {
    const { gh, calls } = fakeClient(new Set(['org/a', 'org/b']))
    await fetchDeletePreviews(gh, [repo('org/a'), repo('org/b')])
    expect(calls[0].variables).toMatchObject({
      r0owner: 'org',
      r0name: 'a',
      r1owner: 'org',
      r1name: 'b',
    })
    expect(calls[0].query).toContain('r0: repository(owner: $r0owner, name: $r0name)')
    expect(calls[0].query).toContain('query Preview($r0owner: String!, $r0name: String!')
  })

  it('leaves out repos GitHub returns nothing for', async () => {
    const { gh } = fakeClient(new Set(['org/a']))
    const previews = await fetchDeletePreviews(gh, [repo('org/a'), repo('org/gone')])
    expect([...previews.keys()]).toEqual(['org/a'])
  })

  it('queries nothing when given no repos', async () => {
    const { gh, calls } = fakeClient(new Set())
    const previews = await fetchDeletePreviews(gh, [])
    expect(previews.size).toBe(0)
    expect(calls).toHaveLength(0)
  })

  it('survives a partial GraphQL response', async () => {
    const all = ['org/a', 'org/b']
    const gh = {
      graphql: async (_query: string, variables: Record<string, string>) => ({
        [Object.keys(variables)[0].replace(/owner$/, '')]: node(all[0]),
        [Object.keys(variables)
          .filter((k) => k.endsWith('owner'))[1]
          .replace(/owner$/, '')]: null,
      }),
    } as unknown as GitHub
    const previews = await fetchDeletePreviews(gh, all.map(repo))
    expect([...previews.keys()]).toEqual(['org/a'])
  })
})
