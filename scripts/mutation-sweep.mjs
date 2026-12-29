#!/usr/bin/env node
/**
 * Stryker-lite:机械变异扫描器
 * 对目标文件应用语法级变异,每个变异体跑对应测试文件,记录杀死/存活。
 *
 * 用法:node scripts/mutation-sweep.mjs [--files src/api/taskApi.js,src/api/crud.js]
 * 默认扫描 src/api/*.js src/storage/*.js src/components/*.ts,src/components/*.js
 */
import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { execFileSync } from 'child_process'
import { join, basename } from 'path'

const ROOT = new URL('..', import.meta.url).pathname
const TEST_MAP = {
  'src/api/': (f) => `tests/api/${basename(f, '.js')}.test.js`,
  'src/storage/': (f) => ['tests/storage/localDriver.test.js', 'tests/storage/httpDriver.test.js', 'tests/storage/driverSwitch.test.js'],
  'src/components/': (f) => `tests/components/${basename(f).replace(/\.(ts|js)$/, '.test.ts')}`
}

const MUTANTS = [
  { name: '===→!==', find: /===/g, replace: '!==', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '!==→===', find: /!==/g, replace: '===', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '>=→>', find: />=/g, replace: '>', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '<=→<', find: /<=/g, replace: '<', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '&&→||', find: /&&/g, replace: '||', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '||→&&', find: /\|\|/g, replace: '&&', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: '+1→-1', find: /\+ 1/g, replace: '- 1', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
  { name: 'true→false', find: /\btrue\b/g, replace: 'false', skip: /'(.*?)'|"(.*?)"|`|^\s*\/\/|^\s*\*/ },
]

const args = process.argv.slice(2)
const filesArg = args.find(a => a.startsWith('--files='))
const targetFiles = filesArg
  ? filesArg.slice(8).split(',')
  : [
      ...readdirSync(join(ROOT, 'src/api')).filter(f => f.endsWith('.js')).map(f => `src/api/${f}`),
      ...readdirSync(join(ROOT, 'src/storage')).filter(f => f.endsWith('.js')).map(f => `src/storage/${f}`),
      ...readdirSync(join(ROOT, 'src/components')).filter(f => /\.(ts|js)$/.test(f)).map(f => `src/components/${f}`)
    ]

function relatedTests(file) {
  for (const [prefix, fn] of Object.entries(TEST_MAP)) {
    if (file.startsWith(prefix)) return [].concat(fn(file))
  }
  return []
}

function applyMutant(content, mutant) {
  return content.split('\n').map(line => {
    if (mutant.skip.test(line)) return line
    return line.replace(mutant.find, mutant.replace)
  }).join('\n')
}

const results = []
for (const file of targetFiles) {
  const path = join(ROOT, file)
  const original = readFileSync(path, 'utf8')
  const tests = relatedTests(file).filter(t => {
    try { readFileSync(join(ROOT, t)); return true } catch { return false }
  })
  if (!tests.length) { results.push({ file, mutant: '-', status: 'SKIP_NO_TEST' }); continue }

  for (const mutant of MUTANTS) {
    const mutated = applyMutant(original, mutant)
    if (mutated === original) continue
    writeFileSync(path, mutated)
    try {
      execFileSync('npx', ['vitest', 'run', ...tests, '--reporter=basic'], {
        cwd: ROOT, stdio: 'pipe', timeout: 120_000
      })
      results.push({ file, mutant: mutant.name, status: 'SURVIVED' })
    } catch {
      results.push({ file, mutant: mutant.name, status: 'KILLED' })
    } finally {
      writeFileSync(path, original)
    }
  }
}

const killed = results.filter(r => r.status === 'KILLED')
const survived = results.filter(r => r.status === 'SURVIVED')
console.log(`\n=== 变异扫描报告 ===`)
console.log(`文件数: ${targetFiles.length}, 变异体: ${killed.length + survived.length}`)
console.log(`被杀: ${killed.length}, 存活: ${survived.length}, 杀死率: ${(killed.length / (killed.length + survived.length) * 100).toFixed(1)}%`)
if (survived.length) {
  console.log(`\n存活变异(测试盲区):`)
  for (const s of survived) console.log(`  ${s.file} [${s.mutant}]`)
}
