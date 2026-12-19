# LabLoop frontend

Next.js 16 (App Router, Turbopack) + Tailwind v4, exported as a static site. The
model is not on a server: `lib/api.ts` runs the project's own Python package under
Pyodide in a worker, so a visitor's data never leaves their browser.

```bash
npm install
npm run dev      # http://localhost:3000
```

`npm run dev` and `npm run build` both zip `../src/labloop` into `public/py/`
first, so the interface always runs the Python in your working tree.

See [../docs/architecture.md](../docs/architecture.md) for how that works, and
[../docs/stack.md](../docs/stack.md) for why each dependency is here.
