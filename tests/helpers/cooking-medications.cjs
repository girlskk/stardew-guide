// Independent current-source regression examples, captured 2026-10-18.
// This list is a test oracle, never a product scope or medication whitelist.
"use strict";
const sve = (name) => "(O)FlashShifter.StardewValleyExpandedCP_" + name;
const bear = (name) => "(O)MadDog.HashtagBearFam_" + name;
const sns = (name) => "(O)DN.SnS_" + name;
const regeneration = Object.freeze(
  [
    ["GreatGospelPotion", 7, 7, 490000],
    ["AngelWingPotion", 15, 0, 245000],
    ["TidesofFatePotion", 0, 5, 420000],
    ["FreeEnergyPotion", 0, 15, 245000],
    ["FantasiaPotion", 25, 25, 42000],
    ["DigitalMindWavePotion", 15, 6, 280000],
    ["GlaiveArtsPotion", 8, 12, 280000],
    ["NordswainsGlowPotion", 15, 15, 233100],
  ].map(([name, healthPerSecond, energyPerSecond, milliseconds]) =>
    Object.freeze({
      id: bear("RegenPotions_" + name),
      healthPerSecond,
      energyPerSecond,
      milliseconds,
    }),
  ),
);
const drink = Object.freeze([
  ...[
    "Haste_Elixir",
    "Marsh_Tonic",
    "Bombardier_Elixir",
    "Gravity_Elixir",
    "Lightning_Elixir",
  ].map(sve),
  ...[
    "GunnarBadPotion",
    "GunnarFirstPotion",
    "GunnarMysteryPotion",
    "GunnarPerfectPotion",
    "GunnarSecondPotion",
    "GunnarThirdPotion",
    "GunnarWeirdPotion",
  ].map(bear),
  ...regeneration.map((row) => row.id),
  ...[
    "verdantpotion",
    "scarletpotion",
    "heatherpotion",
    "zydratepotion",
    "pistachiopotion",
    "dahliapotion",
    "slushiepotion",
    "matrixpotion",
    "mcdougalpotion",
    "toirneachpotion",
  ].map(sns),
]);
const food = Object.freeze([
  ...["Armor_Elixir", "Hero_Elixir", "Aegis_Elixir", "Barbarian_Elixir"].map(
    sve,
  ),
  ...["GunnarPhoenixDown", "GunnarRemedyAll", "NineHerbsCharm"].map(bear),
]);
const independent = Object.freeze(
  [
    { id: "(O)772", buffId: "23" },
    { id: "(O)879", buffId: "24" },
  ].map(Object.freeze),
);
const noBuff = Object.freeze([
  "(O)349",
  "(O)351",
  "(O)773",
  "(O)DN.SnS_ReturnPotion",
]);
const negativeRecovery = Object.freeze(
  [
    { id: bear("GunnarWeirdPotion"), health: -25 },
    { id: bear("GunnarBadPotion"), health: -30, energy: -30 },
    { id: bear("GunnarMysteryPotion"), energy: -16 },
  ].map(Object.freeze),
);
module.exports = Object.freeze({
  drink,
  food,
  independent,
  noBuff,
  regeneration,
  negativeRecovery,
  all: Object.freeze([
    ...drink,
    ...food,
    ...independent.map((row) => row.id),
    ...noBuff,
  ]),
});
