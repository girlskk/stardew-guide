const omittedProduceTypes = new Set([
  "category:-17",
  "category:-74",
  "category:-16",
  "category:0",
]);

/** 这些类别在完整结果中仍可搜索。 */
export function isPlanningProduceType(id: string): boolean {
  return !omittedProduceTypes.has(id);
}
