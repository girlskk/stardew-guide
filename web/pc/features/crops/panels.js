(() => {
  "use strict";
  const kind = document.documentElement.dataset.appKind;
  if (kind === "planting") {
    const P = window.CropPage;
    const sections = [];
    const panelKeys = ["all", "machines", "transition"];
    for (const section of document.querySelectorAll(
      'main > [data-role="planting-season"]',
    )) {
      const season = section.dataset.season;
      const nav = section.querySelector('[data-role="planting-panel-switch"]');
      if (
        !["spring", "summer", "fall", "winter", "all"].includes(season) ||
        !nav
      ) {
        throw new Error("Invalid explicit planting season host");
      }
      const panels = new Map();
      const buttons = new Map();
      for (const panel of section.querySelectorAll(
        '[data-role="planting-panel"]',
      )) {
        const key = panel.dataset.panel;
        if (!panelKeys.includes(key) || panels.has(key)) {
          throw new Error("Invalid explicit planting panel");
        }
        panels.set(key, panel);
      }
      for (const button of nav.querySelectorAll("button[data-panel]")) {
        const key = button.dataset.panel;
        if (
          !panels.has(key) ||
          buttons.has(key) ||
          button.getAttribute("aria-controls") !== panels.get(key).id
        ) {
          throw new Error("Invalid explicit planting panel switch");
        }
        buttons.set(key, button);
        P.bind(button, "click", () => P.commit({ panel: key }));
      }
      if (
        panels.size !== panelKeys.length ||
        buttons.size !== panelKeys.length
      ) {
        throw new Error("Missing explicit planting panel");
      }
      const host = panels
        .get("transition")
        .querySelector('[data-role="transition-host"]');
      sections.push({ season, panels, buttons, host, mounted: false });
    }
    P.register({
      render(snapshot) {
        const which = snapshot.preferences.panel;
        for (const entry of sections) {
          for (const [key, panel] of entry.panels) {
            const active = key === which;
            if (panel.hidden === active) {
              panel.hidden = !active;
            }
            entry.buttons.get(key).classList.toggle("active", active);
            entry.buttons
              .get(key)
              .setAttribute("aria-selected", String(active));
          }
          if (
            which === "transition" &&
            !entry.mounted &&
            P.visible(entry.host)
          ) {
            window.mountSeasonTransition(entry.host, entry.season);
            entry.mounted = true;
          }
        }
      },
      dispose() {
        sections.length = 0;
      },
    });
  }
})();
