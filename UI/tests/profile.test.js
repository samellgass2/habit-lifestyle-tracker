import assert from 'node:assert/strict'
import { test } from 'node:test'

async function page(t, replies) {
  const { default: api } = await import('../src/api.js?visit=' + encodeURIComponent(t.name))
  const requests = []
  const ended = []
  const previous = { fetch: globalThis.fetch, window: globalThis.window }
  globalThis.window = new EventTarget()
  window.addEventListener('habits-profile-ended', () => ended.push(true))
  globalThis.fetch = async (path, options) => {
    requests.push([path, options])
    return replies.shift()
  }
  t.after(() => Object.assign(globalThis, previous))
  return { api, requests, ended }
}

const me = id => Response.json({ authenticated: true, user: { id } })

test('the first profile binds all later reads, writes and session refreshes', async t => {
  const { api, requests } = await page(t, [me(8), Response.json({}), Response.json({}), me(8)])
  await assert.rejects(api.getRewards(), /profile first/)
  assert.equal(requests.length, 0)
  await api.me()
  await api.getRewards()
  await api.createReward({ name: 'Private' })
  await api.me()
  assert.equal(requests.length, 4)
  assert.equal(requests[0][1].headers['X-Expected-App-Profile'], undefined)
  for (const [url, options] of requests.slice(1)) {
    assert.equal(options.headers['X-Expected-App-Profile'], '8')
    assert.equal(options.cache, 'no-store')
    assert.ok(!url.includes('profile'))
  }
})

test('a changed profile on an older server ends the document without rebinding', async t => {
  const { api, requests, ended } = await page(t, [me(8), me(9)])
  await api.me()
  await assert.rejects(api.me(), /again/)
  await assert.rejects(api.createReward({ name: 'Draft' }), /again/)
  assert.equal(requests.length, 2)
  assert.deepEqual(ended, [true])
})

test('a profile refusal retires outstanding reads and never retries a write', async t => {
  let finish
  const pending = new Promise(resolve => { finish = resolve })
  const refusal = Response.json({ error: 'profile_changed' }, { status: 409 })
  const { api, requests, ended } = await page(t, [me(8), pending, refusal])
  await api.me()
  const old = api.getRewards()
  await assert.rejects(api.createReward({ name: 'Draft' }), /again/)
  finish(Response.json({ rewards: [{ name: 'Previous' }] }))
  await assert.rejects(old, /again/)
  await assert.rejects(api.me(), /again/)
  assert.equal(requests.length, 3)
  assert.deepEqual(ended, [true])
})

test('an unrelated journal conflict keeps the same profile and exposes the conflict', async t => {
  const conflict = Response.json({ error: 'journal_changed' }, { status: 409 })
  const { api, ended } = await page(t, [me(8), conflict, me(8)])
  await api.me()
  await assert.rejects(api.createDayLog({}), { status: 409 })
  assert.equal((await api.me()).user.id, 8)
  assert.deepEqual(ended, [])
})
