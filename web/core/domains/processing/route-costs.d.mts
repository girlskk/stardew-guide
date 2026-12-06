interface CoalInput {
  coalUnits: number;
  coalReferencePrice: number;
}

export function netAfterCoal(
  route: CoalInput,
  baseNet: number,
  coalPrice: number,
): number;

export function auxiliaryCost(
  route: CoalInput,
  baseCost: number,
  coalPrice: number,
): number;
