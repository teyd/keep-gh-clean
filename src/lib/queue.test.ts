import { describe, expect, it } from 'vite-plus/test'
import { runQueue } from '../lib/queue'

describe('runQueue', () => {
  it('runs every item and reports each as settled', async () => {
    const seen: number[] = []
    const results = await runQueue([1, 2, 3], 2, async (n) => {
      seen.push(n)
    })
    expect(new Set(seen)).toEqual(new Set([1, 2, 3]))
    expect(results.every((r) => r.ok)).toBe(true)
    expect(results).toHaveLength(3)
  })

  it('never rejects, recording failures against their own item', async () => {
    const results = await runQueue([1, 2, 3], 2, async (n) => {
      if (n === 2) throw new Error(`item ${n}`)
    })
    const failed = results.filter((r) => !r.ok)
    expect(failed).toHaveLength(1)
    expect(failed[0].item).toBe(2)
    expect(failed[0].ok === false && failed[0].error).toBeInstanceOf(Error)
    expect(results.filter((r) => r.ok)).toHaveLength(2)
  })

  it('keeps going after a failure', async () => {
    const seen: number[] = []
    await runQueue([1, 2, 3, 4], 1, async (n) => {
      seen.push(n)
      if (n === 1) throw new Error('boom')
    })
    expect(seen).toEqual([1, 2, 3, 4])
  })

  it('never runs more than the concurrency limit at once', async () => {
    let inFlight = 0
    let peak = 0
    await runQueue(
      Array.from({ length: 20 }, (_, i) => i),
      3,
      async () => {
        inFlight += 1
        peak = Math.max(peak, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 1))
        inFlight -= 1
      },
    )
    expect(peak).toBe(3)
  })

  it('never runs more items at once than exist', async () => {
    let inFlight = 0
    let peak = 0
    await runQueue([1, 2], 10, async () => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 1))
      inFlight -= 1
    })
    expect(peak).toBe(2)
  })

  it('reports progress with a running count', async () => {
    const done: number[] = []
    await runQueue(
      [1, 2, 3],
      1,
      async () => {},
      (result, count) => {
        expect(result.item).toBe(count)
        done.push(count)
      },
    )
    expect(done).toEqual([1, 2, 3])
  })

  it('handles an empty list', async () => {
    let calls = 0
    const results = await runQueue([], 3, async () => {
      calls += 1
    })
    expect(results).toEqual([])
    expect(calls).toBe(0)
  })

  it('reports results in completion order, not input order', async () => {
    const results = await runQueue([1, 2, 3], 3, async (n) => {
      await new Promise((resolve) => setTimeout(resolve, (4 - n) * 10))
    })
    expect(results.map((r) => r.item)).toEqual([3, 2, 1])
  })
})
