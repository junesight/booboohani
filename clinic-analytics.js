(() => {
  "use strict";
  const token = document.currentScript?.dataset.cloudflareToken;
  if (location.protocol !== "https:" || !["booboo.co.kr", "www.booboo.co.kr"].includes(location.hostname)) return;
  if (!/^[a-f0-9]{32}$/.test(token || "") || document.querySelector("script[data-cf-beacon]")) return;
  const script = document.createElement("script");
  script.type = "module";
  script.defer = true;
  script.src = "https://static.cloudflareinsights.com/beacon.min.js";
  script.referrerPolicy = "origin";
  // Full-page navigation only: search/TOC history updates are not new visits.
  script.setAttribute("data-cf-beacon", JSON.stringify({token, spa: false}));
  document.head.append(script);
})();
