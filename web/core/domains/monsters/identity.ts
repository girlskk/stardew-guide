const prefix = "(Monster)";

/** 为完整的原生怪物键添加命名空间，用于路由和共用置顶。 */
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
