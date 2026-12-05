"""Speed-Gro scenarios using local HoeDirt.applySpeedIncreases phase rules."""

from stardew_guide.data import planting_fertilizers
from stardew_guide.domain.crops import fertilizer as fertilizer_rules
from stardew_guide.domain.crops import processing_work
from stardew_guide.domain.crops.returns import require_kind_id, require_plant_identity


def enrich_fertilizer(methods, data, crops, facts):
    methods["fertilizers"] = planting_fertilizers.FERTILIZERS
    methods["growth"] = {}
    methods["agriculturistGrowth"] = {}
    methods["paddyGrowth"] = {}
    methods["paddyAgriculturistGrowth"] = {}
    methods["machineNames"] = {
        mid: values[0] for mid, values in data["machines"].items()
    }
    for p in data["plants"]:
        if require_kind_id(p) != "crop":
            continue
        native_seed, rule = require_plant_identity(p)
        early = rule == "early-harvest"
        phases = crops[native_seed]["DaysInPhase"]
        base = phases[0] if early else sum(phases)
        assert base == p["growth"], (p["seed"], base, p["growth"])
        for agriculturist, calendars in [
            (False, methods["growth"]),
            (True, methods["agriculturistGrowth"]),
        ]:
            scenarios = {}
            for fertilizer in planting_fertilizers.FERTILIZERS:
                scenario = fertilizer_rules.growth_calendar(
                    phases,
                    boost=fertilizer["boost"],
                    agriculturist=agriculturist,
                    paddy=False,
                    early=early,
                    regrow=p["regrow"],
                )
                scenario.update(
                    {
                        "cost": p["cost"],
                        "seedCost": p["seedCost"],
                        "seedPurchaseAvailable": p["seedPurchaseAvailable"],
                    }
                )
                scenarios[fertilizer["id"]] = scenario
            calendars[p["seed"]] = scenarios
        if crops[native_seed].get("IsPaddyCrop") is True:
            for agriculturist, calendars in [
                (False, methods["paddyGrowth"]),
                (True, methods["paddyAgriculturistGrowth"]),
            ]:
                calendars[p["seed"]] = {}
                for fertilizer in planting_fertilizers.FERTILIZERS:
                    scenario = fertilizer_rules.growth_calendar(
                        phases,
                        boost=fertilizer["boost"],
                        agriculturist=agriculturist,
                        paddy=True,
                        early=early,
                        regrow=p["regrow"],
                    )
                    scenario.update(
                        {
                            "cost": p["cost"],
                            "seedCost": p["seedCost"],
                            "seedPurchaseAvailable": p["seedPurchaseAvailable"],
                        }
                    )
                    calendars[p["seed"]][fertilizer["id"]] = scenario
        for key, value in methods["plants"][p["seed"]].items():
            value.update(
                processing_work.harvest_work(
                    facts["plants"][p["seed"]][key]["selections"], data["routes"]
                )
            )
    return methods
