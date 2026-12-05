const prefix = "(Monster)";

/** Namespace the exact native monster key for routes and shared pins. */
export function monsterEntityId(nativeId: string): string {
  return prefix + nativeId;
}

export function isMonsterIdentity(value: string): boolean {
  if (!value.startsWith(prefix)) {
    return false;
  }
  const nativeId = value.slice(prefix.length);
  return (
    nativeId.length > 0 &&
    nativeId.trim() === nativeId &&
    !nativeId.startsWith(prefix) &&
    Array.from(nativeId).every((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
  );
}
