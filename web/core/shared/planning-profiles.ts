export type Profiles<T> = {
  profiles: { vanilla: T; modded: T };
};

export const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export function requireData(test: unknown, label: string): asserts test {
  if (!test) {
    throw new Error("规划资料字段无效 · " + label);
  }
}

export function assertProfiles(
  value: unknown,
): asserts value is Profiles<unknown> {
  requireData(
    record(value) &&
      Object.keys(value).join() === "profiles" &&
      record(value.profiles),
    "profiles",
  );
  for (const key of ["vanilla", "modded"]) {
    const profile = value.profiles[key];
    requireData(record(profile) && profile.profile === key, key);
  }
}
