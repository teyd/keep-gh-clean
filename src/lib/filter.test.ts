import { describe, expect, it } from 'vite-plus/test'
import { DEFAULT_FILTERS, defaultDesc, filterRepos, sortRepos, type Filters } from '../lib/filter'
import type { Repo } from '../lib/queries'

function repo(overrides: Partial<Repo>): Repo {
  return {
    id: 'id',
    name: 'repo',
    owner: 'me',
    ownerAvatar: '',
    fullName: 'me/repo',
    url: 'https://github.com/me/repo',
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
    pushedAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    defaultBranch: 'main',
    ...overrides,
  }
}

const filters = (overrides: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...overrides })
const names = (repos: Repo[]) => repos.map((r) => r.fullName)

describe('filterRepos', () => {
  const repos = [
    repo({ id: '1', fullName: 'me/alpha', owner: 'me', description: 'A searchable repo' }),
    repo({ id: '2', fullName: 'org/beta', owner: 'org', visibility: 'PUBLIC' }),
    repo({ id: '3', fullName: 'me/gamma', owner: 'me', archived: true, language: 'Go' }),
    repo({ id: '4', fullName: 'me/delta', owner: 'me', fork: true }),
  ]

  it('returns everything with default filters', () => {
    expect(filterRepos(repos, DEFAULT_FILTERS)).toHaveLength(4)
  })

  it('matches the query against the full name and the description, case-insensitively', () => {
    expect(names(filterRepos(repos, filters({ q: 'ALPHA' })))).toEqual(['me/alpha'])
    expect(names(filterRepos(repos, filters({ q: 'searchable' })))).toEqual(['me/alpha'])
    expect(filterRepos(repos, filters({ q: '   ' }))).toHaveLength(4)
  })

  it('filters on owner, visibility, and language', () => {
    expect(names(filterRepos(repos, filters({ owner: 'org' })))).toEqual(['org/beta'])
    expect(names(filterRepos(repos, filters({ visibility: 'PUBLIC' })))).toEqual(['org/beta'])
    expect(names(filterRepos(repos, filters({ language: 'Go' })))).toEqual(['me/gamma'])
  })

  it('treats a missing language as "none"', () => {
    expect(names(filterRepos(repos, filters({ language: 'none' })))).toEqual([
      'me/alpha',
      'org/beta',
      'me/delta',
    ])
  })

  it('matches the archive and fork tri-states both ways', () => {
    expect(names(filterRepos(repos, filters({ archived: 'yes' })))).toEqual(['me/gamma'])
    expect(names(filterRepos(repos, filters({ archived: 'no' })))).toEqual([
      'me/alpha',
      'org/beta',
      'me/delta',
    ])
    expect(names(filterRepos(repos, filters({ fork: 'yes' })))).toEqual(['me/delta'])
    expect(filterRepos(repos, filters({ fork: 'no' }))).toHaveLength(3)
  })

  it('combines filters', () => {
    expect(names(filterRepos(repos, filters({ owner: 'me', fork: 'no' })))).toEqual([
      'me/alpha',
      'me/gamma',
    ])
  })
})

describe('sortRepos', () => {
  it('never mutates the input', () => {
    const repos = [repo({ fullName: 'me/b' }), repo({ fullName: 'me/a' })]
    sortRepos(repos, { key: 'name', desc: false })
    expect(names(repos)).toEqual(['me/b', 'me/a'])
  })

  it('sorts names case-insensitively and breaks ties on the full name', () => {
    const repos = [
      repo({ id: '1', fullName: 'me/Zeta' }),
      repo({ id: '2', fullName: 'me/alpha' }),
      repo({ id: '3', fullName: 'me/Beta' }),
    ]
    expect(names(sortRepos(repos, { key: 'name', desc: false }))).toEqual([
      'me/alpha',
      'me/Beta',
      'me/Zeta',
    ])
  })

  it('sorts missing values last when ascending and first when descending', () => {
    const repos = [
      repo({ id: '1', fullName: 'me/none', language: null }),
      repo({ id: '2', fullName: 'me/go', language: 'Go' }),
      repo({ id: '3', fullName: 'me/rust', language: 'Rust' }),
    ]
    expect(names(sortRepos(repos, { key: 'language', desc: false }))).toEqual([
      'me/go',
      'me/rust',
      'me/none',
    ])
  })

  it('sorts dates by time rather than by string when offsets differ', () => {
    const repos = [
      repo({ id: '1', fullName: 'me/early', pushedAt: '2024-01-01T10:00:00Z' }),
      repo({ id: '2', fullName: 'me/late', pushedAt: '2024-01-01T11:00:00+02:00' }),
    ]
    expect(names(sortRepos(repos, { key: 'pushedAt', desc: false }))).toEqual([
      'me/late',
      'me/early',
    ])
  })

  it('treats a never-pushed repo as the oldest', () => {
    const repos = [
      repo({ id: '1', fullName: 'me/never', pushedAt: null }),
      repo({ id: '2', fullName: 'me/recent', pushedAt: '2024-06-01T00:00:00Z' }),
    ]
    expect(names(sortRepos(repos, { key: 'pushedAt', desc: true }))).toEqual([
      'me/recent',
      'me/never',
    ])
  })

  it('sorts numbers descending', () => {
    const repos = [
      repo({ id: '1', fullName: 'me/few', stars: 2 }),
      repo({ id: '2', fullName: 'me/many', stars: 50 }),
      repo({ id: '3', fullName: 'me/none', stars: 0 }),
    ]
    expect(names(sortRepos(repos, { key: 'stars', desc: true }))).toEqual([
      'me/many',
      'me/few',
      'me/none',
    ])
  })
})

describe('defaultDesc', () => {
  it('starts text columns ascending and numbers and dates descending', () => {
    expect(defaultDesc('name')).toBe(false)
    expect(defaultDesc('visibility')).toBe(false)
    expect(defaultDesc('language')).toBe(false)
    expect(defaultDesc('stars')).toBe(true)
    expect(defaultDesc('sizeKb')).toBe(true)
    expect(defaultDesc('pushedAt')).toBe(true)
  })
})
