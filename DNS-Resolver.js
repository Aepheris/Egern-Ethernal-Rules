// Surge DNS script. Use explicit Host mappings to avoid resolving them again.
const name = $domain.toLowerCase().replace(/\.$/, "");
const endpoints = ["cloudflare-dns.com", "dns.google"];
function resolveAt(index) {
  if (index === endpoints.length) {
    console.log("Ethereal DNS: proxy lookup failed; using native encrypted DNS");
    $done({});
    return;
  }
  const request = {
    url: "https://" + endpoints[index] + (index === 0 ? "/dns-query?name=" : "/resolve?name=") + encodeURIComponent(name) + "&type=A",
    policy: "PROXY",
    headers: { Accept: "application/dns-json" },
    timeout: 3,
    "auto-redirect": false
  };
  $httpClient.get(request, (error, response, body) => {
    let result;
    if (!error && response && response.status === 200) {
      try {
        const data = JSON.parse(body);
        const answers = data.Answer || [];
        const records = answers.filter(r => r.type === 1 &&
          /^\d{1,3}(\.\d{1,3}){3}$/.test(r.data) &&
          r.data.split(".").every(part => Number(part) <= 255));
        if (data.Status === 0 && records.length) {
          const ttl = Math.min(300, ...answers.map(r => Math.max(0, Number(r.TTL) || 0)));
          result = { addresses: [...new Set(records.map(r => r.data))] };
          if (ttl > 0) result.ttl = ttl;
        }
      } catch (_) { /* Malformed reply: try the next endpoint. */ }
    }
    if (result) $done(result);
    else resolveAt(index + 1);
  });
}
resolveAt(0);
