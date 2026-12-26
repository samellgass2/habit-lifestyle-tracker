import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readDay, saveDay } from '../src/dayLog.js'

const day = '2026-11-01'
const revision = 'a'.repeat(64) + '.' + 'b'.repeat(64)
const reflection = {
  id: 3, day_local: day, summary: 'Lake', highs: null, lows: null,
  mood: 8, buffalos: 'An owl', gratitude: 'One morning',
}

function fixture(...reads) {
  const calls = []
  return {
    async getDayLog(d) {
      assert.equal(d, day)
      const item = reads.shift()
      if (item instanceof Error) throw item
      return item
    },
    async createDayLog(body) { calls.push(body); return { created: false } },
    calls,
  }
}

test('a current response preserves one line and submits the read revision', async () => {
  const api = fixture({ found: true, reflection, revision })
  const snapshot = await readDay(api, day)
  assert.deepEqual(snapshot.entry.gratitude, ['One morning'])
  await saveDay(api, snapshot, { ...snapshot.entry, summary: 'Changed' })
  assert.deepEqual(api.calls, [{ ...snapshot.entry, summary: 'Changed', day, if_revision: revision }])
})

test('legacy saves recheck the day, preserve null mood and never rescale values', async () => {
  for (const mood of [null, 1, 3, 5, 8, 10]) {
    const row = { ...reflection, mood, gratitude: ['One', 'Two', 'Three', 'Four', 'Five'] }
    const first = { found: true, reflection: row }
    const api = fixture(first, first)
    const snapshot = await readDay(api, day)
    await saveDay(api, snapshot, snapshot.entry)
    assert.equal(api.calls[0].mood, mood)
    assert.deepEqual(api.calls[0].gratitude, row.gratitude)
    assert.ok(!('if_revision' in api.calls[0]))
  }
})

test('a newly upgraded server protects an originally missing entry', async () => {
  const missing = data => Object.assign(new Error(), { status: 404, data: { found: false, ...data } })
  const api = fixture(missing(), missing({ revision }))
  const snapshot = await readDay(api, day)
  await saveDay(api, snapshot, { summary: 'First' })
  assert.equal(api.calls[0].if_revision, revision)
})

test('changed legacy entries, access failures and invalid responses never lead to a write', async () => {
  for (const reply of [
    Object.assign(new Error(), { status: 403 }),
    Object.assign(new Error(), { status: 404, data: {} }),
    { found: true, reflection, revision: null },
    { found: true, reflection: { ...reflection, day_local: '2026-11-02' } },
    { found: true, reflection: { ...reflection, gratitude: [{}] } },
    { found: true, reflection: { ...reflection, buffalos: 'Edited elsewhere' } },
  ]) {
    const api = fixture({ found: true, reflection }, reply)
    const snapshot = await readDay(api, day)
    await assert.rejects(saveDay(api, snapshot, { summary: 'Draft' }))
    assert.deepEqual(api.calls, [])
  }
})
