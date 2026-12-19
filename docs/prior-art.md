# Prior art, and what is actually new here

Bayesian optimisation for reaction conditions is established, and **this project
does not claim the algorithm.** GP + expected improvement + batch diversity is
textbook.

The closest existing tool is **[EDBO+][edbo]** (Doyle lab, UCLA) — open source,
multi-objective, EI by default, and it already ships a no-code web app needing no
install. It comes from the same lab that produced the Dreher–Doyle dataset this
project benchmarks against.

The difference is the execution layer, not the mathematics:

> **EDBO+ chooses conditions. LabLoop choreographs a plate.**

EDBO+'s output is a list of conditions. LabLoop's is an executable bench plan —
plate map, well assignments, automatically inserted positive and negative controls,
total reagent volumes, a printable sheet, and a timestamped record of predictions
against measurements. Three things follow from that and are not claimed by the
algorithm: batching that matches how a plate is actually run, controls a scientist
did not have to remember, and an audit trail.

Specifically **not** claimed:

- being first to no-code BO — EDBO+'s web app got there;
- being first to human-in-the-loop BO — the literature got there;
- any novelty in the acquisition function.

## Why the decision layer alone

Self-driving labs are held back by "high costs, complex infrastructure and limited
accessibility" ([*Nature Synthesis*, 2026][ns]); the University of Toronto's
Acceleration Consortium alone holds a [$200M grant][ac] for the field. LabLoop is
the decision layer on its own, for labs that have the hands but not the robot.

Sub-$5,000 self-driving labs now exist, so the argument leads on accessibility, not
price. The fuller positioning, with each figure graded by evidence quality, is in
[pitch.md](pitch.md).

[ns]: https://www.nature.com/articles/s44160-026-01053-0
[ac]: https://acceleration.utoronto.ca/news
[edbo]: https://github.com/doyle-lab-ucla/edboplus
