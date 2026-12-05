import type { ArtisanEvents } from "./contracts";
export const defaultsArtisanEvents: ArtisanEvents = Object.freeze({
  susan: false,
  morganAnimalGoods: false,
  morganAnimalGoodsCurrent: false,
  marnieCheese: false,
  sigMansplainsHoney: false,
});
/** 显式传入用户选择，保留游戏规则对当前玩家的含义。 */
export function normalizeArtisanEvents(value: unknown): ArtisanEvents {
  const input =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const current = input.morganAnimalGoodsCurrent === true;
  return {
    susan: input.susan === true,
    morganAnimalGoods: input.morganAnimalGoods === true || current,
    morganAnimalGoodsCurrent: current,
    marnieCheese: input.marnieCheese === true,
    sigMansplainsHoney: input.sigMansplainsHoney === true,
  };
}
