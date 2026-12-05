// 事件委托也覆盖页面加载后才创建的获取详情弹框。
(() => {
  document.addEventListener(
    "click",
    (event) => {
      const dialog = event.target;
      if (dialog?.tagName !== "DIALOG" || !dialog.open || event.detail === 0) {
        return;
      }
      // 点击背景或内边距时，事件目标都是弹框本身。
      // 用弹框边框盒判断点击位置，避免因内边距、内容或键盘操作误关闭。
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
