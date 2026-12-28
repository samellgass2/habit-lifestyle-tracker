import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// Compile the four real surfaces for Node, without a dev server or browser.
const root = fileURLToPath(new URL('../', import.meta.url))
const outDir = mkdtempSync(root + 'node_modules/.reward-test-')
after(() => rmSync(outDir, { recursive: true, force: true }))
await build({
  root,
  configFile: false,
  logLevel: 'error',
  esbuild: { jsx: 'automatic' },
  build: {
    ssr: true,
    outDir,
    rollupOptions: {
      input: ['components/RewardCard', 'pages/RewardSettings', 'pages/Inbox', 'pages/SendAction']
        .map(path => root + 'src/' + path + '.jsx'),
      output: { format: 'cjs', entryFileNames: '[name].cjs', chunkFileNames: '[name]-[hash].cjs', exports: 'named' },
    },
  },
})
const require = createRequire(import.meta.url)
const { default: RewardCard } = require(outDir + '/RewardCard.cjs')
const { RewardRow } = require(outDir + '/RewardSettings.cjs')
const { PendingActionCard } = require(outDir + '/Inbox.cjs')
const { PendingCard } = require(outDir + '/SendAction.cjs')
const render = (component, props) => renderToStaticMarkup(createElement(component, props))
const reward = { id: 5, name: 'Tea', type: 'reward', cost_points: null }

test('a missing cost leaves the reward and its repair field visible without a purchase or save', () => {
  const card = render(RewardCard, { reward, balance: 500 })
  assert.match(card, /Invalid cost/)
  assert.doesNotMatch(card, /Purchase/)
  const row = render(RewardRow, { r: reward })
  assert.match(row, /Invalid cost/)
  assert.doesNotMatch(row, /value="null"/)
  assert.match(row, /<button[^>]*disabled[^>]*>Save<\/button>/)
})

test('an invalid shared reward can be rejected and is marked on both sides', () => {
  const inbox = render(PendingActionCard, { item: reward })
  assert.match(inbox, /Invalid cost/)
  assert.match(inbox, /<button[^>]*disabled[^>]*>Accept<\/button>/)
  assert.match(inbox, /<button(?![^>]*disabled)[^>]*>Reject<\/button>/)
  assert.match(render(PendingCard, { item: reward }), /Invalid cost/)
})

test('ordinary reward prices still render and allow purchase and acceptance', () => {
  const item = { ...reward, cost_points: 125.5 }
  const card = render(RewardCard, { reward: item, balance: 500 })
  assert.match(card, /125\.5 pts/)
  assert.match(card, /Purchase/)
  assert.match(render(PendingActionCard, { item }), /<button(?![^>]*disabled)[^>]*>Accept<\/button>/)
  assert.match(render(PendingCard, { item }), /125\.5 pts/)
})
