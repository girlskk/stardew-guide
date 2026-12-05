const omittedProduceTypes = new Set([
  "category:-17",
  "category:-74",
  "category:-16",
  "category:0",
]);

/** These categories stay searchable in the complete result set. */
export function isPlanningProduceType(id: string): boolean {
  return !omittedProduceTypes.has(id);
}
