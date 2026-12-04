export function validateBeaconToken(token) {
  if (typeof token !== "string" || (token !== "" && !/^[a-f0-9]{32}$/.test(token))) throw new Error("Cloudflare Web Analytics requires its public 32-character site beacon token, not an API credential.");
  return token;
}

export function withAnalytics(html, token = "") {
  validateBeaconToken(token);
  if (!token || !/<head[\s>]/i.test(html) || !/<footer[\s>]/i.test(html) || html.includes("data-cloudflare-token=")) return html;
  return html.replace(/<\/body>/i, `<script src="/clinic-analytics.js" data-cloudflare-token="${token}" defer></script></body>`);
}
