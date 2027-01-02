(() => {
  const section = document.querySelector(".profile-hours");
  const output = section.querySelector("[aria-live]");
  const retry = section.querySelector("button");
  const engine = window.ClinicArticleSchedule;

  async function loadWeek() {
    retry.hidden = true;
    output.textContent = "일정을 불러오고 있습니다.";
    let timer;
    try {
      const id = engine.doctorIds[section.dataset.doctorName];
      if (!id) throw new Error("Unknown doctor");
      const rows = await Promise.race([
        engine.load(),
        new Promise((_, reject) => { timer = setTimeout(reject, 10000); }),
      ]);
      const statuses = new Map(rows.filter(row => row.doctor_id === id).map(row => [row.date, row.status]));
      const week = document.createElement("ul");
      let missing = false;
      engine.dates().forEach((date, index) => {
        const item = document.createElement("li");
        const day = document.createElement("time");
        day.dateTime = date;
        day.textContent = engine.formatDay(date);
        const label = document.createElement("span");
        label.textContent = engine.weekdays[index];
        const value = document.createElement("strong");
        const raw = statuses.get(date);
        const status = String(raw ?? "").trim() ? engine.formatStatus(raw) : "";
        if (!status) missing = true;
        value.textContent = status || "미정";
        if (!status || status === "휴진") item.className = "off";
        item.append(day, label, value);
        week.append(item);
      });
      output.replaceChildren(week);
      retry.hidden = !missing;
    } catch {
      output.textContent = "진료 일정을 불러오지 못했습니다.";
      retry.hidden = false;
    } finally {
      clearTimeout(timer);
    }
  }
  retry.addEventListener("click", () => {
    if (!engine) return location.reload();
    engine.reset();
    loadWeek();
  });
  loadWeek();
})();
