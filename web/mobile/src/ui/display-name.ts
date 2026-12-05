/** 按带命名空间的原生标识查找，英文名称仅供展示。 */
export function displayEnglish(
  value: string | null | undefined,
  nativeId?: string,
): string | null {
  if (!value) {
    return null;
  }
  const identity = nativeId?.replace(/^\([A-Za-z]+\)/, "");
  const namespaced =
    identity !== undefined && /_|[a-z0-9]\.[a-z0-9]/i.test(identity);
  return namespaced && (value === nativeId || value === identity)
    ? null
    : value;
}
