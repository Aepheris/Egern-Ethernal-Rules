// Aepheris Toolkit v2.2.1
// Surge 6 · Minimal Network Widgets

(async function () {
  'use strict';

  const arg = typeof $argument === 'string' ? $argument : 'dns';
  const split = arg.indexOf('|');
  const mode = split < 0 ? arg : arg.slice(0, split);
  const parameter = split < 0 ? '' : arg.slice(split + 1);

  const ACCENT = '#36BBA7';
  const WARN = '#FF9F0A';

  let ended = false;

  const clean = (v, n = 65) =>
    String(v == null ? '—' : v)
      .replace(/[\r\n\t]/g, ' ')
      .slice(0, n);

  function finish(title, lines, icon, color = ACCENT) {
    if (ended) return;
    ended = true;

    $done({
      title,
      content: lines.join('\n'),
      icon,
      'icon-color': color
    });
  }

  function http(url, opts = {}, method = 'get') {
    return new Promise(resolve => {
      let settled = false;
      let timer;

      const cb = (error, response, data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        resolve({
          error,
          status: Number(
            response &&
            (response.status || response.statusCode) || 0
          ),
          headers: response && response.headers || {},
          data
        });
      };

      timer = setTimeout(
        () => cb('timeout'),
        (Number(opts.timeout || 6) + 1) * 1000
      );

      try {
        $httpClient[method](
          Object.assign({
            url,
            timeout: 6,
            'auto-cookie': false,
            'auto-redirect': false
          }, opts),
          cb
        );
      } catch (e) {
        cb('request error');
      }
    });
  }

  const okay = r =>
    !r.error && r.status >= 200 && r.status < 300;

  function header(r, key) {
    const k = Object.keys(r.headers || {})
      .find(x => x.toLowerCase() === key.toLowerCase());

    return k ? String(r.headers[k]) : '';
  }

  function json(r) {
    try {
      return okay(r) ? JSON.parse(r.data) : null;
    } catch (e) {
      return null;
    }
  }

  const ipOK = ip =>
    typeof ip === 'string' &&
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$|^[0-9a-fA-F]*:[0-9a-fA-F:.]+$/.test(ip);

  function iso(v) {
    const c = String(v || '').toUpperCase();
    return /^[A-Z]{2}$/.test(c) ? c : '';
  }

  function flag(c) {
    return c
      ? String.fromCodePoint(
          ...Array.from(c).map(x => 127397 + x.charCodeAt(0))
        )
      : '';
  }

  function num(v) {
    return v == null || v === '' ? NaN : Number(v);
  }

  function size(n) {
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.max(
      0,
      Math.min(4, Math.floor(Math.log(n) / Math.log(1024)))
    );

    return (n / 1024 ** i)
      .toFixed(i >= 3 ? 1 : 0)
      .replace(/\.0$/, '') +
      ' ' + units[i];
  }

  function dateString(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '';

    const d = new Date(sec * 1000);
    if (!Number.isFinite(d.getTime())) return '';

    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }

  // ========================================
  // DNS Guardian
  // ========================================

  async function dns() {
    const q = 'AAABAAABAAAAAAAAB2V4YW1wbGUDY29tAAABAAE';

    const endpoints = [
      ['Cloudflare', 'cloudflare-dns.com', 'US [ISP]'],
      ['Google', 'dns.google', 'US [ISP]'],
      ['Tencent', 'doh.pub', 'DIRECT'],
      ['Alibaba', 'dns.alidns.com', 'DIRECT'],
      ['OneDNS', 'doh.onedns.net', 'DIRECT']
    ];

    const results = await Promise.all(
      endpoints.map(async ([name, host, policy]) => {
        const r = await http(
          'https://' + host + '/dns-query?dns=' + q,
          {
            policy,
            headers: {
              Accept: 'application/dns-message'
            },
            'binary-mode': true
          }
        );

        const b = r.data instanceof ArrayBuffer
          ? new Uint8Array(r.data)
          : r.data;

        const ok =
          okay(r) &&
          b &&
          typeof b !== 'string' &&
          b.length > 12 &&
          b[0] === 0 &&
          b[1] === 0 &&
          (b[2] & 128) !== 0 &&
          (b[2] & 2) === 0 &&
          (b[3] & 15) === 0 &&
          ((b[6] << 8) | b[7]) > 0;

        return { name, ok: !!ok };
      })
    );

    const label = i =>
      (results[i].ok ? '✓ ' : '✗ ') + results[i].name;

    const count = results.filter(x => x.ok).length;

    finish(
      'DNS Guardian · ' + count + '/5',
      [
        label(0) + '    ' + label(1),
        label(2) + '    ' + label(3) + '    ' + label(4)
      ],
      'checkmark.shield',
      count === 5 ? ACCENT : WARN
    );
  }

  // ========================================
  // Wcloud Subscription
  // ========================================

  function parseSub(s) {
    if (!s) return null;

    const fields = {};

    const matches = String(s).matchAll(
      /(?:^|[;,\s])\s*(upload|download|total|expire)\s*=\s*([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/gi
    );

    for (const m of matches) {
      fields[m[1].toLowerCase()] = Number(m[2]);
    }

    if (
      !Number.isFinite(fields.upload) ||
      !Number.isFinite(fields.download) ||
      !Number.isFinite(fields.total) ||
      fields.upload < 0 ||
      fields.download < 0 ||
      fields.total <= 0
    ) return null;

    return {
      used: fields.upload + fields.download,
      total: fields.total,
      expire: fields.expire
    };
  }

  async function subOne(url) {
    url = url.trim();

    if (!/^https:\/\//i.test(url)) {
      return {
        ok: false,
        title: 'Wcloud',
        lines: ['Subscription not configured']
      };
    }

    // Compatible User-Agents from the original Egern widget

    const agents = [
      'Quantumult%20X/1.5.2',
      'clash-verge-rev/2.3.1',
      'mihomo/1.19.3'
    ];

    let r = null;
    let d = null;

    for (const ua of agents) {
      r = await http(url, {
        timeout: 5,
        headers: {
          'User-Agent': ua,
          'Accept': 'application/x-yaml,text/plain,*/*'
        },
        'auto-redirect': true
      });

      d = okay(r)
        ? parseSub(header(r, 'subscription-userinfo'))
        : null;

      if (d) break;
    }

    if (!d) {
      return {
        ok: false,
        title: 'Wcloud',
        lines: [
          r && r.status >= 300 && r.status < 400
            ? 'Subscription redirected'
            : r && okay(r)
              ? 'No quota data'
              : r && r.status
                ? 'HTTP ' + r.status
                : 'Subscription unavailable'
        ]
      };
    }

    const ratio = Math.max(0, d.used / d.total);
    const percent = Math.round(ratio * 100);
    const n = Math.min(10, Math.round(ratio * 10));

    const expiry = dateString(d.expire);
    const expired =
      d.expire > 0 &&
      d.expire * 1000 < Date.now();

    const remaining = Math.max(0, d.total - d.used);

    return {
      ok: !expired && ratio < 1,

      title:
        'Wcloud · ' + percent + '%' +
        (expired ? ' · Expired' : ''),

      lines: [
        '━'.repeat(n) + '─'.repeat(10 - n),

        size(d.used) + ' / ' + size(d.total),

        'Left ' + size(remaining) +
        (expiry ? ' · ' + expiry : '')
      ]
    };
  }

  async function network() {
    const quota = await subOne(parameter);

    finish(
      quota.title,
      quota.lines,
      'chart.bar.xaxis',
      quota.ok ? ACCENT : WARN
    );
  }

  // ========================================
  // Data Center
  // ========================================

  async function ipInfo(policy) {
    let d = json(
      await http('https://my.ippure.com/v1/info', {
        policy,
        headers: {
          Accept: 'application/json'
        }
      })
    );

    let source = 'IPPure';

    if (!d || !ipOK(d.ip)) {
      d = json(
        await http('https://api.ip.sb/geoip', {
          policy,
          headers: {
            Accept: 'application/json'
          }
        })
      );

      source = 'IP.SB';
    }

    if (!d || !ipOK(d.ip)) return null;

    let country = iso(
      d.countryCode ||
      d.country_code ||
      d.country
    );

    try {
      country = country || iso($utils.geoip(d.ip));
    } catch (e) {}

    let score = source === 'IPPure'
      ? num(d.fraudScore)
      : NaN;

    if (
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100
    ) score = NaN;

    return {
      ip: d.ip,
      country,
      city: clean(d.city || '', 25),
      score,
      res:
        source === 'IPPure' &&
        typeof d.isResidential === 'boolean'
          ? d.isResidential
          : null
    };
  }

  async function profile(policy, label) {
    const info = await ipInfo(policy);

    if (!info) {
      return {
        ok: false,
        lines: [label, 'IP unavailable']
      };
    }

    const heading =
      (info.country ? flag(info.country) + ' ' : '') +
      label;

    const type =
      info.res === true
        ? 'Residential'
        : info.res === false
          ? 'Non-residential'
          : 'Type unknown';

    const risk = Number.isFinite(info.score)
      ? 'Risk ' + info.score + '/100'
      : 'Risk unknown';

    return {
      ok: true,
      lines: [
        heading +
          (info.city ? ' · ' + clean(info.city, 15) : ''),
        info.ip,
        type + ' · ' + risk
      ]
    };
  }

  async function dataCenter() {
    const groups = [
      ['AI Cortex', 'AI Cortex'],
      ['Taiwan•R', 'Taiwan•R'],
      ['United States•R', 'US•R'],
      ['Japan•R', 'Japan•R']
    ];

    const rows = [];

    for (let i = 0; i < groups.length; i += 2) {
      const batch = await Promise.all(
        groups.slice(i, i + 2).map(async ([p, l]) => {
          try {
            return await profile(p, l);
          } catch (e) {
            return {
              ok: false,
              lines: [l, 'Unavailable']
            };
          }
        })
      );

      rows.push(...batch);
    }

    const lines = [];

    rows.forEach((r, i) => {
      if (i) lines.push('');
      lines.push(...r.lines);
    });

    finish(
      'Data Center',
      lines,
      'globe',
      rows.every(r => r.ok) ? ACCENT : WARN
    );
  }

  // ========================================
  // Entry Point
  // ========================================

  try {
    if (mode === 'dns') {
      await dns();
    } else if (mode === 'network') {
      await network();
    } else if (mode === 'center') {
      await dataCenter();
    } else {
      finish(
        'Aepheris Toolkit',
        ['Unknown panel'],
        'exclamationmark.circle',
        WARN
      );
    }
  } catch (e) {
    finish(
      'Aepheris Toolkit',
      ['Unavailable · Refresh to retry'],
      'exclamationmark.circle',
      WARN
    );
  }
})();
