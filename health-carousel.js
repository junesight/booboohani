(() => {
  const player = document.getElementById("health-shorts-player");
  document.querySelectorAll(".health-carousel").forEach((carousel) => {
    const viewport = carousel.querySelector(".health-carousel-viewport");
    const track = carousel.querySelector(".health-carousel-track");
    const originals = [...track.children];
    const controls = carousel.querySelector(".health-carousel-controls");
    const toggle = controls.querySelector('[data-carousel="pause"]');
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const hoverCapable = matchMedia("(hover: hover) and (pointer: fine)");
    let paused = motion.matches;
    let keyboardMode = false;
    let hovered = false;
    let touching = false;
    let activeTouch = false;
    let inView = false;
    let resumeAt = 0;
    let period = 0;
    let step = 0;
    let alignCards = false;
    let position = 0;
    let last = 0;
    let layoutKey = "";

    const cycle = originals;
    const copyCard = (card, side) => {
      const copy = card.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.dataset.carouselCopy = side;
      copy.querySelectorAll("a").forEach((a) => { a.tabIndex = -1; });
      return copy;
    };
    track.prepend(...cycle.map((card) => copyCard(card, "before")));
    track.append(...cycle.map((card) => copyCard(card, "after")));
    viewport.dataset.enhanced = "";
    const updateToggle = () => {
      const label = paused ? "자동 넘김 재생" : "자동 넘김 일시정지";
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      toggle.setAttribute("aria-pressed", String(paused));
      toggle.querySelector("[data-play]").hidden = !paused;
      toggle.querySelector("[data-pause]").hidden = paused;
    };
    updateToggle();
    const resize = () => {
      const style = getComputedStyle(track);
      const rows = Number(style.getPropertyValue("--carousel-rows"));
      const columns = Number(style.getPropertyValue("--carousel-columns"));
      const key = `${viewport.clientWidth}:${rows}:${columns}`;
      if (key === layoutKey) return;
      layoutKey = key;
      const gap = parseFloat(style.columnGap);
      step = originals[0].getBoundingClientRect().width + gap;
      alignCards = columns === 3;
      period = step * cycle.length / rows;
      controls.hidden = originals.length <= rows * columns;
      track.querySelectorAll("[data-carousel-copy]").forEach((card) => { card.hidden = controls.hidden; });
      position = controls.hidden ? 0 : period;
      viewport.scrollLeft = position;
    };
    new ResizeObserver(resize).observe(viewport);
    new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(viewport);
    document.addEventListener("keydown", () => { keyboardMode = true; });
    document.addEventListener("pointerdown", () => { keyboardMode = false; }, true);
    carousel.addEventListener("pointerenter", (event) => { if (hoverCapable.matches && event.pointerType === "mouse") hovered = true; });
    carousel.addEventListener("pointerleave", () => { hovered = false; });
    viewport.addEventListener("pointerdown", () => { touching = true; });
    viewport.addEventListener("touchstart", () => { activeTouch = touching = true; }, {passive: true});
    const releaseTouch = (event) => {
      if (!activeTouch || event.touches.length) return;
      activeTouch = touching = false;
      resumeAt = performance.now() + 1200;
    };
    window.addEventListener("touchend", releaseTouch, {passive: true});
    window.addEventListener("touchcancel", releaseTouch, {passive: true});
    window.addEventListener("pointerup", () => { if (touching && !activeTouch) { touching = false; resumeAt = performance.now() + 1200; } });
    window.addEventListener("pointercancel", () => { if (touching && !activeTouch) { touching = false; resumeAt = performance.now() + 1200; } });
    viewport.addEventListener("wheel", () => { resumeAt = performance.now() + 1200; }, {passive: true});
    controls.addEventListener("click", (event) => {
      const button = event.target.closest("[data-carousel]");
      if (!button) return;
      if (!step) return;
      const aligned = Math.round(viewport.scrollLeft / step) * step;
      if (button.dataset.carousel === "pause") {
        paused = !paused;
        if (paused && alignCards) viewport.scrollLeft = aligned;
        updateToggle();
      } else {
        position = (alignCards ? aligned : viewport.scrollLeft) + (button.dataset.carousel === "next" ? step : -step);
        if (position <= 0) position += period;
        if (position >= period * 2) position -= period;
        viewport.scrollLeft = position;
        resumeAt = performance.now() + 1200;
      }
    });
    motion.addEventListener("change", () => { paused = motion.matches; updateToggle(); });
    const frame = (now) => {
      const elapsed = last ? Math.min(now - last, 80) : 0;
      last = now;
      const blocked = paused || hovered || touching || player?.open || (keyboardMode && carousel.contains(document.activeElement)) || now < resumeAt || document.hidden || !inView || controls.hidden;
      if (blocked) position = viewport.scrollLeft;
      else {
        position += elapsed * 36 / 1000;
        if (position <= 0) position += period;
        if (position >= period * 2) position -= period;
        viewport.scrollLeft = position;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
})();
