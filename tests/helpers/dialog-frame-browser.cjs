"use strict";
module.exports = ({
  assert,
  route,
  openClient,
  itemDialog,
  closeItem,
  press,
  focused,
  frameCorner,
  refinementShot,
}) => {
  async function inventory(page, i) {
    const checked = [];
    const routes = [
      "#/crops/planting/all",
      "#/processing/devices",
      "#/fish/prices",
      "#/animals/farming",
      "#/cooking/catalogue",
      "#/combat/monsters/catalogue",
    ];
    for (const hash of routes) {
      const frame = await route(page, hash);
      const dialogs = frame.locator(
        "dialog[data-guide-dialog-close],dialog.guide-dialog-frame",
      );
      for (let index = 0; index < (await dialogs.count()); index++) {
        const dialog = dialogs.nth(index);
        const id = await dialog.getAttribute("id");
        await dialog.evaluate((node) => node.showModal());
        await dialog.waitFor({ state: "visible" });
        const geometry = await frameCorner(dialog, i);
        await press(dialog.locator(":scope>.guide-dialog-close"), i);
        await dialog.waitFor({ state: "hidden" });
        checked.push({
          hash,
          id,
          declaredFrame:
            (await dialog.getAttribute("data-guide-dialog-close")) !== null,
          geometry,
        });
      }
    }
    let frame = await route(page, "#/crops/planting/all");
    const acquisition = frame
      .locator(".plant-acquisition-link:visible")
      .first();
    await press(acquisition, i);
    let dialog = frame.locator("#plant-acquisition-dialog");
    await dialog.waitFor({ state: "visible" });
    checked.push({
      id: "plant-acquisition-dialog",
      realAction: true,
      geometry: await frameCorner(dialog, i),
    });
    await press(dialog.locator(":scope>.guide-dialog-close"), i);
    await dialog.waitFor({ state: "hidden" });
    await focused(frame, acquisition);
    frame = await route(page, "#/processing/devices");
    const equipment = frame.locator(".equipment-detail-link:visible").first();
    await press(equipment, i);
    dialog = frame.locator("#equipment-detail-dialog");
    await dialog.waitFor({ state: "visible" });
    checked.push({
      id: "equipment-detail-dialog",
      realAction: true,
      geometry: await frameCorner(dialog, i),
    });
    await press(dialog.locator(":scope>.guide-dialog-close"), i);
    await dialog.waitFor({ state: "hidden" });
    frame = await route(page, "#/processing/animals");
    const action = frame.locator("[data-atlas-route]:visible").first();
    await press(action, i);
    dialog = frame.locator("#animal-processing-atlas-detail");
    await dialog.waitFor({ state: "visible" });
    checked.push({
      id: "animal-processing-atlas-detail",
      realAction: true,
      geometry: await frameCorner(dialog, i),
    });
    await press(dialog.locator(":scope>.guide-dialog-close"), i);
    await dialog.waitFor({ state: "hidden" });
    await focused(frame, action);
    await openClient(page, frame, { id: "(O)194" });
    checked.push({
      id: "item-detail-dialog",
      realAction: true,
      geometry: await frameCorner(itemDialog(page), i),
    });
    await itemDialog(page).evaluate((dialog) => {
      GuideDialogChrome.scroller(dialog).scrollTop = 999999;
    });
    await refinementShot(page, i, "dialog-frame-bottom", "pc");
    await closeItem(page, i);

    assert(
      checked.length >= 10,
      "All declared domain frames plus dynamic item/source/equipment/route frames are checked",
    );
    return {
      checked,
      source:
        "Actual candidate frames; static frame ownership and real dynamic actions are recorded separately.",
    };
  }
  return [["dialog-frame-inventory", inventory]];
};
