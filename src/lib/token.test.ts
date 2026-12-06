import { describe, expect, it } from 'vite-plus/test'
import { capabilities } from '../lib/token'

describe('capabilities', () => {
  it('allows everything for a fine-grained token, which reports no scopes', () => {
    expect(capabilities(null)).toEqual({
      privateRepos: true,
      admin: true,
      delete: true,
      orgs: true,
    })
  })

  it('grants admin through either repo scope', () => {
    expect(capabilities(['repo']).admin).toBe(true)
    expect(capabilities(['public_repo']).admin).toBe(true)
    expect(capabilities(['read:org']).admin).toBe(false)
  })

  it('requires delete_repo to delete', () => {
    expect(capabilities(['repo']).delete).toBe(false)
    expect(capabilities(['repo', 'delete_repo']).delete).toBe(true)
  })

  it('accepts any of the org scopes', () => {
    expect(capabilities(['read:org']).orgs).toBe(true)
    expect(capabilities(['write:org']).orgs).toBe(true)
    expect(capabilities(['admin:org']).orgs).toBe(true)
    expect(capabilities(['repo']).orgs).toBe(false)
  })

  it('grants nothing for an empty scope list', () => {
    expect(capabilities([])).toEqual({
      privateRepos: false,
      admin: false,
      delete: false,
      orgs: false,
    })
  })
})
