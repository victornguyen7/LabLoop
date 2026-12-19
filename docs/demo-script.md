# Demo video script — 3 minutes

| Beat | Time | Spoken | Reads in |
| --- | --- | --- | --- |
| 1 · The problem and who has it | 0:00 – 0:30 | 89 words | 34s |
| 2 · The demo, running on screen | 0:30 – 2:00 | 205 words | 79s |
| 3 · What is new, and why AI | 2:00 – 2:30 | 89 words | 34s |
| 4 · Who else needs it, what is next | 2:30 – 3:00 | 91 words | 35s |
| | | **474 words** | **3:03** |

At 155 words a minute — about as fast as you can speak and still be understood on
a laptop speaker — this reads in **3:03**, with beat 2 deliberately light because
you are typing during it. Three seconds over, so take one item off the cut list
before you record. Do not add a line without removing one, and read it aloud with
a timer first: every script feels shorter on the page than in the mouth.

**The through-line: this is not a chemistry tool.** The demo runs on a coupling
reaction because it is the built-in template and it is fast, but beat 1 opens on
four different fields and beat 4 puts **six real runs from six fields** on screen
— a 3D printer, a robot arm, a solar film, a qPCR assay, a cell culture, and the
reaction you just demoed. Never let the video imply the software knows what a
reaction is. It doesn't — it sees variables, a pool, and a number to move.

The numbers in beat 2 are what the model actually returns for the inputs given.
Verified against the build, not mocked.

---

## Before you record

**Do these or the video will have a 40-second hole in it.**

1. **Seed the other fields.** Open
   https://victornguyen7.github.io/LabLoop/history/, open the devtools console,
   and run:

   ```js
   fetch('/LabLoop/demo-runs.json')
     .then(r => r.json())
     .then(d => { localStorage.setItem('labloop.runs.v1', JSON.stringify(d)); location.reload(); })
   ```

   History should now list five runs: a 3D print, a robot gripper, a perovskite
   film, a qPCR assay and a CHO cell culture. This replaces anything already
   stored, so do it **first**. The chemistry run you create during the demo joins
   them, which is what puts six fields on screen in beat 4.

2. Go to **/setup/** and wait until the loading banner disappears. The first
   visit downloads the Python runtime. Do **not** start recording until it is
   gone.
3. Record at 1440×900 or larger. The plate map and response surface sit
   side-by-side and collapse on a narrow window.
4. Browser zoom to 110%. The condition table is small at native size.
5. Keep the eight round-1 numbers on a sticky note. Practise typing them once —
   it is 20 seconds of screen time and fumbling it costs you the beat.

---

## Beat 1 — The problem (0:00 – 0:30)

**On screen:** the New run form, template already filled. Don't scroll. Let them
read **420 conditions in the pool**.

> Every lab optimises something — media for a cell line, an assay's conditions,
> the anneal on a thin film, a reaction's catalyst. Always the same shape: a few
> knobs, a few settings each, one number you want to move.
>
> Four knobs is already hundreds of combinations. Six is thousands. Nobody runs
> thousands, so someone picks a dozen by intuition, finds one that works, and
> ships it — never knowing what they walked past.
>
> Self-driving labs fix this. Most labs can't afford one. LabLoop is the decision
> layer by itself.

---

## Beat 2 — The demo (0:30 – 2:00)

The only beat judges score the product on. Keep talking while things load.

### 0:30 – 0:45 · Define the run

**Do:** scroll the form slowly, top to bottom. Pause on the goal row.

> You describe the experiment once: what you can vary, and what better means.
> This one's a coupling reaction — but the model never sees chemistry. It sees
> four variables and a number to maximise.

**Do:** click **Start run → design batch**.

### 0:45 – 1:05 · The first plate, and the honest bit

**On screen:** round 1, wells A1–H1, Predicted column all dashes.

> Eight conditions, one plate column — which is how a plate is actually run.
> Controls are added for you.
>
> Notice the prediction column is **empty**. There is no model yet. With four
> variables it refuses to fit until it has eight experiments, and it says so. A
> first batch dressed up as a prediction is guesswork with a number on it.

### 1:05 – 1:30 · Enter results

**Do:** type these eight, in order.

| A1 | B1 | C1 | D1 | E1 | F1 | G1 | H1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 38 | 12 | 2 | 71 | 29 | 55 | 16 | 44 |

> You run the plate and type what you measured. That is the only way this model
> learns anything — there's no hidden dataset behind it.

**Do:** click **File results → design next batch**.

### 1:30 – 2:00 · The payoff

**On screen:** round 2. **All eight picks are HATU / THF.**

> There it is. From eight scattered points it has worked out which two variables
> matter — every condition on the next plate is HATU in THF — and it's walking
> temperature and equivalents around the best one it's seen.
>
> And it tells you what it expects, with an error bar. Fifty-one percent, plus or
> minus nineteen. It isn't confident yet, and it doesn't pretend to be.

**Do:** scroll down once, smoothly, to the plate map and response surface. Pause
two seconds — let them look.

> Underneath is the whole run: the plate, the response surface, best-so-far
> against your target. Every round adds a column.

---

## Beat 3 — What is new, and why AI (2:00 – 2:30)

**On screen:** the Benchmark page, scrolled to the policy table.

> Bayesian optimisation for reactions isn't new, and **we don't claim the
> algorithm**. EDBO+ chooses conditions; LabLoop choreographs a plate.
>
> Why AI? The useful part isn't prediction — it's **knowing where it's ignorant**.
> The model error-bars every condition you haven't tried, and spends the next plate
> where that bar is widest and the value might be high.
>
> Our hardest evidence is chemistry, because that's where the public data is:
> 3,955 published reactions, answers sealed, within 5% of the optimum in a median
> of **28 experiments, 20 seeds out of 20**.

---

## Beat 4 — Who else needs it, what is next (2:30 – 3:00)

**Do:** click **History**. Six runs are listed. Let them sit on screen while you
talk — this shot is the argument.

> Which is why this isn't a chemistry tool.
>
> Same software, six fields: 3D-print warp, robot grasp, a perovskite anneal, a
> qPCR assay, antibody titre, and the reaction you just watched. One is
> minimising — less warp is better. Nothing changed but the variables.
>
> It has a measured failure mode, not a hidden one: past a plate noise of sd 15 it
> does worse than random.
>
> Next is a stopping rule — when is the answer good enough to stop paying for
> plates. Runs in your browser; nothing you type is uploaded.

**Do:** if you have the seconds, open the 3D-print run — it is the clearest proof
that nothing is hard-coded for chemistry, and the only one going *down*.

---

## If you run long

Cut in this order:

1. Beat 1, paragraph 2 — the form on screen already makes the point.
2. Beat 2, the last line about the overall view. The scroll says it for you.
3. Beat 3, the EDBO+ sentence.
4. Beat 4, the scrubber at the end.

**Never cut** the empty prediction column (beat 2), the 20-of-20 (beat 3), or the
six runs in History (beat 4). Those are the three things that are hard to fake:
a model that declines to bluff, a measured result, and breadth you can see.

## Questions you will get

**"Have you actually validated this outside chemistry?"** Be straight. The
20-seed benchmark is chemistry, because published full-factorial screens are. The
other five runs are the real model driven against hidden response surfaces
standing in for instruments we don't have: they show the software is
domain-agnostic, not that it beats a process engineer. Claiming more would be
claiming something we haven't measured.

**"Does it only maximise?"** No — the 3D-print run minimises warp. The loop
maximises internally and flips the sign at both ends, so every number on screen
is still millimetres, and lower is better. Cost, cycle time, impurity and defect
rate all work the same way.

**"Why is it proposing conditions it predicts are *worse* than your best?"**
Round 2 predicts ~51% when you've already measured 71%. That is correct: with 8
points the posterior is wide, and expected improvement ranks on the *chance of
beating* the best, not on the mean. It is buying information. This is exactly what
separates it from the greedy baseline.

**"Isn't this just EDBO+?"** Same mathematics, different deliverable. Say it
before they do — [prior-art.md](prior-art.md).

**"Greedy's median is 26 and yours is 28 — isn't greedy better?"** Greedy fails
outright on 4 seeds in 20; LabLoop clears the bar on all 20. At a bench you get
one campaign, not twenty. Reliability is the column that matters.

**"Is the Z-prime result real data?"** No, and say so unprompted. Every published
HTE table measures each condition once, so there is no real-data Z-prime to
replay. The condition space is real; the control replicates are simulated. The
yield benchmark is the one resting on published measurements.

**"What if I type a bad number?"** An off-grid value is snapped to the nearest
grid point. A value outside your declared range is refused, not clamped — an
800 °C row is a typo that would otherwise steer the whole campaign.

**"Where does the data go?"** Nowhere. The model runs in the visitor's own tab
under Pyodide; there is no server to upload to. See
[architecture.md](architecture.md#running-the-model-in-the-browser).

The five seeded runs are built by `uv run python scripts/seed_demo_runs.py`.
Every figure quoted here is in [results.md](results.md).
