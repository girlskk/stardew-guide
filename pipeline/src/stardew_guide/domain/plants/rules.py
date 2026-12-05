"""Native Tree.dayUpdate stage probabilities, independent of files and UI."""

import math


def stage_probabilities(normal, fertilizer_retry):
    """Fertilized trees retry only after their ordinary roll has failed.

    Inputs and results are probabilities from zero to one. This conditional
    probability is not a fixed maturity day or permission to bypass growth gates.
    """
    for value in (normal, fertilizer_retry):
        if (
            type(value) not in (float, int)
            or not math.isfinite(value)
            or not 0 <= value <= 1
        ):
            raise ValueError("Explicit native stage probabilities required")
    return float(normal), normal + (1 - normal) * fertilizer_retry
