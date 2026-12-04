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
  const historyKey = "clinicShortsPlayer";
  const sessions = new Map();
  let sessionNumber = 0;
  let currentSession = null;
  let pendingSession = null;
  let closingHistory = false;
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
  const hide = () => {
    currentSession = null;
    if (dialog.open) dialog.close();
    restore();
  };
  const close = () => {
    if (!currentSession) return;
    const session = currentSession;
    const ownsEntry = history.state?.[historyKey] === currentSession.key;
    hide();
    // Consume only our modal entry; a close button must not leave an extra Back step.
    if (ownsEntry) {
      pendingSession = session;
      closingHistory = true;
      history.back();
    } else delete dialog.dataset.shortsHistory;
  };
  const show = (session) => {
    currentSession = session;
    dialog.dataset.shortsHistory = "active";
    trigger = session.link;
    title.textContent = session.title;
    external.href = session.url;
    savedScroll = session.scroll;
    savedStyles = [document.body.style.position, document.body.style.top, document.body.style.width];
    dialog.showModal();
    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScroll}px`;
    document.body.style.width = "100%";
    const frame = document.createElement("iframe");
    frame.title = title.textContent;
    frame.src = `https://www.youtube-nocookie.com/embed/${session.id}?autoplay=1&playsinline=1&rel=0`;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    slot.replaceChildren(frame);
    closeButton.focus({preventScroll: true});
  };
  window.addEventListener("popstate", (event) => {
    const session = sessions.get(event.state?.[historyKey]);
    if (!currentSession && !closingHistory && !session) return;
    const previous = currentSession || pendingSession;
    pendingSession = null;
    closingHistory = false;
    if (session === currentSession) return;
    hide();
    // Forward restores the selected video without pushing another history entry.
    if (session) show(session);
    else {
      delete dialog.dataset.shortsHistory;
      // Browsers may restore persisted focus/scroll after popstate listeners finish.
      setTimeout(() => {
        if (!previous || currentSession || dialog.open) return;
        window.scrollTo({top: previous.scroll, behavior: "instant"});
        if (previous.link.isConnected) previous.link.focus({preventScroll: true});
      }, 0);
    }
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest(".health-short-card a");
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    const id = url.origin === "https://www.youtube.com" && /^\/shorts\/([\w-]{11})$/.exec(url.pathname)?.[1];
    if (!id) return;
    if (dialog.open || closingHistory) { event.preventDefault(); return; }
    const session = {key: `shorts-${Date.now()}-${++sessionNumber}`, id, link, url: url.href, title: link.querySelector("h3")?.textContent || "숏폼", scroll: window.scrollY};
    try { history.pushState({...history.state, [historyKey]: session.key}, ""); } catch { return; }
    event.preventDefault();
    sessions.set(session.key, session);
    show(session);
  });
  closeButton.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  dialog.addEventListener("close", () => { if (!dialog.open) close(); });
  dialog.addEventListener("click", (event) => {
    const r = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) close();
  });
})();
