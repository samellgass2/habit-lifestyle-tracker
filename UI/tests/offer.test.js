import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendOffer } from '../src/lib/offer.js'

const offer = { type: 'habit', recipient_user_id: 4 }

test('the hosted sender requires a matching receipt and does not repeat uncertain writes', async () => {
  for (const reply of [
    { status: 504 }, { status: 408 }, new TypeError('Offline'), null,
    { pending: { id: 1, user_id: 4, type: 'reward' } },
    { pending: { id: 1, user_id: 9, type: 'habit' } },
  ]) {
    let calls = 0
    const api = {
      async createPendingAction(body) {
        calls++
        assert.equal(body, offer)
        if (reply?.status || reply instanceof Error) throw reply
        return reply
      },
    }
    assert.equal(await sendOffer(api, offer), false)
    assert.equal(calls, 1)
  }
})

test('a definite refusal remains editable and a legacy receipt is enough', async () => {
  const denied = Object.assign(new Error('Not friends'), { status: 403 })
  await assert.rejects(sendOffer({ createPendingAction: async () => { throw denied } }, offer), denied)
  const reply = { pending: { id: 7, type: 'habit', user_id: 4 } }
  assert.equal(await sendOffer({ createPendingAction: async () => reply }, offer), true)
})
