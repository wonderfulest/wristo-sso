import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import axios from 'axios'
import ts from 'typescript'

test('automatic Dashboard sign-in uses the shared cookie despite a stale local token', async () => {
  const source = readFileSync(new URL('../src/config/axios.ts', import.meta.url), 'utf8')
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, esModuleInterop: true })
  const out = {}
  const load = name => name === 'axios' ? axios : { registrationSource: () => 'dashboard', BizErrorCode: { SUCCESS: 0 } }
  new Function('exports','require','localStorage','window',js)(out,load,{ getItem: () => 'stale' },{location:{search:''}})
  const client = out.default
  const sent = []
  client.defaults.adapter = async config => {
    assert.equal(config.withCredentials, true)
    sent.push(config.headers.Authorization)
    return {config, status:200, data:{code:0}}
  }
  await client.get('/sso/session')
  await client.post('/sso/login', {})
  await client.post('/sso/login', {}, {headers:{Authorization:'Bearer fresh'}})
  await client.get('/users/me')
  assert.deepEqual(sent, [undefined, undefined, 'Bearer fresh', 'Bearer stale'])
})
