// SoloLatino.net session manager, multi-browser anti-bot header profiles,
// per-host cookie jar, Hedon Haven / KinoYomi normalizer, and pure-JS SHA-256 + AES-256-CBC.

const SOLOLATINO_SITE = "https://sololatino.net";
const SOLOLATINO_WWW_SITE = "https://www.sololatino.net";

const SOLOLATINO_BROWSER_PROFILES = {
  chrome: {
    name: "chrome",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
    navigationHeaders: {
      "Accept":
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
      "Upgrade-Insecure-Requests": "1",
      "sec-ch-ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-User": "?1",
    },
    apiHeaders: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
      "sec-ch-ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
    },
  },
  firefox: {
    name: "firefox",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0",
    navigationHeaders: {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "es-MX,es;q=0.8,en-US;q=0.5,en;q=0.3",
      "Upgrade-Insecure-Requests": "1",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-User": "?1",
      "Priority": "u=0, i",
    },
    apiHeaders: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "es-MX,es;q=0.8,en-US;q=0.5,en;q=0.3",
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
    },
  },
  androidChrome: {
    name: "androidChrome",
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.7103.60 Mobile Safari/537.36",
    navigationHeaders: {
      "Accept":
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
      "Upgrade-Insecure-Requests": "1",
      "sec-ch-ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
      "sec-ch-ua-mobile": "?1",
      "sec-ch-ua-platform": '"Android"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-User": "?1",
    },
    apiHeaders: {
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
      "sec-ch-ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
      "sec-ch-ua-mobile": "?1",
      "sec-ch-ua-platform": '"Android"',
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
    },
  },
};

const SOLOLATINO_USER_AGENT = SOLOLATINO_BROWSER_PROFILES.chrome.userAgent;

var SOLOLATINO_RESOLVER_BASE =
  typeof SOLOLATINO_RESOLVER_BASE !== "undefined" ? SOLOLATINO_RESOLVER_BASE : "";

const soloSession = {
  cookies: {},
  cookiesByHost: {},
  xsrfToken: "",
  csrfToken: "",
  fetchedAt: 0,
  activeProfile: "chrome",
  lastVisitedPage: SOLOLATINO_SITE + "/peliculas",
};

function setResolverBaseUrl(url) {
  SOLOLATINO_RESOLVER_BASE = String(url || "").replace(/\/+$/, "");
  return SOLOLATINO_RESOLVER_BASE;
}

function soloExtractHost(url) {
  const m = String(url || "").match(/^https?:\/\/([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

function soloIsSoloHost(host) {
  return host === "sololatino.net" || host === "www.sololatino.net" || host.endsWith(".sololatino.net");
}

function soloGetProfile(name) {
  return SOLOLATINO_BROWSER_PROFILES[name] || SOLOLATINO_BROWSER_PROFILES.chrome;
}

function setClearanceCookie(cookieString) {
  const parts = String(cookieString || "").split(";");
  for (let i = 0; i < parts.length; i++) {
    const piece = parts[i].trim();
    if (!piece) continue;
    const eqIdx = piece.indexOf("=");
    if (eqIdx > 0) {
      const k = piece.slice(0, eqIdx).trim();
      const v = piece.slice(eqIdx + 1).trim();
      soloSession.cookies[k] = v;
      if (k === "XSRF-TOKEN") {
        try {
          soloSession.xsrfToken = decodeURIComponent(v);
        } catch (_) {
          soloSession.xsrfToken = v;
        }
      }
    }
  }
  return soloCookieHeader();
}

function soloCookieHeader() {
  return Object.keys(soloSession.cookies)
    .map(function (key) {
      return key + "=" + soloSession.cookies[key];
    })
    .join("; ");
}

function soloRememberCookies(headers, host) {
  if (!headers) return;
  const raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
  const values = Array.isArray(raw) ? raw : [raw];
  const isSolo = !host || soloIsSoloHost(host);
  if (host && !soloSession.cookiesByHost[host]) {
    soloSession.cookiesByHost[host] = {};
  }
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (!value) continue;
    const segments = String(value).split(/,(?=[^;,\s]+=[^;,]+)/g);
    for (let s = 0; s < segments.length; s++) {
      const match = segments[s].match(/^\s*([^=;]+)=([^;]*)/);
      if (match) {
        const name = match[1].trim();
        const val = match[2].trim();
        if (!name || /^(path|expires|max-age|domain|samesite|secure|httponly)$/i.test(name)) {
          continue;
        }
        if (host) {
          soloSession.cookiesByHost[host][name] = val;
        }
        if (isSolo) {
          soloSession.cookies[name] = val;
          if (name === "XSRF-TOKEN") {
            try {
              soloSession.xsrfToken = decodeURIComponent(val);
            } catch (_) {
              soloSession.xsrfToken = val;
            }
            soloSession.fetchedAt = Date.now();
          }
        }
      }
    }
  }
}

function soloExtractCsrfFromHtml(html) {
  const src = String(html || "");
  if (!src) return "";
  const match =
    src.match(/<meta[^>]+name=["']csrf-token["'][^>]+content=["']([^"']+)["']/i) ||
    src.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']csrf-token["']/i) ||
    src.match(/(?:window\.|var\s+|const\s+|let\s+)csrfToken\s*=\s*["']([^"']+)["']/i) ||
    src.match(/["']csrf_token["']\s*:\s*["']([^"']+)["']/i) ||
    src.match(/<input[^>]+name=["']_token["'][^>]+value=["']([^"']+)["']/i);
  if (match && match[1]) {
    soloSession.csrfToken = match[1].trim();
    if (!soloSession.xsrfToken) {
      soloSession.xsrfToken = soloSession.csrfToken;
    }
    soloSession.fetchedAt = Date.now();
    return soloSession.csrfToken;
  }
  return "";
}

function soloDefaultHeaders(extraHeaders, profileName) {
  const profile = soloGetProfile(profileName || soloSession.activeProfile);
  const headers = Object.assign(
    { "User-Agent": profile.userAgent },
    profile.navigationHeaders,
    { "Sec-Fetch-Site": "none" },
    extraHeaders || {}
  );
  if (headers.Referer) {
    headers["Sec-Fetch-Site"] = soloIsSoloHost(soloExtractHost(headers.Referer))
      ? "same-origin"
      : "cross-site";
  }
  const cookie = soloCookieHeader();
  if (cookie && !headers.Cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

function soloBase64DecodeBytes(base64Str) {
  const clean = String(base64Str || "").replace(/[^A-Za-z0-9+/=]/g, "");
  if (!clean) return [];
  const table = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = table.indexOf(clean[i]);
    const c2 = table.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === "=" ? -1 : table.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === "=" ? -1 : table.indexOf(clean[i + 3]);
    if (c1 < 0 || c2 < 0) continue;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
  }
  return bytes;
}

function soloBytesToUtf8(bytes) {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++];
    if (b1 < 0x80) {
      out += String.fromCharCode(b1);
    } else if (b1 >= 0xc0 && b1 < 0xe0 && i < bytes.length) {
      const b2 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
    } else if (b1 >= 0xe0 && b1 < 0xf0 && i + 1 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
    } else if (b1 >= 0xf0 && i + 2 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const b4 = bytes[i++];
      const cp = (((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function soloUtf8ToBytes(str) {
  const s = String(str || "");
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(++i);
      const cp = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

function soloNormalizeResponse(response, options) {
  const opts = options || {};
  if (!response || typeof response !== "object") {
    return {
      statusCode: 0,
      status: 0,
      headers: {},
      body: "",
      bodyBytes: [],
      rawBodyBase64: "",
      isLegacyBase64Host: false,
    };
  }
  const isLegacyBase64Host =
    typeof response.statusCode === "undefined" &&
    typeof response.status !== "undefined" &&
    !Array.isArray(response.bodyBytes);
  const rawStatus =
    typeof response.statusCode !== "undefined" ? response.statusCode : response.status;
  const statusCode = Number(typeof rawStatus !== "undefined" ? rawStatus : 0) || 0;

  if (isLegacyBase64Host) {
    const rawBodyBase64 = typeof response.body === "string" ? response.body : "";
    const decodedBody = opts.binary ? "" : soloBytesToUtf8(soloBase64DecodeBytes(rawBodyBase64));
    return {
      statusCode: statusCode,
      status: statusCode,
      headers: response.headers || {},
      body: decodedBody,
      bodyBytes: [],
      rawBodyBase64: rawBodyBase64,
      isLegacyBase64Host: true,
    };
  }
  return {
    statusCode: statusCode,
    status: statusCode,
    headers: response.headers || {},
    body: typeof response.body === "string" ? response.body : "",
    bodyBytes: Array.isArray(response.bodyBytes)
      ? response.bodyBytes
      : response.bodyBytes
      ? Array.from(response.bodyBytes)
      : [],
    rawBodyBase64: "",
    isLegacyBase64Host: false,
  };
}

function isBrowserGatePage(res) {
  if (!res) return false;
  const body = String(res.body || "");
  return (
    body.indexOf("Abre SoloLatino en tu navegador") !== -1 ||
    body.indexOf("Navegador no compatible detectado") !== -1 ||
    body.indexOf("App no autorizada") !== -1 ||
    body.indexOf("navegador web oficial verificado") !== -1 ||
    body.indexOf("soloLatinoApp") !== -1
  );
}

function isCloudflareBlocked(res) {
  if (!res) return false;
  const rawStatus = typeof res.statusCode !== "undefined" ? res.statusCode : res.status;
  const status = Number(typeof rawStatus !== "undefined" ? rawStatus : 0) || 0;
  const headers = res.headers || {};
  const cfMitigated = String(headers["cf-mitigated"] || headers["CF-Mitigated"] || "").toLowerCase();
  if (cfMitigated === "challenge") return true;
  if (status === 403 || status === 503) {
    const body = String(res.body || "");
    if (
      body.indexOf("Attention Required! | Cloudflare") !== -1 ||
      body.indexOf("Sorry, you have been blocked") !== -1 ||
      body.indexOf("Just a moment") !== -1 ||
      body.indexOf("_cf_chl_opt") !== -1 ||
      body.indexOf("challenges.cloudflare.com") !== -1
    ) {
      return true;
    }
  }
  return false;
}

function isBlockedOrGate(res) {
  return isCloudflareBlocked(res) || isBrowserGatePage(res);
}

async function soloSingleAttempt(url, headers, options, profileName) {
  const host = soloExtractHost(url);
  const isSolo = soloIsSoloHost(host);
  const profile = soloGetProfile(profileName || soloSession.activeProfile);

  let baseHeaders;
  if (!isSolo) {
    const extDefaults = options && options.binary
      ? {
          "User-Agent": profile.userAgent,
          "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
          "Sec-Fetch-Dest": "image",
          "Sec-Fetch-Mode": "no-cors",
          "Sec-Fetch-Site": "cross-site",
        }
      : {
          "User-Agent": profile.userAgent,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
        };
    baseHeaders = Object.assign(extDefaults, headers || {});
  } else if (options && options.binary) {
    baseHeaders = Object.assign(
      {
        "User-Agent": profile.userAgent,
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
        "Referer": SOLOLATINO_SITE + "/",
        "Sec-Fetch-Dest": "image",
        "Sec-Fetch-Mode": "no-cors",
        "Sec-Fetch-Site": "same-origin",
      },
      headers || {}
    );
    const cookie = soloCookieHeader();
    if (cookie && !baseHeaders.Cookie) baseHeaders.Cookie = cookie;
  } else {
    baseHeaders = soloDefaultHeaders(headers || {}, profile.name);
  }

  const rawResponse = await httpRequest(url, baseHeaders);
  if (rawResponse && rawResponse.headers && host) {
    soloRememberCookies(rawResponse.headers, host);
  }
  const normalized = soloNormalizeResponse(rawResponse, options);
  if (isSolo && normalized.statusCode === 200 && normalized.body && !(options && options.binary) && !isBrowserGatePage(normalized)) {
    soloSession.activeProfile = profile.name;
    soloSession.lastVisitedPage = url;
    soloExtractCsrfFromHtml(normalized.body);
  }
  return normalized;
}

async function soloRequest(url, headers, options) {
  const host = soloExtractHost(url);
  const isSolo = soloIsSoloHost(host);
  const normalized = await soloSingleAttempt(url, headers, options, soloSession.activeProfile);

  // If SoloLatino triggers its browser-gate page ("Navegador no compatible detectado" /
  // "Abre SoloLatino en tu navegador"), automatically rotate across verified desktop/mobile
  // browser profiles and www mirror (never retrying if Cloudflare IP block).
  if (isSolo && !(options && options.binary) && isBrowserGatePage(normalized)) {
    const order = ["firefox", "androidChrome", "chrome"];
    for (let i = 0; i < order.length; i++) {
      const altProfile = order[i];
      if (altProfile === soloSession.activeProfile) continue;
      const altRes = await soloSingleAttempt(url, headers, options, altProfile);
      if (altRes.statusCode === 200 && !isBlockedOrGate(altRes)) {
        return altRes;
      }
    }
    if (host === "sololatino.net") {
      const wwwUrl = String(url).replace(/^https:\/\/sololatino\.net/i, SOLOLATINO_WWW_SITE);
      const wwwRes = await soloSingleAttempt(wwwUrl, headers, options, "firefox");
      if (wwwRes.statusCode === 200 && !isBlockedOrGate(wwwRes)) {
        return wwwRes;
      }
    }
  }

  return normalized;
}

async function soloPostJson(url, payload, extraHeaders) {
  const profile = soloGetProfile(soloSession.activeProfile);
  // Deliberately avoid X-Requested-With on POST/CORS so anti-WebView filters do not misclassify requests as an Android App.
  const baseHeaders = Object.assign(
    {
      "User-Agent": profile.userAgent,
      "Origin": SOLOLATINO_SITE,
      "Referer": (extraHeaders && extraHeaders.Referer) || soloSession.lastVisitedPage || SOLOLATINO_SITE + "/",
    },
    profile.apiHeaders
  );
  if (soloSession.csrfToken) {
    baseHeaders["X-CSRF-TOKEN"] = soloSession.csrfToken;
  }
  if (soloSession.xsrfToken) {
    baseHeaders["X-XSRF-TOKEN"] = soloSession.xsrfToken;
  }
  const cookie = soloCookieHeader();
  if (cookie) {
    baseHeaders.Cookie = cookie;
  }
  const merged = Object.assign(baseHeaders, extraHeaders || {});
  const rawResponse = await httpPostJson(url, merged, payload);
  const host = soloExtractHost(url);
  if (rawResponse && rawResponse.headers && host) {
    soloRememberCookies(rawResponse.headers, host);
  }
  return soloNormalizeResponse(rawResponse, {});
}

async function ensureLaravelSession(forceRefresh, refererUrl) {
  const now = Date.now();
  const hasToken = Boolean(soloSession.csrfToken || soloSession.xsrfToken);
  if (
    !forceRefresh &&
    hasToken &&
    now - soloSession.fetchedAt < 10 * 60 * 1000
  ) {
    return {
      csrfToken: soloSession.csrfToken || soloSession.xsrfToken,
      xsrfToken: soloSession.xsrfToken || soloSession.csrfToken,
      cookie: soloCookieHeader(),
      blocked: false,
    };
  }

  const candidates = [];
  if (refererUrl && refererUrl.indexOf("sololatino.net") !== -1) {
    candidates.push(refererUrl);
  }
  candidates.push(SOLOLATINO_SITE + "/peliculas");
  candidates.push(SOLOLATINO_SITE + "/");

  for (let i = 0; i < candidates.length; i++) {
    const res = await soloRequest(candidates[i]);
    if (isCloudflareBlocked(res)) {
      return { csrfToken: "", xsrfToken: "", cookie: "", blocked: true };
    }
    if (res.statusCode === 200 && !isBrowserGatePage(res)) {
      if (res.body) soloExtractCsrfFromHtml(res.body);
      if (soloSession.csrfToken || soloSession.xsrfToken) {
        soloSession.fetchedAt = now;
        break;
      }
    }
  }

  soloSession.fetchedAt = now;
  return {
    csrfToken: soloSession.csrfToken || soloSession.xsrfToken || "",
    xsrfToken: soloSession.xsrfToken || soloSession.csrfToken || "",
    cookie: soloCookieHeader(),
    blocked: false,
  };
}

// ---------- Pure-JS SHA-256 (QuickJS compatible) ----------
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function soloSha256Bytes(str) {
  const bytes = typeof str === "string" ? soloUtf8ToBytes(str) : str;
  const bitLen = bytes.length * 8;
  const padded = bytes.slice();
  padded.push(0x80);
  while ((padded.length + 8) % 64 !== 0) padded.push(0);
  const hiLen = Math.floor(bitLen / 0x100000000);
  const loLen = bitLen >>> 0;
  padded.push(
    (hiLen >>> 24) & 0xff, (hiLen >>> 16) & 0xff, (hiLen >>> 8) & 0xff, hiLen & 0xff,
    (loLen >>> 24) & 0xff, (loLen >>> 16) & 0xff, (loLen >>> 8) & 0xff, loLen & 0xff
  );

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Array(64);
  const rotr = function (n, x) {
    return (x >>> n) | (x << (32 - n));
  };

  for (let i = 0; i < padded.length; i += 64) {
    for (let j = 0; j < 16; j++) {
      const idx = i + j * 4;
      w[j] = (padded[idx] << 24) | (padded[idx + 1] << 16) | (padded[idx + 2] << 8) | padded[idx + 3];
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ (w[j - 15] >>> 3);
      const s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[j] + w[j]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }

  const out = [];
  const words = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out.push((words[i] >>> 24) & 0xff, (words[i] >>> 16) & 0xff, (words[i] >>> 8) & 0xff, words[i] & 0xff);
  }
  return out;
}

function soloSha256Hex(str) {
  const bytes = soloSha256Bytes(str);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    hex += h.length === 1 ? "0" + h : h;
  }
  return hex;
}

// ---------- Pure-JS AES-256-CBC Decrypt (QuickJS compatible) ----------
const AES_SBOX = [
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
];

const AES_INV_SBOX = (function () {
  const inv = new Array(256);
  for (let i = 0; i < 256; i++) inv[AES_SBOX[i]] = i;
  return inv;
})();

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function aesGmul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

function aesExpandKey256(keyBytes) {
  const nk = 8;
  const nr = 14;
  const w = new Array(4 * (nr + 1) * 4);
  for (let i = 0; i < 32; i++) w[i] = keyBytes[i] & 0xff;
  let bytesGenerated = 32;
  let rconIter = 0;
  const temp = [0, 0, 0, 0];
  while (bytesGenerated < w.length) {
    for (let i = 0; i < 4; i++) temp[i] = w[bytesGenerated - 4 + i];
    if (bytesGenerated % (nk * 4) === 0) {
      const t = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ AES_RCON[rconIter++];
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t];
    } else if (bytesGenerated % (nk * 4) === 16) {
      for (let i = 0; i < 4; i++) temp[i] = AES_SBOX[temp[i]];
    }
    for (let i = 0; i < 4; i++) {
      w[bytesGenerated] = w[bytesGenerated - nk * 4] ^ temp[i];
      bytesGenerated++;
    }
  }
  return w;
}

function aesDecryptBlock(block, roundKeys) {
  const s = block.slice();
  const nr = 14;
  const addRoundKey = function (round) {
    const off = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= roundKeys[off + i];
  };
  const invShiftRows = function () {
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  };
  const invSubBytes = function () {
    for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
  };
  const invMixColumns = function () {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i]     = aesGmul(a0, 14) ^ aesGmul(a1, 11) ^ aesGmul(a2, 13) ^ aesGmul(a3, 9);
      s[i + 1] = aesGmul(a0, 9)  ^ aesGmul(a1, 14) ^ aesGmul(a2, 11) ^ aesGmul(a3, 13);
      s[i + 2] = aesGmul(a0, 13) ^ aesGmul(a1, 9)  ^ aesGmul(a2, 14) ^ aesGmul(a3, 11);
      s[i + 3] = aesGmul(a0, 11) ^ aesGmul(a1, 13) ^ aesGmul(a2, 9)  ^ aesGmul(a3, 14);
    }
  };

  addRoundKey(nr);
  for (let r = nr - 1; r >= 1; r--) {
    invShiftRows();
    invSubBytes();
    addRoundKey(r);
    invMixColumns();
  }
  invShiftRows();
  invSubBytes();
  addRoundKey(0);
  return s;
}

function soloDecryptAesCbcBase64(encryptedBase64, keyBytes32) {
  try {
    const raw = soloBase64DecodeBytes(encryptedBase64);
    if (raw.length < 32 || (raw.length - 16) % 16 !== 0) return null;
    const iv = raw.slice(0, 16);
    const roundKeys = aesExpandKey256(keyBytes32.slice(0, 32));
    const plain = [];
    let prev = iv;
    for (let i = 16; i < raw.length; i += 16) {
      const blk = raw.slice(i, i + 16);
      const dec = aesDecryptBlock(blk, roundKeys);
      for (let j = 0; j < 16; j++) plain.push(dec[j] ^ prev[j]);
      prev = blk;
    }
    const pad = plain[plain.length - 1];
    if (pad < 1 || pad > 16) return null;
    for (let i = plain.length - pad; i < plain.length; i++) {
      if (plain[i] !== pad) return null;
    }
    return soloBytesToUtf8(plain.slice(0, plain.length - pad)).replace(/`/g, "").trim();
  } catch (_) {
    return null;
  }
}

// ---------- Case-insensitive header lookup & Pure-JS AES-128-CBC (QuickJS compatible) ----------
function soloGetHeader(headers, name) {
  if (!headers || !name) return "";
  const target = String(name).toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase() === target) {
      const val = headers[keys[i]];
      if (Array.isArray(val)) return String(val[0] || "");
      return val === undefined || val === null ? "" : String(val);
    }
  }
  return "";
}

function soloHexToBytes(hexStr) {
  const clean = String(hexStr || "").replace(/[^0-9a-fA-F]/g, "");
  const out = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out.push(Number.parseInt(clean.slice(i, i + 2), 16) & 0xff);
  }
  return out;
}

function soloBytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const h = (bytes[i] & 0xff).toString(16);
    out += h.length === 1 ? "0" + h : h;
  }
  return out;
}

function aesExpandKey128(keyBytes) {
  const nk = 4;
  const nr = 10;
  const w = new Array(4 * (nr + 1) * 4);
  for (let i = 0; i < 16; i++) w[i] = keyBytes[i] & 0xff;
  let bytesGenerated = 16;
  let rconIter = 0;
  const temp = [0, 0, 0, 0];
  while (bytesGenerated < w.length) {
    for (let i = 0; i < 4; i++) temp[i] = w[bytesGenerated - 4 + i];
    if (bytesGenerated % (nk * 4) === 0) {
      const t = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ AES_RCON[rconIter++];
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t];
    }
    for (let i = 0; i < 4; i++) {
      w[bytesGenerated] = w[bytesGenerated - nk * 4] ^ temp[i];
      bytesGenerated++;
    }
  }
  return w;
}

function aesEncryptBlock128(block, roundKeys) {
  const s = block.slice();
  const nr = 10;
  const addRoundKey = function (round) {
    const off = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= roundKeys[off + i];
  };
  const subBytes = function () {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
  };
  const shiftRows = function () {
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
  };
  const mixColumns = function () {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i]     = aesGmul(a0, 2) ^ aesGmul(a1, 3) ^ a2 ^ a3;
      s[i + 1] = a0 ^ aesGmul(a1, 2) ^ aesGmul(a2, 3) ^ a3;
      s[i + 2] = a0 ^ a1 ^ aesGmul(a2, 2) ^ aesGmul(a3, 3);
      s[i + 3] = aesGmul(a0, 3) ^ a1 ^ a2 ^ aesGmul(a3, 2);
    }
  };

  addRoundKey(0);
  for (let r = 1; r < nr; r++) {
    subBytes();
    shiftRows();
    mixColumns();
    addRoundKey(r);
  }
  subBytes();
  shiftRows();
  addRoundKey(nr);
  return s;
}

function aesDecryptBlock128(block, roundKeys) {
  const s = block.slice();
  const nr = 10;
  const addRoundKey = function (round) {
    const off = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= roundKeys[off + i];
  };
  const invShiftRows = function () {
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  };
  const invSubBytes = function () {
    for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
  };
  const invMixColumns = function () {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i]     = aesGmul(a0, 14) ^ aesGmul(a1, 11) ^ aesGmul(a2, 13) ^ aesGmul(a3, 9);
      s[i + 1] = aesGmul(a0, 9)  ^ aesGmul(a1, 14) ^ aesGmul(a2, 11) ^ aesGmul(a3, 13);
      s[i + 2] = aesGmul(a0, 13) ^ aesGmul(a1, 9)  ^ aesGmul(a2, 14) ^ aesGmul(a3, 11);
      s[i + 3] = aesGmul(a0, 11) ^ aesGmul(a1, 13) ^ aesGmul(a2, 9)  ^ aesGmul(a3, 14);
    }
  };

  addRoundKey(nr);
  for (let r = nr - 1; r >= 1; r--) {
    invShiftRows();
    invSubBytes();
    addRoundKey(r);
    invMixColumns();
  }
  invShiftRows();
  invSubBytes();
  addRoundKey(0);
  return s;
}

function soloEncryptAes128CbcHex(plainText, keyBytes16, ivBytes16) {
  try {
    const input = soloUtf8ToBytes(plainText);
    const pad = 16 - (input.length % 16);
    const padded = input.slice();
    for (let i = 0; i < pad; i++) padded.push(pad);
    const roundKeys = aesExpandKey128(keyBytes16.slice(0, 16));
    let prev = ivBytes16.slice(0, 16);
    const cipher = [];
    for (let i = 0; i < padded.length; i += 16) {
      const blk = [];
      for (let j = 0; j < 16; j++) blk.push((padded[i + j] ^ prev[j]) & 0xff);
      const enc = aesEncryptBlock128(blk, roundKeys);
      for (let j = 0; j < 16; j++) cipher.push(enc[j]);
      prev = enc;
    }
    return soloBytesToHex(cipher);
  } catch (_) {
    return "";
  }
}

function soloDecryptAes128CbcHex(cipherHex, keyBytes16, ivBytes16) {
  try {
    const raw = soloHexToBytes(cipherHex);
    if (raw.length < 16 || raw.length % 16 !== 0) return "";
    const roundKeys = aesExpandKey128(keyBytes16.slice(0, 16));
    const plain = [];
    let prev = ivBytes16.slice(0, 16);
    for (let i = 0; i < raw.length; i += 16) {
      const blk = raw.slice(i, i + 16);
      const dec = aesDecryptBlock128(blk, roundKeys);
      for (let j = 0; j < 16; j++) plain.push((dec[j] ^ prev[j]) & 0xff);
      prev = blk;
    }
    const pad = plain[plain.length - 1];
    if (pad < 1 || pad > 16) return "";
    for (let i = plain.length - pad; i < plain.length; i++) {
      if (plain[i] !== pad) return "";
    }
    return soloBytesToUtf8(plain.slice(0, plain.length - pad)).trim();
  } catch (_) {
    return "";
  }
}

