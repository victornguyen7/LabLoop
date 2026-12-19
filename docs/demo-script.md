# Demo video script — 3 minutes

| Beat | Time | Spoken | Reads in |
| --- | --- | --- | --- |
| 1 · The problem and who has it | 0:00 – 0:30 | 81 words | 31s |
| 2 · The demo, running on screen | 0:30 – 2:00 | 229 words | 89s |
| 3 · What is new, and why AI | 2:00 – 2:30 | 82 words | 32s |
| 4 · Who else needs it, what is next | 2:30 – 3:00 | 87 words | 34s |
| | | **479 words** | **3:05** |

At 155 words a minute — about as fast as you can speak and still be understood on
a laptop speaker — this reads in **3:05**. That is five seconds over, so take one
item off the cut list below before you record, or speak at 165 and it lands at
2:54. Do not add a line without removing one. Read it aloud with a timer first:
every script feels shorter on the page than in the mouth.

The numbers in beat 2 are what the model actually returns for the inputs given.
Verified against the build, not mocked.

---

## Before you record

**Do these or the video will have a 40-second hole in it.**

1. Open **https://victornguyen7.github.io/LabLoop/setup/** and wait until the
   loading banner disappears. The first visit downloads the Python runtime. Do
   **not** start recording until it is gone.
2. Clear old runs so History is believable: devtools console →
   `localStorage.clear()`, reload, and let it warm up **again**.
3. Record at 1440×900 or larger. The plate map and response surface sit
   side-by-side and collapse on a narrow window.
4. Browser zoom to 110%. The condition table is small at native size.
5. Keep the eight round-1 numbers on a sticky note. Practise typing them once —
   it is 20 seconds of screen time and fumbling it costs you the beat.

---

## Beat 1 — The problem (0:00 – 0:30)

**On screen:** the New run form, template already filled. Don't scroll. Let them
read **420 conditions in the pool**.

> A chemist optimising a reaction has four knobs — temperature, base, catalyst,
> solvent. That alone is 420 combinations. Add two more and you're in the
> thousands.
>
> Nobody runs thousands of reactions. So someone picks a dozen by intuition, finds
> one that works, and ships it — never knowing what they walked past.
>
> Self-driving labs fix this, but *Nature Synthesis* named their blocker: cost and
> accessibility. Most labs have the hands, not the robot. LabLoop is that decision
> layer on its own.

---

## Beat 2 — The demo (0:30 – 2:00)

The only beat judges score the product on. Keep talking while things load.

### 0:30 – 0:45 · Define the run

**Do:** scroll the form slowly, top to bottom. Pause on the goal row.

> You describe the experiment once: what you can vary, and what better means.
> Maximise yield, target 85%. Nothing is parsed from prose — you declare the
> ranges, because guessing a chemist's ranges gives you a plate nobody can run.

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

### 1:30 – 1:50 · The payoff

**On screen:** round 2. **All eight picks are HATU / THF.**

> There it is. From eight scattered points it has worked out that catalyst and
> solvent are what matter — every condition on the next plate is HATU in THF — and
> it's walking temperature and equivalents around the best one it's seen.
>
> And it tells you what it expects, with an error bar. Fifty-one percent, plus or
> minus nineteen. It isn't confident yet, and it doesn't pretend to be.

**Do:** scroll down once, smoothly, to the plate map and response surface. Say
nothing for two seconds — let them look.

### 1:50 – 2:00 · History

**Do:** click **History**, open the run, drag the scrubber back one round.

> Every run is kept. Walk back through any campaign and see what the model
> predicted *at the time*, next to what you measured. Predictions are frozen when
> made — an audit trail, not a reconstruction.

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
> Replayed against 3,955 published reactions with the answers sealed: within 5% of
> the optimum in a median of **28 experiments, on 20 seeds out of 20**.

---

## Beat 4 — Who else needs it, what is next (2:30 – 3:00)

**On screen:** back to New run, fields cleared.

> Nothing here is specific to chemistry — just variables, ranges, and a number to
> move. We ran it on antibody titre in cell culture: target cleared at experiment
> 21 of 1,575.
>
> It has a failure mode we measured rather than hid: past a plate noise of sd 15 it
> does worse than random. That's in the docs, with the table.
>
> Next is a stopping rule: when is the answer good enough to stop paying for
> plates. It runs in your browser — nothing you type is uploaded.

---

## If you run long

Cut in this order:

1. Beat 1, paragraph 2 — the form on screen already makes the point.
2. Beat 2, the History section at 1:50. Keep it only if the run looks clean.
3. Beat 3, the EDBO+ sentence.
4. Beat 4, the cell-culture example.

**Never cut** the empty prediction column (beat 2) or the 20-of-20 (beat 3). One
shows the model refusing to bluff; the other is the entire result.

## Questions you will get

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

Every figure quoted here is in [results.md](results.md).
