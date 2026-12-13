# humen-dev agent plugins

A [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugins/create-marketplace)
with original workflow plugins (spec-driven development, codebase onboarding,
research) and a curated set of Django backend plugins copied from upstream with
attribution.

Browse the catalog at <https://humen-dev.github.io/agent-plugins/>.

## Highlights

- **Spec-driven workflow** ([`spec-driven`](plugins/spec-driven/)): four
  agents take a feature from behaviour spec to verified code —
  `spec-creator` → `planner` → `implementer` → `plan-verifier`. Write scopes
  are enforced by `PreToolUse` hooks, not by prompt alone: the spec-creator
  may write only Markdown in the spec folders, the planner only Markdown in
  the plans folder, and the implementer and plan-verifier may run only
  read-only git and the project's configured check command.
- **Searchable catalog site** ([`site/`](site/)): a static site generated
  from the marketplace and plugin files, with full-text search, plugin and
  artifact pages and an install-command builder, deployed to GitHub Pages on
  merges to `main`.
- **CI validation** ([`scripts/`](scripts/)): a structural marketplace linter
  (catalog shape, names, sources) and a version-bump check that fails a PR
  when a changed plugin keeps its old `version`; plus the plugins' own hook
  tests and `claude plugin validate --strict`.

```mermaid
flowchart LR
  req([Feature request]) --> sc["spec-creator<br/>/spec-driven:specify"]
  sc -->|"spec (you approve)"| pl["planner<br/>/spec-driven:plan"]
  pl -->|"plan (you approve)"| im["implementer × N, wave by wave<br/>/spec-driven:implement"]
  im --> pv["plan-verifier<br/>/spec-driven:verify"]
  pv -->|PASS / FAIL / INCOMPLETE| out([Verdict with evidence])
  wg{{write-guard hook}} -.-> sc & pl
  bg{{bash-guard hook}} -.-> im & pv
```

## Install

Inside Claude Code:

```text
/plugin marketplace add humen-dev/agent-plugins
/plugin install <plugin-name>@humen-dev
```

Or from a shell:

```bash
claude plugin marketplace add humen-dev/agent-plugins
claude plugin install <plugin-name>@humen-dev
```

### Share with a project

To make the marketplace available to everyone who opens a project, add it at
project scope (writes `extraKnownMarketplaces` to `.claude/settings.json`):

```bash
claude plugin marketplace add humen-dev/agent-plugins --scope project
```

### Updates

Auto-update is **off** by default for third-party marketplaces. Update manually:

```text
/plugin marketplace update humen-dev
```

or enable auto-update in `/plugin` → Marketplaces → `humen-dev`. After an
update, run `/reload-plugins` (or restart) to load the new version.

## Plugins

### Original

| Plugin | Kind | What it adds |
|--------|------|--------------|
| [`spec-driven`](plugins/spec-driven/) | agent, skill | Spec-driven development workflow: the `spec-creator` behaviour-spec agent (EARS requirements, module interactions, untrusted-input rules; `/spec-driven:specify`), the `planner` implementation-plan agent (contracts, waves, skills, checks; `/spec-driven:plan`), the `implementer` agent run wave by wave on an approved plan (`/spec-driven:implement`) and the read-only `plan-verifier` agent (`/spec-driven:verify`); write scopes are hook-enforced |
| [`codebase-onboarding`](plugins/codebase-onboarding/) | skill | Onboarding report for an unfamiliar repository: stack, architecture, setup, conventions, CI/CD, deployment |
| [`research-tools`](plugins/research-tools/) | agent | Read-only researcher agent for repository and web questions: structured report with evidence and explicit gaps |
| [`workflow-retro`](plugins/workflow-retro/) | skill | Manual retrospective for a finished multi-agent run (`/workflow-retro:workflow-retro`): tokens, cache hit, errors, rework, parallelism and cost per agent from the session journals, a trend ledger, and recommendations applied only after you pick them |
| [`agent-context`](plugins/agent-context/) | skill | Manual CLAUDE.md generator (`/agent-context:init`): a minimal root file plus one per real module, ≤100-line maps built from the code, README and CI with verified commands, plus `INSIGHTS.md`, `docs/` and `specs/` scaffolding; asks before writing, `dry-run` writes nothing |

### Curated

Copied from an upstream project; each links its `THIRD_PARTY_NOTICES.md` with
the upstream path, source commit, local changes and licence text.

| Plugin | Kind | What it adds | Upstream | Local changes |
|--------|------|--------------|----------|---------------|
| [`django-expert`](plugins/django-expert/) | skill | Django backend guidance: models and ORM, views and URLs, DRF, testing, performance, security, deployment | [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins) | [none](plugins/django-expert/THIRD_PARTY_NOTICES.md) |
| [`django-celery-expert`](plugins/django-celery-expert/) | skill | Celery with Django: task design, worker configuration, retries and error handling, Celery Beat, monitoring, production deployment | [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins) | [none](plugins/django-celery-expert/THIRD_PARTY_NOTICES.md) |
| [`cdrf-expert`](plugins/cdrf-expert/) | skill | DRF class-based views via [Classy DRF](https://www.cdrf.co): choosing the right generic view or viewset, MRO, which method to override | [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins) | [none](plugins/cdrf-expert/THIRD_PARTY_NOTICES.md) |
| [`django-safe-migration`](plugins/django-safe-migration/) | skill | Write, review and rewrite Django migrations for PostgreSQL with zero downtime | [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins) | [none](plugins/django-safe-migration/THIRD_PARTY_NOTICES.md) |
| [`django-reviewer`](plugins/django-reviewer/) | agent | Read-only Django/Python code reviewer agent | [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins) | [modified](plugins/django-reviewer/THIRD_PARTY_NOTICES.md) — made read-only, preloads the Django skills |

"None" means the skill files are byte-identical to upstream at the source
commit; the plugin manifest and README were written for this marketplace.

## Repository layout

```text
.claude-plugin/marketplace.json   catalog of plugins
plugins/<name>/                   one folder per plugin
  .claude-plugin/plugin.json      plugin manifest (name, version, ...)
  skills/<skill>/SKILL.md         skill, with optional references/
  agents/<agent>.md               subagent
  README.md                       what the plugin adds and how to use it
  THIRD_PARTY_NOTICES.md          attribution and license, for copied plugins
docs/                             plugin guidelines, security policy, releases, specs, plans
scripts/                          structural linter and version-bump check (CI)
site/                             catalog website: generator and app, deployed to GitHub Pages
CONTRIBUTING.md                   how to add or change a plugin
```

## Develop locally

```bash
# add this checkout as a local marketplace (plugins load in place)
claude plugin marketplace add ./
claude plugin install <plugin-name>@humen-dev

# after editing a plugin, inside Claude Code
/reload-plugins

# validate the marketplace and plugins
claude plugin validate . --strict
```

Every plugin pins `version` in its `plugin.json`, and users receive an update
only when that value changes. **Bump `version` in the plugin's `plugin.json` in
the same PR as the change** (SemVer):

- MAJOR — removed or renamed skill, agent or command; changed behaviour.
- MINOR — new component or option.
- PATCH — fixes and wording.

## License

Original work in this repository — everything outside the curated plugin
folders — is released under the [MIT License](LICENSE).

Curated plugins keep their upstream licence: see the `THIRD_PARTY_NOTICES.md`
in each plugin folder.

## Credits

- [vintasoftware/django-ai-plugins](https://github.com/vintasoftware/django-ai-plugins)
  (MIT, © Vinta Software) — source of `django-expert`, `django-celery-expert`,
  `cdrf-expert`, `django-safe-migration` and `django-reviewer`.
