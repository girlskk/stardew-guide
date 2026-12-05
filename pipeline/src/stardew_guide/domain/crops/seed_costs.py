"""Seed expense for existing stock, separate from acquisition reference values.

Inputs are the native planting identity, explicit gold-purchase eligibility and
verified reference value in gold per seed. No acquisition assets are read here.
"""

import math


def effective_seed_cost(reference_cost, *, planting_id, gold_purchase_available):
    """Price planting cash inputs for owned stock and ordinary purchased seeds.

    A purchase route whose reference quote is unknown remains unknown; neither
    a missing value nor a material valuation establishes free replenishment.
    Native seed 499 uses existing ancient fruit in a Seed Maker: its planting
    cash expense is zero even when a limited shop also offers seeds.
    """
    if not isinstance(planting_id, str) or not planting_id.strip():
        raise ValueError("Planting identity must be an explicit nonempty string")
    if type(gold_purchase_available) is not bool:
        raise TypeError("Gold-purchase eligibility must be an explicit boolean")
    if reference_cost is not None and (
        isinstance(reference_cost, bool)
        or not isinstance(reference_cost, (int, float))
        or not math.isfinite(reference_cost)
        or reference_cost < 0
    ):
        raise ValueError("Reference seed cost must be nonnegative finite gold or None")
    return reference_cost if gold_purchase_available and planting_id != "499" else 0
