(() => {
  const dialog = document.getElementById("health-shorts-player");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const title = dialog.querySelector("h2");
  const slot = dialog.querySelector(".health-shorts-video");
  const external = dialog.querySelector(".health-shorts-external");
  const closeButton = dialog.querySelector("button");
  let trigger;
  let savedStyles;
  let savedScroll = 0;
  const restore = () => {
    const previousTrigger = trigger;
    trigger = null;
    slot.replaceChildren();
    if (savedStyles) {
      [document.body.style.position, document.body.style.top, document.body.style.width] = savedStyles;
      savedStyles = null;
      window.scrollTo({top: savedScroll, behavior: "instant"});
    }
    if (previousTrigger?.isConnected) previousTrigger.focus({preventScroll: true});
  };
  const close = () => { if (dialog.open) { dialog.close(); restore(); } };
  document.addEventListener("click", (event) => {
    const link = event.target.closest(".health-short-card a");
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    const id = url.origin === "https://www.youtube.com" && /^\/shorts\/([\w-]{11})$/.exec(url.pathname)?.[1];
    if (!id) return;
    event.preventDefault();
    if (dialog.open) return;
    trigger = link;
    title.textContent = link.querySelector("h3")?.textContent || "숏폼";
    external.href = url.href;
    savedScroll = window.scrollY;
    savedStyles = [document.body.style.position, document.body.style.top, document.body.style.width];
    dialog.showModal();
    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScroll}px`;
    document.body.style.width = "100%";
    const frame = document.createElement("iframe");
    frame.title = title.textContent;
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    slot.replaceChildren(frame);
    closeButton.focus({preventScroll: true});
  });
  closeButton.addEventListener("click", close);
  dialog.addEventListener("close", restore);
  dialog.addEventListener("click", (event) => {
    const r = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) close();
  });
})();
