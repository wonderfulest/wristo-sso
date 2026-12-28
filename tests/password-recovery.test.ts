import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { recoveryContext, saveRecoveryContext, clearRecoveryContext } from '../src/utils/passwordRecovery.ts'

const legacy = 'wristo:password-recovery'
const first = 'a'.repeat(64)
const second = 'b'.repeat(64)
const route = (state: string) => ({
  params: { lang: 'en' },
  query: { client: 'store', state, email: 'fixture@example.test', token: 'do-not-save', next: ['duplicate', 'other'] },
}) as unknown as Parameters<typeof saveRecoveryContext>[1]
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const entries = new Map<string, string>()

beforeEach(() => {
  entries.clear()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return entries.size },
    key: (i: number) => Array.from(entries.keys())[i] ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    getItem: (key: string) => entries.get(key) ?? null,
    removeItem: (key: string) => entries.delete(key),
  } })
})
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else Reflect.deleteProperty(globalThis, 'localStorage')
})

test('two outstanding requests keep separate return routes, without account data', () => {
  saveRecoveryContext(first, route('one'))
  saveRecoveryContext(second, route('two'))
  assert.deepEqual(recoveryContext(first), { locale: 'en', query: { client: 'store', state: 'one' } })
  assert.equal(recoveryContext(second).query.state, 'two')
  assert.doesNotMatch([...entries.values()].join(''), /fixture@|do-not-save|duplicate/)
  clearRecoveryContext(first)
  assert.deepEqual(recoveryContext(first), { query: {} })
  assert.equal(recoveryContext(second).query.state, 'two')
})

test('legacy context survives another request and only its matching link can clear it', () => {
  entries.set(legacy, JSON.stringify({ flowId: first, locale: 'de', query: { state: 'old', token: 'ignore' }, expiresAt: Date.now() + 300_000 }))
  saveRecoveryContext(second, route('new'))
  clearRecoveryContext(second)
  assert.deepEqual(recoveryContext(first), {locale: 'de', query: { state: 'old' }})
  clearRecoveryContext(first)
  assert.equal(entries.has(legacy), false)
})

test('storage stays bounded, prunes expired flows and leaves unrelated keys alone', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  entries.set('token', 'unrelated')
  for (let n = 0; n < 8; n++) {
    t.mock.timers.tick(10)
    saveRecoveryContext(n.toString().repeat(64), route(String(n)))
  }
  assert.equal(entries.size, 5)
  assert.equal(recoveryContext('0'.repeat(64)).query.state, undefined)
  assert.equal(recoveryContext('7'.repeat(64)).query.state, '7')
  t.mock.timers.tick(1_800_001)
  assert.deepEqual(recoveryContext('7'.repeat(64)), { query: {} })
  saveRecoveryContext(first, route('latest'))
  assert.equal(entries.size, 2)
  assert.equal(entries.get('token'), 'unrelated')
})

test('invalid, malformed, blocked storage or duplicate flow parameters use the normal sign in', () => {
  entries.set(legacy, '{')
  assert.deepEqual(recoveryContext(first), { query: {} })
  saveRecoveryContext('wrong', route('invalid'))
  assert.deepEqual(recoveryContext('wrong'), { query: {} })
  assert.deepEqual(recoveryContext([first, first]), { query: {} })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('unavailable') } })
  saveRecoveryContext(first, route('blocked'))
  assert.deepEqual(recoveryContext(first), { query: {} })
  clearRecoveryContext(first)
})
