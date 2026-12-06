"use strict";

const assert = require("node:assert/strict");
const Cell = require("../../../helpers/item-detail-cell-oracle.cjs");

module.exports = ({
  closeItem,
  focused,
  itemDialog,
  openClient,
  press,
  query,
  refinementShot,
  renderedItem,
  route,
  truth,
  waitItem,
}) => {
  function playerText(result) {
    return Cell.resultText(result);
  }

  async function readableRepairs(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const samples = [];
    for (const id of [
      "(O)186",
      "(O)771",
      "(TR)MagicHairDye",
      "(O)888",
      "(S)1191",
    ]) {
      const result = await query(page, {
        id,
      });
      assert.equal(result.status, "ready", id);
      assert(
        !/PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|\bitem_[a-z_]+|arrow_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions/.test(
          playerText(result),
        ),
        "No implementation tokens " + id,
      );
      await openClient(page, frame, {
        id,
      });
      await renderedItem(page, result);
      if (id === "(O)186") {
        const food = result.sections.find(
          (section) => section.id === "cooking:cooking-consumption",
        );
        assert(
          food && food.rows.values.length === 4,
          "All milk qualities have consumption and price",
        );
        assert.equal(
          result.acquisitions.filter((row) => row.kind === "animal").length,
          2,
        );
        assert(
          !result.sections.some(
            (section) => section.id === "animals:animal-product-sources",
          ),
        );
        for (const quality of [0, 1, 2, 4]) {
          assert(
            (
              await query(page, {
                id,
                quality,
                preserve: null,
              })
            ).selectedVariantId,
            "Legal quality " + quality,
          );
        }
      }
      if (id === "(TR)MagicHairDye") {
        assert(
          result.acquisitions.some(
            (row) =>
              Cell.cellText(row.cost).includes("100") &&
              Cell.cellText(row.cost).includes("卡利科"),
          ),
        );
      }
      if (id === "(O)888") {
        assert(
          !result.acquisitions.some((row) =>
            /1000\s*g/.test(Cell.cellText(row.cost)),
          ),
        );
      }
      if (id === "(O)186") {
        await refinementShot(page, i, "milk-unified");
      }
      if (id === "(TR)MagicHairDye") {
        await refinementShot(page, i, "barter-cost");
      }
      if (id === "(O)771") {
        await refinementShot(page, i, "pond-unified");
      }
      if (id === "(S)1191") {
        await itemDialog(page)
          .locator('[data-item-section="combat:combat-equipment-attributes"]')
          .count();
        await refinementShot(page, i, "tailoring-readable");
      }
      samples.push({
        id,
        acquisitions: result.acquisitions.length,
      });
      await closeItem(page, i);
    }
    if (i.profile === "modded") {
      for (const id of [
        "Cornucopia_Olive",
        "Cornucopia_Peppercorn",
        "Cornucopia_BayLeaves",
      ]) {
        const result = await query(page, {
          id: "(O)" + id,
        });
        assert(playerText(result).includes("每日"));
        assert(!/1、2、3、4、5/.test(playerText(result)));
      }
      const fiber = await query(page, {
        id: "(O)771",
      });
      assert(
        fiber.acquisitions.some(
          (row) =>
            row.kind === "pond" &&
            row.reference?.id ===
              "(O)FlashShifter.StardewValleyExpandedCP_Fiber_Goby" &&
            Cell.cellText(row.quantity).includes("8"),
        ),
      );
      for (const id of [
        "(W)DN.SnS_Bow",
        "(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring",
        "(T)DN.SnS_StygiumAxe",
      ]) {
        const result = await query(page, {
          id,
        });
        assert.equal(result.status, "ready");
        assert(
          !/arrow_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions|PLAYER_[A-Z_]+|HasMod/.test(
            playerText(result),
          ),
        );
        if (id.includes("Fairy_Doe")) {
          assert(
            result.acquisitions.some(
              (row) =>
                Cell.cellText(row.cost).includes("250") &&
                Cell.cellText(row.cost).includes("灵魂精华"),
            ),
          );
        }
      }
    }
    return {
      samples,
      allMilkQualities: true,
      unifiedSources: true,
      dates: true,
      noRawCodes: true,
    };
  }

  async function fishNameRepairs(page, i) {
    const frame = await route(page, "#/fish/smoking");
    await frame.locator("#smoke-search").fill("鲟鱼");
    const button = frame.locator(
      '#smoking tbody tr[data-quality="2"] button[data-smoking-fish-open="698"]',
    );
    await button.waitFor({
      state: "visible",
    });
    const rowId = await button.evaluate(
      (node) => node.closest("tr").dataset.recordId,
    );
    await press(button, i);
    await waitItem(page, "(O)698");
    const selected = await itemDialog(page).getAttribute("data-variant-id");
    const detail = await query(page, {
      id: "(O)698",
      quality: 2,
    });
    assert.equal(selected, detail.selectedVariantId);
    assert.equal(
      detail.variants.find((variant) => variant.id === selected)?.quality,
      2,
    );
    await closeItem(page, i);
    await focused(frame, button);
    const sites = await route(page, "#/fish/sites");
    await press(
      sites.locator("#fishing-sites-table button[data-site-detail]").first(),
      i,
    );
    await sites.locator("#site-dialog[open]").waitFor({
      state: "visible",
    });
    const fish = sites
      .locator("#site-detail-body button[data-site-fish-open]")
      .first();
    const id = await fish.getAttribute("data-site-fish-open");
    await press(fish, i);
    await waitItem(page, "(O)" + id);
    await closeItem(page, i);
    await sites.locator("#site-dialog[open]").waitFor({
      state: "visible",
    });
    await press(sites.locator('#site-dialog [aria-label="关闭地点详情"]'), i);
    return {
      smokingQuality: 2,
      rowId,
      focusPreserved: true,
      siteFish: id,
      siteReturn: true,
    };
  }

  async function catalogueSweep(page, i) {
    await route(page, "#/cooking/catalogue");
    const data = truth[i.profile];
    const ids = [
      ...new Set([
        ...data.combat.equipment.map((row) => row.itemId),
        ...data.cooking.ingredientItems.map((row) => row.id),
      ]),
    ];
    const evidence = await page.evaluate(async (ids) => {
      const forbidden =
        /PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|\bitem_[a-z_]+|arrow_item|bullet_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions|\bHasMod\b|DN\.SnS|\b[A-Z]+_[A-Z_]+\b/;
      const errors = [];
      const unknown = [];
      const duplicates = [];
      let checked = 0;
      let animal = 0;
      let pond = 0;
      const cell = (value) =>
        value && typeof value === "object"
          ? value.tokens
              .map((token) => (typeof token === "string" ? token : token.label))
              .join("")
          : value === null
            ? "待补充"
            : String(value);
      const text = (result) =>
        [
          result.item.name,
          result.item.description,
          ...result.sections.flatMap((section) => [
            section.title,
            ...(section.paragraphs || []).map(cell),
            ...(section.facts || []).map((row) => cell(row.value)),
            ...(section.rows?.values || []).flat().map(cell),
            ...(section.links || []).map((row) => row.label),
          ]),
          ...(result.acquisitions || []).flatMap((row) => [
            row.label,
            cell(row.cost),
            cell(row.quantity),
            cell(row.condition),
          ]),
        ].join(" ");
      for (let offset = 0; offset < ids.length; offset += 8) {
        for (const result of await Promise.all(
          ids.slice(offset, offset + 8).map((id) =>
            GuideItemDetailService.query({
              id,
            }),
          ),
        )) {
          checked++;
          if (result.status !== "ready") {
            unknown.push(result.reference?.id || ids[offset]);
            continue;
          }
          const match = text(result).match(forbidden);
          if (match) {
            errors.push({
              id: result.item.id,
              token: match[0],
              text: text(result).slice(
                Math.max(0, match.index - 80),
                match.index + 160,
              ),
            });
          }
          const keys = result.acquisitions.map((row) =>
            JSON.stringify([row.kind, row.id]),
          );
          if (keys.length !== new Set(keys).size) {
            duplicates.push(result.item.id);
          }
          animal += result.acquisitions.filter(
            (row) => row.kind === "animal",
          ).length;
          pond += result.acquisitions.filter(
            (row) => row.kind === "pond",
          ).length;
        }
      }
      return {
        checked,
        errors,
        unknown,
        duplicates,
        animal,
        pond,
      };
    }, ids);
    assert.deepEqual(
      evidence.errors,
      [],
      "All current equipment and ingredients use readable player text",
    );
    assert.deepEqual(evidence.duplicates, []);
    assert.deepEqual(
      evidence.unknown,
      [],
      "Every current native entry is queryable",
    );
    return evidence;
  }

  async function factoryNativeMetadata(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const facts = truth[i.profile].cooking;
    const checked = [];
    for (const id of ["(O)DriedFruit", "(O)DriedMushrooms", "(O)SmokedFish"]) {
      const item = facts.detailItems.find((item) => item.id === id);
      assert(item);
      const generic = await query(page, {
        id,
      });
      assert.equal(generic.status, "ready");
      const initial = item.variants.find(
        (variant) => variant.id === generic.selectedVariantId,
      );
      assert(initial, "Implicit factory open selects a legal native flavor");
      assert.equal(generic.item.name, initial.name);
      assert(
        !/\b(?:Dried|Smoked)\b|\{[0-9]+\}/.test(
          generic.item.name + " " + generic.item.description,
        ),
        "Initial native factory flavor metadata is readable",
      );
      const variant = item.variants.find(
        (variant) => variant.qualityId === "0" && variant.preservedItemId,
      );
      assert(variant);
      const reference = {
        id,
        variantId: variant.id,
      };
      const result = await query(page, reference);
      assert.equal(
        result.item.name,
        variant.name,
        "A selected native flavor owns its displayed item name",
      );
      if (variant.description !== undefined) {
        assert.equal(result.item.description, variant.description);
      }
      assert(
        !/\b(?:Dried|Smoked)\b|\{[0-9]+\}/.test(
          result.item.name + " " + result.item.description,
        ),
      );
      if (id === "(O)SmokedFish") {
        await openClient(page, frame, reference);
        await renderedItem(page, result);
        assert.equal(
          await itemDialog(page).locator("h2").textContent(),
          variant.name + " · 物品详情",
        );
        await refinementShot(page, i, "native-factory-metadata");
        await closeItem(page, i);
      }
      checked.push({
        id,
        reference,
        genericName: generic.item.name,
        instanceName: result.item.name,
        descriptionInstantiated: variant.description !== undefined,
      });
    }
    return {
      checked,
    };
  }

  return {
    readableRepairs,
    fishNameRepairs,
    catalogueSweep,
    factoryNativeMetadata,
  };
};
