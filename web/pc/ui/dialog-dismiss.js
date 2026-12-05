// Delegation also covers acquisition dialogs created after the page loads.
(() => {
  document.addEventListener(
    "click",
    (event) => {
      const dialog = event.target;
      if (dialog?.tagName !== "DIALOG" || !dialog.open || event.detail === 0) {
        return;
      }
      // A backdrop click targets the dialog itself; its padding does too.
      // Check its border box so padding, content and keyboard activation stay open.
      const rect = dialog.getBoundingClientRect();
      const x = event.clientX;
      const y = event.clientY;
      if (
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom)
      ) {
        dialog.close();
      }
    },
    true,
  );
})();
