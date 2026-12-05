(() => {
  "use strict";
  const C = window.GuideConditions;
  const R = window.GuideConditionRuntime;
  function mount(
    host,
    {
      availablePacks = () => [],
      help = null,
      runtime = R,
      onProfessionDetails = null,
    } = {},
  ) {
    const R = runtime;
    let released = false;
    let returnEpoch = 0;
    const pageHidden = () => {
      returnEpoch++;
    };
    if (!host || host.dataset.guideMounted === "1") {
      return () => {};
    }
    host.dataset.guideMounted = "1";
    window.addEventListener("pagehide", pageHidden);
    const professions = host.querySelector("[data-profession-options]");
    const eventOptions = host.querySelector("[data-event-options]");
    const assumptionOptions = host.querySelector("[data-assumption-options]");
    const professionInputs = new Map();
    const eventInputs = new Map();
    const assumptionInputs = new Map();
    for (const entry of C.assumptions) {
      const row = document.createElement("div");
      row.className = "guide-assumption-row";
      const label = document.createElement("label");
      const name = document.createElement("span");
      const input = document.createElement("input");
      const unit = document.createElement("span");
      const description = document.createElement("p");
      const error = document.createElement("p");
      name.textContent = entry.name;
      input.type = "number";
      input.min = String(entry.min);
      if (entry.max !== undefined) {
        input.max = String(entry.max);
      }
      input.step = entry.step;
      input.inputMode = "decimal";
      input.dataset.guideAssumption = entry.id;
      input.setAttribute("aria-label", entry.name);
      unit.textContent = entry.unit;
      label.append(name, input, unit);
      description.className = "guide-condition-note";
      description.textContent = entry.description;
      error.className = "guide-assumption-error";
      error.id = "guide-assumption-error-" + entry.id;
      error.setAttribute("role", "status");
      error.hidden = true;
      input.setAttribute("aria-describedby", error.id);
      row.append(label, description, error);
      assumptionOptions.append(row);
      assumptionInputs.set(entry.id, { input, error });
      input.addEventListener("input", () => {
        const number = Number(input.value);
        const valid =
          input.value.trim() !== "" &&
          input.validity.valid &&
          C.validAssumption(entry, number);
        error.hidden = valid;
        input.setAttribute("aria-invalid", String(!valid));
        error.textContent = valid
          ? ""
          : "请输入" +
            (entry.max === undefined
              ? "大于或等于 " + entry.min
              : entry.min + "～" + entry.max) +
            " 的有效数值；当前仍使用 " +
            R.selection().assumptions[entry.id] +
            (entry.unit ? " " + entry.unit : "") +
            "。";
        if (valid && number !== R.selection().assumptions[entry.id]) {
          R.update(C.selectAssumption(R.selection(), entry.id, number));
        }
      });
      input.addEventListener("blur", () => {
        if (error.hidden) {
          input.value = String(R.selection().assumptions[entry.id]);
        }
      });
    }
    for (const skill of C.skills) {
      const row = document.createElement("div");
      row.className = "guide-skill-row";
      const name = document.createElement("strong");
      name.textContent = skill.name;
      row.append(name);
      const details = document.createElement("button");
      details.type = "button";
      details.className = "guide-profession-details";
      details.textContent = "职业资料";
      details.setAttribute("aria-label", "查看" + skill.name + "职业资料");
      details.dataset.guideProfessionSkill = skill.id;
      row.append(details);
      details.addEventListener("click", () => {
        const snapshot = R.selection();
        const value = snapshot.professions[skill.id];
        const reference = {
          kind: "profession",
          id: value.level10 || value.level5 || skill.branches[0].id,
        };
        const epoch = ++returnEpoch;
        if (onProfessionDetails) {
          onProfessionDetails(reference, { trigger: details });
        } else {
          const picker = details.closest("details");
          const wasOpen = picker?.open;
          const hash = location.hash;
          const revision = snapshot.revision;
          window.GuideItemDetails.open(reference, {
            trigger: details,
            onReturn: () =>
              setTimeout(() => {
                if (
                  released ||
                  epoch !== returnEpoch ||
                  !details.isConnected ||
                  !window.GuidePage?.isActive?.() ||
                  location.hash !== hash ||
                  R.selection().revision !== revision
                ) {
                  return;
                }
                if (wasOpen && picker?.isConnected) {
                  picker.open = true;
                }
                details.focus({ preventScroll: true });
              }, 0),
          });
        }
      });
      const controls = { effects: {}, details };
      for (const tier of [5, 10]) {
        const choice = document.createElement("div");
        const label = document.createElement("label");
        const effect = document.createElement("p");
        choice.className = "guide-profession-choice";
        label.append(tier + " 级 ");
        const select = document.createElement("select");
        select.setAttribute("data-skill", skill.id);
        select.setAttribute("data-tier", String(tier));
        select.setAttribute("aria-label", skill.name + " " + tier + "级职业");
        effect.id = "guide-profession-effect-" + skill.id + "-" + tier;
        effect.className = "guide-profession-selected-effect";
        effect.dataset.professionEffect = skill.id + ":" + tier;
        effect.hidden = true;
        select.setAttribute("aria-describedby", effect.id);
        label.append(select);
        choice.append(label, effect);
        row.append(choice);
        controls[tier] = select;
        controls.effects[tier] = effect;
        select.addEventListener("change", () =>
          R.update(
            C.selectProfession(R.selection(), skill.id, tier, select.value),
          ),
        );
      }
      const heading = document.createElement("div");
      heading.className = "guide-profession-heading";
      heading.append(name, details);
      row.prepend(heading);
      professions.append(row);
      professionInputs.set(skill.id, controls);
    }
    let group = "";
    for (const entry of C.events) {
      if (group !== entry.group) {
        group = entry.group;
        const heading = document.createElement("p");
        heading.className = "guide-event-group";
        heading.textContent = group;
        eventOptions.append(heading);
      }
      const label = document.createElement("label");
      label.className = "guide-event-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("data-guide-event", entry.id);
      const text = document.createElement("span");
      text.textContent = entry.name;
      label.append(input, text);
      if (entry.description) {
        label.title = entry.description;
      }
      eventOptions.append(label);
      eventInputs.set(entry.id, { input, label });
      input.addEventListener("change", () =>
        R.update(C.selectEvent(R.selection(), entry.id, input.checked)),
      );
    }
    function options(select, values, selected) {
      select.replaceChildren(
        ...[["", "未选择"], ...values].map(([id, name]) => {
          const option = document.createElement("option");
          option.value = id;
          option.textContent = name;
          return option;
        }),
      );
      select.value = selected || "";
    }
    function refresh() {
      const snapshot = R.selection();
      const packs = new Set(availablePacks());
      let skillsSelected = 0;
      let eventsActive = 0;
      let paused = 0;
      for (const skill of C.skills) {
        const controls = professionInputs.get(skill.id);
        const value = snapshot.professions[skill.id];
        const branch = skill.branches.find((b) => b.id === value.level5);
        controls.details.dataset.guideProfessionDetails =
          value.level10 || value.level5 || skill.branches[0].id;
        options(
          controls[5],
          skill.branches.map((b) => [b.id, b.name]),
          value.level5,
        );
        options(controls[10], branch?.children || [], value.level10);
        controls[10].disabled = !branch;
        if (value.level5) {
          skillsSelected++;
        }
        for (const tier of [5, 10]) {
          const id = value[tier === 5 ? "level5" : "level10"];
          const effect = controls.effects[tier];
          effect.hidden = !id;
          effect.textContent = id ? C.professionEffects[id] : "";
          if (id) {
            effect.dataset.selectedProfession = id;
          } else {
            delete effect.dataset.selectedProfession;
          }
        }
      }
      for (const entry of C.events) {
        const control = eventInputs.get(entry.id);
        const available = !entry.pack || packs.has(entry.pack);
        const checked = entry.eventId
          ? snapshot.events.fishingEvents.includes(entry.eventId)
          : snapshot.events[entry.id];
        control.input.checked = checked;
        control.input.disabled = !available;
        control.label.classList.toggle(
          "guide-condition-unavailable",
          !available,
        );
        control.label.title =
          (entry.description || "") +
          (!available ? " 需启用对应 Mod 后生效，选择会保留。" : "");
        if (checked) {
          if (available) {
            eventsActive++;
          } else {
            paused++;
          }
        }
      }
      host.querySelector("[data-profession-summary]").textContent =
        skillsSelected ? "已选择 " + skillsSelected + " 项技能" : "未选择";
      host.querySelector("[data-event-summary]").textContent =
        (eventsActive ? "已启用 " + eventsActive + " 项" : "未启用") +
        (paused ? " · " + paused + " 项暂停" : "");
      host.querySelector("[data-condition-save-status]").hidden =
        !R.isUnsaved();
      for (const entry of C.assumptions) {
        const { input, error } = assumptionInputs.get(entry.id);
        if (document.activeElement !== input) {
          input.value = String(snapshot.assumptions[entry.id]);
          input.setAttribute("aria-invalid", "false");
          error.hidden = true;
          error.textContent = "";
        }
      }
    }
    host
      .querySelector("[data-profession-reset]")
      .addEventListener("click", () => {
        const snapshot = R.selection();
        snapshot.professions = C.defaults().professions;
        R.update(snapshot);
      });
    host.querySelector("[data-event-none]").addEventListener("click", () => {
      const snapshot = R.selection();
      snapshot.events = C.defaults().events;
      R.update(snapshot);
    });
    host
      .querySelector("[data-assumption-reset]")
      .addEventListener("click", () => {
        const snapshot = R.selection();
        snapshot.assumptions = C.defaults().assumptions;
        for (const { input, error } of assumptionInputs.values()) {
          error.hidden = true;
          input.setAttribute("aria-invalid", "false");
        }
        R.update(snapshot);
      });
    host.querySelector("[data-event-all]").addEventListener("click", () => {
      let snapshot = R.selection();
      const packs = new Set(availablePacks());
      for (const entry of C.events) {
        if (!entry.pack || packs.has(entry.pack)) {
          snapshot = C.selectEvent(snapshot, entry.id, true);
        }
      }
      R.update(snapshot);
    });
    const helpButton = host.querySelector("[data-event-help]");
    if (help) {
      helpButton.addEventListener("click", () => {
        host.querySelector("#app-event-picker").open = false;
        help();
      });
    } else {
      helpButton.remove();
    }
    const dismissers = [];
    for (const picker of host.querySelectorAll("details")) {
      let blurTimer;
      const keydown = (event) => {
        if (event.key === "Escape") {
          picker.open = false;
          picker.querySelector("summary").focus();
        }
      };
      const outside = (event) => {
        if (!picker.contains(event.target)) {
          picker.open = false;
        }
      };
      const blur = () => {
        clearTimeout(blurTimer);
        blurTimer = setTimeout(() => {
          if (document.activeElement?.tagName === "IFRAME") {
            picker.open = false;
          }
        }, 0);
      };
      picker.addEventListener("keydown", keydown);
      document.addEventListener("click", outside);
      window.addEventListener("blur", blur);
      dismissers.push(() => {
        clearTimeout(blurTimer);
        picker.removeEventListener("keydown", keydown);
        document.removeEventListener("click", outside);
        window.removeEventListener("blur", blur);
      });
    }
    const release = R.onChange(refresh);
    refresh();
    return () => {
      released = true;
      returnEpoch++;
      window.removeEventListener("pagehide", pageHidden);
      release();
      dismissers.forEach((dispose) => dispose());
    };
  }
  window.GuideConditionsPanel = { mount };
  if (window.GUIDE_CONDITION_CONTEXT?.mode === "standalone") {
    const initialize = () => {
      const host = document.querySelector("[data-guide-global-controls]");
      const packs =
        window.GUIDE_CONDITION_CONTEXT.profile === "modded"
          ? ["SVE", "RSV"]
          : [];
      const release = mount(host, { availablePacks: () => packs });
      window.addEventListener("pagehide", (event) => {
        if (!event.persisted) {
          release();
        }
      });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initialize, { once: true });
    } else {
      initialize();
    }
  }
})();
