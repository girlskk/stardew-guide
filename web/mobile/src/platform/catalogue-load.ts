/** 在目录资料请求失效后忽略迟到的成功或失败。 */
export function observeCatalogueLoad<T>(
  load: () => Promise<T>,
  onStart: () => void,
  onLoaded: (data: T) => void,
  onFailed: (error: unknown) => void,
): () => void {
  let active = true;
  onStart();
  void load().then(
    (data) => {
      if (active) {
        onLoaded(data);
      }
    },
    (error: unknown) => {
      if (active) {
        onFailed(error);
      }
    },
  );
  return () => {
    active = false;
  };
}
