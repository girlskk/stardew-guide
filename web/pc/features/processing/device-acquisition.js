// Shared acquisition details: the handbook describes ways to obtain equipment,
// not whether an unknown reader already owns it.
(() => {
  const data = window.processingReportData.deviceAcquisition;
  const dialog = document.createElement("dialog");
  dialog.id = "device-acquisition-dialog";
  dialog.setAttribute("aria-labelledby", "device-acquisition-heading");
  const heading = document.createElement("h2");
  heading.id = "device-acquisition-heading";
  const summary = document.createElement("p");
  const body = document.createElement("div");
  const close = document.createElement("button");
  summary.className = "device-acquisition-summary";
  close.type = "button";
  close.textContent = "关闭";
  const onClose = () => dialog.close();
  close.addEventListener("click", onClose);
  dialog.append(heading, summary, body, close);
  document.body.append(dialog);
  window.GuideDialogChrome.mount({
    dialog,
    closeButton: close,
    label: "关闭设备获取说明",
  });
  const onClick = (event) => {
    const button = event.target.closest(".device-acquisition-link");
    if (!button) {
      return;
    }
    const entry = data[button.dataset.device];
    if (!entry) {
      return;
    }
    const query = window.GuidePage.current().preferences.filters.search;
    window.GuideSearchText.set(heading, entry.name + "：获取与制作", query);
    window.GuideSearchText.set(
      summary,
      {
        known: "获取方式已知",
        partial: "已知部分获取方式，仍有待核实条件",
        unknown: "获取方式待补充",
      }[entry.coverage],
      query,
    );
    body.replaceChildren();
    const texts = entry.channels.length
      ? entry.channels.flatMap((channel) => [
          channel.label,
          channel.conditionText,
          channel.cost?.amount == null
            ? null
            : window.GuideSemanticColumns.formatNumber(channel.cost.amount) +
              (channel.cost.itemId
                ? " " + channel.cost.itemLabel
                : { 0: "g", 2: "齐币", 4: "齐钻" }[channel.cost.currencyId] ||
                  "（货币类型待补充）"),
          channel.movable === false
            ? "此来源的设施不能移走。"
            : channel.movable === true
              ? "可移走后重新放置。"
              : null,
        ])
      : entry.coverage === "unknown"
        ? []
        : entry.detail.split("\n");
    for (const text of texts.filter(Boolean)) {
      const p = document.createElement("p");
      window.GuideSearchText.set(p, text, query);
      body.append(p);
    }
    dialog.showModal();
  };
  document.addEventListener("click", onClick);
  window.GuidePage?.registerCleanup?.(() => {
    document.removeEventListener("click", onClick);
    close.removeEventListener("click", onClose);
    dialog.close();
    dialog.remove();
  });
})();
