import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import ts from 'typescript'
const challenge = '7UImt-33V5AYkZKihFsphsNiNlyCpgpjrBcU5BdfJpY'
const state = 'a'.repeat(64)
const target = 'https://studio.wristo.io/auth/callback'
const transpile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
async function loadApi(calls) {
  const source = await readFile(new URL('../src/api/auth.ts', import.meta.url), 'utf8')
  const exports = {}
  vm.runInNewContext(transpile(source), { exports, require: () => ({ default: {
    post: async (...args) => { calls.push(args); return { code: 0, data: 'authorization-code' } },
  } }) })
  return exports
}
test('SSO API forwards challenge for token and cookie sessions and retains legacy calls', async () => {
  const calls = []
  const { ssoLogin } = await loadApi(calls)
  for (const token of ['test-token', undefined]) {
    await ssoLogin('studio', target, token, challenge)
    const [path, body, config] = calls.at(-1)
    assert.equal(path, '/sso/login')
    assert.equal(body.codeChallenge, challenge)
    assert.equal(config?.headers.Authorization, token ? `Bearer ${token}` : undefined)
  }
  await ssoLogin('store', 'https://www.wristo.io/auth/callback')
  assert.equal(calls.at(-1)[1].codeChallenge, undefined)
})
async function pageFunction(page, name, context) {
  const source = await readFile(new URL(`../src/views/${page}.vue`, import.meta.url), 'utf8')
  const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const ast = ts.createSourceFile('page.ts', script, ts.ScriptTarget.Latest, true)
  const node = ast.statements.find(node => node.name?.text === name ||
    (ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.text === name)))
  assert.ok(node, `Missing ${name}`)
  return vm.runInNewContext(transpile(node.getText(ast)).replaceAll('import.meta.env', '{}') + `\n${name}`, context)
}
async function loginQuery(path, query) {
  const source = await readFile(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  const exports = {}
  vm.runInNewContext(transpile(source), {
    exports, require: name => {
      if (name === 'vue-router') return {
        createRouter: options => ({ ...options, beforeEach() {} }),
        createWebHistory: () => ({}),
      }
      if (name === '@/store/locale') return { SUPPORTED_LOCALES: ['en', 'fr'] }
      if (name === '@/config/region') return { isChinaSso: false }
      throw new Error('Unexpected import ' + name)
    },
  })
  const route = exports.default.routes.find(route => route.path === path)
  const result = route.redirect({ query, params: { lang: 'fr' } })
  assert.equal(result.path, path.startsWith('/:lang') ? '/fr/auth' : '/auth')
  assert.deepEqual({ ...result.query }, path.endsWith('/register') ? { ...query, mode: 'signup' } : query)
  return result.query
}

for (const path of ['/login', '/:lang(en|fr)/login', '/register', '/:lang(en|fr)/register']) {
  test(`${path} forwards state, challenge and next through Auth to the client`, async () => {
    const calls = []
    const api = await loadApi(calls)
    const query = await loginQuery(path, {
      state, code_challenge: challenge, code_challenge_method: 'S256', client: 'studio',
      next: '/designs/new-projects', redirect_uri: target,
    })
    const context = {
      exports: {}, URL, window: { location: { origin: 'https://sso.wristo.io', href: '' } },
      route: { query },
      redirectUri: { value: query.redirect_uri }, clientId: { value: query.client },
      nextPath: { value: query.next }, ...api,
      ElMessage: { error: msg => { throw new Error(msg) } },
      t: value => value, translateApiMessage: value => value, console,
    }
    const fn = await pageFunction('Auth', 'handleSsoRedirect', context)
    await fn('test-token', () => true)
    const callback = new URL(context.window.location.href)
    assert.equal(callback.searchParams.get('state'), state)
    assert.equal(callback.searchParams.get('code'), 'authorization-code')
    assert.equal(callback.searchParams.get('next'), '/designs/new-projects')
    assert.equal(calls[0][1].codeChallenge, challenge)
  })
}
