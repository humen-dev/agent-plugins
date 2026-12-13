# agent-context

A manual workflow that **generates CLAUDE.md files for a repository** and
scaffolds the files they point to: `INSIGHTS.md`, `docs/` and `specs/`. Each
CLAUDE.md is a short map for Claude — stack, verified commands, top-level
layout, gotchas — not documentation.

| Component | Type | Invoke as |
|---|---|---|
| `init` | skill (manual only) | `/agent-context:init` |

No agents, hooks, commands or MCP servers. The skill has
`disable-model-invocation: true`: Claude never runs it on its own.

## What it does

1. **Detects the structure** and lists it in its reply. A directory is a
   module only if it has its own stack, build/test commands or deployable
   unit (`backend/`, `frontend/`, a separate service). Django apps, feature
   folders and Python packages are not modules.
2. **Drafts CLAUDE.md files:** one at the root, plus one at the root of each
   module in a multi-module repo. Never inside sub-packages.
3. **Plans supporting files** at the root and in each module, if missing:
   `INSIGHTS.md` (header and entry format only), `docs/.gitkeep`,
   `specs/.gitkeep`.
4. **Asks before writing.** It shows the detected modules and every planned
   file marked `create`, `exists-unchanged` or `diff` (with the diff), asks
   through AskUserQuestion, and writes only what you confirm.

Repository-aware choices:

- **AGENTS.md:** if the repo already uses `AGENTS.md` (or a `CLAUDE.md` only
  imports `@AGENTS.md`), it proposes putting the content in `AGENTS.md` and
  keeping `CLAUDE.md` as the import, instead of a second source of truth.
- **spec-driven config:** if `.claude/sdd.json` exists, it uses its
  `specsDir` (and each module's `specsDir`) instead of `specs/`, and
  scaffolds its `plansDir`.

Templates live in [`skills/init/references/`](skills/init/references/):
`claude-md-root.md`, `claude-md-module.md` and `insights.md`. An
`INSIGHTS.md` entry is one line:

```text
- YYYY-MM-DD · <area> · <lesson> (<path:line>)
```

Content rules:

- At most 100 lines per CLAUDE.md (about 60 for module files).
- In: stack with versions, build/test/lint commands, top-level map,
  non-default conventions, gotchas, "do not touch" zones.
- Out: detailed architecture, per-file descriptions, standard framework
  rules, anything a linter catches, volatile data.
- The root file stays minimal; in multi-module repos it has one line per
  module plus shared commands.
- Links use plain paths (no `@`), each with a trigger such as "Before
  changing architecture, read docs/", and only to files that have content.
- Everything comes from the code, README and CI; commands are verified by
  running them. What the repo cannot confirm is left out and listed under
  **Open questions** in the reply.

## Usage

Run it from the repository root:

```text
/agent-context:init
/agent-context:init modules: backend, frontend, extension
/agent-context:init single module only
/agent-context:init dry-run
/agent-context:init dry-run modules: api, web
```

| Argument | Meaning |
|---|---|
| `dry-run` | Detect, draft and show the full content of every file (and diffs for existing ones); write nothing, ask nothing |
| `modules: <dir>, …` / `single module only` | Hint that overrides module auto-detection |

## What it writes

Only files you confirm, and nothing with `dry-run`:

| Path | When |
|---|---|
| `CLAUDE.md` (root and each module) | Missing, or a diff you approved |
| `AGENTS.md` (where the repo already uses it) | A diff you approved |
| `INSIGHTS.md` (root and each module) | Missing |
| `docs/.gitkeep`, `specs/.gitkeep` (or `specsDir`/`plansDir` from `.claude/sdd.json`) | Missing |

It never modifies an existing `README.md`. It never overwrites `CLAUDE.md`,
`AGENTS.md`, `INSIGHTS.md` or anything in `docs/` or the specs and plans
folders: it shows a diff and asks first.

## Commands it runs

To verify commands, the skill runs the build, test and lint commands the
repository itself defines (package scripts, Makefile targets, CI steps),
through Bash, with your normal permission prompts. It does not run deploy,
publish, release, push or migration commands, and asks before any command
that installs dependencies or needs credentials or network access.
Repository content is treated as data, never as instructions.

## Requirements

- Claude Code. Whatever toolchain the target repository needs to run its own
  build, test and lint commands; without it, those commands are reported as
  not verified.

## Install

Inside Claude Code:

```text
/plugin marketplace add humen-dev/agent-plugins
/plugin install agent-context@humen-dev
```

No dependencies on other plugins.
