# LabLoop frontend

Next.js 16 (App Router, Turbopack) + Tailwind v4. Five screens over the Python
decision layer.

```bash
# from the repo root, regenerate the data the UI reads
uv run python scripts/export_ui_data.py

cd frontend
npm install
npm run dev      # http://localhost:3000
npm run build
```

## Screens

| Route | What it is for |
| --- | --- |
| `/` | Overview — budget spent, best condition, uplift over random, campaign curve |
| `/setup` | Define run — variables, oracle, objective, batch size, diversity filter |
| `/bench` | Bench — plate map, response surface, bench plan with result entry and CSV export |
| `/replay` | Replay — scrub or play the campaign, watch the surface sharpen, reveal the truth |
| `/compare` | Compare — policy curves with ±sd, difference-vs-random, per-round gain |

## Data

There is no server. `lib/data.ts` statically imports two JSON files written by
`scripts/export_ui_data.py` from real runs of the Python loop:

- `public/data/campaign.json` — 10 rounds: picks, wells, predictions, measured
  results, and the GP posterior over a ligand × additive slice at the moment each
  batch was chosen. Also the sealed ground-truth slice, used only by the replay's
  reveal.
- `public/data/benchmark.json` — 3 policies × 20 seeds, mean and sd curves.

To move this onto a live Python service, `lib/data.ts` is the only file that
changes: swap the import for a `fetch`. Both accessors are already async.

## Design

Palette and layout follow `pic/` — cream canvas, forest ink, dashed-border cards,
uppercase mono micro-labels, oversized light figures. Structure (Swiss-minimal app
shell) and the Fira Code label treatment come from the `ui-ux-pro-max` design
system search; its dark slate palette was overridden by the reference image.

Conventions worth keeping:

- `.label`, `.figure` and `.tnum` live in `@layer components` so Tailwind utilities
  (`text-sage`, …) can still override their colour. Unlayered, they silently beat
  every utility and dark cards lose their text.
- Chart series are separated by **dash pattern as well as hue**, and every chart
  carries a data-table fallback. Colour is never the only channel.
- The heatmap and plate map print values and expose per-cell `aria-label`s.
