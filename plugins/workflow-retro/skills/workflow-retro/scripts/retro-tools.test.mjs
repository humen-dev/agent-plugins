/**
 * Tests for retro-tools.mjs — run from the repository root:
 *   node --test plugins/workflow-retro/skills/workflow-retro/scripts/retro-tools.test.mjs
 * Works on synthetic journals written to a temp dir; never reads the real ~/.claude.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, classifyError, costOf, journalFacts, LEDGER_HEADER, parseLedger, projectDirFor, trend, unionLength, usageOf } from './retro-tools.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'retro-tools.mjs');

const usage = (out, read = 1000) => ({ input_tokens: 2, output_tokens: out, cache_read_input_tokens: read, cache_creation_input_tokens: 10 });
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

function fixture() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'retro-'));
  const session = path.join(dir, 'sess.jsonl');
  const sub = path.join(dir, 'sess', 'subagents');
  mkdirSync(sub, { recursive: true });
  writeFileSync(
    session,
    jsonl([
      // two agents launched in ONE message → parallel
      { type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { id: 'm1', model: 'claude-opus-x', usage: usage(5), content: [{ type: 'tool_use', id: 'tu1', name: 'Agent', input: { subagent_type: 'researcher', description: 'A' } }] } },
      { type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { id: 'm1', model: 'claude-opus-x', usage: usage(50), content: [{ type: 'tool_use', id: 'tu2', name: 'Agent', input: { subagent_type: 'researcher', description: 'B' } }] } },
      { type: 'assistant', timestamp: '2026-01-01T00:01:00Z', message: { id: 'm2', model: 'claude-opus-x', usage: usage(7), content: [{ type: 'tool_use', id: 'q1', name: 'AskUserQuestion', input: {} }] } },
      { type: 'user', timestamp: '2026-01-01T00:03:00Z', message: { content: [{ type: 'tool_result', tool_use_id: 'q1', content: 'answered' }] } },
      { type: 'assistant', timestamp: '2026-01-01T00:04:00Z', message: { id: 'm3', model: 'claude-opus-x', usage: usage(3), content: [{ type: 'tool_use', id: 's1', name: 'SendMessage', input: { to: 'aaa', message: 'go' } }, { type: 'tool_use', id: 'r0', name: 'Read', input: { file_path: 'X/shared.md' } }] } },
    ]),
  );
  const agentRows = (id, readPath, extra = []) =>
    jsonl([
      { type: 'user', timestamp: '2026-01-01T00:00:01Z', message: { content: 'prompt' } },
      { type: 'assistant', timestamp: '2026-01-01T00:00:05Z', message: { id: `${id}1`, model: 'claude-sonnet-x', usage: usage(1, 500), content: [{ type: 'tool_use', id: `${id}r`, name: 'Read', input: { file_path: readPath } }] } },
      { type: 'assistant', timestamp: '2026-01-01T00:00:05Z', message: { id: `${id}1`, model: 'claude-sonnet-x', usage: usage(40, 500), content: [{ type: 'tool_use', id: `${id}w`, name: 'Write', input: { file_path: 'out.md' } }] } },
      ...extra,
      { type: 'assistant', timestamp: '2026-01-01T00:00:30Z', message: { id: `${id}2`, model: 'claude-sonnet-x', usage: usage(20, 600), content: [{ type: 'text', text: 'Report. One claim is an inference, not verified.' }] } },
    ]);
  writeFileSync(
    path.join(sub, 'agent-aaa.jsonl'),
    agentRows('a', 'x\\shared.md', [
      { type: 'user', timestamp: '2026-01-01T00:00:06Z', message: { content: [{ type: 'tool_result', tool_use_id: 'aw', is_error: true, content: 'The user declined this action' }] } },
      { type: 'assistant', timestamp: '2026-01-01T00:00:07Z', message: { id: 'a3', model: 'claude-sonnet-x', usage: usage(9, 0), content: [{ type: 'tool_use', id: 'aw2', name: 'Write', input: { file_path: 'out.md' } }] } },
    ]),
  );
  writeFileSync(path.join(sub, 'agent-aaa.meta.json'), JSON.stringify({ agentType: 'researcher', description: 'A', toolUseId: 'tu1', spawnDepth: 1 }));
  writeFileSync(path.join(sub, 'agent-bbb.jsonl'), agentRows('b', 'X/Shared.md'));
  writeFileSync(path.join(sub, 'agent-bbb.meta.json'), JSON.stringify({ agentType: 'researcher', description: 'B', toolUseId: 'tu2', spawnDepth: 2 }));
  return session;
}

test('usage is counted once per message.id (largest output wins), not per journal line', () => {
  const lines = [
    { type: 'assistant', message: { id: 'x', usage: usage(5, 1000) } },
    { type: 'assistant', message: { id: 'x', usage: usage(80, 1000) } },
    { type: 'assistant', message: { id: 'y', usage: usage(10, 200) } },
  ];
  assert.deepEqual(usageOf(lines), { input: 4, output: 90, cache_read: 1200, cache_write: 20, cache_write_1h: 0, turns: 2 });
});

test('analyze: per-agent facts, nesting, parallelism, resumes, rewrites, errors, markers', () => {
  const r = analyze({ sessionFile: fixture() });
  const [a, b] = r.agents;
  assert.equal(r.agents.length, 2);
  assert.equal(a.id, 'aaa');
  assert.equal(a.output, 40 + 9 + 20);
  assert.equal(a.cache_read, 500 + 0 + 600);
  assert.equal(a.parallelWith, 1);
  assert.equal(a.resumes, 1);
  assert.equal(a.rewrites.length, 1);
  assert.equal(a.errors[0].kind, 'denied');
  assert.equal(a.unverified_markers, 2);
  assert.equal(b.depth, 2);
  assert.equal(r.summary.nested_agents, 1);
  assert.equal(r.summary.human_wait_s, 120);
  assert.equal(r.summary.questions_to_human, 1);
  assert.equal(r.orchestrator.output, 50 + 7 + 3);
  assert.equal(r.summary.output, 69 + 60 + 60);
  assert.equal(r.summary.cost_usd, null);
});

test('analyze: duplicated reads are matched case- and slash-insensitively across agents and main', () => {
  const r = analyze({ sessionFile: fixture() });
  assert.equal(r.duplicated_reads.length, 1);
  assert.equal(r.duplicated_reads[0].readers, 3);
});

test('analyze: --since keeps only agents launched at/after it and slices the orchestrator', () => {
  const session = fixture();
  const sub = path.join(session.replace(/\.jsonl$/, ''), 'subagents');
  writeFileSync(
    path.join(sub, 'agent-ccc.jsonl'),
    jsonl([
      { type: 'user', timestamp: '2026-01-01T00:05:00Z', message: { content: 'late batch' } },
      { type: 'assistant', timestamp: '2026-01-01T00:05:10Z', message: { id: 'c1', model: 'claude-haiku-x', usage: usage(11, 100), content: [{ type: 'text', text: 'done' }] } },
    ]),
  );
  assert.equal(analyze({ sessionFile: session }).agents.length, 3);
  const scoped = analyze({ sessionFile: session, since: '2026-01-01T00:05:00Z' });
  assert.deepEqual(scoped.agents.map((a) => a.id), ['ccc']);
  assert.equal(scoped.since, '2026-01-01T00:05:00Z');
  assert.equal(scoped.orchestrator.output, 0); // every main line is before `since`
  assert.equal(scoped.summary.output, 11);
  assert.equal(analyze({ sessionFile: session, since: '2026-01-02T00:00:00Z' }).agents.length, 0);
});

test('analyze: verified prices yield a cost; missing prices or an unpriced model give n/a', () => {
  const session = fixture();
  const both = { sonnet: { in: 3, out: 15, cache_read: 0.3, cache_write: 3.75 }, opus: { in: 15, out: 75, cache_read: 1.5, cache_write: 18.75 } };
  const priced = analyze({ sessionFile: session, prices: both });
  assert.ok(priced.summary.cost_usd > 0);
  assert.ok(priced.agents.every((a) => a.cost_usd > 0));

  const none = analyze({ sessionFile: session });
  assert.equal(none.summary.cost_usd, null);
  assert.ok(none.agents.every((a) => a.cost_usd === null));
  assert.equal(none.orchestrator.cost_usd, null);

  // Subagents priced, orchestrator model missing from the map → the run total is unknown, not partial.
  const partial = analyze({ sessionFile: session, prices: { sonnet: both.sonnet } });
  assert.ok(partial.agents[0].cost_usd > 0);
  assert.equal(partial.orchestrator.cost_usd, null);
  assert.equal(partial.summary.cost_usd, null);

  const row = trend(none, { kind: 'spec', label: 'x', ledgerText: '', date: '2026-01-04' }).row;
  assert.match(row, /\| n\/a \| <outcome> \|/);
  assert.equal(trend(none, { kind: 'spec', label: 'x', ledgerText: '', date: '2026-01-04' }).comparison.cost_usd.current, null);
});

test('CLI: analyze reads only --project-dir; trend returns the ledger header for a missing ledger', () => {
  const session = fixture();
  const dir = path.dirname(session);
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'retro-cwd-'));
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' }));
  const r = run('analyze', '--project-dir', dir, '--json');
  assert.equal(r.session, 'sess');
  assert.equal(r.summary.agents, 2);
  assert.equal(r.summary.cost_usd, null);

  const analysisFile = path.join(cwd, 'a.json');
  writeFileSync(analysisFile, JSON.stringify(r));
  const t = run('trend', analysisFile, '--kind', 'research', '--label', 'r1');
  assert.equal(t.ledger, 'docs/retros/ledger.md');
  assert.equal(t.ledger_exists, false);
  assert.equal(t.ledger_header, LEDGER_HEADER.join('\n'));
  assert.equal(t.baseline, false);
  assert.match(t.row, /\| r1 \| research \| 2 \(1 nested\) \|/);

  const ledger = path.join(cwd, 'my-ledger.md');
  writeFileSync(ledger, `${LEDGER_HEADER.join('\n')}\n`);
  const t2 = run('trend', analysisFile, '--kind', 'research', '--ledger', ledger);
  assert.equal(t2.ledger_exists, true);
  assert.equal(t2.ledger_header, null);
});

test('CLI: exits 2 with a message when no transcript or bad prices', () => {
  const empty = mkdtempSync(path.join(os.tmpdir(), 'retro-empty-'));
  const fails = (args, re) =>
    assert.throws(() => execFileSync(process.execPath, [SCRIPT, ...args], { cwd: empty, stdio: 'pipe' }), (e) => e.status === 2 && re.test(String(e.stderr)));
  fails(['analyze', '--project-dir', empty], /session transcript not found/);
  const session = fixture();
  const bad = path.join(empty, 'prices.json');
  writeFileSync(bad, '{not json');
  fails(['analyze', '--session', session, '--prices', bad], /cannot read --prices/);
});

test('classifyError buckets common failures', () => {
  assert.equal(classifyError('Permission denied by hook'), 'denied');
  assert.equal(classifyError("couldn't open file:///x"), 'not-found');
  assert.equal(classifyError('Screenshot timed out after 5s'), 'timeout');
  assert.equal(classifyError('fatal: ambiguous argument'), 'command-failed');
});

test('trend: compares with the median of earlier runs of the same kind and formats a row', () => {
  const ledger = [
    '| date | label | kind | agents | out tok | cache-read | cache hit | wall s | parallelism | cost $ | outcome | top recommendation |',
    '|------|-------|------|--------|---------|------------|-----------|--------|-------------|--------|---------|--------------------|',
    '| 2026-01-01 | a | spec | 3 | 100 | 10 | 90% | 600 | 1.1 | 2 | approved | x |',
    '| 2026-01-02 | b | spec | 3 | 100 | 10 | 90% | 600 | 1.1 | n/a | approved | y |',
    '| 2026-01-03 | c | impl | 9 | 9000 | 10 | 90% | 6000 | 2 | 50 | merged | z |',
  ].join('\n');
  assert.equal(parseLedger(ledger).length, 3);
  const analysis = { summary: { agents: 2, nested_agents: 0, output: 300, cache_read: 5, cache_hit: 0.5, wall_s: 500, parallelism: 1, cost_usd: 3 } };
  const t = trend(analysis, { kind: 'spec', label: 'run', ledgerText: ledger, date: '2026-01-04' });
  assert.equal(t.previous_runs, 2);
  assert.equal(t.baseline, true);
  assert.equal(t.comparison.output.median_prev, 100);
  assert.equal(t.comparison.output.ratio, 3);
  assert.equal(t.comparison.output.flag, 'higher');
  assert.equal(t.comparison.wall_s.flag, null);
  assert.equal(t.comparison.cost_usd.median_prev, 2); // n/a rows are skipped, not zero
  assert.match(t.row, /^\| 2026-01-04 \| run \| spec \| 2 \| 300 \|/);
});

test('trend: 0 and 1 earlier runs give no baseline and no flags', () => {
  const analysis = { summary: { agents: 1, nested_agents: 0, output: 900, cache_read: 5, cache_hit: 0.5, wall_s: 50, parallelism: 1, cost_usd: 9 } };
  const none = trend(analysis, { kind: 'plan', label: 'p', ledgerText: '', date: '2026-01-04' });
  assert.equal(none.previous_runs, 0);
  assert.equal(none.baseline, false);
  assert.equal(none.comparison.output.median_prev, null);
  assert.equal(none.comparison.output.flag, null);
  const one = trend(analysis, { kind: 'plan', label: 'p', ledgerText: `${LEDGER_HEADER.join('\n')}\n| 2026-01-01 | a | plan | 1 | 100 | 1 | 9% | 5 | 1 | 1 | ok | x |`, date: '2026-01-04' });
  assert.equal(one.previous_runs, 1);
  assert.equal(one.baseline, false);
  assert.equal(one.comparison.output.median_prev, 100);
  assert.equal(one.comparison.output.ratio, null);
  assert.equal(one.comparison.output.flag, null);
});

test('LEDGER_HEADER parses as an empty ledger', () => {
  assert.equal(parseLedger(LEDGER_HEADER.join('\n')).length, 0);
});

test('journalFacts: failed Bash (is_error false) is detected from output; resume gaps are idle', () => {
  const lines = [
    { type: 'user', timestamp: '2026-01-01T00:00:00Z', message: { content: 'first prompt' } },
    { type: 'assistant', timestamp: '2026-01-01T00:00:10Z', message: { id: 'x1', content: [{ type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'git show a:b' } }, { type: 'tool_use', id: 'b2', name: 'Bash', input: { command: 'ls' } }] } },
    { type: 'user', timestamp: '2026-01-01T00:00:20Z', toolUseResult: { stdout: "fatal: ambiguous argument 'a;b'", stderr: '' }, message: { content: [{ type: 'tool_result', tool_use_id: 'b1', is_error: false, content: '' }] } },
    { type: 'user', timestamp: '2026-01-01T00:00:21Z', message: { content: [{ type: 'tool_result', tool_use_id: 'b2', is_error: false, content: 'error.ts\nfatal-ish.md' }] } },
    { type: 'assistant', timestamp: '2026-01-01T00:01:00Z', message: { id: 'x2', content: [{ type: 'text', text: 'done' }] } },
    // resumed 10 minutes later
    { type: 'user', timestamp: '2026-01-01T00:11:00Z', message: { content: 'resume with answers' } },
    { type: 'assistant', timestamp: '2026-01-01T00:12:00Z', message: { id: 'x3', content: [{ type: 'text', text: 'written' }] } },
  ];
  const f = journalFacts(lines);
  assert.equal(f.errors.length, 1);
  assert.equal(f.errors[0].kind, 'command-failed');
  assert.match(f.errors[0].text, /^fatal: ambiguous/);
  assert.equal(f.idle_ms, 600_000);
  assert.deepEqual(f.segments.map(([a, b]) => (b - a) / 1000), [60, 60]);
});

test('unionLength merges overlapping intervals', () => {
  assert.equal(unionLength([[0, 10], [5, 20], [30, 40], [NaN, 1]]), 30);
});

test('costOf prices 1h-tier cache writes separately, falling back to the 5m rate', () => {
  const u = { input: 0, output: 0, cache_read: 0, cache_write: 3e6, cache_write_1h: 1e6 };
  assert.equal(costOf(u, 'claude-opus-x', { opus: { cache_write: 5, cache_write_1h: 8 } }), 2 * 5 + 8);
  assert.equal(costOf(u, 'claude-opus-x', { opus: { cache_write: 5 } }), 3 * 5);
});

test('projectDirFor mirrors the Claude Code project slug', () => {
  assert.match(projectDirFor('D:\\Code\\x-y'), /[\\/]\.claude[\\/]projects[\\/]D--Code-x-y$/);
  assert.match(projectDirFor('/home/u/my_app/.claude/worktrees/w1'), /[\\/]projects[\\/]-home-u-my-app--claude-worktrees-w1$/);
});
