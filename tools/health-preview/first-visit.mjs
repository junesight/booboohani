import {DomUtils, parseDocument} from "htmlparser2";
import {clinicPanel} from "./clinic-panel.mjs";
import {escapeHtml, shell} from "./content.mjs";
import {icon, withMobileNavigation} from "./navigation.mjs";

const path = "/first-visit.html";
const topics = [
  ["booking", "CalendarDays", "예약·접수", "예약 없이도 접수 가능"],
  ["prepare", "IdCard", "준비물", "신분증과 검사 자료"],
  ["steps", "ClipboardList", "진료 절차", "약 40~50분 소요"],
  ["parking", "SquareParking", "주차 안내", "다이소 건물 2시간 무료"],
];

export function visitSummary() {
  return `<section class="visit-summary" aria-label="첫 방문 안내">
    <div><p class="eyebrow">FIRST VISIT</p><h2>처음 오시나요?</h2>
      <a class="visit-link" href="${path}">첫 방문 안내 자세히 보기 ${icon("ArrowRight")}</a>
    </div>
    ${topics.map(([id, symbol, title, hint]) => `<a href="${path}#${id}">${icon(symbol)}<strong>${title}</strong><span>${hint}</span></a>`).join("")}
  </section>`;
}

export function firstVisitPage(source) {
  const {popup, contactHtml, hours} = clinicPanel(source, escapeHtml);
  const doc = parseDocument(source, {withStartIndices: true, withEndIndices: true});
  const directions = DomUtils.findAll(node => node.name === "a" && DomUtils.textContent(node).includes("지도 길찾기"), doc.children);
  if (directions.length !== 2 || hours.length !== 3) throw new Error("Check homepage directions and clinic hours.");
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
        <h2>예약 없이도 접수 가능합니다.</h2>
        <p>예약 환자가 많으면 기다리실 수 있습니다.</p>
        <table aria-label="진료시간과 초진 접수 마감">
          <thead><tr><th>구분</th><th>진료시간</th><th>초진 접수 마감</th></tr></thead>
          <tbody>${slots.map(([day, cutoff], i) => `<tr><th scope="row">${day}</th><td>${escapeHtml(hours[i].replace(/^(오전|오후) /, ""))}</td><td>${cutoff}</td></tr>`).join("")}</tbody>
        </table>
        <p class="visit-break">평일 점심시간 12:20~14:00 · 토·일·공휴일은 점심시간 없이 진료합니다.</p>
        <button class="visit-link health-weekly-trigger" type="button" aria-haspopup="dialog" aria-controls="article-schedule-modal" hidden>${icon("CalendarDays")}의료진 주간 진료 스케줄</button>
      </div>
      <img src="/assets/gallery/gallery-1f-05.webp" alt="부부한의원 1층 접수 데스크" width="1100" height="630">
    </section>
    <div class="visit-actions">${contactHtml}</div>
    <section id="prepare"><h2>준비물</h2><div>
      <p>본인 확인을 위해 <strong>신분증</strong>을 챙겨 주세요.</p>
      <p>이전에 받은 검사 결과지나 MRI·CT·엑스레이 영상이 있다면 함께 가져오세요. 복용 중인 약이 있다면 진료 시 알려 주세요.</p>
    </div></section>
    <section id="steps"><h2>진료 절차</h2><div>
      <ol>${steps.map(([symbol, label]) => `<li>${icon(symbol)}${label}</li>`).join("")}</ol>
      <p>첫 방문도 보통 <strong>40~50분</strong> 정도 걸립니다. 대기 시간은 별도입니다.</p>
    </div></section>
    <section id="parking"><h2>오시는 길·주차</h2><div>
      <strong>목포시 옥암로 193, 1~4층</strong>
      <p>한의원 건너편 다이소 건물 주차장을 <strong>2시간 무료</strong>로 이용하실 수 있습니다. 수납할 때 차량 번호를 말씀해 주세요.</p>
      ${directions.map(a => `<a class="visit-link" href="${escapeHtml(a.attribs.href)}" target="_blank" rel="noopener noreferrer">${DomUtils.textContent(a).trim()}${icon("ArrowUpRight")}</a>`).join("")}
    </div></section>
    <section><h2>비용·증명서</h2><div>
      ${info("nonpay", "비보험 수가 안내")}${info("cert", "증명서 발급 안내")}
    </div></section>
  </main>${popup}`;
  return withMobileNavigation(shell(source, {
    title: "첫 방문 안내 · 목포 초진 접수시간과 주차", path, body, production: true,
    description: "목포 부부한의원의 초진 접수 마감 시간, 의료진 진료 일정, 첫 방문 준비물, 진료 절차, 무료 주차와 비용을 확인하세요.",
  }));
}
