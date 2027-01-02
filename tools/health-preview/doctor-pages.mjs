import {DomUtils, parseDocument} from "htmlparser2";
import {escapeHtml, shell} from "./content.mjs";
import {icon, withMobileNavigation} from "./navigation.mjs";

const origin = "https://booboo.co.kr";

export function doctorPages(source, production = false) {
  const doc = parseDocument(source);
  const byId = id => DomUtils.findOne(node => node.attribs.id === id, doc.children);
  const cards = DomUtils.findAll(node => node.attribs.class === "doctor-card", doc.children);
  const research = byId("modal-doctor-research");
  const profiles = cards.map(({attribs: attrs}) => {
    const name = attrs["data-name"];
    const path = attrs.href;
    const bio = DomUtils.findOne(node => node.attribs["data-doctor-name"] === name, byId("modal-doctor-bio").children);
    if (!bio || !/^\/doctors\/[a-z-]+\.html$/.test(path)) throw new Error("Missing doctor profile: " + name);
    return {name, path, role: attrs["data-role"], photo: attrs["data-image"], bio: DomUtils.getInnerHTML(bio)};
  });
  if (!profiles.length || new Set(profiles.map(p => p.path)).size !== profiles.length) throw new Error("Invalid doctor links");

  return profiles.map(({name, path, role, photo, bio}) => {
    const url = origin + path;
    const image = origin + "/" + photo;
    const title = name + " 약력 및 주간 진료 일정 | 부부한의원";
    const description = "목포 부부한의원 " + name + "의 약력과 요일별 진료 시간, 휴진 일정을 확인하세요.";
    const schema = {
      "@context": "https://schema.org", "@type": "ProfilePage", url, image, name: title, description,
      mainEntity: {
        "@type": "Person", "@id": origin + "/#physician-" + path.split("/").pop().replace(".html", ""),
        name: name.replace(/ 원장$/, ""), honorificSuffix: "원장", jobTitle: role, image, url,
        worksFor: {"@id": origin + "/#clinic", "@type": "MedicalClinic", name: "부부한의원"},
      },
    };
    const body = `<main class="doctor-page">
      <div class="profile-top"><p class="eyebrow">MEDICAL TEAM</p><a href="/">${icon("House")} 홈으로</a></div>
      <nav class="profile-nav" aria-label="의료진 선택">
        ${profiles.map(p => `<a href="${p.path}"${p.path === path ? ' aria-current="page"' : ""}>${escapeHtml(p.name)}</a>`).join("")}
      </nav>
      <div class="profile-detail">
        <img src="/${escapeHtml(photo)}" width="1200" height="1500" alt="${escapeHtml(name)} 프로필 사진">
        <div class="profile-title"><p>${escapeHtml(role)}</p><h1>${escapeHtml(name)}</h1></div>
        <section class="profile-hours" data-doctor-name="${escapeHtml(name)}">
          <h2>주간 진료 일정</h2>
          <div aria-live="polite">일정을 불러오고 있습니다.</div>
          <button type="button" hidden>다시 불러오기</button>
        </section>
        <section class="profile-bio"><h2>약력</h2><ul>${bio}</ul></section>
      </div>
      ${research?.attribs["data-doctor-name"] === name ? `<section class="profile-papers"><h2>연구 논문</h2><ol>${DomUtils.getInnerHTML(byId("modal-research-list"))}</ol></section>` : ""}
    </main>
    <script defer src="/article-schedule-engine.js"></script>
    <script defer src="/doctor-schedule.js"></script>`;
    return {path, html: withMobileNavigation(shell(source, {title, description, path, body, schema, production}))};
  });
}
