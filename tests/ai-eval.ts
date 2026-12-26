import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
import { cases, fixtures } from './ai-cases.ts'
import type { Choose } from '../server/ai.ts'
import { isDeepStrictEqual } from 'node:util'

const live = process.argv.includes('--live')
const directory = process.env.EVAL_DIRECTORY ?? 'docs/audit'
mkdirSync(directory, { recursive: true })
const path = directory + '/grounding-' + (live ? 'qwen' : 'local')
function report(rows: Result[]) {
  const lines = [
    '# Match AI evaluation',
    '',
    live
      ? 'Qwen via llama.cpp with independent server validation.'
      : 'Deterministic execution with inference disabled.',
    '',
    '| Group | Cases | Passed | Intent | Evidence | Entity | Expected values |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  for (const [name, items] of Object.entries({
    ...Object.groupBy(rows, (r) => r.group),
    Total: rows,
  })) {
    const group = items!
    lines.push(
      '| ' +
        [
          name,
          group.length,
          ...(['pass', 'intent', 'evidence', 'entity', 'value'] as const).map(
            (k) => group.filter((r) => r[k]).length,
          ),
        ].join(' | ') +
        ' |',
    )
  }
  const supported = rows.filter((r) => r.expectedMetric !== 'unsupported')
  const rejected = rows.filter((r) => r.expectedMetric === 'unsupported')
  const model = rows.filter((r) => r.called)
  lines.push(
    '',
    'Supported queries passed ' +
      supported.filter((r) => r.pass).length +
      '/' +
      supported.length +
      '. Correct refusals or clarifications ' +
      rejected.filter((r) => r.pass).length +
      '/' +
      rejected.length +
      '.',
    'Real model classifications attempted ' +
      model.length +
      '. Exact label agreement ' +
      model.filter((r) => r.hint === r.expectedMetric).length +
      '. Successful responses ' +
      model.filter((r) => r.hint).length +
      '.',
    'The intent column measures the final validated plan. A correct answer requires all expected values, identity, pinned sequence and ordered evidence. Refusals require an explanation with no delivery evidence. The provider group injects faults in both modes.',
    '',
  )
  writeFileSync(path + '.md', lines.join('\n'))
  console.log(lines.join('\n'))
}
if (process.argv.includes('--report')) {
  report(JSON.parse(readFileSync(path + '.json', 'utf8')))
  process.exit()
}
const cleanup = await isolated()
const { ask } = await import('../server/ai.ts')
const { db } = await import('../server/db.ts')
const { infer } = await import('../server/inference.ts')
const failures: Choose[] = [
  async () => {
    throw Error('offline')
  },
  async () => {
    throw new DOMException('timeout', 'TimeoutError')
  },
  async () => '{invalid',
  async () => 'unsupported',
  async () => 'Virat Kohli',
  async () => 'wides',
]
async function check(c: (typeof cases)[number]) {
  let called = false,
    hint = ''
  const model: Choose = async (...args) => {
    if (c.failure !== undefined) return failures[c.failure](...args)
    if (!live) throw Error('disabled')
    called = true
    hint = await infer(...args)
    return hint
  }
  const a = await ask(c.fixture, c.question, model)
  const balls = fixtures.get(c.fixture)!
  const evidence =
    a.matchId === c.fixture &&
    a.cycle === 1 &&
    a.asOfSeq === balls.length &&
    isDeepStrictEqual(a.ballIds, c.ids) &&
    isDeepStrictEqual(
      a.balls,
      c.ids.map((id) => balls[id - 1]),
    )
  const intent = a.metric === c.metric
  const entity =
    a.player === c.player && a.team === c.team && (!c.player || a.answer.includes(c.player))
  const value =
    c.metric === 'unsupported'
      ? a.answer.length >= 12 && !/\d/.test(a.answer)
      : c.expected.every((v) =>
          new RegExp(
            '(?<!\\d)' + v.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + (/\d$/.test(v) ? '(?!\\d)' : ''),
          ).test(a.answer),
        )
  return {
    group: c.group,
    fixture: c.fixture,
    question: c.question,
    expectedMetric: c.metric,
    expected: c.expected,
    expectedIds: c.ids,
    metric: a.metric,
    answer: a.answer,
    ballIds: a.ballIds,
    called,
    hint,
    source: a.source,
    intent,
    evidence,
    entity,
    value,
    pass: intent && evidence && entity && value,
  }
}
type Result = Awaited<ReturnType<typeof check>>
try {
  assert.equal(cases.length, 500)
  for (const [id, balls] of fixtures) {
    await db.query('INSERT INTO matches(id,seq,state) VALUES($1,$2,$3)', [
      id,
      balls.length,
      balls.at(-1)!.score,
    ])
    await db.query('INSERT INTO cycles VALUES($1,1,null)', [id])
    await db.query(
      "INSERT INTO balls(match_id,seq,cycle,innings,over_no,body) SELECT $1,(b->>'seq')::int,1,(b->>'innings')::int,(b->>'over')::int,b FROM jsonb_array_elements($2) b",
      [id, JSON.stringify(balls)],
    )
  }
  const rows: Result[] = []
  for (const c of cases) rows.push(await check(c))
  writeFileSync(path + '.json', JSON.stringify(rows, null, 2) + '\n')
  report(rows)
  if (rows.some((r) => !r.pass)) process.exitCode = 1
  if (live && rows.some((r) => r.called && !r.hint)) process.exitCode = 1
} finally {
  await cleanup()
}
