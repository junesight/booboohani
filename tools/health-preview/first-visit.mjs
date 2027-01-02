import {DomUtils, parseDocument} from "htmlparser2";
import {clinicPanel} from "./clinic-panel.mjs";
import {escapeHtml, shell} from "./content.mjs";
import {icon, withMobileNavigation} from "./navigation.mjs";

const path = "/first-visit.html";
const url = "https://booboo.co.kr" + path;
const topics = [
  ["booking", "CalendarDays", "예약·접수", "예약 없이도 접수 가능"],
  ["prepare", "IdCard", "준비물", "신분증과 검사 자료"],
  ["steps", "ClipboardList", "진료 절차", "약 40~50분 소요"],
  ["parking", "SquareParking", "주차 안내", "다이소 건물 2시간 무료"],
];

export function visitSummary() {
  return `<section class="visit-summary" aria-label="첫 방문 안내">
    <div><p class="eyebrow">FIRST VISIT</p>
      <h2><span aria-hidden="true">🌿</span> 처음이라도 걱정 마세요.</h2>
      <a class="visit-link" href="${path}">첫 방문 안내 자세히 보기 ${icon("ArrowRight")}</a>
    </div>
    ${topics.map(([id, symbol, title, hint]) => `<a href="${path}#${id}">${icon(symbol)}<strong>${title}</strong><span>${hint}</span></a>`).join("")}
  </section>`;
}

function bookingHours(doc) {
  const table = DomUtils.findOne(node => node.attribs.class === "reservation-table", doc.children);
  const notes = table && DomUtils.findOne(node => node.attribs.class === "time-list", table.parent.children);
  if (!notes) throw new Error("Missing homepage booking information.");
  const rows = DomUtils.findAll(node => node.name === "tr", table.children)
    .map(row => DomUtils.findAll(node => node.name === "td", row.children).map(cell => DomUtils.textContent(cell).trim()))
    .filter(row => row.length);
  const rules = DomUtils.findAll(node => node.name === "li", notes.children);
  if (rows.length !== 3 || rows.some(row => row.length !== 2) || rules.length !== 2) {
    throw new Error("Check homepage booking hours and policies.");
  }
  return `<section class="visit-booking"><h2>예약 가능 시간</h2><div>
    <dl>${rows.map(([day, times]) => `<div><dt>${escapeHtml(day)}</dt><dd>${escapeHtml(times)}</dd></div>`).join("")}</dl>
    ${rules.map(rule => {
      const text = rule.children.map(child => child.name === "br" ? " " : DomUtils.textContent(child)).join("");
      return `<p>${escapeHtml(text).replace("1시간 단위로 예약을 받고 있습니다.", "<u>$&</u>")}</p>`;
    }).join("")}
  </div></section>`;
}

export function firstVisitPage(source) {
  const {popup, contactHtml, hours} = clinicPanel(source, escapeHtml);
  const doc = parseDocument(source, {withStartIndices: true, withEndIndices: true});
  const parking = DomUtils.findOne(node => node.attribs.id === "parking-actions", doc.children);
  const directions = DomUtils.findAll(node => node.name === "a" && DomUtils.textContent(node).trim().endsWith("지도 길찾기"), doc.children);
  if (!parking || directions.length !== 2 || hours.length !== 3) throw new Error("Check homepage directions and clinic hours.");
  const clinicActions = directions.map(link => {
    const button = link.cloneNode(true);
    DomUtils.findOne(node => node.name === "img", button.children).attribs.alt = "";
    const label = DomUtils.findOne(node => node.attribs.class === "btn-text", button.children);
    label.firstChild.data += "(한의원)";
    return DomUtils.getOuterHTML(button, {encodeEntities: "utf8"});
  }).join("");
  const info = (name, label) => {
    const body = DomUtils.findOne(node => node.attribs.class === name + "-modal-body", doc.children);
    if (!body) throw new Error("Missing homepage " + name);
    return `<details><summary>${label}${icon("ChevronDown")}</summary>${source.slice(body.startIndex, body.endIndex + 1)}</details>`;
  };
  const slots = [["평일 오전", "12:05"], ["평일 오후", "19:45"], ["토·일·공휴일", "13:45"]];
  const steps = [["IdCard", "접수"], ["MessagesSquare", "상담·진찰"], ["ScanLine", "필요시 검사"], ["HeartPulse", "치료"], ["Receipt", "수납"]];
  const body = `<main class="visit-page">
    <p class="eyebrow">FIRST VISIT</p>
    <h1>첫 방문 안내</h1>
    <section id="booking" class="visit-start">
      <div>
        <h2>예약 없이도 접수가 가능합니다.</h2>
        <p>다만, 예약 환자가 많으면 대기가 길어질 수 있으니 양해 부탁드립니다.</p>
        <table aria-label="진료시간과 접수 마감">
          <thead><tr><th>구분</th><th>진료시간</th><th>접수 마감</th></tr></thead>
          <tbody>${slots.map(([day, cutoff], i) => `<tr><th scope="row">${day}</th><td>${escapeHtml(hours[i].replace(/^(오전|오후) /, ""))}</td><td>${cutoff}</td></tr>`).join("")}</tbody>
        </table>
        <p class="visit-break">평일 점심시간 12:20~14:00 · 토·일·공휴일은 점심시간 없이 진료합니다.</p>
        <button class="visit-link health-weekly-trigger" type="button" aria-haspopup="dialog" aria-controls="article-schedule-modal" hidden>${icon("CalendarDays")}의료진 주간 진료 스케줄</button>
      </div>
      <img src="/assets/gallery/gallery-1f-05.webp" alt="부부한의원 1층 접수 데스크" width="1100" height="630">
    </section>
    <div class="visit-actions">${contactHtml}</div>
    ${bookingHours(doc)}
    <section id="prepare"><h2>준비물</h2><div>
      <p>본인 확인을 위해 <strong><u>신분증</u></strong>을 챙겨 주세요.</p>
      <p>이전에 받은 검사 결과지나 MRI·CT·엑스레이 영상이 있다면 함께 가져오세요. 복용 중인 약이 있다면 진료 시 알려 주세요.</p>
    </div></section>
    <section id="steps"><h2>진료 절차</h2><div>
      <ol>${steps.map(([symbol, label], index) => `<li>
        <span>${icon(symbol)}${label}</span>
        ${index < steps.length - 1 ? icon("ArrowRight") : ""}
      </li>`).join("")}</ol>
      <p>첫 방문도 보통 <strong>40~50분</strong> 정도 걸립니다. 대기 시간은 별도입니다.</p>
    </div></section>
    <section id="directions"><h2>오시는 길</h2><div>
      <strong>목포시 옥암로 193, 1~4층</strong>
      <ul><li>석현동 청호시장과 이마트 사이</li><li>다이소 건물 건너편, 꿀벌신협 옆</li></ul>
      <div class="map-actions">${clinicActions}</div>
    </div></section>
    <section id="parking"><h2>주차 안내</h2><div>
      <p>한의원 건너편 다이소 건물 주차장을 <strong>2시간 무료</strong>로 이용하실 수 있습니다. 수납하실 때 차량 번호를 말씀해 주세요.</p>
      ${source.slice(parking.startIndex, parking.endIndex + 1)}
    </div></section>
    <section><h2>비용·증명서</h2><div>
      ${info("nonpay", "비보험 수가 안내")}${info("cert", "증명서 발급 안내")}
    </div></section>
  </main>${popup}`;
  const description = "목포 부부한의원의 접수 마감 시간, 예약 가능 시간, 의료진 진료 일정, 첫 방문 준비물, 진료 절차, 무료 주차와 비용을 확인하세요.";
  return withMobileNavigation(shell(source, {
    title: "첫 방문 안내 · 목포 접수시간과 주차", path, body, description, production: true, desktopContact: true,
    schema: {
      "@context": "https://schema.org", "@type": "WebPage", "@id": url + "#webpage",
      name: "첫 방문 안내", url, description, inLanguage: "ko-KR",
      isPartOf: {"@id": "https://booboo.co.kr/#website"},
      about: {"@id": "https://booboo.co.kr/#clinic"},
      breadcrumb: {
        "@type": "BreadcrumbList", "@id": url + "#breadcrumb",
        itemListElement: [
          {"@type": "ListItem", position: 1, name: "홈", item: "https://booboo.co.kr/"},
          {"@type": "ListItem", position: 2, name: "첫 방문 안내", item: url},
        ],
      },
    },
  }));
}
