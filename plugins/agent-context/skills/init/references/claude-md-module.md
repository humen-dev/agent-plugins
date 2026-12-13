# Template: module CLAUDE.md

For the root of one module in a multi-module repository. Aim for about 60
lines, never over 100. Do not repeat anything the root CLAUDE.md already
says. Fill every `<…>` from the module; delete any section that has nothing
verified to say. Copy only the block below the line, without this header.

---

```markdown
# <module name>

<One sentence: what this module is and how it is deployed.>

## Stack

- <language/runtime> <version> · <framework> <version>

## Commands

Run from `<module path>/`.

- Install: `<command>`
- Test: `<command>`
- Single test: `<command>`
- Lint: `<command>`
- Build / run: `<command>`

## Map

- `<dir or app>/` — <one line>

## Conventions

- <non-default convention for this module>

## Gotchas

- <gotcha that affects most tasks in this module>

## Do not touch

- `<path>` — <why>

## Read before

- Before <trigger>, read <path>.
- Before repeating a past fix in this module, read INSIGHTS.md.
```
