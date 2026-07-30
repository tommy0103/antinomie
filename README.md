# Antinomie

**A demo, not a product.** It argues one position about what a markdown reader
should be, and it is deployable so the argument can be tried rather than read.

The position: **a markdown reader should assemble itself around the document's
shape.** A reference list and a design document want genuinely different readers,
and one binary can be both — decided from the document's structure alone, in
milliseconds, offline.

Two samples ship with it. Switch between them and watch the chrome rearrange:
facet chips appear and vanish, per-section marks appear and vanish, `§N` becomes
clickable. That rearrangement is the whole argument. Or drop in your own `.md`.

Those controls — the samples, the upload, the judge switch — live in a thin
strip above the reader rather than in its top bar, because they argue *about*
the reader instead of being part of it. It is a demo, so the scaffolding is
allowed to look like scaffolding.

![The same binary on two documents; the chrome is not the same](docs/two-readers.png)

Everything below is what came out of building it — including the half of the
features that were removed again.

![Left: markstream's default rendering. Right: Antinomie](docs/comparison.png)

The same document. On the left it is handed straight to
[markstream-vue](https://github.com/Simon-He95/markstream-vue) with only that
library's own styles (`plain.html`, reproducible from this repo); on the right,
this project. 1/19 sections visible on one screen versus 11/19; 14 screens of
scrolling versus 2.

![Same renderer, only the default view differs](docs/comparison-structure.png)

This one isolates the variable: both halves are this project with identical
typography, and the only difference is whether sections start expanded or collapsed.

An honest number while we are here: **this project's typography makes the
document 2.3× longer** (30510px vs 12982px) — looser leading, a narrower measure
and larger block spacing are all paid for in vertical space. Folding is what wins
it back.

---

## Why

It started with a long agent-generated document (400+ lines, 19 major sections,
60+ reference entries) that was not getting finished in an ordinary markdown
renderer. The diagnosis was not poor rendering quality:

> The information is two-dimensional (a reference work: random access, revisited
> often) while the interface is one-dimensional (scroll down, and that is all).

Documents of this kind have three further properties a machine can exploit:

1. **The internal schema repeats heavily.** Agents generate from a template, so
   the sub-headings inside each major section are nearly identical (14 of the 19
   sections in the bundled sample carry the same three fields). Which means the
   document is prose on the surface and a table underneath — sections are rows,
   the repeated fields are columns.
2. **The document states its own priorities** (★ markers, "optional", "if you
   only pick three").
3. **It is a to-do list**, so it naturally wants read / skipped / unread state —
   which no markdown reader offers.

## What it does

**This is not "a reader with a lot of features". It is a thing that assembles a
different reader per document shape.** Every capability has to answer "on what
grounds does this hold for this scenario"; if it cannot, it disappears from the
UI entirely — not greyed out, not buried in a submenu. The verdicts and their
reasons are laid out in the settings panel.

| Capability | Reference list | Design doc | |
|---|:-:|:-:|---|
| Typography · outline · search · section metadata | ● | ● | Universal, no switch |
| **Outline as document** | ● | ○ | Collapsed on open; 19 sections in two screens |
| **Reading position** | ● | ● | From marks in a list, from scrolling in prose |
| **Per-section marks** | ● | ○ | "Skip this section of the argument" does not parse |
| **Item checklist** | ● | ○ | List items in prose are arguments, not tasks |
| **Facet re-projection** | ● | ○ | Only when a repeated schema is detected |
| **Cross-references** | ○ | ● | Hover preview / inline expansion / return stack / dangling detection |
| **Glossary** | ○ | ● | Words the document defines and reuses, pointing back to the definition |

![The capability verdicts for both samples, with their reasons](docs/capabilities.png)

A greyed row is not a disabled feature — it is one that never appears. The
reasons are laid out because a default that changes for no visible reason is
among the most confusing things software does.

Every detector is **plain string statistics**: millisecond-fast, deterministic,
offline, no key. That is the whole product with the judge switched off, and it
is what you get by default.

## The judge — in the repo, not in the deployed demo

Everything above is what the deployed demo is. This section is a second mode
that ships in the source and is **off unless a key is configured**; without one
the switch does not appear at all, which is the same subtraction the capability
set performs on a document, applied to the demo's own scaffolding.

It is held back rather than finished-and-hidden, and for a reason worth stating:
on both bundled samples the judge and the rules reach *identical* verdicts. That
is the good outcome for the judgment and a bad one for a demo — a visitor would
wait twenty seconds to watch nothing change. Making it worth showing needs a
bundled document where the rules are visibly wrong, and that is not written.

The table above is decided by hand-written rules, and those rules kept failing
the same way. "Many short sections" had to be conditioned on item density
because a short design doc is also many short sections. `§N` had to grow a
letter-prefix rule because the next document numbered its gaps `G1`–`G8`. And
term detection never generalised past Latin at all — a candidate has to be
delimited before it can be counted, and only Latin has free word boundaries, so
on a document whose vocabulary is Chinese the glossary silently did nothing
while the settings panel asserted the document had no defined terms.

Each patch was a rule approximating a judgment that was always semantic. So
there is a second mode, off by default, in which an agent reads the document and
makes that judgment instead — and only that judgment:

| | Rules | Judge |
|---|---|---|
| Decides the capability set | ● | ● |
| Cuts sections, fence-aware | ● | ● |
| Resolves `§N`, detects dangling | ● | ● |
| Finds Chinese defined terms | ○ | ● |
| Works offline, with no key | ● | ○ |
| Instant | ● | ○ (14–25s) |
| In the deployed demo | ● | ○ |

**The deterministic layer is downstream of the agent, not upstream.** It is
never consulted during the judgment. The agent gets the raw document plus
`read_lines` and `grep`; it does not get `detect_facets()` or
`resolve_crossrefs()`, because those are not observations — they are the
heuristics being replaced, and an agent that calls one has them back in its loop
wearing a tool's coat. Four earlier attempts each smuggled them back in a
different way: a pre-segmented candidate list, structural statistics in the
prompt, a "capability availability" report, then the detectors as tools. Pull
instead of push does not change what is handed over.

So the agent judges and **names** — the terms it found, the field names that
repeat, the notation the document uses for its own sections — and this side
locates those names and renders them. The only thing checked is whether a named
string is in the document and where, which is a fact rather than an opinion; a
name that cannot be located is dropped because there is nothing to point at.

That inversion fixes a failure adding rules could not. `§N` never generalised to
a document numbering its gaps `G1`–`G8`; the patch was a runtime letter-prefix
rule. The agent reports the notation the document actually uses, and the
decorator is told what to decorate instead of guessing.

The switch is also the consent gate. A bundled sample is public; your own
document is not, and it is not sent anywhere until you turn the judge on.

The honest costs: an investigation takes 2–4 turns and 15–25 seconds, and it is
not reproducible — the same document can be read along a different path twice,
and on a borderline call (is a ten-minute document long enough to want a reading
position?) the two runs can disagree. Verdicts are cached per document so a
reader pays this once.

## Running it

```bash
pnpm install
pnpm dev      # http://127.0.0.1:5180
pnpm build    # static output in dist/, deployable anywhere
```

That is everything for rules mode — no key, no network. To enable the judge,
put a key in `.env.local` (gitignored); `vite dev` mounts the same handler that
runs as a Vercel function in production, so there is no dev-only mock to drift.

```
ANTHROPIC_API_KEY=...
ANTHROPIC_BASE_URL=...      # optional, for a gateway
JUDGE_MODEL=claude-opus-5   # optional
```

Without a key the switch still works: it reports the judge as unavailable and
the rules keep deciding, which is also what a deployment with no key does.

An investigation takes 14–25 seconds, so the deployed function needs a duration
limit well above the default — `vercel.json` asks for 60s. The ceiling is
plan-dependent, and a deployment that caps lower fails the same way as one with
no key: the judge reports unavailable, the rules carry on.

Two bundled samples, switchable from the demo strip:

| Sample | Shape | What it exercises |
|---|---|---|
| `sample-writing-a-language.md` | reference | 3 repeated fields, 66 checkable items, 19 collapsible sections |
| `sample-antinomie-design.md` | prose | 4 defined terms, 5 cross-references, no marks and no checklist |

The second is this project's own design record, so reading it is also how you
find out how the thing works. Both are in Chinese, which is not incidental: the
CJK typography work (optical size calibration, kinsoku, CJK-Latin spacing) is
calibrated against them, and the UI is Chinese to match.

Drop a `.md` on the window, or use the button in the demo strip, to read your own. Reading
state is keyed by filename in localStorage.

`http://127.0.0.1:5180/plain.html` is the **control page**: the same document
rendered bare by markstream with only its own styles. It is the left half of the
comparison image above. After editing `styles/`, open it and compare to see what
this layer actually changed.

## Deploying it

Import the repo in Vercel; that is what makes pushes deploy, not a file in here.
Leave the environment empty and the deployment is rules-only, which is what the
public demo runs. Adding `ANTHROPIC_API_KEY` (and `ANTHROPIC_BASE_URL` for a
gateway) later makes the judge appear without a rebuild — the client asks the
server whether it is configured rather than reading a build-time flag.

`.github/workflows/check.yml` only builds and typechecks. It deliberately does
not deploy: with the Vercel integration on, a CLI deploy job would ship the same
commit twice.

## Architecture

**This project owns the structure layer;
[markstream-vue](https://github.com/Simon-He95/markstream-vue) is only a leaf
renderer.**

The raw markdown is scanned once, fence-aware, for headings and cut into a
section tree, each section holding its own slice of the source. Each section's
prose then goes to a separate `<MarkdownRender>`. Folding means not rendering
that section at all, so the first screen only renders 19 heading rows.

```
src/
  core/          pure logic, no Vue dependency
    structure.ts   markdown → section tree (ATX / setext / pseudo-headings)
    facets.ts      repeated-schema detection
    shape.ts       document shape (reference / prose)
    capabilities.ts which capabilities this scenario justifies
    judge.ts       the brief, the verdict schema, and verdict validation
    crossrefs.ts   §N reference graph + dangling detection
    glossary.ts    defined terms and their definition sites
    items.ts       checkable item extraction
    stats.ts       word counts / reading time / density
    links.ts       external link aggregation
    search.ts      full-text search
    ids.ts         stable ids
  state/         document / reading state / preferences
  platform/      file loading abstraction (room for a desktop shell later)
api/judge.ts     serverless function: the only place the API key exists
  components/    views
  styles/        typography foundation + theme + markstream token mapping
  directives/    CJK-Latin spacing, reference decoration, code copy
```

### Two implementation details worth recording

**Pseudo-heading detection.** The three repeated fields in the sample are **not
H3 headings but whole-line bold paragraphs**. Agent output greatly prefers bold
over a real heading. Without recognising it, facet detection fails outright and
the document looks like a pile of sections with no internal structure. The rule
is narrow and therefore accurate: whole-line bold, alone in its paragraph, at
most 40 characters once markup is stripped.

**Integration with markstream is token mapping, not a specificity fight.**
markstream's internal rules carry `[data-v-*]` attribute selectors and outrank
plain class selectors. But it exposes 119 design tokens, so the bulk of
`styles/markstream-overrides.css` is a mapping table pointing its tokens at this
project's theme variables — letting it lay out to our scale. Note the mapping has
to land on the `.markstream-vue` element **itself**: it declares its defaults
there, and anything set on an ancestor is shadowed.

### The third: the default view is not a fixed value

"Collapsed by default" is a lifesaver for **reference** documents and harmful for
**prose** ones (design docs, RFCs, essays) — folding a continuous argument into
19 drawers means asking the reader to click 19 times to read something meant to
be read in one go.

So `core/shape.ts` decides the fold granularity from the document's shape:
repeated fields, item density, many short sections → reference → collapse all;
otherwise → prose → expand all, in which case the product falls back to
typography, outline, progress and search, which is still real value. The verdict
and its reasoning are spelled out in the settings panel — a default that changes
for no visible reason is among the most confusing things software does.

### The fourth: which features actually stick

Roughly half the features tried here did not stick. The dividing line is not
"backed by data" — the ones that were removed had data behind them too. The real
line is:

> **What sticks rides an action you already perform. What does not demands a new habit.**

| Stuck | Removed |
|---|---|
| Reference hover preview · inline expansion · return stack | Paragraph pacing (space to advance block by block) |
| Glossary | Pinning to a sidebar |
| Code block copy | Persistent preamble |

You already follow a `§4.1`, already stall on `override`, already copy the YAML
out — these features only make existing actions cheaper. Whereas pacing asks you
to press space, and pinning asks you to decide what to pin first. The cost of a
new habit almost always exceeds what it saves.

Pinning carries a second lesson: the need (seeing §5.3 while reading §5.5) was
real, the **form** was wrong. A sidebar shows a 340px-wide copy at a smaller size
with entirely different line breaks — that is not comparison, it is the same
content in two layouts. Replaced by inline expansion, where width, type size and
layout all match the surrounding prose, eye travel is zero, and no new habit is
required.

![Inline expansion: the target spliced into where you are reading](docs/inline-expand.png)

## Boundaries

**This is a demo.** It is deployed so the position can be tried in ten seconds,
not so it can be used daily. A browser cannot see a file's real path, so there is
no reload-on-change, no file association, and links between documents do not
open. Using it on real work would want a desktop shell, and that has not been built.

No editing. No multi-document library. The judge decides which capabilities
apply and which terms are real; it does not write, summarise, or answer
questions, and there is no chat box — a reader you have to interrogate asks for
a habit, and the habit-forming features are the ones that did not survive.

Only two shapes are handled — reference and prose. Procedural documents
(tutorials, runbooks) and specifications (RFCs) each want a different primary
interaction and are not done, though the structure layer already carries the data
they would need.

Every heuristic was validated against three real documents (one reference list,
two design docs). All of them are deliberately narrow, and one rule kept paying
off: **pointing at the wrong place is worse than not being clickable** — better
to miss a few real references than to manufacture a false one.

## Known issues

- Main chunk is 820 kB (280 kB gzipped), nearly all of it markstream and its
  parser. Not yet code-split.
- **No syntax highlighting in code blocks.** `codeRenderer: 'pre'` is deliberate:
  markstream's Shiki / Monaco runtimes are optional peer dependencies and add
  substantial weight, while a reader wants to render on open and work offline.
  Its line numbers are also mutually exclusive with wrapping (one number per
  line, drifting as lines wrap). The copy button was reimplemented locally. To
  get highlighting, install `stream-markdown` and change
  `src/render/renderProps.ts` to `'shiki'`.
- **Relative links between documents do not open.** Design documents often come
  in groups that supersede or complement each other (`this supersedes xxx.md`),
  but a browser has no filesystem access, so such links have to be opened by hand.
- A browser cannot see a file's real path, so there is no reload-on-change and no
  way to become the default handler for `.md`. Both wait for a desktop shell; the
  interface is already behind `platform/fileAdapter.ts`.
- Document ids derive from the filename, so identically named files in different
  directories share reading state.
