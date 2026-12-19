# LabLoop — Problem, Market and Positioning

Research pack for the pitch, the demo and the judges' questions.
Christmas Final Hack 2026 · Track T02 AI for Science · Dec 19–20, Boston.

> **How to read the evidence grades.** Hackathon judges from academia will push on
> numbers. Every figure below carries a grade so you know which ones you can say
> flatly and which ones need a hedge.
>
> | Grade | Meaning | How to say it |
> | --- | --- | --- |
> | **[A]** | Peer-reviewed paper or primary institutional source | State it flatly |
> | **[B]** | Reputable secondary source, or single source not cross-checked | "Roughly", "one study found" |
> | **[C]** | Vendor blog, market-research page or AI-generated aggregator | Avoid on stage; background only |
> | **[OWN]** | Measured by our own benchmark in this repo | State it flatly, offer to show the run |
>
> **Never put a [C] number on a slide.** One challenged figure costs more
> credibility than the figure was ever going to buy you.

---

## 1. The problem, in three layers

The pitch works because these are three *different* problems that stack. Most
competitors solve layer 2. Almost nobody solves layer 1 for a lab without a robot.

### Layer 1 — How conditions actually get chosen at the bench

This is the real wedge, and it is better evidenced than the robot story.

- **One-variable-at-a-time is still the norm in academic chemistry.** A 2025
  practical guide for synthetic chemists states that experimental design in the
  synthetic chemistry community primarily focuses on optimising reaction conditions
  by modifying one variable at a time, and that OVAT optimisation persists in both
  academic publishing and methodology training. **[A]**
- **OFAT is structurally incapable of finding interactions.** It measures each
  factor's effect at one fixed setting of the others, so any effect that depends on
  a combination is invisible by construction. **[A]**
- **The blocker is believed complexity, not disagreement.** The same guide
  attributes slow uptake to a long-held belief that DoE is complex and requires deep
  statistical expertise, and frames the gap as a missing *entry-level starting
  point* rather than a missing method. **[A]**
- **Training is the named culprit.** A chemistry-focused review calls the training
  in this area for both current students and industrial scientists inadequate. A
  survey of engineers found weak statistical knowledge and low managerial commitment
  the most significant barriers, grouped as business, educational and technical —
  the technical ones including complex methodology and insufficient software. **[B]**
  *(That survey is ~2010 and engineering-focused; use it as colour, not as a stat.)*

> **The sentence this buys you:** "The bottleneck is not that chemists disagree with
> statistics. It is that there is no entry-level starting point. We built the entry
> level."

### Layer 2 — The automation gap

- **A $200-million grant** went to the University of Toronto to support the
  Acceleration Consortium's self-driving labs research. This is your "the field is
  real and well-funded" number. **[A]**
- **Widespread SDL adoption remains limited by high costs, complex infrastructure
  and limited accessibility** — the framing of a 2026 *Nature Synthesis* paper
  (RoboChem-Flex). This is the single best citation for the whole pitch, because a
  peer-reviewed venue says the accessibility problem out loud. **[A]**
- **Instrument communication fragmentation** is called the single biggest impediment
  to SDL adoption. **[B]**
- **Cost figures, handle with care:**
  - ~$800K equipment plus ~$80K/year maintenance for a physical/life-sciences lab **[C]**
  - Enterprise deployments (Chemspeed, cloud-lab services) "cost millions" **[C]**
  - $500K–$2M/year for software, compute and consumables per SDL cell, excluding
    hardware **[C]**
  - In-line analytical instruments are typically the largest cost component **[B]**
  - Counter-trend: low-cost builds now exist — autonomous liquid handling under
    ~$1,300, RoboChem-Flex targeting ~$5,000 in materials **[A/B]**

> **Pitch hygiene.** Your current line is "autonomous labs cost millions." That is
> **[C]**. Say instead: *"A peer-reviewed 2026 paper frames SDL adoption as limited
> by high cost, complex infrastructure and limited accessibility"* **[A]**, and let
> the $200M grant carry the scale. Same rhetorical work, defensible under challenge.
>
> **Know the counter-argument before a judge raises it:** cheap SDLs are arriving
> (~$1.3K–$5K builds). Your answer is that those are *hardware* projects solving
> execution, and they still need a decision layer — which is what you are. Cheap
> robots make your market bigger, not smaller.

### Layer 3 — Why Bayesian optimisation hasn't landed yet

Useful because it pre-empts "why hasn't someone done this?"

- **Python was the barrier.** Earlier BO packages required knowledge of Python to
  operate — a major obstacle for organic chemists. **[A]**
- **Intuition-first culture.** A 2026 perspective notes intuition-based optimisation
  is the norm in academic chemistry even where algorithmic methods are more
  efficient. **[B]**
- **Real technical limits:** BO shows slow cold-start performance and poor
  scalability in high dimensions, handles missing domain points poorly, and requires
  a fixed search space fixed before the campaign starts. **[A]**

> The cold-start weakness is **ours too** — see §6. Name it first.

---

## 2. The market: who else is in this space

### 2a. Open-source academic tools — your real competition

| Tool | Who | What it does | Relevance to us |
| --- | --- | --- | --- |
| **EDBO+** | Doyle lab (UCLA) | Multi-objective BO for reactions. Open source. **Has a web app with a step-by-step GUI, no install, for users with little or no coding background.** Default acquisition: EI. | ⚠️ **Closest competitor. Same lab that produced our benchmark dataset.** |
| **BayBE** | Merck KGaA | Industrial/real-world BO, transfer learning, heavy documentation. Default acquisition: UCB. | Industrial, not bench-facing |
| **BoFire** | BASF | DoE strategies + true multi-objective, Pydantic serialisation | Industrial |
| **Summit** | Lapkin group | Benchmarking BO strategies for reaction optimisation | Benchmark-oriented, not a product |
| **Olympus / Atlas** | Aspuru-Guzik group | Benchmark surfaces + planner interface | We cite Olympus in SPEC as a data option |
| **NUBO** | — | Transparent BO package | Minor |

**You must address EDBO+ head-on.** It is from the Doyle lab, it is open source, it
is multi-objective, it already has a no-code web app, and the Dreher–Doyle dataset we
benchmark on is *their* data. If a judge knows this field, they know EDBO+. Walking
in claiming "nobody has made BO accessible to chemists" will end the conversation.

Your honest position: **EDBO+ chooses conditions; LabLoop choreographs a plate.**
EDBO+'s output is a list of conditions. Ours is an executable bench plan — plate
map, well assignments, automatically inserted positive and negative controls, total
reagent volumes, a printable sheet, and a timestamped audit record of predictions
versus measurements. That is an execution-layer difference, not an algorithm claim.

### 2b. Commercial platforms

| Company | Positioning | Pricing |
| --- | --- | --- |
| **Atinary (SDLabs)** | No-code AI for closed-loop experimentation; runs on AWS; cited with Takeda and MIT | No public price; free tier/trial listed **[C]** |
| **Citrine Informatics** | Enterprise materials informatics | Enterprise-custom, demo-gated; long procurement cycles **[C]** |
| **Uncountable** | R&D experiment data + ML platform | Not public |
| **Albert Invent** | Software for research teams | Not public |
| **Chemspeed / cloud labs** | Hardware + orchestration | Millions **[C]** |

**The finding that matters: no vendor publishes academic pricing.** Everything is
demo-gated enterprise sales with long procurement cycles. For a postdoc with a plate
and a deadline, a demo-gated enterprise contract is functionally the same as no
product at all. *That* is your market gap — distribution and procurement, not
capability.

Atinary is the closest commercial analogue (no-code, closed-loop). Do not claim the
category is empty. Claim the *academic-accessible* segment is empty.

### 2c. The validating prior art — cite it, don't hide it

A polymer-blend phase-diagram study explicitly separates algorithmic decision-making
from experimental execution, and argues this separation is what lets such workflows
be deployed in manual laboratory settings. **[A]**

The Doyle lab's own EDBO paper describes its framework as compatible with both
automated systems and human-in-the-loop experimentation such as bench-scale
screening, and reports that Bayesian optimisation outperforms human decision-making
in efficiency and consistency. **[A]**

> **Use this as a weapon, not a threat.** "We are not guessing that this works
> without a robot — the literature already separates decision-making from execution
> and shows BO beating human chemists. What's missing is a tool that treats the
> human as the actuator and gives them something they can actually run."
>
> It also hands you the strongest possible answer to "does this really help?":
> *Bayesian optimisation outperforms human decision-making in efficiency and
> consistency* — published, from the lab whose data we benchmark on.

---

## 3. Where LabLoop actually sits

```
             robot required          no robot required
           ┌──────────────────────┬──────────────────────┐
enterprise │ Chemspeed, cloud     │ Citrine, Uncountable │
  budget   │ labs, Atinary SDLabs │ Albert Invent        │
           ├──────────────────────┼──────────────────────┤
   no      │ cheap SDL builds     │   ← LabLoop          │
  budget   │ (RoboChem-Flex...)   │   EDBO+ web app      │
           └──────────────────────┴──────────────────────┘
```

Only one square has a free, install-free, bench-facing tool in it, and the one
competitor there (EDBO+) stops at the condition list.

**Positioning line:** *The decision layer, unbundled from the robot — for labs that
have the hands but not the hardware.*

---

## 4. Four defensible differentiators

Ranked by how well they survive a hostile question. Lead with 1 and 2.

1. **The output is a bench plan, not a parameter list.** Plate map, wells, controls
   added automatically, reagent totals, printable + CSV. A real plate always carries
   controls; emitting them unprompted shows the workflow is understood. *This is the
   single thing no competitor in our square does.*
2. **Assay quality is the objective, not just yield.** Z-prime = 1 −
   3(sd_pos + sd_neg)/|mean_pos − mean_neg|, >0.5 generally treated as acceptable,
   computed from four replicate positive and negative controls per condition. Built
   and benchmarked, not planned: `--objective zprime`. Two independent hidden
   surfaces mean the best assay is *not* the loudest condition (0.91 at mid-signal
   against 0.72 at peak signal), so chasing raw yield walks past it. This is the
   answer to the QC judge (Gang Liu).
3. **Auditability by construction.** Every round exported with conditions,
   predictions, measured results and timestamps. The sealed-oracle boundary is
   enforced *in code* (`oracle.calls` is the budget counter), so "did you leak the
   answer?" is answered by pointing at a class, not by assertion.
4. **Zero marginal cost and zero install.** No hardware, no procurement, no licence.

**What is NOT a differentiator — do not claim these:**
- The algorithm. GP + EI + batch diversity is textbook, and EDBO+ does EI too.
- Being first to human-in-the-loop BO. The literature got there (§2c).
- Being first to no-code BO. EDBO+'s web app got there.

---

## 5. Our measured evidence [OWN]

From `uv run python -m labloop.benchmark`, 20 seeds, 80 experiments, batch 8.

**Dreher–Doyle Buchwald–Hartwig** — 3,955 conditions:

| policy | best yield | reached ≤5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| **labloop** | **99.3 ± 1.4** | **20/20** | 28 |
| greedy | 97.9 ± 3.4 | 16/20 | **26** |
| random | 92.9 ± 5.4 | 9/20 | >80 |

> Found a condition within 5% of the global optimum in a median of 28 experiments
> (20/20 seeds). A full factorial screen is 3,955 reactions — a **99.3% reduction**.

Read the last two columns together, and say this before a judge finds it: greedy's
median is two experiments faster and it **fails outright on 4 seeds in 20**. You get
one campaign at a bench, not twenty, so reliability is the column that matters.

**Pfizer Suzuki–Miyaura** — 5,760 conditions: median 25 experiments, 20/20 seeds,
**99.6% reduction**. But **greedy ties labloop** (99.10 ± 0.96 against 99.07 ± 0.90,
both 20/20). Only random trails. Report it that way.

**Assay quality (Z-prime)** — same 3,955-condition space, simulated control
replicates: **greedy 0.876, 19/20 wins this one**; labloop 0.873, 18/20, but gets
there sooner (median 17 against 20); random 0.850, 16/20. Volunteer the loss — on a
surface where signal and variability are independent the posterior mean already
carries most of the information. Say unprompted that the readout is simulated —
the published tables measure each condition once, so there is no real-data Z-prime to
replay. The condition space is real; the control wells are not.

---

## 6. Known weaknesses — say these before a judge finds them

Volunteering a limitation buys more credibility than an extra feature, and the
academic judges will notice.

1. **Our GP's uncertainty saturates.** We measured `median(sd) == max(sd)` across
   the pool for most rounds: in 44-dimensional one-hot space with 8–40 points,
   nearly every unseen condition returns the prior variance. **EI's exploration term
   goes flat and EI degenerates to greedy** — which is exactly why those two curves
   overlap until ~50 experiments. We tested ARD (per-dimension length scales): still
   ~95% saturated, and it would overfit 44 length scales on 40 points. This is
   intrinsic to categorical space at this budget, not a tuning bug. **[OWN]**
   - *Matches the literature's known cold-start and high-dimensionality weaknesses
     of BO* **[A]** — so you are describing a field-level open problem, not a bug.
2. **We tie greedy on Suzuki.** That problem is easy enough that exploration buys
   nothing.
3. **Smoothness assumption.** A Matérn kernel assumes a smooth surface; a sharp
   cliff misleads it. (Prepared answer for Haihui Lan.)
4. **HTE datasets skew toward high-outcome experiments** and were not designed for
   condition optimisation. Say it unprompted — it costs nothing.
5. **Fixed search space.** BO requires the condition space defined up front; it
   handles missing domain points poorly. **[A]** EDBO+ specifically added mid-campaign
   space changes, which we do not have.
6. **No plate-to-plate variability or edge effects modelled.** A plate-ID random
   effect and avoiding edge wells is the next step.

---

## 7. Two-minute pitch, with the evidence slotted in

| # | Beat | Time | Say |
| --- | --- | --- | --- |
| 1 | Origin | 20s | PipetteCoach, 2nd place, Hackachusetts Oct 2026 — label footage as prior work. "Verifying execution doesn't help if you're running the wrong conditions." |
| 2 | Problem | 15s | OVAT persists in academic publishing and methodology training **[A]**. The blocker is a missing entry-level starting point, not disagreement **[A]**. |
| 3 | Gap | 10s | $200M to Toronto for self-driving labs **[A]**; a 2026 *Nature Synthesis* paper frames adoption as limited by cost, infrastructure and accessibility **[A]**. |
| 4 | Live demo | 45s | Define a run → 8 conditions → enter results → heatmap sharpens → round 2 beats round 1 → reveal hidden optimum. |
| 5 | Evidence | 25s | 99.3% reduction, 20/20 seeds, 20 seeds per policy, clears the bar on 20/20 seeds where greedy fails 4. Name the Suzuki tie and the Z-prime loss. |
| 6 | Honest scope | 10s | One round run by hand. GP uncertainty saturates in categorical space. Robot integration next. |
| 7 | Vision | 15s | Any lab that cannot afford automation can still get automated experimental design. |

**For the filmmaker judges (3 of 4 online judges):** the heatmap sharpening round by
round is the hero shot. Lead with the strongest 10 seconds, caption everything, keep
the physical-round footage — it matters more to them than to the academics.

---

## 8. Q&A prep — the hard ones

**"EDBO+ already exists, and has a web app. What's new?"**
> The most likely killer question. "EDBO+ is excellent and it's from the lab whose
> data we benchmark on. It chooses conditions. We choreograph a plate: well
> assignments, controls inserted automatically, reagent totals, a printable sheet
> and a timestamped record of prediction versus measurement. The algorithm isn't our
> claim — the execution layer is."

**"Isn't this just an optimiser with a UI?"**
> Bench plan with automatic controls, Z-prime objective, real-data replay on 3,955
> published reactions, auditable export. An optimiser doesn't know a plate has edges
> or needs controls.

**"Why a GP, not a neural network?"** *(Haihui Lan)*
> Data is the expensive thing. With 8–40 points a GP gives calibrated uncertainty,
> which is exactly what the acquisition function consumes; a network would overfit
> and return no error bars. The honest answer is stronger than a trained model: a
> model that needs thousands of labelled experiments cannot help you choose your
> first fifty.

**"Discontinuous response surfaces?"** *(Haihui Lan)*
> Matérn assumes smoothness; a sharp cliff misleads it — that's our stated failure
> case. Related: we measured our posterior variance saturating in one-hot space,
> which collapses EI toward greedy early on. Known cold-start and high-dimension
> weaknesses of BO generally.

**"How do you know the measurement is trustworthy?"** *(Gang Liu)*
> Z-prime objective, controls on every plate, repeatability spread (8 repeats of the
> best condition: 0.875 ± 0.025), timestamped CSV. And the limit stated first: on a
> noiseless dataset replay the repeat spread is zero by construction, because the
> published table holds one measurement per condition.

**"Plate-to-plate variability, edge effects?"** *(Gang Liu)*
> Not modelled. A plate-ID random effect and avoiding edge wells is the next step.

**"What exactly is the baseline?"** *(Yuan Yuan)*
> Random from the same pool, and greedy — highest predicted mean, no uncertainty —
> plus a full factorial at the same resolution as the reference count. 20 seeds,
> mean and sd. Identical loop; only the pick function differs.

**"Who actually uses this?"** *(Bill Jiao)*
> Academic cores with no automation budget. Concretely: no vendor in this space
> publishes academic pricing — it's all demo-gated enterprise sales with long
> procurement cycles. A postdoc with a plate and a deadline cannot buy any of it.

**"Who pays?"** *(Pillar, Taihill)*
> Labs spend budget on reagents and plate time; fewer screening rounds pays for
> itself. Per-lab licences to academic cores, then biotech process development.
> The wedge is distribution, not capability — we reach a buyer the enterprise
> vendors structurally cannot serve.

**"Cheap self-driving labs are coming — doesn't that kill you?"**
> Opposite. Those are hardware projects solving execution. They still need a
> decision layer, and instrument-protocol fragmentation is called the single biggest
> impediment to SDL adoption. More cheap robots means more labs needing what we do.

**"Where's the perception?"** *(Weiying Wang)*
> We're in the Science track; the physical half was PipetteCoach, and camera
> read-back of plate results is the next build.

---

## 9. Sources

Peer-reviewed / primary **[A]**:
- [A practical start-up guide for synthetic chemists to implement DoE](https://pmc.ncbi.nlm.nih.gov/articles/PMC12150262/) — OVAT persistence, believed complexity, missing entry point
- [A flexible and affordable self-driving laboratory for automated reaction optimization](https://www.nature.com/articles/s44160-026-01053-0) — *Nature Synthesis* 2026, RoboChem-Flex; cost/infrastructure/accessibility framing
- [U of T $200-million grant, Acceleration Consortium](https://acceleration.utoronto.ca/news) — scale of field funding
- [Bayesian reaction optimization as a tool for chemical synthesis](https://doyle.chem.ucla.edu/wp-content/uploads/2021/02/58.-Bayesian-reaction-optimization-as-a-tool-for-chemical-synthesis.pdf) — Doyle lab EDBO; human-in-the-loop bench-scale; BO beats human decision-making
- [A multi-objective active learning platform and web app for reaction optimization](https://chemrxiv.org/engage/api-gateway/chemrxiv/assets/orp/resource/item/62f6966269f3a5df46b5584b/original/a-multi-objective-active-learning-platform-and-web-app-for-reaction-optimization.pdf) — EDBO+ and its web app
- [A practical guide to Bayesian optimization for organic chemists](https://www.cell.com/chem-catalysis/fulltext/S2667-1093(26)00241-1?rss=yes) — tool comparison, acquisition defaults, Python barrier
- [Flory–Huggins-informed human-in-the-loop BO for polymer blends](https://pubs.rsc.org/dd/article/5/4/1675-1688/1241028) — separating decision-making from execution enables manual labs
- [Robustness under parameter and problem domain alterations of BO methods](https://link.springer.com/article/10.1186/s13321-022-00641-4) — missing domain points, fixed search space
- [Smart mechanochemistry: OFAT vs DoE vs ML](https://pubs.rsc.org/mr/article/3/2/254-264/1230327) — OFAT misses interactions
- [Autonomous 'self-driving' laboratories: technology and policy review](https://royalsocietypublishing.org/rsos/article/12/7/250646/235354/Autonomous-self-driving-laboratories-a-review-of) — Royal Society review

Secondary **[B]**:
- [Machine learning for synthetic organic chemistry: methods, applications, best practices](https://onlinelibrary.wiley.com/doi/10.1002/anov.70032)
- [BoFire: Bayesian Optimization Framework Intended for Real Experiments](https://arxiv.org/pdf/2408.05040)
- [Barriers faced by engineers when applying design of experiments](https://www.researchgate.net/publication/238327228_Barriers_faced_by_engineers_when_applying_design_of_experiments)
- [Robots as lab partners: chemists' perspectives](https://pmc.ncbi.nlm.nih.gov/articles/PMC13811912)
- [Democratizing self-driving labs: low-cost 3D printing](https://www.sciencedirect.com/org/science/article/pii/S2635098X25000968)

Vendor / aggregator **[C]** — background only, never on a slide:
- [Atinary SDLabs on AWS (Takeda, MIT)](https://aws.amazon.com/blogs/physical-ai/atinarys-ai-self-driving-labs-on-aws-accelerate-rd-for-takeda-and-mit/)
- [Atinary vs Citrine comparison](https://slashdot.org/software/comparison/Atinary-SDLabs-Platform-vs-Citrine/)
- [Uncountable alternatives and competitors](https://www.cbinsights.com/company/uncountable/alternatives-competitors)
- [Self-driving labs in 2026: what works vs hype](https://qpillars.com/blog/self-driving-labs-2026-what-works-vs-hype)
- [Self-driving labs in pharma](https://intuitionlabs.ai/articles/self-driving-labs-pharma-rd)

### Gaps worth knowing

Searches did **not** find: any survey quantifying DoE adoption rates in academic
chemistry labs; any study quantifying reagent waste from OFAT; published academic
pricing for any commercial vendor; head-to-head benchmarks of EDBO+ vs BayBE vs
Summit. If you want a number in any of those slots, it does not currently exist in
public literature — so either don't claim it, or generate it yourself.
