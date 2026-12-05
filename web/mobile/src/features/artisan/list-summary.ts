import type { ArtisanBranch } from "../../../../core/domains/artisan/contracts";

interface Method {
  readonly machine: string;
  readonly role: "aging" | "drop-in" | "nearby-flower" | "none";
  readonly inputs: Map<string, Set<string | null>>;
  readonly extras: readonly (readonly string[])[];
}

function alternatives(labels: readonly string[], more = "等"): string {
  // Different native objects can share one visible label, such as an egg's colors.
  const names = [...new Set(labels)];
  if (names.length <= 2) {
    return names.join("或");
  }
  return names.slice(0, 2).join("、") + more;
}

/** Keep each verified ingredient set with the specific device that accepts it. */
export function artisanProductionSummary(
  branches: readonly ArtisanBranch[],
  names: ReadonlyMap<string, string>,
): string {
  const methods = new Map<string, Method>();
  const machines = new Map<string, string>();
  const nameOf = (id: string) => names.get(id) ?? "名称未收录的原料";
  for (const branch of branches) {
    machines.set(branch.machineId, branch.machineName);
    if (branch.inputRole === "unknown") {
      continue;
    }
    for (const row of branch.cases) {
      if (row.status === "unresolved") {
        continue;
      }
      const { itemId, preserve } = row.input;
      if (branch.inputRole === "drop-in" && itemId === null) {
        continue;
      }
      const role = row.time.agingDays === null ? branch.inputRole : "aging";
      const extras = row.extraInputs.map((slot) =>
        [...new Set(slot.itemIds)].sort(),
      );
      const key = JSON.stringify([branch.machineId, role, extras]);
      const method = methods.get(key) ?? {
        machine: branch.machineName,
        role,
        inputs: new Map<string, Set<string | null>>(),
        extras,
      };
      if (itemId !== null) {
        const flavors = method.inputs.get(itemId) ?? new Set<string | null>();
        flavors.add(preserve);
        method.inputs.set(itemId, flavors);
      }
      methods.set(key, method);
    }
  }

  if (!methods.size) {
    return machines.size
      ? `已收录${[...machines.values()].join("、")}，具体原料尚待核实。`
      : "尚未收录加工原料和获取方式。";
  }

  const descriptions = [...methods.values()].map((method) => {
    const inputs = Array.from(method.inputs, ([id, flavors]) => {
      const namedFlavors = [...flavors].filter((preserve) => preserve !== null);
      return flavors.has(null)
        ? nameOf(id)
        : `${nameOf(id)}（${alternatives(namedFlavors.map(nameOf))}风味）`;
    });
    if (method.role === "nearby-flower") {
      return method.inputs.size
        ? `由${method.machine}产出，附近的花可决定蜜种`
        : `由${method.machine}产出野蜂蜜`;
    }

    const ingredients = [
      ...(inputs.length ? [alternatives(inputs, "等原料")] : []),
      ...method.extras.map((slot) => alternatives(slot.map(nameOf), "等辅料")),
    ].join("和");
    if (method.role === "none") {
      return ingredients
        ? `由${ingredients}经${method.machine}制成`
        : `由${method.machine}产出`;
    }
    return method.role === "aging"
      ? `将${ingredients}放入${method.machine}熟成`
      : `由${ingredients}经${method.machine}制成`;
  });
  return descriptions.join("，或") + "。";
}
