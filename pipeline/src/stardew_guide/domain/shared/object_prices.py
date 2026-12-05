"""Pure eligibility predicates from the captured Object.getPriceAfterMultipliers.

Inputs are the game's original internal Name and numeric Category. Localized
labels, production origin and item IDs are not substitutes for those inputs.
"""


def rancher_applies(internal_name, category):
    """Whether profession 0 adds its sale multiplier to this object."""
    name = internal_name.lower() if isinstance(internal_name, str) else ""
    return category in (-5, -6, -18) or any(
        token in name for token in ("mayonnaise", "cheese", "cloth", "wool")
    )
