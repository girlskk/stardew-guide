export const cultivationTypeLabels: Readonly<Record<string, string>> = {
  crop: "作物",
  "fruit-tree": "果树",
  bush: "灌木",
};

const produceTypeLabels: Readonly<Record<string, string>> = {
  "category:-75": "蔬菜",
  "category:-79": "水果",
  "category:-74": "种子",
  "tag:herb_item": "草药",
  "category:-80": "花",
  "category:-81": "采集物",
};

const produceOrder = [
  "category:-75",
  "category:-79",
  "category:-80",
  "tag:herb_item",
  "category:-81",
];

export function planningProduceOptions(ids: readonly string[]) {
  const ordered = [
    ...produceOrder.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !produceOrder.includes(id)),
  ];
  return ordered.map((value) => ({
    value,
    label: produceTypeLabels[value] ?? value,
  }));
}
