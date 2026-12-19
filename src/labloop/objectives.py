"""What the loop is told to maximise.

Raw signal is the obvious objective and the wrong one. An assay is worth running
only if its positive and negative controls separate by more than their own scatter,
so the objective is a quality score computed from control wells -- which is also
why the bench plan carries controls on every plate rather than as decoration.
"""

from __future__ import annotations

import numpy as np

# Below this the separation is numerically meaningless, so Z-prime is reported at
# its floor rather than as a vast negative number. An assay whose controls do not
# separate is unusable; how unusable is not a question worth a float.
FLOOR = -1.0


def zprime(
    mean_pos: np.ndarray | float,
    sd_pos: np.ndarray | float,
    mean_neg: np.ndarray | float,
    sd_neg: np.ndarray | float,
) -> np.ndarray | float:
    """Z-prime factor: 1 - 3(sd_pos + sd_neg) / |mean_pos - mean_neg|.

    Above 0.5 is generally treated as an acceptable assay. The score is clipped
    to [FLOOR, 1]: it cannot exceed 1 by construction, and unbounded negatives
    would dominate a GP fitted on the observed set.
    """
    separation = np.abs(np.asarray(mean_pos, dtype=float) - np.asarray(mean_neg, dtype=float))
    z = 1.0 - 3.0 * (np.asarray(sd_pos, dtype=float) + np.asarray(sd_neg, dtype=float)) / np.maximum(
        separation, 1e-12
    )
    return np.clip(z, FLOOR, 1.0)


def signal_to_background(
    mean_pos: np.ndarray | float, mean_neg: np.ndarray | float
) -> np.ndarray | float:
    """Fold change of signal over blank. Says nothing about scatter, which is why
    Z-prime is the default: a 50-fold window with 50% CV is still unusable."""
    return np.asarray(mean_pos, dtype=float) / np.maximum(
        np.abs(np.asarray(mean_neg, dtype=float)), 1e-12
    )
