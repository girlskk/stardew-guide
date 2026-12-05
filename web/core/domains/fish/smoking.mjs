// Pure per-quality smoked-fish income from captured prices and explicit conditions.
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
