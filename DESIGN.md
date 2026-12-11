# Design direction

**Subject:** two office automations for Demo Co, a fictional small services company, shown as an engineer's working portfolio.
**Audience:** small-business owners hiring on Upwork, and hiring managers screening an automation engineer.
**Job of the site:** let someone run a real example in about ten seconds and see the evidence: what the AI decided, why, what it cost, and how accurate it is on a labeled test set.

## North star

Every run produces a routing slip, like the paper slip clipped to a document in an office: each station the message passes through is listed in order with what happened there, and the slip ends in a stamp, **Filed** (green) or **To review** (red). The stamp is the one bold element on the page. Everything else stays quiet.

## Color

| Name | Hex | Use |
| --- | --- | --- |
| Paper | `#F5F6F8` | page background (cool grey-white, not cream) |
| Sheet | `#FFFFFF` | the slip and form surfaces |
| Ink | `#172033` | text, headings |
| Slate | `#5B6478` | secondary text |
| Rule | `#D9DDE5` | borders, the slip's station rail |
| Carbon | `#2B50C8` | links, primary buttons, focus ring (carbon-copy blue) |
| Stamp red | `#B8322E` | "To review" stamp, errors |
| Filed green | `#1E7A4F` | "Filed" stamp, passed checks |

## Type

Public Sans throughout (designed for US civic forms, which suits office paperwork). Weights 400, 600 and 800. Tabular figures for every number. Scale: 13, 15, 17, 22, 30, 44 px. Sentence case everywhere; the stamp is the only all-caps text, because stamps are.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ Demo Co demos   Lead intake  Inbox triage  Review  Results   │  one-line header
├──────────────────────┬───────────────────────────────────────┤
│ Pick a sample  ▾     │  Routing slip                         │
│ or write your own    │  │ Read the message      0.0 s        │
│ [name] [email]       │  │ Pulled the details    budget $6,000│
│ [message        ]    │  │ Scored 92 of 100      reasons…     │
│ [Run it]             │  │ Labeled hot, 0.94 sure             │
│                      │  │ Drafted a reply       (never sent) │
│ What happens next    │  │ Routed                             │
│ (one short paragraph)│  └─  ╔══════════╗ $0.0004 · 1.8 s     │
│                      │      ║TO REVIEW ║                     │
└──────────────────────┴───────────────────────────────────────┘
```

Demo pages are two columns (5/7); on phones they stack, form first. Everything is left aligned. The home page leads with the two demos and their measured scores, then the run log.

## Principles

- The page is the work area: no marketing hero, no slogan.
- Numbers are evidence, so they always carry their source ("40 labeled leads, run Dec 11").
- Plain words for the stations ("Pulled the details", not "Extraction node").
- No card grids, gradients, eyebrow labels, monospace labels or arrow-suffixed links.
- Motion only once per run: stations appear in order as the result arrives, then the stamp lands. Reduced motion shows the finished slip at once.
