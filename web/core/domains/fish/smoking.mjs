// 按已采集的价格和明确条件计算各品质熏鱼的纯收益模型。
function project(
  records,
  qualities,
  { profession, artisan, rivera, coalPrice },
) {
  return records.flatMap((record) =>
    qualities.map((quality) => {
      const raw = (rivera ? record.riveraPrices : record.prices)[profession][
        quality
      ];
      const smoked = (rivera ? record.riveraSmoked : record.smoked)[
        artisan ? 1 : 0
      ][profession][quality];
      const net = smoked - coalPrice;
      return { ...record, quality, raw, smoked, net, gain: net - raw };
    }),
  );
}
export { project };
