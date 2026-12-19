PlateLoop — Build Spec
Christmas Final Hack 2026 · Track T02 AI for Science · Dec 19–20, Boston
Overview
PlateLoop proposes which experiments to run next, so a lab finds good conditions in tens of experiments instead of thousands.
A scientist defines the variables and their ranges. PlateLoop suggests a batch of conditions, the scientist runs them and enters the results, and the model updates and proposes the next batch. Each round narrows the search.
Pitch line. Self-driving labs are held back by high cost, complex infrastructure and limited accessibility (Nature Synthesis, 2026); the Acceleration Consortium alone holds a $200M grant for the field. LabLoop is the decision layer on its own, for labs that have the hands but not the robot.
Claim discipline. "Autonomous labs cost millions" was the original line and it is sourced only to vendor blogs and AI aggregators, so it is cut. Sub-$5,000 self-driving labs now exist, so the argument leads on accessibility, not price. See PITCH.md, where every figure is graded by evidence quality.
Prior art. EDBO+ (Doyle lab) is open source, multi-objective, EI by default, and already has a no-code web app; the Dreher-Doyle dataset benchmarked here is their data. The algorithm is not the claim. EDBO+ chooses conditions; LabLoop choreographs a plate: wells, automatic controls, reagent totals, a printable sheet and a timestamped prediction-versus-measurement record. Address this unprompted rather than waiting to be asked.
Origin. At Hackachusetts 2026 the team built PipetteCoach, a computer-vision tool that checks pipetting is done correctly; it placed second. That work showed the real bottleneck sits upstream: verifying execution does not help if the wrong conditions are being run. PlateLoop is new code addressing that half. Any PipetteCoach footage in the pitch is labelled as prior work from October 2026.
Scope. Software only. The deliverable is a decision layer plus a bench plan a human executes; there is no hardware in this build.
Architecture
The system has one hard boundary: an oracle that stands in for the lab, and a model that may only learn what the oracle hands back.
Oracle (dataset / bench / simulator)   ← ground truth, sealed
        │  .run(conditions) → readouts        one call = one experiment
        ▼
Observed set   starts at ~5 points, grows by batch_size per round
        │
        ▼
GP surrogate   refit from scratch each round on the observed set only
        │
        ▼
Acquisition    expected improvement + diversity filter
        │
        ▼
Bench plan     the batch of conditions, exported as CSV
Why the boundary matters. If the model is fitted on the whole dataset it already knows the optimum and the benchmark proves nothing. Enforce the boundary in code so it can be pointed at when a judge asks:
class Oracle:
    """Stands in for the lab. The only legal way to learn an outcome."""
    def __init__(self, y):
        self._y = y
        self.calls = 0
    def run(self, idx):
        self.calls += len(idx)
        return self._y[idx]
oracle.calls is the experiment budget counter and the number in the headline result.
Three interchangeable oracles, all behind the same interface, so the model code never changes:
Oracle	Purpose	Build time
Manual entry	The real workflow: a scientist types or pastes plate results	30 min
Dataset replay	The evidence: published experiments revealed one at a time	2 h
Simulator	The live demo: a hidden response surface with a known optimum	1 h
Build manual entry first. It is the actual product, and it keeps the loop working even if everything else slips.
Data
First choice: Olympus (pip install olympus). A Python package of experimentally derived benchmark sets from chemistry and materials science, with a common interface to 18 experiment-planning strategies. It supplies both the ground truth and the baselines, which collapses the benchmark work from four hours to one. It includes a colour-mixing dataset, and colour matching is an established self-driving-lab benchmark task because it requires experiment proposal, sample creation and sample analysis.
Fallback: a plain HTE table. Full-factorial high-throughput datasets have every condition combination measured, so the oracle can return any requested condition.
Dataset	Size	Where
Dreher–Doyle Buchwald–Hartwig (C–N yield)	3,955 reactions	github.com/doylelab/rxnpredict, or clean CSVs at github.com/rxn4chemistry/rxn_yields
Pfizer Suzuki–Miyaura (yield)	5,760 reactions	Same rxn_yields repo
Swiss Cat+ CO2 hydrogenation	144 catalysts, 6 BO generations	github.com/blaiszik/awesome-matchem-datasets
Iron Mind benchmark	3,000+ runs, 7 reaction tasks	huggingface.co/datasets/gomesgroup/iron-mind-data
Iron Mind already contains Bayesian, LLM and human baselines, which makes a comparison slide reading “our loop vs. random vs. expert human campaigns” cheap to produce.
The no-leakage rule. Build the feature matrix over the full condition space up front — knowing which conditions exist is fair, since a chemist knows their reagent shelf. Knowing their outcomes is not. Only Oracle.run() touches the outcome column.
Caveat to state on the slide. HTE datasets skew toward high-outcome experiments, and while widely used as benchmarks these problems were not designed for condition optimisation. Saying this unprompted costs nothing and is the kind of care the academic judges notice.
Core algorithm
A Gaussian process surrogate, refit each round on the observed set, plus expected improvement with a diversity filter to pick a batch.
Why a GP, not a neural network. Data is the expensive thing. With 5 to 40 points a GP gives calibrated uncertainty, which is exactly what the acquisition function consumes; a network would overfit and return no error bars. If asked whether a model was trained, the honest answer is stronger than a trained one: the GP is refit every round on only the experiments run so far, because a model needing thousands of labelled experiments cannot help you choose your first fifty.
import numpy as np
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import Matern, WhiteKernel, ConstantKernel
from scipy.stats import norm

def suggest(X_obs, y_obs, X_pool, batch_size=8, min_sep=0.12, span=None):
    gp = GaussianProcessRegressor(
        kernel=ConstantKernel(1.0) * Matern(nu=2.5) + WhiteKernel(1e-2),
        normalize_y=True, n_restarts_optimizer=3
    ).fit(X_obs, y_obs)

    mu, sd = gp.predict(X_pool, return_std=True)
    best = y_obs.max()
    z = (mu - best) / np.maximum(sd, 1e-9)
    ei = (mu - best) * norm.cdf(z) + sd * norm.pdf(z)

    picks = []
    for i in np.argsort(-ei):
        if all(np.linalg.norm((X_pool[i] - X_pool[j]) / span) > min_sep for j in picks):
            picks.append(i)
        if len(picks) == batch_size:
            break
    return np.array(picks), mu, sd
Seed design. Before the model has 2 × n_variables points, return a space-filling design instead of fitting. Without this the first batch is nonsense.
Batching is not cosmetic. A real lab runs a whole plate column at once, not one well at a time. The diversity filter stops the eight picks collapsing onto nearly identical conditions. Mention this — it signals familiarity with bench work.
Objective. Optimise Z-prime factor or signal-to-background rather than raw signal, so the system targets an assay that is fit for use. Z-prime = 1 − 3(sd_pos + sd_neg) / |mean_pos − mean_neg|; above 0.5 is generally treated as acceptable.
Do not attempt a meta-model trained across many campaigns to emit the next experiment directly. Amortised Bayesian optimisation needs many campaigns and careful validation, and would consume the whole day to underperform these forty lines.
Benchmark
The benchmark is the project. Without it this is an interface; with it, it is a result.
Baselines, all run through the identical loop, changing only how picks is chosen:
1.  random — uniform choice from the unseen pool.
2.  greedy — highest predicted mean, no uncertainty. Shows why exploration matters.
3.  grid — how many conditions a full factorial screen needs to guarantee the best.
Protocol. Run every policy over at least 20 random seeds and plot the mean and standard deviation of best-outcome-so-far against experiments used. A single run is not evidence, and an academic judge will discount everything that rests on one.
curves = {p: np.array([run_campaign(s, policy=p) for s in range(20)])
          for p in ["plateloop", "random", "greedy"]}
Headline metric. One sentence, with real numbers from the run:
Found a condition within 5% of the global optimum in a median of 48 experiments, 19 of 20 seeds. A full factorial screen of this space is 3,955 reactions — a 98.8% reduction. (The 37 written here before the benchmark existed was a guess; this is the measured figure. On Suzuki-Miyaura it is 26 experiments, 20 of 20 seeds, but there the loop ties greedy and only random trails — say so.)
Also report
• Repeatability: repeat one condition several times and give the spread. That is the measurement uncertainty.
• One honest failure mode, now measured rather than sketched: at a plate noise of sd 2, 14 of 20 campaigns report a physically impossible yield above 100%, and the loop's advantage over random decays from +6.2 points at sd 0 to -1.2 at sd 20, crossing over near sd 18. Run `labloop-benchmark --noise-levels 0 2 5 10 20`. Volunteering a limitation buys more credibility than an extra feature.
Interface
Four screens. The bench plan is what makes this a lab tool rather than an optimiser demo.
1.  Define run — name the variables, set ranges and units, choose the objective, set batch size.
2.  Bench (main screen) — left: the plate or condition map with this round’s picks highlighted and past rounds shaded by result. Right: a response-surface heatmap with stars on the suggested points and shading for uncertainty. Bottom: the bench plan with export and result entry.
3.  Progress — best objective against experiments used, with the baseline curves.
4.  Report — current best condition with its confidence interval, plus a short written summary of what the model learned.
The heatmap sharpening round by round is the best visual in the project. Spend time on it; it reads at a glance even to someone who does not know the mathematics.
The bench plan must be executable, not just a parameter list:
ROUND 3 — Plate 1, Column 3            Generated 14:22, Dec 19
─────────────────────────────────────────────
Well   Reagent A       Buffer    Incubation   Predicted
A3     40 uL (2.0 mM)  60 uL     25 min       0.71 +/- 0.09
B3     55 uL (2.8 mM)  45 uL     25 min       0.78 +/- 0.07
...
Controls: G3 = buffer only (neg)   H3 = 100 uL reagent A (pos)
Total reagent A needed: 390 uL
Export as CSV plus a printable map, and add the controls automatically. A real plate always carries them, and including them unprompted shows the workflow is understood. Every round exported with its conditions, predictions and measured results, timestamped, is also the answer to “is this auditable?”
Schedule
Code freeze is 11:59 pm Saturday. Expo opens 11:00 am Sunday, judging starts 2:00 pm, awards 5:00 pm. Venue: 10 St James Ave.
Time	Build	Done when
9:00–10:00	Project setup, data model for variables, rounds, observations	A run can be defined
10:00–11:30	Manual result entry plus bench-plan CSV export	Results can be entered for a round
11:30–1:00	GP and EI batch suggester	Suggest, observe, suggest again works
1:00–1:30	Lunch	Milestone 1: the loop closes
1:30–3:00	Simulator oracle, live interactive mode	A judge can watch it converge
3:00–4:30	Heatmap and condition-map interface	Milestone 2: it looks like a lab tool
4:30–6:00	Baselines and convergence chart over 20 seeds	Benchmark numbers exist
6:00–7:00	Dataset replay	Real-data slide ready
7:00–7:30	Dinner	
7:30–8:15	One physical round, filmed	30 s of bench footage
8:15–9:00	Written summary, polish	
9:00–9:45	Rehearse three times, feature freeze	Demo survives three runs
9:45–11:30	Video, slides, write-up	
11:30–11:59	Submit	Submitted
Fireside chat with Jamie Goldstein is 11:00 am; the Glasser.ai demo is 11:30 am. Send one person, keep the rest building.
Cut order if behind: written summary, then dataset replay, then heatmap polish. Never cut the suggest-observe-learn loop or the benchmark chart.
Risks
Risk	Mitigation
GP suggests nonsense in round 1	Space-filling seed design before fitting
Live convergence too slow to demo	Pre-load rounds 1–2 as a previous session, demo round 3 live
“It is just an optimiser”	Bench plan, controls, Z-prime objective, real-data replay
Olympus will not install	Fall back to the Buchwald–Hartwig CSV
Pitch and submission
Two minutes
1.  Origin, 20 s. PipetteCoach, second place, and what it taught. Label the footage as prior work.
2.  Problem, 15 s. One-variable-at-a-time optimisation persists in academic publishing and methodology training, and DoE uptake is slowed by a belief that it needs deep statistical expertise. The blocker is a missing entry-level starting point. Self-driving labs solve it with infrastructure most labs cannot host.
3.  Live demo, 45 s. Define a run, it designs eight conditions, enter results, the heatmap sharpens, round 2 beats round 1, reveal the hidden optimum.
4.  Evidence, 25 s. Benchmark chart plus the dataset replay number.
5.  Honest scope, 10 s. One round run by hand to confirm the loop closes end to end; robot integration is next.
6.  Vision, 15 s. Any lab that cannot afford automation can still get automated experimental design.
Prepared answers
Who asks	Question	Answer
Haihui Lan (MITEI, autonomous materials discovery)	Why a GP, not a network?	Data is expensive; 8–30 points, calibrated uncertainty for the acquisition function
Haihui Lan	Discontinuous response surfaces?	Matern assumes smoothness; a sharp cliff misleads it — that is the stated failure case
Gang Liu (cell and gene therapy CMC, QC)	How do you know the measurement is trustworthy?	Z-prime objective, controls on every plate, repeatability spread, timestamped CSV record
Gang Liu	Plate-to-plate variability, edge effects?	Not modelled yet; a plate-ID random effect and avoiding edge wells is the next step
Yuan Yuan (Boston College CS)	What exactly is the baseline?	Random sampling from the same ranges, and a full factorial grid at the same resolution, over 20 seeds
Anyone who knows the field	EDBO+ already exists and has a web app. What is new?	EDBO+ is excellent and comes from the lab whose data we benchmark on. It outputs a list of conditions; we output a plate -- wells, controls inserted automatically, reagent totals, printable sheet, audit record. Execution layer, not algorithm
Bill Jiao (General Instinct)	Who actually uses this?	Academic labs with no automation budget — they have the plates and the hands, not the robot
Weiying Wang (Physical AI track)	Where is the perception?	We are in the Science track; the physical half was PipetteCoach and camera read-back is the next build
Investors (Pillar, Taihill)	Who pays?	Labs spend budget on reagents and plate time; fewer screening rounds pays for itself. Per-lab licences to academic cores, then biotech process development
Online judges. Three of the four are filmmakers, judging largely from the video. Lead with the strongest 10 seconds, make the heatmap animation the hero shot, add captions, and keep the physical-round footage in — it matters more to them than to anyone else.
Submission checklist
[ ] Project name and one-line pitch
[ ] Track: AI for Science (T02)
[ ] Demo video, under 2 minutes, with the PipetteCoach clip labelled as prior work
[ ] Public GitHub repo with a README
[ ] Slides: problem, demo, how it works, results with numbers, roadmap, team
[ ] The before and after benchmark numbers — this is the evidence
[ ] Submitted before 11:59 pm, not at 11:58