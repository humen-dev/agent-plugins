# Template: root CLAUDE.md

Fill every `<…>` from the repository; delete any section that has nothing
verified to say. Keep the file at or under 100 lines. Copy only the block
below the line, without this header.

---

```markdown
# <project name>

<One sentence: what this repository is.>

## Stack

- <language/runtime> <version> · <framework> <version> · <package manager> <version>

## Commands

- Install: `<command>`
- Test: `<command>`
- Lint: `<command>`
- Build: `<command>`

## Map

- `<dir>/` — <one line: what lives here>

<!-- Multi-module repos: replace Stack and Map with one line per module.
## Modules

- `<module>/` — <stack in a few words>; see <module>/CLAUDE.md
-->

## Conventions

- <non-default convention that Claude would otherwise get wrong>

## Gotchas

- <gotcha that affects most tasks>

## Do not touch

- `<path>` — <why>

## Read before

- Before <trigger>, read <path>.
- Before repeating a past fix, read INSIGHTS.md.
```
