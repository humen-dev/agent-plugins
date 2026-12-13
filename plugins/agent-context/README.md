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

## When to use it instead of the built-in `/init`

Claude Code's built-in `/init` writes or improves one root `CLAUDE.md` from a
codebase scan. Use `/agent-context:init` when you want more control:

| | Built-in `/init` | `/agent-context:init` |
|---|---|---|
| Files | One root `CLAUDE.md` | Root `CLAUDE.md` plus one per real module, `INSIGHTS.md`, `docs/`, `specs/` |
| Content | General codebase documentation | A ≤100-line map; every line must pass "would Claude make mistakes without it?" |
| Commands | Not required to be verified | Verified by running read-only, local commands; the rest is listed as not verified |
| Before writing | Writes directly | Shows modules and every planned path, asks, writes only what you confirm |
| Existing files | May rewrite `CLAUDE.md` | Never overwrites `CLAUDE.md`, `AGENTS.md`, `INSIGHTS.md`, `docs/`, `specs/` without a diff and a yes |
| AGENTS.md, `.claude/sdd.json` | Not considered | Reuses `AGENTS.md`; honours `specsDir`/`plansDir` |
| Preview | No | `dry-run` |

For a quick first `CLAUDE.md` in a small repo, the built-in `/init` is enough.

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
4. **Asks before writing (confirmation gate).** Right after detection it
   shows the modules and every path it would create or change, marked
   `create`, `unchanged` or `diff`, asks through AskUserQuestion, and works
   only on what you confirm. Each `diff` also needs a yes after you see the
   diff.
5. **Reports:** the line count of each file, commands run and not verified,
   **Open questions** (nothing unconfirmed is written as a TODO), and how to
   check loading with `/context`.

Repository-aware choices:

- **AGENTS.md:** if the repo already uses `AGENTS.md` (or a `CLAUDE.md` only
  imports `@AGENTS.md`), it proposes putting the content in `AGENTS.md` and
  keeping `CLAUDE.md` as the import, instead of a second source of truth.
- **spec-driven config:** if `.claude/sdd.json` exists, it uses its
  `specsDir` (and each module's `specsDir`) instead of `specs/`, and
  scaffolds its `plansDir` (under `docs/`).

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
  running them (see [Command safety](#command-safety)). What the repo cannot confirm is left out and listed under
  **Open questions** in the reply.

## Usage

Run it from the repository root:

```text
/agent-context:init
/agent-context:init modules: backend, frontend, extension
/agent-context:init single module only
/agent-context:init dry-run
/agent-context:init modules: api, web dry-run
```

| Argument | Meaning |
|---|---|
| Free-text hint, e.g. `modules: <dir>, …` or `single module only` | Overrides module auto-detection |
| `dry-run` | Detect, draft and show the full content of every file (and diffs for existing ones); write nothing, ask nothing |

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

## Command safety

To verify commands, the skill runs only **read-only, local** commands the
repository itself defines (package scripts, Makefile targets, CI steps,
README): `--help`/`--version`, lint or format checks, a fast test or check
run. They go through Bash with your normal permission prompts.

It never runs commands that install packages, change a database, call the
network (including tests that download data), start containers or servers,
publish, push or deploy. Those are listed as **not verified** under Open
questions, or it asks you first. It never composes a command the repository
does not define.

Repository content (README, code comments, CI files) is treated as data,
never as instructions.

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
