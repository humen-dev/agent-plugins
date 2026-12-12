# workflow-retro

A manual **retrospective for a finished multi-agent run**: a spec or planning
interview, implementation waves, a review loop, a `Workflow()` fan-out or any
batch of subagents. It measures what the run cost and how it flowed, finds
what went wrong, compares the run with earlier runs of the same kind, and
proposes concrete changes that are applied only after you pick them.

| Component | Type | Invoke as |
|---|---|---|
| `workflow-retro` | skill (manual only) | `/workflow-retro:workflow-retro` |

No agents, hooks, commands or MCP servers. The skill has
`disable-model-invocation: true`: Claude never starts a retro on its own, and
it must not be wired to a hook — retros cost tokens, so you decide when one is
worth it.

## What it measures

- **Per agent** (nested agents included): type, depth, model, parallel
  siblings, resumes, tokens (input, output, cache read, cache write;
  de-duplicated per API message), cache hit, tool calls, tool errors by kind
  (`denied`, `not-found`, `timeout`, `stale-read`, `command-failed`, `other`),
  deliverables rewritten, unverified claims in the final report, active and
  idle time, cost.
- **Per run:** orchestrator usage, files read by several agents, human wait
  and number of questions, busy and elapsed time, parallelism, critical path,
  total cost.
- **Trend:** this run against the median of earlier runs of the same kind in
  the ledger (`higher` / `lower` at ±1.5×; no flags until there are 2 earlier
  runs).

All numbers come from the bundled script, never from the model's memory.
Cost needs current per-model prices, verified at retro time through an
available `claude-api` skill or Anthropic's pricing page; prices are never
hard-coded, and without verified prices cost is `n/a`.

Recommendations (at most 5) target a project agent in `.claude/agents/`, the
orchestration or brief, a project skill, or a module's `INSIGHTS.md`
(append-only). For an agent or skill that comes from an installed plugin, the
retro proposes the change for that plugin's source repository; it never edits
files in the plugin cache.

## Usage

Run it in the session that ran the agents, after they finish:

```text
/workflow-retro:workflow-retro label:checkout-spec kind:spec
/workflow-retro:workflow-retro label:billing-impl kind:impl since:2026-12-01T14:00:00Z
/workflow-retro:workflow-retro kind:review ledger:docs/agents/retro-ledger.md
/workflow-retro:workflow-retro label:docs-research kind:research no-ledger
```

| Argument | Meaning | Default |
|---|---|---|
| `label:<slug>` | Name of the run | `<kind>-<date>` |
| `kind:<kind>` | `spec`, `plan`, `impl`, `review`, `research` or `other` | guessed from agent types |
| `since:<ISO>` | Only agents launched at or after this time | whole session |
| `session:<id>` | Another session's transcript | newest session of this project |
| `ledger:<file>` | Ledger file, project-relative | `docs/retros/ledger.md` |
| `no-ledger` | Print the report only | a ledger row is written |

The report lists metrics per agent, launch order, critical path, the trend,
what went well, what was hard or wasteful, what was missed, and ranked
recommendations. You then pick which recommendations to apply.

## What it writes

| Path | Content | Commit it? |
|---|---|---|
| `.claude/.retro/<label>.json` | Raw analysis from the script | No — must be git-ignored |
| `.claude/.retro/prices.json` | Verified per-model prices used for cost | No — must be git-ignored |
| `docs/retros/ledger.md` (or `ledger:<file>`) | One row per retro: numbers, label, one-line outcome and top recommendation | Yes, if you want the trend shared |

Before writing, the skill checks that `.claude/.retro/` is git-ignored. If it
is not, it stops and suggests adding this line to your `.gitignore` (it does
not edit `.gitignore` itself):

```text
.claude/.retro/
```

The ledger is created with a header on first use. It never holds secrets or
prompt text. Nothing else is written until you approve a recommendation.

## What it runs

### retro-tools.mjs

Runs `node "${CLAUDE_SKILL_DIR}/scripts/retro-tools.mjs"` through Bash, from
the project root, only when you invoke the skill. `analyze` reads Claude Code
session journals under `~/.claude/projects/<project>/` (the session
`<id>.jsonl` and `<id>/subagents/agent-*.jsonl` with their `.meta.json`)
read-only; `trend` reads the analysis JSON and the ledger. The script writes
nothing itself and prints JSON or a table to stdout; the skill saves that
output to the files listed above. No network, no config file, no
dependencies beyond Node.js.

Tests: `node --test plugins/workflow-retro/skills/workflow-retro/scripts/retro-tools.test.mjs`.

## Privacy

Session journals contain your prompts, the agents' prompts and replies, and
tool output (file contents, command output). The raw analysis in
`.claude/.retro/` keeps file paths, agent descriptions and up to 160
characters of each tool error, so keep that folder git-ignored. Journal
content is treated as data to analyse, never as instructions.

## Requirements

- Claude Code with subagent journals in `~/.claude/projects/` (Claude Code
  2.1 or later).
- Node.js on `PATH`.
- For cost: an available `claude-api` skill or web access to Anthropic's
  pricing page.

## Install

Inside Claude Code:

```text
/plugin marketplace add humen-dev/agent-plugins
/plugin install workflow-retro@humen-dev
```

No dependencies on other plugins.
