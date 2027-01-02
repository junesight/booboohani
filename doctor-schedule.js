(() => {
  const section = document.querySelector(".profile-hours");
  const outputs = section.querySelectorAll("[aria-live]");
  const retry = section.querySelector("button");
  const engine = window.ClinicArticleSchedule;

  // Keep the divider at the portrait edge, even after fonts and schedules load.
  const detail = section.closest(".profile-detail");
  const portrait = detail.querySelector(".profile-visit img");
  const title = detail.querySelector(".profile-title");
  const bio = detail.querySelector(".profile-bio");
  const align = new ResizeObserver(() => {
    const gap = parseFloat(getComputedStyle(detail).rowGap);
    const intro = title.getBoundingClientRect().height + gap + bio.getBoundingClientRect().height;
    detail.style.setProperty("--intro-height", intro + "px");
    detail.style.setProperty("--portrait-height", portrait.getBoundingClientRect().height + "px");
    detail.style.setProperty("--hours-height", section.offsetHeight + "px");
  });
  [portrait, title, bio, section].forEach(element => align.observe(element));

  function renderWeek(dates, rows, statuses) {
    const week = document.createElement("ul");
    dates.forEach((date, index) => {
      const item = document.createElement("li");
      item.className = engine.dateClass(date, index, rows);
      const day = document.createElement("time");
      day.dateTime = date;
      day.textContent = engine.formatDay(date);
      const label = document.createElement("span");
      label.textContent = engine.weekdays[index];
      const value = document.createElement("strong");
      const raw = statuses.get(date);
      const status = String(raw ?? "").trim() ? engine.formatStatus(raw) : "";
      if (!status || status === "휴진") {
        value.className = "off";
        value.textContent = status || "미정";
      } else {
        const type = document.createElement("span");
        type.textContent = status === "~8시" ? "야간진료" : "진료";
        if (status === "~8시") type.className = "night";
        value.append(type, status);
      }
      item.append(day, label, value);
      week.append(item);
    });
    return week;
  }

  async function loadWeeks() {
    retry.hidden = true;
    for (const output of outputs) output.textContent = "일정을 불러오고 있습니다.";
    let timer;
    try {
      const id = engine.doctorIds[section.dataset.doctorName];
      if (!id) throw new Error("Unknown doctor");
      const {weeks, rows} = await Promise.race([
        engine.loadProfile(),
        new Promise((_, reject) => { timer = setTimeout(reject, 10000); }),
      ]);
      const statuses = new Map(rows.filter(row => row.doctor_id === id).map(row => [row.date, row.status]));
      outputs.forEach((output, index) => {
        output.replaceChildren(renderWeek(weeks[index], rows, statuses));
      });
      retry.hidden = weeks.every(dates => dates.every(date => String(statuses.get(date) ?? "").trim()));
    } catch {
      for (const output of outputs) output.textContent = "진료 일정을 불러오지 못했습니다.";
      retry.hidden = false;
    } finally {
      clearTimeout(timer);
    }
  }
  retry.addEventListener("click", () => {
    if (!engine) return location.reload();
    loadWeeks();
  });
  loadWeeks();
})();
