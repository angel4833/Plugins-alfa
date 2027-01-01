var ANIMELATINOHD_RESOLVER_BASE = "https://ais-dev-emcj7yzbxw4232okunk5rt-715462187088.us-east1.run.app";

// ==== START: ./plugin-src/bridge-functions.js ====
/// Host bridge functions aligned with the Hedon Haven / KinoYomi QuickJS plugin contract.

async function httpRequest(url, headers) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "headers": headers || {}
  }));
  return JSON.parse(response);
}

async function httpPostJson(url, headers, jsonBody) {
  const mergedHeaders = Object.assign(
    { "Content-Type": "application/json;charset=UTF-8" },
    headers || {}
  );
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "method": "POST",
    "headers": mergedHeaders,
    "body": typeof jsonBody === "string" ? jsonBody : JSON.stringify(jsonBody || {})
  }));
  return JSON.parse(response);
}

async function httpPostForm(url, headers, formBody) {
  const mergedHeaders = Object.assign(
    { "Content-Type": "application/x-www-form-urlencoded" },
    headers || {}
  );
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "method": "POST",
    "headers": mergedHeaders,
    "body": String(formBody || "")
  }));
  return JSON.parse(response);
}

function consoleLog(level, message) {
  sendMessage("consoleLog", JSON.stringify({
    "level": level,
    "message": String(message)
  }));
}

async function writeCacheFile(filePath, contentAsBytes) {
  const response = await sendMessage("writeCacheFile", JSON.stringify({
    "filePath": filePath,
    "contentAsBytes": contentAsBytes
  }));
  return JSON.parse(response);
}

async function readCacheFile(filePath) {
  const response = await sendMessage("readCacheFile", JSON.stringify({
    "filePath": filePath
  }));
  return JSON.parse(response);
}

// ==== END: ./plugin-src/bridge-functions.js ====

// ==== START: ./plugin-src/session.js ====
// AnimeLatinoHD session manager, multi-browser header profiles, cookie jar,
// Next.js App Router (__next_f) & Pages Router (__NEXT_DATA__) helpers.

const ALHD_SITE = "https://www.animelatinohd.com";
const ALHD_ALT_SITE = "https://animelatinohd.com";
const ALHD_API_SITE = "https://api.animelatinohd.com";

const ALHD_BROWSER_PROFILES = {
  chrome: {
    name: "chrome",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
    navigationHeaders: {
      "Accept":
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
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
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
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

const ALHD_USER_AGENT = ALHD_BROWSER_PROFILES.chrome.userAgent;

var ANIMELATINOHD_RESOLVER_BASE =
  typeof ANIMELATINOHD_RESOLVER_BASE !== "undefined" ? ANIMELATINOHD_RESOLVER_BASE : "";

const alhdSession = {
  cookies: {},
  cookiesByHost: {},
  buildId: "",
  activeProfile: "chrome",
  lastVisitedPage: ALHD_SITE + "/directorio",
  searchRouteKind: "",
};

function setResolverBaseUrl(url) {
  ANIMELATINOHD_RESOLVER_BASE = String(url || "").replace(/\/+$/, "");
  return ANIMELATINOHD_RESOLVER_BASE;
}

function alhdExtractHost(url) {
  const m = String(url || "").match(/^https?:\/\/([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

function alhdIsSiteHost(host) {
  return (
    host === "animelatinohd.com" ||
    host === "www.animelatinohd.com" ||
    host === "api.animelatinohd.com" ||
    host.endsWith(".animelatinohd.com")
  );
}

function alhdGetProfile(name) {
  return ALHD_BROWSER_PROFILES[name] || ALHD_BROWSER_PROFILES.chrome;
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
      alhdSession.cookies[k] = v;
    }
  }
  return alhdCookieHeader();
}

function alhdCookieHeader() {
  return Object.keys(alhdSession.cookies)
    .map(function (key) {
      return key + "=" + alhdSession.cookies[key];
    })
    .join("; ");
}

function alhdRememberCookies(headers, host) {
  if (!headers) return;
  const raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
  const values = Array.isArray(raw) ? raw : [raw];
  const isSite = !host || alhdIsSiteHost(host);
  if (host && !alhdSession.cookiesByHost[host]) {
    alhdSession.cookiesByHost[host] = {};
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
          alhdSession.cookiesByHost[host][name] = val;
        }
        if (isSite) {
          alhdSession.cookies[name] = val;
        }
      }
    }
  }
}

function alhdBase64DecodeBytes(base64Str) {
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

function alhdBytesToUtf8(bytes) {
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

function alhdExtractRedirectMeta(response) {
  const hdrs = (response && response.headers) || {};
  const finalUrl = String(
    (response && (response.finalUrl || response.url)) ||
      hdrs["x-final-url"] ||
      hdrs["X-Final-Url"] ||
      ""
  ).trim();
  const rawLoc = hdrs.location || hdrs.Location || (response && response.location) || "";
  const location = Array.isArray(rawLoc) ? String(rawLoc[0] || "").trim() : String(rawLoc || "").trim();
  return { finalUrl: finalUrl, location: location };
}

function alhdNormalizeResponse(response, options) {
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
      finalUrl: "",
      location: "",
    };
  }
  const redir = alhdExtractRedirectMeta(response);
  const isLegacyBase64Host =
    typeof response.statusCode === "undefined" &&
    typeof response.status !== "undefined" &&
    !Array.isArray(response.bodyBytes);
  const rawStatus =
    typeof response.statusCode !== "undefined" ? response.statusCode : response.status;
  const statusCode = Number(typeof rawStatus !== "undefined" ? rawStatus : 0) || 0;

  if (isLegacyBase64Host) {
    const rawBodyBase64 = typeof response.body === "string" ? response.body : "";
    const decodedBody = opts.binary ? "" : alhdBytesToUtf8(alhdBase64DecodeBytes(rawBodyBase64));
    return {
      statusCode: statusCode,
      status: statusCode,
      headers: response.headers || {},
      body: decodedBody,
      bodyBytes: [],
      rawBodyBase64: rawBodyBase64,
      isLegacyBase64Host: true,
      finalUrl: redir.finalUrl,
      location: redir.location,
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
    finalUrl: redir.finalUrl,
    location: redir.location,
  };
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

function alhdDefaultHeaders(extraHeaders, profileName, isApi) {
  const profile = alhdGetProfile(profileName || alhdSession.activeProfile);
  const preset = isApi ? profile.apiHeaders : profile.navigationHeaders;
  const headers = Object.assign(
    { "User-Agent": profile.userAgent },
    preset,
    { "Sec-Fetch-Site": "none" },
    extraHeaders || {}
  );
  if (headers.Referer) {
    headers["Sec-Fetch-Site"] = alhdIsSiteHost(alhdExtractHost(headers.Referer))
      ? "same-origin"
      : "cross-site";
  }
  const cookie = alhdCookieHeader();
  if (cookie && !headers.Cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

function alhdExtractNextData(html) {
  const src = String(html || "");
  if (!src) return null;
  const m = src.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m || !m[1]) return null;
  try {
    const parsed = JSON.parse(m[1]);
    if (parsed && parsed.buildId) {
      alhdSession.buildId = String(parsed.buildId);
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

// Extracts and unescapes Next.js App Router Flight chunks: self.__next_f.push([1,"..."])
// Uses a linear O(n) scanner instead of backtracking RegExp so large RSC pages never fail.
function alhdExtractNextFlightText(html) {
  const src = String(html || "");
  if (!src || src.indexOf("__next_f") === -1) return "";
  const chunks = [];
  let cursor = 0;

  while (cursor < src.length) {
    const pushIdx = src.indexOf("__next_f.push(", cursor);
    if (pushIdx === -1) break;
    let i = pushIdx + "__next_f.push(".length;

    // Advance to '[' of push([type, "..."])
    while (i < src.length && /\s/.test(src.charAt(i))) i++;
    if (src.charAt(i) !== "[") {
      cursor = i + 1;
      continue;
    }
    i++;

    // Scan comma separator between first element (chunk type) and payload string
    while (i < src.length && src.charAt(i) !== "," && src.charAt(i) !== "]") i++;
    if (src.charAt(i) !== ",") {
      cursor = i + 1;
      continue;
    }
    i++;
    while (i < src.length && /\s/.test(src.charAt(i))) i++;

    const quote = src.charAt(i);
    if (quote !== '"' && quote !== "'") {
      cursor = i + 1;
      continue;
    }

    const strStart = i;
    i++;
    let escaped = false;
    while (i < src.length) {
      const ch = src.charAt(i);
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        break;
      }
      i++;
    }

    if (i >= src.length) {
      cursor = strStart + 1;
      continue;
    }

    const literal = src.slice(strStart, i + 1);
    let decoded = "";
    if (quote === '"') {
      try {
        decoded = JSON.parse(literal);
      } catch (_) {
        decoded = src
          .slice(strStart + 1, i)
          .replace(/\\"/g, '"')
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\t/g, "\t")
          .replace(/\\\\/g, "\\");
      }
    } else {
      decoded = src
        .slice(strStart + 1, i)
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"')
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\t/g, "\t")
        .replace(/\\\\/g, "\\");
    }

    if (decoded) chunks.push(decoded);
    cursor = i + 1;
  }

  return chunks.join("\n");
}

async function alhdSingleAttempt(url, headers, options, profileName) {
  const host = alhdExtractHost(url);
  const isSite = alhdIsSiteHost(host);
  const profile = alhdGetProfile(profileName || alhdSession.activeProfile);
  const isJson = Boolean(options && options.json);

  let baseHeaders;
  if (options && options.rawHeaders) {
    baseHeaders = Object.assign({ "User-Agent": profile.userAgent }, headers || {});
  } else if (!isSite) {
    const extDefaults =
      options && options.binary
        ? {
            "User-Agent": profile.userAgent,
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
            "Sec-Fetch-Dest": "image",
            "Sec-Fetch-Mode": "no-cors",
            "Sec-Fetch-Site": "cross-site",
          }
        : isJson
        ? {
            "User-Agent": profile.userAgent,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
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
        "Referer": ALHD_SITE + "/",
        "Sec-Fetch-Dest": "image",
        "Sec-Fetch-Mode": "no-cors",
        "Sec-Fetch-Site": "same-origin",
      },
      headers || {}
    );
    const cookie = alhdCookieHeader();
    if (cookie && !baseHeaders.Cookie) baseHeaders.Cookie = cookie;
  } else {
    baseHeaders = alhdDefaultHeaders(headers || {}, profile.name, isJson);
  }

  const rawResponse = await httpRequest(url, baseHeaders);
  if (rawResponse && rawResponse.headers && host) {
    alhdRememberCookies(rawResponse.headers, host);
  }
  const normalized = alhdNormalizeResponse(rawResponse, options);
  if (isSite && normalized.statusCode === 200 && normalized.body && !(options && options.binary)) {
    alhdSession.activeProfile = profile.name;
    alhdSession.lastVisitedPage = url;
    alhdExtractNextData(normalized.body);
  }
  return normalized;
}

async function alhdRequest(url, headers, options) {
  const host = alhdExtractHost(url);
  const isSite = alhdIsSiteHost(host);
  const first = await alhdSingleAttempt(url, headers, options, alhdSession.activeProfile);

  // Rotate profile only on soft bot blocks (406/429/5xx), NEVER retrying genuine 404 routes or CF 403
  if (
    isSite &&
    !(options && options.binary) &&
    first.statusCode !== 200 &&
    first.statusCode !== 404 &&
    !isCloudflareBlocked(first)
  ) {
    const order = ["firefox", "androidChrome", "chrome"];
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      if (p === alhdSession.activeProfile) continue;
      const retry = await alhdSingleAttempt(url, headers, options, p);
      if (retry.statusCode === 200) {
        return retry;
      }
    }
  }
  return first;
}

// ==== END: ./plugin-src/session.js ====

// ==== START: ./plugin-src/main.js ====
const PLUGIN_CODE_NAME = "com.angel4833.animelatinohd";
const ALHD_FALLBACK_ICON = "https://www.animelatinohd.com/favicon.ico";

const ALHD_STOPWORDS = {
  de: true, del: true, la: true, las: true, el: true, los: true,
  y: true, e: true, en: true, un: true, una: true, unos: true, unas: true,
  a: true, al: true, con: true, por: true, para: true, sin: true, su: true, sus: true,
  the: true, of: true, and: true, or: true, in: true, on: true, to: true, for: true,
};

const alhdAnimeCache = {};
const alhdSearchQueryCache = {};
const alhdFranchiseCache = {};

function getStatusCode(response) {
  if (!response) return 0;
  const raw = typeof response.statusCode !== "undefined" ? response.statusCode : response.status;
  return Number(typeof raw !== "undefined" ? raw : 0) || 0;
}

function safeJsonParse(text) {
  try {
    return JSON.parse(String(text || ""));
  } catch (_) {
    return null;
  }
}

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;|&apos;|&#8217;/gi, "'")
    .replace(/&#8211;/gi, "-")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&Ntilde;/gi, "Ñ")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&oacute;/gi, "ó")
    .replace(/&uacute;/gi, "ú")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function foldAccents(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[áàäâã]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöôõ]/g, "o")
    .replace(/[úùüû]/g, "u")
    .replace(/ñ/g, "n")
    .replace(/ç/g, "c");
}

function pad2(num) {
  const n = Number(num) || 0;
  return n < 10 ? "0" + n : String(n);
}

function formEncodeQuery(value) {
  return encodeURIComponent(String(value || "").trim()).replace(/%20/g, "+");
}

function extractSignificantTokens(value) {
  const folded = foldAccents(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!folded) return [];
  const rawTokens = folded.split(/\s+/);
  const filtered = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i];
    if (!t || ALHD_STOPWORDS[t] || t.length < 2) continue;
    filtered.push(t);
  }
  if (filtered.length > 0) return filtered;
  return rawTokens.filter(function (t) {
    return t.length > 0;
  });
}

function extractSeasonMarkerInfo(titleOrSlug) {
  const raw = String(titleOrSlug || "").trim();
  const folded = foldAccents(raw).replace(/[-_]+/g, " ");
  let seasonHint = 0;
  let partHint = 0;
  const isMovieOrOva = /\b(?:movie|pelicula|ova|ona|special|especial|recap)\b/i.test(folded);

  const ordM = folded.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/i);
  const seaM = folded.match(/\b(?:season|temporada)\s+(\d+)\b/i);
  const shortM = folded.match(/\b[st]([2-9])\b/i);
  const romM = folded.match(/\b(ii|iii|iv)\b(?:\s*[:\-]|\s*$)/i) || folded.match(/\b(ii|iii|iv)\b/i);

  if (ordM && ordM[1]) {
    seasonHint = Number(ordM[1]) || 0;
  } else if (seaM && seaM[1]) {
    seasonHint = Number(seaM[1]) || 0;
  } else if (shortM && shortM[1]) {
    seasonHint = Number(shortM[1]) || 0;
  } else if (romM && romM[1]) {
    const r = romM[1].toLowerCase();
    seasonHint = r === "ii" ? 2 : r === "iii" ? 3 : r === "iv" ? 4 : 0;
  } else {
    const trailNum = raw.match(/\s([2-4])$/);
    if (trailNum && trailNum[1]) {
      seasonHint = Number(trailNum[1]) || 0;
    }
  }

  const partM = folded.match(/\b(?:part|parte|cour)\s*(\d+)\b/i);
  if (partM && partM[1]) {
    partHint = Number(partM[1]) || 0;
  }

  const stripped = folded
    .replace(/\b\d+(?:st|nd|rd|th)\s+season\b/gi, " ")
    .replace(/\b(?:season|temporada)\s+\d+\b/gi, " ")
    .replace(/\b(?:final\s+season|last\s+season)\b/gi, " ")
    .replace(/\b(?:part|parte|cour)\s*\d+\b/gi, " ")
    .replace(/\b(?:ii|iii|iv)\b/gi, " ")
    .replace(/\b[st][2-9]\b/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const baseTokens = extractSignificantTokens(stripped);
  return {
    seasonHint: seasonHint,
    partHint: partHint,
    isMovieOrOva: isMovieOrOva,
    baseNormalized: stripped,
    baseTokens: baseTokens,
  };
}

function scoreCardRelevance(item, queryTokens, altTokens, queryMeta) {
  if (!item) return 0;
  const slugPart = String(item.iD || "")
    .replace(/^alhd--(?:anime|ep)--/i, "")
    .replace(/[-_+/%]+/g, " ");
  const titleStr = String(item.title || "");
  const haystack = foldAccents(titleStr + " " + slugPart)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!haystack) return 0;

  const titleHaystack = foldAccents(titleStr)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const titleTokens = extractSignificantTokens(titleStr);
  const candInfo = extractSeasonMarkerInfo(titleStr + " " + slugPart);
  const qMeta = queryMeta || { seasonHint: 0, partHint: 0, isMovieOrOva: false };

  let score = 0;
  if (Array.isArray(queryTokens) && queryTokens.length > 0) {
    const phrase = queryTokens.join(" ");
    if (phrase.length >= 4 && titleHaystack.indexOf(phrase) === 0) score += 35;
    if (phrase.length >= 4 && haystack.indexOf(phrase) !== -1) score += 100;
    let qMatched = 0;
    for (let i = 0; i < queryTokens.length; i++) {
      if (haystack.indexOf(queryTokens[i]) !== -1) {
        qMatched++;
        score += 20;
      }
    }
    if (qMatched === queryTokens.length) {
      score += 40;
      const denom = Math.max(titleTokens.length, queryTokens.length, 1);
      score += Math.round((30 * queryTokens.length) / denom);
    }
  }

  if (Array.isArray(altTokens) && altTokens.length > 0) {
    const tPhrase = altTokens.join(" ");
    if (tPhrase.length >= 4 && haystack.indexOf(tPhrase) !== -1) score += 85;
    let tMatched = 0;
    for (let i = 0; i < altTokens.length; i++) {
      if (haystack.indexOf(altTokens[i]) !== -1) {
        tMatched++;
        score += 15;
      }
    }
    if (tMatched === altTokens.length) score += 30;
  }

  if (score > 0) {
    const isCardMovie =
      candInfo.isMovieOrOva || /pel[ií]cula/i.test(String(item.authorName || ""));
    if (qMeta.seasonHint > 0) {
      if (candInfo.seasonHint === qMeta.seasonHint) {
        score += 90;
      } else if (candInfo.seasonHint > 0) {
        score -= 30;
      }
    } else {
      if (candInfo.seasonHint >= 2) {
        score -= 25 + candInfo.seasonHint * 5;
      } else if (candInfo.partHint >= 2) {
        score -= 15 + candInfo.partHint * 3;
      }
      if (isCardMovie && !qMeta.isMovieOrOva) {
        score -= 85;
      }
    }
  }

  return score;
}

function normalizeAbsoluteUrl(rawUrl, baseOrigin) {
  const u = String(rawUrl || "").trim();
  if (!u || /^data:/i.test(u)) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith("//")) return "https:" + u;
  const origin = String(baseOrigin || ALHD_SITE).replace(/\/+$/, "");
  if (u.startsWith("/")) return origin + u;
  return origin + "/" + u;
}

function resolveRelativeUrl(nextUrl, masterUrl) {
  const u = String(nextUrl || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith("//")) return "https:" + u;
  const originMatch = String(masterUrl || "").match(/^(https?:\/\/[^/?#]+)/i);
  const origin = originMatch ? originMatch[1] : "";
  if (u.startsWith("/")) return origin ? origin + u : u;
  const baseDir = String(masterUrl || "").split("?")[0].split("#")[0];
  const lastSlash = baseDir.lastIndexOf("/");
  const prefix = lastSlash !== -1 ? baseDir.slice(0, lastSlash + 1) : origin + "/";
  return prefix + u.replace(/^\.\//, "");
}

function safeParseUrl(uriString) {
  const m = String(uriString || "")
    .trim()
    .match(/^(?:https?:\/\/[^/?#]+)?([^?#]*)(?:\?([^#]*))?/i);
  const pathname = (m && m[1]) || "/";
  const params = {};
  if (m && m[2]) {
    const pairs = m[2].split("&");
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      if (!pair) continue;
      const eq = pair.indexOf("=");
      const k = eq === -1 ? pair : pair.slice(0, eq);
      const v = eq === -1 ? "" : pair.slice(eq + 1);
      try {
        params[decodeURIComponent(k.replace(/\+/g, " "))] = decodeURIComponent(
          v.replace(/\+/g, " ")
        );
      } catch (_) {
        params[k] = v;
      }
    }
  }
  return { pathname: pathname, params: params };
}

function alhdResolveMediaUrl(rawPath, kind) {
  let raw = String(rawPath || "").trim();
  if (!raw || raw === "null" || raw === "undefined" || /^data:/i.test(raw)) return "";

  // Unwrap Next.js Image optimization URLs: /_next/image?url=...&w=...&q=...
  if (raw.indexOf("/_next/image") !== -1) {
    const parsedImg = safeParseUrl(raw);
    if (parsedImg.params && parsedImg.params.url) {
      raw = parsedImg.params.url.trim();
    }
  }

  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return "https:" + raw;
  // TMDB relative image hash like /xyz123.jpg
  if (/^\/[A-Za-z0-9_-]{8,}\.(?:jpg|jpeg|png|webp)$/i.test(raw)) {
    const size = kind === "banner" ? "w780" : "w300";
    return "https://www.themoviedb.org/t/p/" + size + raw;
  }
  if (/^\/t\/p\//i.test(raw)) {
    return "https://www.themoviedb.org" + raw;
  }
  return normalizeAbsoluteUrl(raw, ALHD_SITE);
}

function humanizeSlug(slug) {
  return cleanText(
    String(slug || "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, function (c) {
        return c.toUpperCase();
      })
  );
}

function resolvePageNumber(rawPage, trackKey) {
  const n = Number(rawPage);
  if (!Number.isFinite(n) || n <= 0) {
    alhdSession[trackKey] = true;
    return 1;
  }
  // If host calls getPage(0) first, then page=1 is page 2.
  // If host starts directly at getPage(1) (1-based KinoYomi mode), page=1 is page 1!
  if (alhdSession[trackKey]) {
    return Math.floor(n) + 1;
  }
  return Math.floor(n);
}

// ---------- Balanced JSON Scanner for Next.js App Router Flight Payloads ----------
function extractBalancedJsonAt(text, startIdx) {
  const src = String(text || "");
  if (startIdx < 0 || startIdx >= src.length) return null;
  const openCh = src.charAt(startIdx);
  const closeCh = openCh === "[" ? "]" : openCh === "{" ? "}" : "";
  if (!closeCh) return null;

  let depth = 0;
  let inStr = false;
  let escaped = false;
  const limit = Math.min(src.length, startIdx + 250000);

  for (let i = startIdx; i < limit; i++) {
    const ch = src.charAt(i);
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) {
        return safeJsonParse(src.slice(startIdx, i + 1));
      }
    }
  }
  return null;
}

function extractAllFlightMatches(flightText, keyRegex, predicate) {
  const src = String(flightText || "");
  const matches = [];
  if (!src) return matches;
  const flags = keyRegex.flags.indexOf("g") !== -1 ? keyRegex.flags : keyRegex.flags + "g";
  const re = new RegExp(keyRegex.source, flags);
  let m;
  while ((m = re.exec(src)) !== null) {
    let valIdx = m.index + m[0].length - 1;
    while (valIdx < src.length && src.charAt(valIdx) !== "{" && src.charAt(valIdx) !== "[") {
      valIdx++;
    }
    const ch = src.charAt(valIdx);
    if (ch === "{" || ch === "[") {
      const parsed = extractBalancedJsonAt(src, valIdx);
      if (parsed && (!predicate || predicate(parsed))) {
        matches.push(parsed);
      }
    }
  }
  return matches;
}

function extractFlightKeyValue(flightText, keyRegex, predicate) {
  const all = extractAllFlightMatches(flightText, keyRegex, predicate);
  return all.length > 0 ? all[0] : null;
}

function alhdTryDecodeBase64Url(val) {
  const raw = String(val || "").trim();
  if (!raw || /^https?:\/\//i.test(raw) || raw.startsWith("/")) return "";
  if (!/^(?:aHR0c|\/\/|[A-Za-z0-9+/=_-]{16,})$/.test(raw)) return "";
  try {
    const std = raw.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = alhdBytesToUtf8(alhdBase64DecodeBytes(std)).trim();
    if (/^https?:\/\//i.test(decoded) || decoded.startsWith("//")) {
      return decoded.startsWith("//") ? "https:" + decoded : decoded;
    }
  } catch (_) {
    // ignore invalid base64
  }
  return "";
}

// ---------- ID & URI Helpers ----------
function makeAnimeSeriesId(slug) {
  const clean = String(slug || "").replace(/^\/+|\/+$/g, "");
  return "alhd--anime--" + clean;
}

function makeEpisodeId(slug, epNum) {
  const clean = String(slug || "").replace(/^\/+|\/+$/g, "");
  const n = String(epNum || "1").trim();
  return "alhd--ep--" + clean + "--" + n;
}

function parseAlhdId(videoID) {
  const raw = String(videoID || "").trim();
  if (!raw) return { kind: "path", path: "/directorio", slug: "", episodeNumber: 0 };

  if (raw.indexOf("alhd--ep--") === 0) {
    const rest = raw.slice("alhd--ep--".length);
    const sep = rest.lastIndexOf("--");
    if (sep > 0) {
      const slug = rest.slice(0, sep);
      const epStr = rest.slice(sep + 2);
      const epNum = Number(epStr) || 1;
      return {
        kind: "episode",
        slug: slug,
        episodeNumber: epNum,
        episodeLabel: epStr,
        path: "/ver/" + slug + "/" + epStr,
      };
    }
  }

  if (raw.indexOf("alhd--anime--") === 0) {
    const slug = raw.slice("alhd--anime--".length).replace(/^\/+|\/+$/g, "");
    return {
      kind: "anime",
      slug: slug,
      episodeNumber: 0,
      path: "/anime/" + slug,
    };
  }

  if (raw.indexOf("alhd--path--") === 0) {
    let dec = "/directorio";
    try {
      dec = decodeURIComponent(raw.slice("alhd--path--".length));
    } catch (_) {
      dec = raw.slice("alhd--path--".length);
    }
    return parseAlhdId(dec);
  }

  const parsed = safeParseUrl(raw);
  const p = parsed.pathname.replace(/\/+$/, "") || "/";
  const verMatch = p.match(/^\/ver\/([^/?#]+)\/([^/?#]+)$/i);
  if (verMatch) {
    return {
      kind: "episode",
      slug: verMatch[1],
      episodeNumber: Number(verMatch[2]) || 1,
      episodeLabel: verMatch[2],
      path: "/ver/" + verMatch[1] + "/" + verMatch[2],
    };
  }
  const animeMatch = p.match(/^\/anime\/([^/?#]+)$/i);
  if (animeMatch) {
    return {
      kind: "anime",
      slug: animeMatch[1],
      episodeNumber: 0,
      path: "/anime/" + animeMatch[1],
    };
  }

  return { kind: "path", path: p.startsWith("/") ? p : "/" + p, slug: "", episodeNumber: 0 };
}

function getVideoUriFromID(videoID) {
  const ref = parseAlhdId(videoID);
  return ALHD_SITE + ref.path;
}

function getCommentUriFromID(commentID, videoID) {
  if (videoID) return getVideoUriFromID(videoID);
  return getVideoUriFromID(commentID);
}

function getAuthorUriFromID(authorID) {
  const raw = String(authorID || "all--catalog").trim();
  if (raw.indexOf("anime--") === 0) {
    return ALHD_SITE + "/anime/" + raw.slice(7);
  }
  if (raw.indexOf("show--") === 0) {
    return ALHD_SITE + "/anime/" + raw.slice(6);
  }
  if (raw === "latino--catalog" || raw === "latinos--catalog") {
    return ALHD_SITE + "/latinos";
  }
  if (raw === "castellano--catalog" || raw === "castellanos--catalog") {
    return ALHD_SITE + "/castellanos";
  }
  if (raw === "calendario--catalog") {
    return ALHD_SITE + "/calendario";
  }
  if (raw === "populares--catalog" || raw === "trending--catalog") {
    return ALHD_SITE + "/directorio?sort=popular";
  }
  if (raw === "movies--catalog" || raw === "peliculas--catalog") {
    return ALHD_SITE + "/directorio?tipo=movie";
  }
  if (raw === "tvshows--catalog" || raw === "series--catalog") {
    return ALHD_SITE + "/directorio?tipo=tv";
  }
  if (raw.indexOf("genero--") === 0) {
    return ALHD_SITE + "/genero/" + encodeURIComponent(raw.slice(8));
  }
  return ALHD_SITE + "/directorio";
}

// ---------- Normalizers (Hedon Haven & KinoYomi) ----------
function buildAlhdPreview(fields) {
  const thumb = fields.thumbnail || null;
  const ratingsPct =
    typeof fields.ratingsPositivePercent === "number" ? fields.ratingsPositivePercent : null;

  const unavailableFields = ["previewVideo", "previewVideoHttpHeaders", "maxQuality"];
  if (ratingsPct === null) unavailableFields.push("ratingsPositivePercent");
  if (!thumb) unavailableFields.push("thumbnail");

  return {
    iD: String(fields.iD || ""),
    title: String(fields.title || "AnimeLatinoHD"),
    plugin: PLUGIN_CODE_NAME,
    thumbnail: thumb,
    thumbnailHttpHeaders: {
      "User-Agent": ALHD_USER_AGENT,
      "Referer": ALHD_SITE + "/",
    },
    thumbnailBinary: null,
    previewVideo: null,
    previewVideoHttpHeaders: null,
    duration: Number(fields.duration || 0) || 0,
    viewsTotal: Number(fields.viewsTotal || 0) || 0,
    ratingsPositivePercent: ratingsPct,
    maxQuality: null,
    virtualReality: false,
    authorName: String(fields.authorName || "Serie Anime"),
    authorID: String(fields.authorID || "animes--catalog"),
    verifiedAuthor: false,
    lastWatched: null,
    addedOn: null,
    unavailableFields: unavailableFields,
    scrapeFailException: null,
  };
}

function buildAlhdMetadata(fields) {
  const playbackHeaders = fields.playbackHttpHeaders || {
    "User-Agent": ALHD_USER_AGENT,
    "Referer": ALHD_SITE + "/",
  };
  const tags = Array.isArray(fields.tags) ? fields.tags : [];
  const categories = Array.isArray(fields.categories) ? fields.categories : ["Anime"];
  const seasons = Array.isArray(fields.seasons) ? fields.seasons : [];

  return {
    iD: String(fields.iD || ""),
    plugin: PLUGIN_CODE_NAME,
    mediaType: String(fields.mediaType || "series"),
    m3u8Uris: fields.m3u8Uris || {},
    playbackHttpHeaders: playbackHeaders,
    title: String(fields.title || "AnimeLatinoHD"),
    authorID: String(fields.authorID || "animes--catalog"),
    authorName: String(fields.authorName || "AnimeLatinoHD"),
    authorAvatar: String(fields.authorAvatar || ALHD_FALLBACK_ICON),
    authorSubscriberCount: null,
    actors: [],
    description: String(fields.description || ""),
    viewsTotal: Number(fields.viewsTotal || 0) || 0,
    tags: tags,
    categories: categories,
    uploadDate: Number(fields.uploadDate || 0) || 0,
    activeEpisode: fields.activeEpisode || null,
    seasons: seasons,
    universalVideoPreview: fields.universalVideoPreview || null,
    virtualReality: false,
    chapters: null,
    ratingsPositiveTotal: Number(fields.ratingsPositiveTotal || 0) || 0,
    ratingsNegativeTotal: null,
    ratingsTotal: Number(fields.ratingsTotal || 0) || 0,
    rawHtml: String(fields.rawHtml || "").replace(/src=["']data:[^"']*["']/gi, 'src=""'),
    unavailableFields: ["authorSubscriberCount", "ratingsNegativeTotal", "chapters"],
    scrapeFailException: null,
  };
}

function mapAnimeRecordToPreview(rec) {
  if (!rec || typeof rec !== "object") return null;
  const animeObj = rec.anime && typeof rec.anime === "object" ? rec.anime : rec;
  const rawSlug = String(animeObj.slug || rec.slug || "")
    .replace(/^\/?(?:anime|ver)\//i, "")
    .replace(/\/.*$/, "")
    .trim();
  if (!rawSlug || /^(?:directorio|latinos?|castellanos?|calendario|genero|pages)$/i.test(rawSlug)) {
    return null;
  }

  const title = cleanText(
    animeObj.name || animeObj.title || rec.name || rec.title || humanizeSlug(rawSlug)
  );
  if (!title) return null;

  const thumb =
    alhdResolveMediaUrl(
      animeObj.poster || animeObj.cover || animeObj.image || rec.poster || rec.cover || rec.image,
      "poster"
    ) ||
    alhdResolveMediaUrl(animeObj.banner || rec.banner, "banner") ||
    null;

  const rawType = String(animeObj.type || rec.type || "TV").toLowerCase();
  const isMovie = rawType === "movie" || rawType === "pelicula" || rawType === "película";
  const epHint = rec.number ? " · Ep " + String(rec.number) : "";
  const authorLabel = isMovie ? "Película Anime" : "Serie Anime" + epHint;

  const voteRaw = Number(animeObj.vote_average || rec.vote_average || 0);
  const ratingsPct =
    voteRaw > 0 && voteRaw <= 10 ? Math.round(voteRaw * 10) : null;

  return buildAlhdPreview({
    iD: makeAnimeSeriesId(rawSlug),
    title: title,
    thumbnail: thumb,
    duration: 24 * 60,
    viewsTotal: Number(animeObj.totalviews || animeObj.popularity || rec.views || 0) || 0,
    ratingsPositivePercent: ratingsPct,
    authorName: authorLabel,
    authorID: "anime--" + rawSlug,
  });
}

function getAttr(tagString, attrName) {
  const re = new RegExp(
    "\\b" + attrName + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))",
    "i"
  );
  const m = String(tagString || "").match(re);
  if (!m) return "";
  return cleanText(m[1] || m[2] || m[3] || "");
}

function parseAnimeListFromHtml(html) {
  const results = [];
  const seen = {};

  const pushPreview = function (preview) {
    if (!preview || !preview.iD || seen[preview.iD]) return;
    seen[preview.iD] = true;
    results.push(preview);
  };

  // 1. Legacy Next.js Pages Router __NEXT_DATA__
  const nextData = alhdExtractNextData(html);
  if (nextData && nextData.props && nextData.props.pageProps) {
    const pp = nextData.props.pageProps;
    const candidateArrays = [];
    if (pp.data && Array.isArray(pp.data.data)) candidateArrays.push(pp.data.data);
    else if (Array.isArray(pp.data)) candidateArrays.push(pp.data);
    if (Array.isArray(pp.animes)) candidateArrays.push(pp.animes);
    if (Array.isArray(pp.results)) candidateArrays.push(pp.results);
    if (Array.isArray(pp.populars)) candidateArrays.push(pp.populars);
    if (Array.isArray(pp.releases)) candidateArrays.push(pp.releases);

    for (let a = 0; a < candidateArrays.length; a++) {
      for (let i = 0; i < candidateArrays[a].length; i++) {
        pushPreview(mapAnimeRecordToPreview(candidateArrays[a][i]));
      }
    }
    if (results.length > 0) return results;
  }

  // 2. HTML SSR anchors: links to /anime/<slug> and /ver/<slug>/<num>
  const src = String(html || "");
  const cardAnchorRe =
    /<a\b([^>]*\bhref\s*=\s*["'][^"']*\/(?:anime|ver)\/[^"'#?]+["'][^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = cardAnchorRe.exec(src)) !== null) {
    const openTag = "<a " + m[1] + ">";
    const rawHref = getAttr(openTag, "href");
    const body = m[2] || "";
    const slugMatch = rawHref.match(/\/(?:anime|ver)\/([^/?#]+)(?:\/([^/?#]+))?/i);
    if (!slugMatch || !slugMatch[1]) continue;
    const slug = slugMatch[1];
    if (/^(?:directorio|latinos?|castellanos?|calendario|genero|search|page|login|register)$/i.test(slug)) {
      continue;
    }

    const imgMatch = body.match(/<img\b[^>]*>/i);
    const titleMatch =
      body.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i) ||
      body.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i) ||
      body.match(/<span\b[^>]*\bclass\s*=\s*["'][^"']*(?:title|name|font-)[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);

    let title = cleanText(
      (titleMatch && titleMatch[1]) ||
        getAttr(openTag, "title") ||
        getAttr(openTag, "aria-label") ||
        (imgMatch ? getAttr(imgMatch[0], "alt") : "") ||
        body
    );
    // Clean generic action text inside button/image-only anchors
    if (!title || /^(?:ver(?:\s+ahora)?|episodio\s+\d+)$/i.test(title)) {
      title = cleanText((imgMatch ? getAttr(imgMatch[0], "alt") : "") || humanizeSlug(slug));
    }
    if (!title || title.length < 2) continue;

    const posterRaw = imgMatch
      ? getAttr(imgMatch[0], "src") ||
        getAttr(imgMatch[0], "data-src") ||
        getAttr(imgMatch[0], "data-lazy-src")
      : "";
    const thumb = posterRaw ? alhdResolveMediaUrl(posterRaw, "poster") : null;
    const isEpLink = Boolean(slugMatch[2]);

    pushPreview(
      buildAlhdPreview({
        iD: makeAnimeSeriesId(slug),
        title: title,
        thumbnail: thumb,
        duration: 24 * 60,
        viewsTotal: 0,
        ratingsPositivePercent: null,
        authorName: isEpLink ? "Serie Anime · Ep " + slugMatch[2] : "Serie Anime",
        authorID: "anime--" + slug,
      })
    );
  }

  // 3. Next.js App Router Flight payload objects (self.__next_f.push) when cards aren't wrapped in <a>
  if (results.length === 0) {
    const flightText = alhdExtractNextFlightText(src);
    if (flightText) {
      const arrayRe = /"(?:animes|items|results|data|releases|populars|recommendations|recommends)"\s*:\s*\[/g;
      let am;
      while ((am = arrayRe.exec(flightText)) !== null) {
        const arr = extractBalancedJsonAt(flightText, am.index + am[0].length - 1);
        if (Array.isArray(arr)) {
          for (let i = 0; i < arr.length; i++) {
            pushPreview(mapAnimeRecordToPreview(arr[i]));
          }
        }
      }
      if (results.length === 0) {
        // Scan individual objects with "slug": "..." and "name"|"title"
        const objRe = /\{[^{}]*"slug"\s*:\s*"([^"]+)"[^{}]*\}/g;
        let om;
        while ((om = objRe.exec(flightText)) !== null) {
          const obj = safeJsonParse(om[0]);
          if (obj && (obj.name || obj.title)) {
            pushPreview(mapAnimeRecordToPreview(obj));
          }
        }
      }
    }
  }

  return results;
}

// ---------- Anime Detail & Episodes Parsing ----------
function parseGenresList(rawGenres) {
  let list = [];
  if (Array.isArray(rawGenres)) {
    list = rawGenres
      .map(function (g) {
        return cleanText(typeof g === "string" ? g : g && (g.name || g.title));
      })
      .filter(Boolean);
  } else if (typeof rawGenres === "string") {
    list = rawGenres
      .split(/[,|/]/)
      .map(cleanText)
      .filter(Boolean);
  }
  const deduped = [];
  const byKey = {};
  for (let i = 0; i < list.length; i++) {
    const label = list[i];
    const key = foldAccents(label).toLowerCase();
    if (!key) continue;
    if (typeof byKey[key] === "undefined") {
      byKey[key] = deduped.length;
      deduped.push(label);
    } else {
      const prev = deduped[byKey[key]];
      const prevCap = prev.charAt(0) !== prev.charAt(0).toLowerCase();
      const curCap = label.charAt(0) !== label.charAt(0).toLowerCase();
      if (!prevCap && curCap) {
        deduped[byKey[key]] = label;
      }
    }
  }
  return deduped;
}

function decodeHtmlEntitiesLite(text) {
  return String(text || "")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;|&apos;/gi, "'")
    .replace(/&#x2F;|&#47;/gi, "/")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u002f/gi, "/")
    .replace(/\\\//g, "/");
}

function buildSeasonsFromAnimeData(slug, rawEpisodes, fallbackThumb, seriesName, defaultSeasonNumber) {
  const list = Array.isArray(rawEpisodes) ? rawEpisodes.slice() : [];
  if (list.length === 0) return [];

  const defSeason = Number(defaultSeasonNumber) > 0 ? Number(defaultSeasonNumber) : 1;

  list.sort(function (a, b) {
    const sa = Number((a && (a.season_number || a.seasonNumber || a.season || a.temporada)) || defSeason);
    const sb = Number((b && (b.season_number || b.seasonNumber || b.season || b.temporada)) || defSeason);
    if (sa !== sb) return sa - sb;
    const na = Number((a && (a.number || a.episodeNumber)) || 0);
    const nb = Number((b && (b.number || b.episodeNumber)) || 0);
    return na - nb;
  });

  const seasonBuckets = {};
  const seasonOrder = [];
  const seenNum = {};

  for (let i = 0; i < list.length; i++) {
    const ep = list[i];
    if (!ep) continue;
    const epSeason =
      Number(ep.season_number || ep.seasonNumber || ep.season || ep.temporada) || defSeason;
    const rawNum =
      typeof ep.number !== "undefined"
        ? ep.number
        : typeof ep.episodeNumber !== "undefined"
        ? ep.episodeNumber
        : i + 1;
    const epNum = Number(rawNum) || i + 1;
    const numKey = epSeason + "::" + String(rawNum);
    if (seenNum[numKey]) continue;
    seenNum[numKey] = true;

    const epThumb =
      alhdResolveMediaUrl(ep.image || ep.poster || ep.banner || ep.thumbnail, "banner") ||
      fallbackThumb ||
      ALHD_FALLBACK_ICON;
    const epTitle = cleanText(ep.title || ep.name || "Episodio " + rawNum);

    const rawSlugFromEp =
      ep && ep.anime && ep.anime.slug ? String(ep.anime.slug).trim() : slug;
    const epHrefSlug = rawSlugFromEp || slug;
    const epDirectPath =
      ep && ep.href && /^\/ver\/[^/?#]+\/[^/?#]+/i.test(String(ep.href))
        ? String(ep.href).split("?")[0].replace(/\/+$/, "")
        : "/ver/" + epHrefSlug + "/" + rawNum;

    if (!seasonBuckets[epSeason]) {
      seasonBuckets[epSeason] = [];
      seasonOrder.push(epSeason);
    }

    seasonBuckets[epSeason].push({
      iD: makeEpisodeId(epHrefSlug, rawNum),
      postId: Number(ep.id || epNum) || epNum,
      slug: epDirectPath,
      seasonNumber: epSeason,
      episodeNumber: epNum,
      episodeLabel: String(rawNum),
      title: epTitle,
      overview: seriesName ? seriesName + " · Episodio " + rawNum : "",
      duration: 24 * 60,
      thumbnail: epThumb,
    });
  }

  seasonOrder.sort(function (a, b) {
    return a - b;
  });

  const seasons = [];
  for (let s = 0; s < seasonOrder.length; s++) {
    const sNum = seasonOrder[s];
    const eps = seasonBuckets[sNum] || [];
    if (eps.length > 0) {
      seasons.push({
        seasonNumber: sNum,
        episodeCount: eps.length,
        episodes: eps,
      });
    }
  }
  return seasons;
}

function stripChromeHtml(html) {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<header\b[\s\S]*?<\/header>/gi, " ")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, " ");
}

function isBoilerplateSynopsis(text) {
  const s = cleanText(text);
  if (!s || s.length < 30) return true;
  if (/animelatinohd|ver\s+.*\s+(?:online|gratis|sub\s+español|español\s+latino)|todos\s+los\s+derechos|política\s+de\s+privacidad|cookies|iniciar\s+sesión|registrarse|sin\s+ninguna\s+limitación|capítulos?\s+completos?\s+en\s+hd/i.test(s)) {
    return true;
  }
  return false;
}

function isTruncatedSynopsis(text) {
  const s = cleanText(text);
  return s.length >= 100 && s.length <= 210 && /(?:\.\.\.|…)\s*$/.test(s);
}

function resolveFlightTextRef(flightText, rawVal) {
  const v = String(rawVal || "").trim();
  if (!v) return "";
  if (/^\$[0-9a-zA-Z]+$/.test(v) && flightText) {
    const refId = v.slice(1);
    const marker = "\n" + refId + ":T";
    let start = flightText.indexOf(marker);
    if (start === -1 && flightText.indexOf(refId + ":T") === 0) {
      start = 0;
    } else if (start !== -1) {
      start += 1;
    }
    if (start !== -1) {
      const commaIdx = flightText.indexOf(",", start);
      if (commaIdx !== -1 && commaIdx - start < 24) {
        const lenHex = flightText.slice(start + refId.length + 2, commaIdx);
        const expectedLen = Number.parseInt(lenHex, 16);
        if (Number.isFinite(expectedLen) && expectedLen > 0) {
          let bytes = 0;
          let idx = commaIdx + 1;
          while (idx < flightText.length && bytes < expectedLen) {
            const code = flightText.charCodeAt(idx);
            if (code < 0x80) {
              bytes += 1;
            } else if (code < 0x800) {
              bytes += 2;
            } else if (code >= 0xd800 && code <= 0xdbff && idx + 1 < flightText.length) {
              bytes += 4;
              idx += 1;
            } else {
              bytes += 3;
            }
            idx += 1;
          }
          return flightText.slice(commaIdx + 1, idx);
        }
        const nextNewline = flightText.indexOf("\n", commaIdx + 1);
        return flightText.slice(commaIdx + 1, nextNewline === -1 ? flightText.length : nextNewline);
      }
    }
    return "";
  }
  return v;
}

function extractFlightStringValue(flightText, keyRegex) {
  const src = String(flightText || "");
  if (!src) return [];
  const flags = keyRegex.flags.indexOf("g") !== -1 ? keyRegex.flags : keyRegex.flags + "g";
  const re = new RegExp(keyRegex.source, flags);
  const found = [];
  let m;
  while ((m = re.exec(src)) !== null && found.length < 16) {
    let i = m.index + m[0].length - 1;
    while (i < src.length && src.charAt(i) !== '"') i++;
    if (i >= src.length) continue;
    const strStart = i;
    i++;
    let escaped = false;
    while (i < src.length) {
      const ch = src.charAt(i);
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') break;
      i++;
    }
    if (i >= src.length) continue;
    const literal = src.slice(strStart, i + 1);
    let val = "";
    try {
      val = JSON.parse(literal);
    } catch (_) {
      val = src.slice(strStart + 1, i);
    }
    const resolved = resolveFlightTextRef(src, val);
    if (resolved) found.push(cleanText(resolved));
  }
  return found;
}

function parseAnimeDetailFromResponse(html, slug) {
  const src = String(html || "");
  const nextData = alhdExtractNextData(src);
  const pp =
    nextData && nextData.props && nextData.props.pageProps
      ? nextData.props.pageProps
      : null;

  let anime = null;
  if (pp) {
    if (pp.data && pp.data.slug && Array.isArray(pp.data.episodes)) anime = pp.data;
    else if (pp.anime && pp.anime.slug) anime = pp.anime;
    else if (pp.data && pp.data.anime) anime = pp.data.anime;
    else if (pp.data && (pp.data.name || pp.data.poster || pp.data.overview)) anime = pp.data;
  }

  const flightText = alhdExtractNextFlightText(src);
  if (!anime && flightText) {
    const animeCandidates = extractAllFlightMatches(
      flightText,
      /"(?:anime|data|item|media|info|series|show)"\s*:\s*\{/g,
      function (obj) {
        return Boolean(
          obj &&
            (obj.episodes ||
              obj.capitulos ||
              obj.overview ||
              obj.synopsis ||
              obj.sinopsis ||
              obj.genres ||
              (obj.slug && obj.slug === slug))
        );
      }
    );
    // Prefer exact slug match with overview/episodes
    for (let i = 0; i < animeCandidates.length; i++) {
      const cand = animeCandidates[i];
      if (cand.slug === slug && (cand.overview || cand.synopsis || Array.isArray(cand.episodes))) {
        anime = cand;
        break;
      }
    }
    if (!anime) {
      for (let i = 0; i < animeCandidates.length; i++) {
        const cand = animeCandidates[i];
        if (Array.isArray(cand.episodes) && cand.episodes.length > 0) {
          anime = cand;
          break;
        }
      }
    }
    if (!anime) {
      for (let i = 0; i < animeCandidates.length; i++) {
        const cand = animeCandidates[i];
        if (cand.overview || cand.synopsis || cand.sinopsis) {
          anime = cand;
          break;
        }
      }
    }
    if (!anime && animeCandidates.length > 0) {
      anime = animeCandidates[0];
    }
  }

  let flightEpisodes = [];
  if (flightText) {
    const epMatches = extractAllFlightMatches(
      flightText,
      /"(?:episodes|capitulos|chapters)"\s*:\s*\[/g,
      function (arr) {
        return Array.isArray(arr) && arr.length > 0;
      }
    );
    let exactMatchArr = [];
    let genericMatchArr = [];
    for (let i = 0; i < epMatches.length; i++) {
      const arr = epMatches[i];
      let hasOwnSlug = false;
      let hasOtherSlug = false;
      for (let j = 0; j < arr.length; j++) {
        const it = arr[j];
        if (!it || typeof it !== "object") continue;
        const itSlug = it.anime && it.anime.slug ? String(it.anime.slug).trim() : "";
        const itHref = it.href ? String(it.href) : "";
        if (itSlug) {
          if (itSlug === slug) hasOwnSlug = true;
          else hasOtherSlug = true;
        } else if (itHref && itHref.indexOf("/ver/") !== -1) {
          if (itHref.indexOf("/ver/" + slug + "/") !== -1) hasOwnSlug = true;
          else hasOtherSlug = true;
        }
      }
      if (hasOwnSlug && !hasOtherSlug && arr.length > exactMatchArr.length) {
        exactMatchArr = arr;
      } else if (!hasOtherSlug && arr.length > genericMatchArr.length) {
        genericMatchArr = arr;
      }
    }
    flightEpisodes = exactMatchArr.length > 0 ? exactMatchArr : genericMatchArr;
  }

  // Extract clean HTML from <main> (stripping nav/header/footer/aside so global genre menus never leak in)
  const mainMatch = src.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const contentHtml = stripChromeHtml(mainMatch ? mainMatch[1] : src);

  // Extract HTML details & <a href="/ver/<slug>/<num>"> links as well
  const h1Match = contentHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || src.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const ogTitle = src.match(/<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const ogImage = src.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  const metaDescMatch = src.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i);

  // Collect best full synopsis: anime object > Flight overview/synopsis/description > content <p> > meta description
  const synopsisCandidates = [];
  const pushSyn = function (rawText, priority) {
    const resolved = cleanText(resolveFlightTextRef(flightText, rawText));
    if (!resolved || isBoilerplateSynopsis(resolved)) return;
    synopsisCandidates.push({
      text: resolved,
      priority: priority,
      truncated: isTruncatedSynopsis(resolved),
      len: resolved.length,
    });
  };
  if (anime) {
    pushSyn(anime.overview || anime.synopsis || anime.sinopsis || anime.description, 1);
  }
  if (flightText) {
    const fOverviews = extractFlightStringValue(
      flightText,
      /"(?:overview|synopsis|sinopsis|summary|description)"\s*:\s*"/g
    );
    for (let i = 0; i < fOverviews.length; i++) {
      pushSyn(fOverviews[i], 2);
    }
  }
  const classPRe = /<p\b[^>]*\bclass\s*=\s*["'][^"']*(?:overview|sinopsis|synopsis|description|summary)[^"']*["'][^>]*>([\s\S]*?)<\/p>/gi;
  let cpm;
  while ((cpm = classPRe.exec(contentHtml)) !== null) {
    pushSyn(cpm[1], 3);
  }
  const anyPRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = anyPRe.exec(contentHtml)) !== null) {
    const txt = cleanText(pm[1]);
    if (txt.length >= 70 && !isBoilerplateSynopsis(txt)) {
      pushSyn(txt, 4);
    }
  }
  if (metaDescMatch && metaDescMatch[1]) {
    pushSyn(metaDescMatch[1], 5);
  }
  synopsisCandidates.sort(function (a, b) {
    if (a.truncated !== b.truncated) return a.truncated ? 1 : -1;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.len - a.len;
  });
  const bestOverview = synopsisCandidates.length > 0 ? synopsisCandidates[0].text : "";

  // Collect real series genres (NEVER global 40-genre header/dropdown menus!)
  let flightGenres = [];
  if (flightText) {
    const gArrMatches = extractAllFlightMatches(
      flightText,
      /"(?:genres|generos|categories)"\s*:\s*\[/g,
      function (arr) {
        return Array.isArray(arr) && arr.length > 0 && arr.length <= 12;
      }
    );
    if (gArrMatches.length > 0) {
      flightGenres = parseGenresList(gArrMatches[0]);
    } else {
      const gStrList = extractFlightStringValue(
        flightText,
        /"(?:genres|generos)"\s*:\s*"/g
      );
      for (let i = 0; i < gStrList.length; i++) {
        const parsed = parseGenresList(gStrList[i]);
        if (parsed.length > 0 && parsed.length <= 12) {
          flightGenres = parsed;
          break;
        }
      }
    }
  }

  const htmlGenres = [];
  const gRe = /<a\b[^>]*\bhref\s*=\s*["'][^"']*\/genero\/([^"'?#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let gm;
  while ((gm = gRe.exec(contentHtml)) !== null) {
    const g = cleanText(gm[2]) || humanizeSlug(gm[1]);
    if (g) htmlGenres.push(g);
  }
  const dedupedHtmlGenres = parseGenresList(htmlGenres);
  // If > 12 genres were found in HTML links, it's a global filter/menu list — drop it!
  const safeHtmlGenres = dedupedHtmlGenres.length <= 12 ? dedupedHtmlGenres : [];

  const htmlTitle = cleanText(
    (h1Match && h1Match[1]) || (ogTitle && ogTitle[1]) || humanizeSlug(slug)
  ).replace(/\s*[-|]\s*AnimeLatinoHD.*$/i, "");
  const htmlPoster = ogImage ? alhdResolveMediaUrl(ogImage[1], "poster") : ALHD_FALLBACK_ICON;

  // Match HTML <a> tags AND Flight "href":"/ver/..." strings preferring exact slug match inside <main>
  const exactHtmlEps = [];
  const prefixHtmlEps = [];
  const seenEpKey = {};
  const baseSlug = slug.replace(/-\d+$/, "");
  const pushEpFromHref = function (href, innerHtml) {
    const mHref = String(href || "").match(/\/ver\/([^/?#"'\s\\]+)\/([^/?#"'\s\\]+)/i);
    if (!mHref || !mHref[1] || !mHref[2]) return;
    const epSlug = mHref[1];
    const epRaw = mHref[2];
    const isExact = epSlug === slug;
    const isPrefix =
      !isExact &&
      ((baseSlug.length >= 4 && epSlug.indexOf(baseSlug) === 0) ||
        (slug.indexOf(epSlug) === 0 && epSlug.length >= 4));
    if (!isExact && !isPrefix) return;
    const key = epSlug + "::" + epRaw;
    if (seenEpKey[key]) return;
    seenEpKey[key] = true;
    const targetArr = isExact ? exactHtmlEps : prefixHtmlEps;
    const epNum = Number(epRaw) || targetArr.length + 1;
    const imgM = innerHtml ? String(innerHtml).match(/<img\b[^>]*>/i) : null;
    const thumb = imgM
      ? alhdResolveMediaUrl(getAttr(imgM[0], "src") || getAttr(imgM[0], "data-src"), "banner")
      : htmlPoster;
    targetArr.push({
      id: epNum,
      number: epNum,
      href: "/ver/" + epSlug + "/" + epRaw,
      anime: { slug: epSlug },
      image: thumb || htmlPoster,
      title: "Episodio " + epRaw,
    });
  };

  const epAnchorRe =
    /<a\b([^>]*href\s*=\s*["'][^"']*\/ver\/[^"']+["'][^>]*)>([\s\S]*?)<\/a>/gi;
  let em;
  while ((em = epAnchorRe.exec(contentHtml)) !== null) {
    const rawHref = getAttr("<a " + em[1] + ">", "href");
    pushEpFromHref(rawHref, em[2] || "");
  }
  if (exactHtmlEps.length === 0) {
    let emAll;
    epAnchorRe.lastIndex = 0;
    while ((emAll = epAnchorRe.exec(src)) !== null) {
      const rawHref = getAttr("<a " + emAll[1] + ">", "href");
      pushEpFromHref(rawHref, emAll[2] || "");
    }
  }
  if (flightText) {
    const flightVerRe = /\/ver\/([a-z0-9-]+)\/(\d+(?:\.\d+)?)/gi;
    let fvm;
    while ((fvm = flightVerRe.exec(flightText)) !== null) {
      pushEpFromHref("/ver/" + fvm[1] + "/" + fvm[2], "");
    }
  }
  const htmlEps = exactHtmlEps.length > 0 ? exactHtmlEps : prefixHtmlEps;

  const resolvedSlug = String((anime && anime.slug) || slug || "").trim();
  const poster =
    (anime && alhdResolveMediaUrl(anime.poster || anime.cover, "poster")) || htmlPoster;
  const banner =
    (anime && alhdResolveMediaUrl(anime.banner, "banner")) || poster || ALHD_FALLBACK_ICON;
  const title = cleanText((anime && (anime.name || anime.title)) || htmlTitle);
  const altTitle = cleanText((anime && anime.name_alternative) || "");
  const overview = bestOverview;
  const animeGenres = anime && anime.genres ? parseGenresList(anime.genres) : [];
  const genres =
    animeGenres.length > 0 && animeGenres.length <= 12
      ? animeGenres
      : flightGenres.length > 0
      ? flightGenres
      : safeHtmlGenres;
  const aired = cleanText((anime && anime.aired) || "");
  const rawType = cleanText((anime && anime.type) || "TV");
  const statusText =
    anime && typeof anime.status !== "undefined"
      ? anime.status === 1 || String(anime.status) === "1"
        ? "En emisión"
        : "Finalizado"
      : "";
  const voteAvg = Number((anime && anime.vote_average) || 0) || 0;
  const views = Number((anime && (anime.totalviews || anime.popularity)) || 0) || 0;

  let rawEpisodes = [];
  if (anime && Array.isArray(anime.episodes) && anime.episodes.length > 0) {
    rawEpisodes = anime.episodes;
  } else if (pp && Array.isArray(pp.episodes) && pp.episodes.length > 0) {
    rawEpisodes = pp.episodes;
  } else if (flightEpisodes.length > 0) {
    rawEpisodes = flightEpisodes;
  } else {
    rawEpisodes = htmlEps;
  }

  const explicitSeason =
    (anime && Number(anime.season || anime.season_number || anime.temporada)) || 1;
  const seasons = buildSeasonsFromAnimeData(
    resolvedSlug,
    rawEpisodes,
    banner || poster || ALHD_FALLBACK_ICON,
    title,
    explicitSeason
  );

  let recommendations = [];
  const recRaw = (pp && (pp.recommends || pp.related || pp.recommendations)) || null;
  if (Array.isArray(recRaw)) {
    recommendations = recRaw.map(mapAnimeRecordToPreview).filter(Boolean);
  } else {
    // Parse related anime links from HTML excluding current anime
    const allCards = parseAnimeListFromHtml(src);
    recommendations = allCards.filter(function (c) {
      return c.iD !== makeAnimeSeriesId(resolvedSlug);
    });
  }

  const detailObj = {
    slug: resolvedSlug,
    title: title,
    altTitle: altTitle,
    poster: poster || banner || ALHD_FALLBACK_ICON,
    banner: banner || poster || ALHD_FALLBACK_ICON,
    description: overview,
    genres: genres,
    aired: aired,
    type: rawType,
    statusText: statusText,
    voteAverage: voteAvg,
    views: views,
    seasons: seasons,
    recommendations: recommendations,
  };
  if (resolvedSlug && seasons.length > 0) {
    alhdAnimeCache[resolvedSlug] = detailObj;
  }
  return detailObj;
}

// ---------- Server URL Reconstruction & Extractors ----------
const ALHD_DEFAULT_SERVER_TEMPLATES = {
  streamwish: "https://vibuxer.com/e/{id}",
  wishembed: "https://vibuxer.com/e/{id}",
  hlswish: "https://vibuxer.com/e/{id}",
  playerwish: "https://vibuxer.com/e/{id}",
  sw: "https://vibuxer.com/e/{id}",
  vibuxer: "https://vibuxer.com/e/{id}",
  filemoon: "https://filemoon.sx/e/{id}",
  voe: "https://voe.sx/e/{id}",
  voesx: "https://voe.sx/e/{id}",
  mp4upload: "https://www.mp4upload.com/embed-{id}.html",
  streamtape: "https://streamtape.com/e/{id}",
  yourupload: "https://www.yourupload.com/embed/{id}",
  okru: "https://ok.ru/videoembed/{id}",
  ok: "https://ok.ru/videoembed/{id}",
  dood: "https://dood.la/e/{id}",
  doodstream: "https://dood.la/e/{id}",
  lulustream: "https://lulustream.com/e/{id}",
  lulu: "https://lulustream.com/e/{id}",
  uqload: "https://uqload.com/embed-{id}.html",
  vidhide: "https://vidhidevip.com/e/{id}",
  earnvids: "https://vidhidevip.com/e/{id}",
  sendvid: "https://sendvid.com/embed/{id}",
};

function buildPlayerEmbedUrl(playerItem) {
  if (!playerItem) return "";
  if (typeof playerItem === "string") {
    const decStr = alhdTryDecodeBase64Url(playerItem) || playerItem.trim();
    if (/^https?:\/\//i.test(decStr)) return decStr;
    if (decStr.startsWith("//")) return "https:" + decStr;
    if (decStr.startsWith("/")) return ALHD_SITE + decStr;
    return "";
  }
  if (typeof playerItem !== "object") return "";

  const rawCode = String(
    playerItem.code ||
      playerItem.url ||
      playerItem.src ||
      playerItem.href ||
      playerItem.link ||
      playerItem.iframe ||
      playerItem.embedUrl ||
      playerItem.embed_url ||
      playerItem.player_url ||
      playerItem.video_url ||
      playerItem.videoUrl ||
      playerItem.stream_url ||
      playerItem.streamUrl ||
      playerItem.source ||
      playerItem.file ||
      ""
  ).trim();
  const decodedB64 = alhdTryDecodeBase64Url(rawCode);
  const code = decodedB64 || rawCode;

  if (/^https?:\/\//i.test(code)) return code;
  if (code.startsWith("//")) return "https:" + code;
  if (code.startsWith("/")) return ALHD_SITE + code;

  const srv = playerItem.server && typeof playerItem.server === "object" ? playerItem.server : {};
  const srvStr = typeof playerItem.server === "string" ? playerItem.server : "";
  const embedTpl = String(srv.embed || playerItem.embed || "").trim();
  if (embedTpl && code) {
    if (/^https?:\/\//i.test(embedTpl)) {
      if (embedTpl.indexOf("{id}") !== -1) {
        return embedTpl.replace(/\{id\}/gi, code);
      }
      if (embedTpl.endsWith("/") || embedTpl.endsWith("=")) {
        return embedTpl + code;
      }
      return embedTpl + "/" + code;
    }
  } else if (embedTpl && /^https?:\/\//i.test(embedTpl) && embedTpl.indexOf("{id}") === -1) {
    return embedTpl;
  }

  const srvKey = String(
    srv.title || srv.name || srvStr || playerItem.serverName || playerItem.host || playerItem.provider || playerItem.name || playerItem.label || ""
  )
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (code && ALHD_DEFAULT_SERVER_TEMPLATES[srvKey]) {
    return ALHD_DEFAULT_SERVER_TEMPLATES[srvKey].replace("{id}", code);
  }
  return "";
}

function langCodeLabel(langKey) {
  if (langKey === 0) return "SUB";
  if (langKey === 1) return "LAT";
  if (langKey === 2) return "ESP";
  const k = foldAccents(String(typeof langKey !== "undefined" && langKey !== null ? langKey : "")).trim();
  if (!k) return "SUB";
  if (k === "1" || k === "lat" || k.indexOf("lat") !== -1) return "LAT";
  if (k.indexOf("sub") !== -1 || k.indexOf("jap") !== -1 || k === "0" || k === "vo" || k === "vose") {
    return "SUB";
  }
  if (k === "2" || k === "esp" || k.indexOf("cast") !== -1 || k.indexOf("esp") !== -1) {
    return "ESP";
  }
  return "SUB";
}

function langFullLabelFromCode(code) {
  if (code === "LAT") return "Latino";
  if (code === "ESP") return "Castellano";
  return "Subtitulado";
}

function getFriendlyServerName(rawLabel, url) {
  const cleaned = cleanText(String(rawLabel || "").replace(/^\[(?:LAT|ESP|SUB)\]\s*/i, ""));
  const u = String(url || "").toLowerCase();
  if (/voe\.sx|allisonargueworker|susanexpectcare|juliaeachsomeone|loritrainingstate/i.test(u)) return "VOE";
  if (/vibuxer|streamwish|strwish|hglink|hlswish|wishembed|playerwish|swdyu|cybervynx|dumbalag|embedwish|dhcplay|haxloppd|tryzendm|cavanhabg|kravaxxa|auvexiug|auvipe|gradehgplus|davioad|uasopt|hgcloud|hanerix|vsembed|audinifer|turboembed/i.test(u)) return "StreamWish";
  if (/filemoon|moonplayer|kerapoxy|f16px|byse/i.test(u)) return "Filemoon";
  if (/vidhide|earnvids|smoothpre|movearnpre|dhtpre|mivalyo|dintezuvio|callistanise|peytonepre|fdewsdc|dingtezuni|niikaptx|ryderjet/i.test(u)) return "VidHide";
  if (/mp4upload/i.test(u)) return "Mp4Upload";
  if (/streamtape/i.test(u)) return "Streamtape";
  if (/yourupload/i.test(u)) return "YourUpload";
  if (/ok\.ru|odnoklassniki/i.test(u)) return "Ok.ru";
  if (/dood\.|do7go|d000d|ds2play/i.test(u)) return "Dood";
  if (/lulustream|lulu\./i.test(u)) return "LuluStream";
  if (/uqload/i.test(u)) return "Uqload";
  if (/sendvid/i.test(u)) return "Sendvid";
  if (/mixdrop/i.test(u)) return "MixDrop";
  if (/filelions/i.test(u)) return "FileLions";
  if (/goodstream/i.test(u)) return "GoodStream";
  if (cleaned && !/^(?:servidor|embebido|enlace|iframe|reproductor)$/i.test(cleaned)) {
    return cleaned;
  }
  const host = alhdExtractHost(url).replace(/^www\./i, "");
  if (host) {
    const part = host.split(".")[0];
    return part ? part.charAt(0).toUpperCase() + part.slice(1) : "Servidor";
  }
  return "Servidor";
}

function isInvalidOrTemplateUrl(url) {
  const u = String(url || "");
  return !u || /\$\{|\{|\}|encodeURIComponent\s*\(|\s/.test(u);
}

function extractPlayersFromEpisodeHtml(html, slug, epLabel) {
  const src = String(html || "");
  const nextData = alhdExtractNextData(src);
  const pp =
    nextData && nextData.props && nextData.props.pageProps
      ? nextData.props.pageProps
      : null;

  const rawTargets = [];
  const seenUrls = {};
  const pushTarget = function (url, label, langCode, priorityBoost) {
    const clean = decodeHtmlEntitiesLite(String(url || "").trim())
      .replace(/\\u0026/gi, "&")
      .replace(/\\\//g, "/")
      .replace(/["'<>`]+$/g, "");
    if (!clean || !/^https?:\/\//i.test(clean) || isInvalidOrTemplateUrl(clean) || seenUrls[clean]) return;
    if (
      /facebook\.com|twitter\.com|x\.com\/|disqus\.com|youtube\.com|youtu\.be|google-analytics|googletagmanager|doubleclick|challenges\.cloudflare|ablelaunchshorts|onclicka|adsterra|exoclick|popads|hilltopads|tsyndicate|1xbet|melbet|betwinner|mostbet/i.test(
        clean
      )
    ) {
      return;
    }
    if (/\.mp4($|\?)|\.m3u8($|\?)/i.test(clean) && isLikelyAdVideoUrl(clean)) {
      return;
    }
    seenUrls[clean] = true;
    rawTargets.push({
      url: clean,
      label: label || "Servidor",
      langCode: langCode || "SUB",
      langRank: langCode === "LAT" ? 0 : langCode === "ESP" ? 1 : 2,
      hostRank: scoreHostPriority(clean) + (priorityBoost || 0),
    });
  };

  const ingestPlayersCollection = function (playersObj, inheritedLang) {
    if (!playersObj || typeof playersObj !== "object") return;
    if (Array.isArray(playersObj)) {
      for (let i = 0; i < playersObj.length; i++) {
        const item = playersObj[i];
        const url = buildPlayerEmbedUrl(item);
        let rawLang = inheritedLang;
        if (item && typeof item === "object") {
          const langFields = [
            item.languaje,
            item.language,
            item.lang,
            item.audio,
            item.idioma,
            item.languaje_id,
            item.language_id,
          ];
          for (let lf = 0; lf < langFields.length; lf++) {
            if (typeof langFields[lf] !== "undefined" && langFields[lf] !== null && langFields[lf] !== "") {
              rawLang = langFields[lf];
              break;
            }
          }
        }
        const lCode = langCodeLabel(rawLang);
        const sTitle = cleanText(
          (item && item.server && item.server.title) ||
            (item && (item.serverName || item.name || item.title)) ||
            "Servidor"
        );
        pushTarget(url, "[" + lCode + "] " + sTitle, lCode, 0);
      }
    } else {
      const keys = Object.keys(playersObj);
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        const val = playersObj[key];
        const lCode = langCodeLabel(key);
        if (Array.isArray(val)) {
          ingestPlayersCollection(val, lCode);
        } else if (val && typeof val === "object") {
          const singleUrl = buildPlayerEmbedUrl(val);
          if (singleUrl) {
            const sTitle = cleanText(
              (val.server && val.server.title) || val.serverName || val.name || key
            );
            pushTarget(singleUrl, "[" + lCode + "] " + sTitle, lCode, 0);
          } else {
            ingestPlayersCollection(val, lCode);
          }
        }
      }
    }
  };

  let episodeInfo = null;
  let animeFromEp = null;

  if (pp) {
    const epData =
      pp.data && (pp.data.players || pp.data.anime || typeof pp.data.number !== "undefined")
        ? pp.data
        : pp.episode || null;
    if (epData) {
      episodeInfo = epData;
      if (epData.anime && typeof epData.anime === "object") {
        animeFromEp = epData.anime;
      }
    }
    ingestPlayersCollection((epData && epData.players) || pp.players);
  }

  // Next.js App Router Flight payload (self.__next_f.push): check ALL matches, not just first
  const flightText = alhdExtractNextFlightText(src);
  if (flightText) {
    const flightObjMatches = extractAllFlightMatches(
      flightText,
      /"(?:players|embeds|videos|sources|streams|servers|options)"\s*:\s*[\[{]/g,
      function (parsed) {
        if (Array.isArray(parsed)) return parsed.length > 0;
        return Boolean(parsed && typeof parsed === "object" && Object.keys(parsed).length > 0);
      }
    );
    for (let i = 0; i < flightObjMatches.length; i++) {
      ingestPlayersCollection(flightObjMatches[i]);
    }
    const animeMatches = extractAllFlightMatches(
      flightText,
      /"anime"\s*:\s*\{/g,
      function (obj) {
        return Boolean(obj && (obj.slug || obj.name || obj.title));
      }
    );
    if (animeMatches.length > 0) {
      animeFromEp = animeMatches[0];
    }
  }

  // HTML data attributes (button, a, li, div, option) including base64 payloads
  const attrRe =
    /<(?:button|a|li|div|option|span)\b([^>]*\b(?:data-url|data-embed|data-src|data-player|data-video|data-link|data-frame|value)\s*=[^>]*)>([\s\S]*?)<\/(?:button|a|li|div|option|span)>/gi;
  let am;
  while ((am = attrRe.exec(src)) !== null) {
    const candidateAttr =
      getAttr(am[1], "data-url") ||
      getAttr(am[1], "data-embed") ||
      getAttr(am[1], "data-src") ||
      getAttr(am[1], "data-player") ||
      getAttr(am[1], "data-video") ||
      getAttr(am[1], "data-link") ||
      getAttr(am[1], "data-frame") ||
      getAttr(am[1], "value");
    if (!candidateAttr) continue;
    const u = alhdTryDecodeBase64Url(candidateAttr) || candidateAttr;
    if (!/^https?:\/\//i.test(u)) continue;
    const langHint = getAttr(am[1], "data-lang") || getAttr(am[1], "data-audio") || am[2] || "";
    const lCode = /lat/i.test(langHint) ? "LAT" : /cast|esp/i.test(langHint) ? "ESP" : "SUB";
    const lbl = cleanText(am[2]) || "Servidor";
    pushTarget(u, "[" + lCode + "] " + lbl, lCode, 1);
  }

  const iframeRe = /<iframe\b([^>]*)>/gi;
  let im;
  while ((im = iframeRe.exec(src)) !== null) {
    const rawIf = getAttr(im[1], "src") || getAttr(im[1], "data-src");
    const decIf = alhdTryDecodeBase64Url(rawIf) || rawIf;
    const iframeSrc = normalizeAbsoluteUrl(decIf, ALHD_SITE);
    if (iframeSrc) pushTarget(iframeSrc, "[SUB] Iframe", "SUB", 0);
  }

  // Inline stream host links anywhere in HTML/Flight (unescaping JSON slashes & HTML entities first)
  const searchPool = decodeHtmlEntitiesLite(flightText ? src + "\n" + flightText : src);
  const inlineEmbedRe =
    /https?:\/\/(?:[a-z0-9-]+\.)?(?:vibuxer\.com|hglink\.to|streamwish\.[a-z]+|strwish\.com|swdyu\.com|cybervynx\.com|dumbalag\.com|wishembed\.[a-z]+|hlswish\.com|playerwish\.com|dhcplay\.com|embedwish\.com|haxloppd\.com|tryzendm\.com|cavanhabg\.com|kravaxxa\.com|auvexiug\.com|auvipe\.com|gradehgplus\.com|davioad\.com|uasopt\.com|hgcloud\.to|hanerix\.com|vsembed\.com|audinifer\.com|turboembed\.com|filemoon\.[a-z]+|moonplayer\.[a-z]+|kerapoxy\.cc|f16px\.com|byse[a-z]+\.com|voe\.sx|allisonargueworker\.com|susanexpectcare\.com|juliaeachsomeone\.com|loritrainingstate\.com|mp4upload\.com|yourupload\.com|ok\.ru|odnoklassniki\.ru|streamtape\.com|dood\.[a-z]+|do7go\.com|d000d\.com|ds2play\.com|lulustream\.com|lulu\.st|luluvdo\.com|luluvid\.com|uqload\.[a-z]+|vidhide[a-z]*\.com|earnvids\.com|minochinos\.com|dhtpre\.com|dintezuvio\.com|callistanise\.com|peytonepre\.com|mivalyo\.com|fdewsdc\.sbs|smoothpre\.com|movearnpre\.com|dingtezuni\.com|niikaptx\.com|ryderjet\.com|filelions\.[a-z]+|rpmshare\.com|upnshare\.com|mixdrop\.[a-z]+|streamlare\.com|goodstream\.[a-z]+|sendvid\.com|vk\.com\/video_ext|vkvideo\.ru|sibnet\.ru|dailymotion\.com\/embed|rumble\.com\/embed|netu\.[a-z]+|waaw\.[a-z]+|hqq\.[a-z]+|mega\.nz\/embed|website\.animelatinohd\.com\/v|api\.animelatinohd\.com\/stream|(?:www\.)?animelatinohd\.com\/(?:stream|api\/stream|embed))\/[^\s"'\\<>`]+/gi;
  let iem;
  while ((iem = inlineEmbedRe.exec(searchPool)) !== null) {
    pushTarget(iem[0].replace(/["']+$/, ""), "[SUB] Embebido", "SUB", 2);
  }

  // Base64 URL literals embedded in JS/HTML ("aHR0cHM6Ly8...")
  const b64UrlRe = /["'](aHR0c(?:Dov|HM6Ly)[A-Za-z0-9+/=_-]{10,})["']/g;
  let bm;
  while ((bm = b64UrlRe.exec(searchPool)) !== null) {
    const dec = alhdTryDecodeBase64Url(bm[1]);
    if (dec && !/animelatinohd\.com\/(?:_next|favicon|anime|directorio|genero)/i.test(dec)) {
      pushTarget(dec, "[SUB] Enlace", "SUB", 3);
    }
  }

  rawTargets.sort(function (a, b) {
    if (a.langRank !== b.langRank) return a.langRank - b.langRank;
    return a.hostRank - b.hostRank;
  });

  // Collect diagnostic hints when zero targets matched
  const apiHints = [];
  if (rawTargets.length === 0) {
    const apiPathRe = /["'](\/api\/[a-zA-Z0-9_/?=&.-]+)["']/g;
    let apm;
    const seenApi = {};
    while ((apm = apiPathRe.exec(searchPool)) !== null && apiHints.length < 5) {
      if (!seenApi[apm[1]]) {
        seenApi[apm[1]] = true;
        apiHints.push(apm[1]);
      }
    }
  }

  return {
    targets: rawTargets,
    episodeInfo: episodeInfo,
    anime: animeFromEp,
    slug: slug,
    epLabel: epLabel,
    flightLen: flightText ? flightText.length : 0,
    apiHints: apiHints,
  };
}

function scoreHostPriority(url) {
  const u = String(url || "").toLowerCase();
  // Tier 1: Reliable direct MP4 / VOE / fast hosts
  if (/mp4upload|ok\.ru|odnoklassniki|yourupload|voe\.sx|allisonargueworker|susanexpectcare|juliaeachsomeone|loritrainingstate|sendvid|uqload|streamtape|vk\.com|vkvideo|sibnet/i.test(u)) {
    return 1;
  }
  // Tier 2: StreamWish / Vibuxer / HGLink / VidHide (prefer hls4 before tnmr.org/hls2 inside extractor)
  if (/hglink|vibuxer|streamwish|strwish|swdyu|cybervynx|dumbalag|wishembed|hlswish|playerwish|dhcplay|embedwish|tryzendm|haxloppd|audinifer|davioad|uasopt|hgcloud|hanerix|vsembed|turboembed|vidhide|earnvids|smoothpre|movearnpre|dhtpre|mivalyo|dintezuvio|callistanise|peytonepre|fdewsdc|dingtezuni|niikaptx|ryderjet/i.test(u)) {
    return 2;
  }
  // Tier 3: Other mirrors / SPA hosts / real site iframe wrappers
  if (/website\.animelatinohd\.com\/v\//i.test(u)) return 3;
  if (/lulustream|lulu\.st|luluvdo|luluvid|dood|do7go|d000d|ds2play|mixdrop|filelions/i.test(u)) return 3;
  if (/filemoon|kerapoxy|f16px|byse/i.test(u)) return 4;
  // Raw .m3u8 / .mp4 kept AFTER real player hosts so wrapper ad clips never preempt real embeds
  if (/\.m3u8($|\?)/i.test(u)) return 5;
  if (/\.mp4($|\?)/i.test(u)) return 6;
  return 5;
}

function normalizeRotatedHost(url) {
  return String(url || "")
    .replace(/^https:\/\/hglink\.to/i, "https://vibuxer.com")
    .replace(/^https:\/\/swdyu\.com/i, "https://vibuxer.com")
    .replace(/^https:\/\/cybervynx\.com/i, "https://vibuxer.com")
    .replace(/^https:\/\/dumbalag\.com/i, "https://vibuxer.com")
    .replace(/^https:\/\/streamwish\.to/i, "https://vibuxer.com")
    .replace(/^https:\/\/strwish\.com/i, "https://vibuxer.com")
    .replace(/^https:\/\/filemoon\.link/i, "https://filemoon.sx")
    .replace(/^https:\/\/filemoon\.to/i, "https://filemoon.sx")
    .replace(/^https:\/\/lulu\.st/i, "https://lulustream.com")
    .replace(/^https:\/\/luluvdo\.com/i, "https://lulustream.com")
    .replace(/^https:\/\/luluvid\.com/i, "https://lulustream.com")
    .replace(/^https:\/\/uqload\.io/i, "https://uqload.com")
    .replace(/^https:\/\/do7go\.com/i, "https://dood.la")
    .replace(/^https:\/\/d000d\.com/i, "https://dood.la")
    .replace(/^https:\/\/ds2play\.com/i, "https://dood.la");
}

function unpackAllDeanEdwards(packedHtml) {
  const src = String(packedHtml || "");
  const results = [];
  const evalRe =
    /eval\(function\(p,a,c,k,e,[rd]\)\{[\s\S]*?\}\s*\((['"])([\s\S]*?)\1,\s*(\d+),\s*(\d+),\s*(['"])([\s\S]*?)\5\.split\(['"]\|['"]\)/g;
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const decodeToken = function (word, radix) {
    if (!word) return -1;
    let val = 0;
    for (let i = 0; i < word.length; i++) {
      const ch = word.charAt(i);
      const digit = alphabet.indexOf(ch);
      if (digit < 0 || digit >= radix) return -1;
      val = val * radix + digit;
    }
    return val;
  };

  let match;
  while ((match = evalRe.exec(src)) !== null && results.length < 8) {
    let p = match[2];
    const qMark = match[1];
    const radix = Number.parseInt(match[3], 10) || 36;
    const dict = match[6].split("|");
    p = p.replace(/\b\w+\b/g, function (word) {
      if (radix >= 2 && radix <= 62) {
        const idx = decodeToken(word, radix);
        if (idx >= 0 && idx < dict.length && dict[idx]) {
          return dict[idx];
        }
      }
      return word;
    });
    if (qMark === "'") {
      p = p.replace(/\\'/g, "'");
    } else if (qMark === '"') {
      p = p.replace(/\\"/g, '"');
    }
    p = p.replace(/\\\\/g, "\\");
    results.push(p);
  }
  return results;
}

function unescapeJsHexUnicode(text) {
  return String(text || "")
    .replace(/\\x([0-9a-fA-F]{2})/g, function (_, hex) {
      return String.fromCharCode(Number.parseInt(hex, 16));
    })
    .replace(/\\u([0-9a-fA-F]{4})/g, function (_, hex) {
      return String.fromCharCode(Number.parseInt(hex, 16));
    })
    .replace(/\\\//g, "/");
}

function parseMasterM3u8Variants(m3u8Text, masterUrl) {
  const streams = {};
  const lines = String(m3u8Text || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF") === 0) {
      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
      let uriLine = "";
      for (let j = i + 1; j < lines.length; j++) {
        const cand = lines[j].trim();
        if (!cand) continue;
        if (cand.indexOf("#") === 0) {
          if (cand.indexOf("#EXT-X-STREAM-INF") === 0) break;
          continue;
        }
        uriLine = cand;
        break;
      }
      if (uriLine) {
        const quality = resMatch ? resMatch[1] : "720";
        const absUrl = resolveRelativeUrl(uriLine, masterUrl);
        if (absUrl && !streams[quality]) {
          streams[quality] = absUrl;
        }
      }
    }
  }
  return streams;
}

function extractHlsAudioTrackUris(m3u8Text, masterUrl) {
  const uris = [];
  const seen = {};
  const lines = String(m3u8Text || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-MEDIA") === 0 && /\bTYPE\s*=\s*["']?AUDIO\b/i.test(line)) {
      const uriMatch = line.match(/\bURI\s*=\s*["']([^"']+)["']/i);
      if (uriMatch && uriMatch[1]) {
        const abs = resolveRelativeUrl(uriMatch[1].trim(), masterUrl);
        if (abs && !seen[abs]) {
          seen[abs] = true;
          uris.push(abs);
        }
      }
    }
  }
  return uris;
}

function extractFirstSegmentUrl(mediaPlaylistBody, playlistUrl) {
  const lines = String(mediaPlaylistBody || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.indexOf("#") === 0) continue;
    return resolveRelativeUrl(line, playlistUrl);
  }
  return "";
}

const ALHD_MIN_MP4_BYTES = 15 * 1024 * 1024;
const ALHD_MIN_HLS_SECONDS = 120;

function isLikelyAdVideoUrl(url) {
  const u = String(url || "").toLowerCase();
  if (!u || isInvalidOrTemplateUrl(u)) return true;
  if (
    /(?:^|[/?&._-])(?:ad|ads|adv|advert|advertis\w*|preroll|midroll|postroll|outstream|interstitial|vast|vpaid|popad\w*|popunder|sponsor\w*|promo|trailer|teaser|preview|sample|spinner|loader|loading|blank|dummy|empty|pixel|track\w*|beacon|analytics|telemetry|banner|commercial|intro|outro|notice|warning|1xbet|1win|melbet|betwinner|mostbet|bet365|betano|pinup|pin-up|caliente|codere|novibet|winpot|doradobet|brazino|stake|casino|poker|betting|exoclick|juicyads|adsterra|propellerads|hilltopads|clickadu|tsyndicate|magsrv|realsrv|streamads|adservice|adserver|ablelaunchshorts|onclicka|acscdn|monetag|richads|admaven|trafficjunky|trafficstars|plugrush|googlesyndication|doubleclick)(?:$|[/?&._-])/i.test(u)
  ) {
    return true;
  }
  return false;
}

function getHeaderCaseInsensitive(headers, targetKey) {
  if (!headers) return "";
  const lower = targetKey.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === lower) {
      const val = headers[keys[i]];
      return Array.isArray(val) ? String(val[0] || "") : String(val || "");
    }
  }
  return "";
}

function computeHlsPlaylistDuration(playlistBody) {
  const src = String(playlistBody || "");
  const re = /#EXTINF:([0-9]+(?:\.[0-9]+)?)/gi;
  let total = 0;
  let count = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    total += Number(m[1]) || 0;
    count++;
  }
  return { totalSeconds: total, segmentCount: count, isVod: src.indexOf("#EXT-X-ENDLIST") !== -1 };
}

async function verifyDirectMp4Url(mp4Url, playbackHeaders, requireKnownSize) {
  if (!mp4Url || isLikelyAdVideoUrl(mp4Url)) {
    return { ok: false, reason: "ad-url" };
  }
  const reqOpts = { rawHeaders: true };
  const probeHdrs = Object.assign({ "Range": "bytes=0-1" }, playbackHeaders || {});
  const res = await alhdRequest(mp4Url, probeHdrs, reqOpts);
  const st = getStatusCode(res);
  if (st !== 200 && st !== 206) {
    return { ok: false, reason: "mp4-http-" + st };
  }
  const cType = getHeaderCaseInsensitive(res.headers, "content-type").toLowerCase();
  if (
    cType &&
    cType.indexOf("video/") === -1 &&
    cType.indexOf("application/octet-stream") === -1 &&
    cType.indexOf("binary/") === -1
  ) {
    return { ok: false, reason: "mp4-bad-ctype(" + cType.split(";")[0] + ")" };
  }
  let totalBytes = 0;
  const cRange = getHeaderCaseInsensitive(res.headers, "content-range");
  const crMatch = cRange.match(/\/(\d+)\s*$/);
  if (crMatch && crMatch[1]) {
    totalBytes = Number(crMatch[1]) || 0;
  } else {
    const cLen = getHeaderCaseInsensitive(res.headers, "content-length");
    if (cLen && st === 200) {
      totalBytes = Number(cLen) || 0;
    }
  }
  if (totalBytes > 0 && totalBytes < ALHD_MIN_MP4_BYTES) {
    return { ok: false, reason: "ad-small-mp4(" + Math.round(totalBytes / 1024) + "KB)" };
  }
  if (requireKnownSize && totalBytes <= 0) {
    return { ok: false, reason: "ad-unknown-mp4-size" };
  }
  return { ok: true, totalBytes: totalBytes };
}

async function verifyFirstHlsSegment(segUrl, playbackHeaders) {
  if (!segUrl) return { ok: true, status: 200 };
  const reqOpts = { rawHeaders: true };
  const segHdrs = Object.assign({ "Range": "bytes=0-1" }, playbackHeaders);
  const segRes = await alhdRequest(segUrl, segHdrs, reqOpts);
  let segSt = getStatusCode(segRes);
  if (segSt === 200 || segSt === 206) {
    return { ok: true, status: segSt };
  }
  if (segSt === 405 || segSt === 416 || segSt === 501) {
    const retryRes = await alhdRequest(segUrl, playbackHeaders, reqOpts);
    segSt = getStatusCode(retryRes);
    if (segSt === 200 || segSt === 206) {
      return { ok: true, status: segSt };
    }
  }
  return { ok: false, status: segSt };
}

async function verifyAndBuildHlsStreams(m3u8Url, playbackHeaders) {
  if (!m3u8Url || isLikelyAdVideoUrl(m3u8Url)) return null;
  const reqOpts = { rawHeaders: true };
  const masterRes = await alhdRequest(m3u8Url, playbackHeaders, reqOpts);
  if (
    getStatusCode(masterRes) !== 200 ||
    !masterRes.body ||
    masterRes.body.indexOf("#EXTM3U") === -1
  ) {
    return null;
  }

  const body = masterRes.body;
  if (body.indexOf("#EXT-X-STREAM-INF") !== -1) {
    const variants = parseMasterM3u8Variants(body, m3u8Url);
    const vKeys = Object.keys(variants);
    if (vKeys.length === 0) return null;

    const audioTrackUris = extractHlsAudioTrackUris(body, m3u8Url);
    const hasDemuxedAudio =
      audioTrackUris.length > 0 ||
      /#EXT-X-MEDIA:[^\r\n]*\bTYPE\s*=\s*["']?AUDIO\b[^\r\n]*\bURI\s*=/i.test(body) ||
      /#EXT-X-STREAM-INF:[^\r\n]*\bAUDIO\s*=/i.test(body);

    if (audioTrackUris.length > 0) {
      const audioChecks = await Promise.all(
        audioTrackUris.slice(0, 4).map(async function (aUrl) {
          if (isLikelyAdVideoUrl(aUrl)) return false;
          const aRes = await alhdRequest(aUrl, playbackHeaders, reqOpts);
          if (
            getStatusCode(aRes) !== 200 ||
            !aRes.body ||
            aRes.body.indexOf("#EXTM3U") === -1
          ) {
            return false;
          }
          const aSegUrl = extractFirstSegmentUrl(aRes.body, aUrl);
          const aSegCheck = await verifyFirstHlsSegment(aSegUrl, playbackHeaders);
          return Boolean(aSegCheck && aSegCheck.ok);
        })
      );
      let anyAudioOk = false;
      for (let i = 0; i < audioChecks.length; i++) {
        if (audioChecks[i]) {
          anyAudioOk = true;
          break;
        }
      }
      if (!anyAudioOk) return null;
    }

    const checks = await Promise.all(
      vKeys.map(async function (q) {
        if (isLikelyAdVideoUrl(variants[q])) return { q: q, url: variants[q], ok: false };
        const vRes = await alhdRequest(variants[q], playbackHeaders, reqOpts);
        const vOk =
          getStatusCode(vRes) === 200 &&
          Boolean(vRes.body) &&
          vRes.body.indexOf("#EXTM3U") !== -1;
        if (!vOk) return { q: q, url: variants[q], ok: false };
        const dur = computeHlsPlaylistDuration(vRes.body);
        if (dur.segmentCount > 0 && dur.totalSeconds < ALHD_MIN_HLS_SECONDS) {
          return { q: q, url: variants[q], ok: false };
        }
        const segUrl = extractFirstSegmentUrl(vRes.body, variants[q]);
        const segCheck = await verifyFirstHlsSegment(segUrl, playbackHeaders);
        if (!segCheck.ok) {
          return { q: q, url: variants[q], ok: false };
        }
        return { q: q, url: variants[q], ok: true };
      })
    );

    const verified = {};
    for (let i = 0; i < checks.length; i++) {
      if (checks[i].ok) {
        verified[checks[i].q] = checks[i].url;
      }
    }
    const verifiedKeys = Object.keys(verified);
    if (verifiedKeys.length === 0) return null;

    if (hasDemuxedAudio) {
      let bestQ = verifiedKeys[0];
      let bestNum = Number.parseInt(bestQ, 10) || 0;
      for (let i = 1; i < verifiedKeys.length; i++) {
        const qNum = Number.parseInt(verifiedKeys[i], 10) || 0;
        if (qNum > bestNum) {
          bestNum = qNum;
          bestQ = verifiedKeys[i];
        }
      }
      const masterStreams = {};
      masterStreams[bestQ] = m3u8Url;
      return masterStreams;
    }

    return verified;
  }

  if (body.indexOf("#EXTINF") !== -1) {
    const dur = computeHlsPlaylistDuration(body);
    if (dur.segmentCount > 0 && dur.totalSeconds < ALHD_MIN_HLS_SECONDS) {
      return null;
    }
    const segUrl = extractFirstSegmentUrl(body, m3u8Url);
    const segCheck = await verifyFirstHlsSegment(segUrl, playbackHeaders);
    if (!segCheck.ok) return null;
    const tierMatch = m3u8Url.match(/_,([a-z,]+),\.urlset/);
    const q = tierMatch && tierMatch[1].indexOf("x") !== -1 ? "1080" : "720";
    const single = {};
    single[q] = m3u8Url;
    return single;
  }

  return null;
}

async function verifyHlsWithHeaderFallback(m3u8Url, origin, fallbackReferer) {
  const noRefHeaders = {
    "User-Agent": ALHD_USER_AGENT,
    "Accept": "*/*",
    "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
  };
  const streamsNoRef = await verifyAndBuildHlsStreams(m3u8Url, noRefHeaders);
  if (streamsNoRef) {
    return { streams: streamsNoRef, playbackHeaders: noRefHeaders, headerless: true };
  }
  const refererOnlyHeaders = {
    "User-Agent": ALHD_USER_AGENT,
    "Referer": origin + "/",
    "Accept": "*/*",
    "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
  };
  const streamsClean = await verifyAndBuildHlsStreams(m3u8Url, refererOnlyHeaders);
  if (streamsClean) {
    return { streams: streamsClean, playbackHeaders: refererOnlyHeaders, headerless: false };
  }
  const withOriginHeaders = Object.assign({ "Origin": origin }, refererOnlyHeaders);
  const streamsOrigin = await verifyAndBuildHlsStreams(m3u8Url, withOriginHeaders);
  if (streamsOrigin) {
    return { streams: streamsOrigin, playbackHeaders: withOriginHeaders, headerless: false };
  }
  if (fallbackReferer && fallbackReferer.indexOf(origin) !== 0) {
    const refAltHeaders = {
      "User-Agent": ALHD_USER_AGENT,
      "Referer": fallbackReferer,
      "Accept": "*/*",
      "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
    };
    const streamsAlt = await verifyAndBuildHlsStreams(m3u8Url, refAltHeaders);
    if (streamsAlt) {
      return { streams: streamsAlt, playbackHeaders: refAltHeaders, headerless: false };
    }
  }
  return null;
}

function voeDecodePayload(ct, rawLuts) {
  try {
    const luts = rawLuts
      .replace(/^\[|\]$/g, "")
      .split("','")
      .map(function (s) {
        return s.replace(/^'+|'+$/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      });
    let txt = "";
    for (let i = 0; i < ct.length; i++) {
      let x = ct.charCodeAt(i);
      if (x > 64 && x < 91) x = ((x - 52) % 26) + 65;
      else if (x > 96 && x < 123) x = ((x - 84) % 26) + 97;
      txt += String.fromCharCode(x);
    }
    for (let i = 0; i < luts.length; i++) {
      if (luts[i]) txt = txt.replace(new RegExp(luts[i], "g"), "_");
    }
    txt = txt.split("_").join("");
    const decoded1 = alhdBytesToUtf8(alhdBase64DecodeBytes(txt));
    if (!decoded1) return null;
    let step4 = "";
    for (let i = 0; i < decoded1.length; i++) {
      step4 += String.fromCharCode((decoded1.charCodeAt(i) - 3 + 256) % 256);
    }
    const rev = step4.split("").reverse().join("");
    return safeJsonParse(alhdBytesToUtf8(alhdBase64DecodeBytes(rev)));
  } catch (_) {
    return null;
  }
}

function extractWrapperCandidateUrls(html, effectiveOrigin, effectiveUrl, isSiteWrapper) {
  const src = String(html || "");
  const decodedPool = decodeHtmlEntitiesLite(src);
  const found = [];
  const seen = {};
  const addCandidate = function (rawUrl, boost) {
    const cleaned = decodeHtmlEntitiesLite(rawUrl)
      .replace(/\\u0026/gi, "&")
      .replace(/\\\//g, "/")
      .trim()
      .replace(/["'<>`]+$/g, "");
    if (!cleaned || isInvalidOrTemplateUrl(cleaned)) return;
    const abs = normalizeAbsoluteUrl(cleaned, effectiveOrigin);
    if (!abs || !/^https?:\/\//i.test(abs) || abs === effectiveUrl || seen[abs] || isInvalidOrTemplateUrl(abs)) return;
    if (/facebook\.com|twitter\.com|x\.com\/|disqus\.com|youtube\.com|youtu\.be|google-analytics|googletagmanager|googlesyndication|doubleclick|adservice|adsystem|adserver|popads|adsterra|exoclick|juicyads|propellerads|hilltopads|clickadu|tsyndicate|magsrv|realsrv|ablelaunchshorts|onclicka|acscdn|monetag|richads|admaven|trafficjunky|trafficstars|plugrush|1xbet|1win|melbet|betwinner|mostbet|bet365|betano|pinup|pin-up|caliente|codere|novibet|winpot|doradobet|brazino|challenges\.cloudflare|recaptcha|hcaptcha|fonts\.googleapis|gstatic\.com|favicon\.ico|\.(?:css|js|png|jpg|jpeg|webp|svg|woff2?)($|\?)/i.test(abs)) {
      return;
    }
    if (isLikelyAdVideoUrl(abs)) {
      return;
    }
    seen[abs] = true;
    found.push({ url: abs, rank: scoreHostPriority(abs) + (boost || 0) });
  };

  // 1. JSON wrapper payloads & Laravel Inertia data-page="..." props
  const scanEmbedJson = function (node, depth, keyHint) {
    if (!node || depth > 5) return;
    if (typeof node === "string") {
      const dec = alhdTryDecodeBase64Url(node) || node;
      if (
        (/^https?:\/\//i.test(dec) || dec.startsWith("//")) &&
        !/animelatinohd\.com\/(?:_next|favicon|anime|directorio|genero|perfil|login|register|calendario|emision|assets|storage\/images)/i.test(dec) &&
        !isLikelyAdVideoUrl(dec)
      ) {
        const isLikelyEmbedKey = /^(?:embed|url|video|src|player|iframe|link|file|stream|source|server|server_url|mirror|redirect)$/i.test(
          String(keyHint || "")
        );
        addCandidate(dec, isLikelyEmbedKey ? 0 : 1);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) scanEmbedJson(node[i], depth + 1, keyHint);
      return;
    }
    if (typeof node === "object") {
      const keys = Object.keys(node);
      for (let k = 0; k < keys.length; k++) {
        scanEmbedJson(node[keys[k]], depth + 1, keys[k]);
      }
    }
  };
  const trimmed = src.trim();
  if (trimmed.charAt(0) === "{" || trimmed.charAt(0) === "[") {
    const parsedJson = safeJsonParse(trimmed);
    if (parsedJson) scanEmbedJson(parsedJson, 0, "");
  }
  const inertiaRe = /\bdata-page\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let inp;
  while ((inp = inertiaRe.exec(src)) !== null) {
    const rawPage = decodeHtmlEntitiesLite(inp[1] || inp[2] || "");
    const pageObj = safeJsonParse(rawPage);
    if (pageObj) {
      scanEmbedJson(pageObj.props || pageObj, 0, "");
    }
  }

  // 1b. VOE session/sync gate JS variable resolution (e.g. allisonargueworker.com/access/...)
  if (decodedPool.indexOf("session/sync") !== -1) {
    const tokM = decodedPool.match(/(?:const|let|var)\s+token\s*=\s*["']([^"'${}]+)["']/i);
    const origM = decodedPool.match(/(?:const|let|var)\s+(?:originalUrl|redirectUrl|targetUrl|redirect)\s*=\s*["'](https?:\/\/[^"'${}]+)["']/i);
    if (tokM && tokM[1] && origM && origM[1]) {
      addCandidate(
        "https://voe.sx/session/sync?token=" +
          encodeURIComponent(tokM[1]) +
          "&redirect=" +
          encodeURIComponent(origM[1]),
        0
      );
      addCandidate(origM[1], 1);
    } else if (origM && origM[1]) {
      addCandidate(origM[1], 0);
    }
  }

  // 2. Meta refresh redirect
  const metaRefreshRe = /<meta[^>]+http-equiv\s*=\s*["']refresh["'][^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"';\s]+)/gi;
  let mm;
  while ((mm = metaRefreshRe.exec(src)) !== null) {
    addCandidate(mm[1], 0);
  }

  // 3. ALL <iframe> tags (skipping decoy/hidden/1x1/ad iframes)
  const iframeRe = /<iframe\b([^>]*)>/gi;
  let im;
  while ((im = iframeRe.exec(src)) !== null) {
    const attrs = im[1] || "";
    if (/\b(?:width|height)\s*=\s*["']?[01]["']?(?:\s|$|>)/i.test(attrs)) continue;
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attrs)) continue;
    const rawIf = getAttr(attrs, "src") || getAttr(attrs, "data-src") || getAttr(attrs, "data-lazy-src");
    const decIf = alhdTryDecodeBase64Url(rawIf) || rawIf;
    if (decIf) addCandidate(decIf, 0);
  }

  // 4. <video> / <source> direct streams (NEVER on site server-selector wrappers; skip muted/loop ad players)
  if (!isSiteWrapper) {
    const sourceRe = /<(?:video|source)\b([^>]*)>/gi;
    let sm;
    while ((sm = sourceRe.exec(src)) !== null) {
      const attrs = sm[1] || "";
      if (/\b(?:muted|loop|autoplay)\b/i.test(attrs) && /\b(?:ad|ads|promo|banner|sponsor|outstream|preroll)\b/i.test(attrs)) {
        continue;
      }
      const sUrl = getAttr(attrs, "src") || getAttr(attrs, "data-src");
      if (sUrl && !isLikelyAdVideoUrl(sUrl)) addCandidate(sUrl, 2);
    }
  }

  // 5. JS location redirects (location.href, location.replace, location.assign, window.open)
  const jsLocRe = /(?:window\.)?(?:location(?:\.href|\.replace|\.assign)?|top\.location)\s*[=(]\s*["']([^"'`${}]+)["']/gi;
  let jm;
  while ((jm = jsLocRe.exec(decodedPool)) !== null) {
    const locVal = jm[1];
    if (locVal && locVal !== "#" && locVal.indexOf("javascript:") !== 0) {
      addCandidate(locVal, 0);
    }
  }

  // 6. Server switcher data attributes (inside website.animelatinohd.com/v/ or /stream/)
  const attrRe = /\b(?:data-url|data-embed|data-src|data-player|data-link|data-frame)\s*=\s*["']([^"']+)["']/gi;
  let am;
  while ((am = attrRe.exec(src)) !== null) {
    const dec = alhdTryDecodeBase64Url(am[1]) || am[1];
    if (/^https?:\/\//i.test(dec) || dec.startsWith("//")) addCandidate(dec, 1);
  }

  // 7. Embedded host URLs inside Inertia data-page, scripts, or unescaped HTML
  const hostUrlRe =
    /https?:\/\/(?:[a-z0-9-]+\.)?(?:vibuxer\.com|hglink\.to|streamwish\.[a-z]+|strwish\.com|swdyu\.com|cybervynx\.com|dumbalag\.com|wishembed\.[a-z]+|hlswish\.com|playerwish\.com|dhcplay\.com|embedwish\.com|haxloppd\.com|tryzendm\.com|cavanhabg\.com|kravaxxa\.com|auvexiug\.com|auvipe\.com|gradehgplus\.com|davioad\.com|uasopt\.com|hgcloud\.to|hanerix\.com|vsembed\.com|audinifer\.com|turboembed\.com|filemoon\.[a-z]+|moonplayer\.[a-z]+|kerapoxy\.cc|f16px\.com|byse[a-z]+\.com|voe\.sx|allisonargueworker\.com|susanexpectcare\.com|juliaeachsomeone\.com|loritrainingstate\.com|mp4upload\.com|yourupload\.com|ok\.ru|odnoklassniki\.ru|streamtape\.com|dood\.[a-z]+|do7go\.com|d000d\.com|ds2play\.com|lulustream\.com|lulu\.st|luluvdo\.com|luluvid\.com|uqload\.[a-z]+|vidhide[a-z]*\.com|earnvids\.com|minochinos\.com|dhtpre\.com|dintezuvio\.com|callistanise\.com|peytonepre\.com|mivalyo\.com|fdewsdc\.sbs|smoothpre\.com|movearnpre\.com|dingtezuni\.com|niikaptx\.com|ryderjet\.com|filelions\.[a-z]+|rpmshare\.com|upnshare\.com|mixdrop\.[a-z]+|streamlare\.com|goodstream\.[a-z]+|sendvid\.com|vk\.com\/video_ext|vkvideo\.ru|sibnet\.ru|dailymotion\.com\/embed|rumble\.com\/embed|website\.animelatinohd\.com\/v)\/[^\s"'\\<>`]+/gi;
  let hm;
  while ((hm = hostUrlRe.exec(decodedPool)) !== null) {
    addCandidate(hm[0], 1);
  }

  // 8. Base64-encoded URL literals ("aHR0cHM6Ly8...")
  const b64UrlRe = /["'](aHR0c(?:Dov|HM6Ly)[A-Za-z0-9+/=_-]{10,})["']/g;
  let bm;
  while ((bm = b64UrlRe.exec(decodedPool)) !== null) {
    const dec = alhdTryDecodeBase64Url(bm[1]);
    if (dec && !/animelatinohd\.com\/(?:_next|favicon|anime|directorio|genero)/i.test(dec)) {
      addCandidate(dec, 2);
    }
  }

  found.sort(function (a, b) {
    return a.rank - b.rank;
  });
  return found.map(function (x) {
    return x.url;
  });
}

async function resolveSingleHostEmbed(rawEmbedUrl, refererUrl, depth, visitedMap) {
  const curDepth = depth || 0;
  const visited = visitedMap || {};
  if (curDepth > 4) return { ok: false, reason: "max-depth" };

  const candidates = [];
  const normalized = normalizeRotatedHost(rawEmbedUrl);
  if (normalized && normalized !== rawEmbedUrl) {
    candidates.push(normalized);
  }
  candidates.push(rawEmbedUrl);

  let lastFail = { ok: false, reason: "no-stream" };

  for (let c = 0; c < candidates.length; c++) {
    const targetUrl = candidates[c];
    if (!targetUrl || isInvalidOrTemplateUrl(targetUrl) || visited[targetUrl]) continue;
    visited[targetUrl] = true;

    const originMatch = targetUrl.match(/^(https?:\/\/[^/]+)/i);
    const origin = originMatch ? originMatch[1] : ALHD_SITE;

    if (/\.m3u8($|\?)/i.test(targetUrl)) {
      const checkedDirect = await verifyHlsWithHeaderFallback(targetUrl, origin, refererUrl);
      if (checkedDirect) {
        return {
          ok: true,
          host: origin,
          streams: checkedDirect.streams,
          playbackHeaders: checkedDirect.playbackHeaders,
        };
      }
      lastFail = { ok: false, reason: "direct-m3u8-fail", status: 0, finalUrl: targetUrl };
      continue;
    }
    if (/\.mp4($|\?)/i.test(targetUrl)) {
      const mp4Hdrs = { "User-Agent": ALHD_USER_AGENT, "Referer": refererUrl || ALHD_SITE + "/" };
      const mp4Check = await verifyDirectMp4Url(targetUrl, mp4Hdrs, true);
      if (mp4Check.ok) {
        return {
          ok: true,
          host: origin,
          streams: { "720": targetUrl },
          playbackHeaders: mp4Hdrs,
        };
      }
      lastFail = { ok: false, reason: mp4Check.reason || "bad-mp4", finalUrl: targetUrl };
      continue;
    }

    const res = await alhdRequest(targetUrl, {
      "Referer": refererUrl || ALHD_SITE + "/",
    });
    const status = getStatusCode(res);
    if (status >= 300 && status < 400 && res.location) {
      const redirUrl = normalizeAbsoluteUrl(res.location, origin);
      if (redirUrl && !visited[redirUrl]) {
        const redirRes = await resolveSingleHostEmbed(redirUrl, targetUrl, curDepth + 1, visited);
        if (redirRes.ok) return redirRes;
        lastFail = redirRes;
      }
      continue;
    }
    if (status !== 200 || !res.body) {
      lastFail = {
        ok: false,
        reason: isCloudflareBlocked(res) ? "cf-blocked" : "http-" + status,
        status: status,
        len: res.body ? res.body.length : 0,
        finalUrl: res.finalUrl || targetUrl,
      };
      continue;
    }

    const effectiveUrl =
      res.finalUrl && /^https?:\/\//i.test(res.finalUrl) ? res.finalUrl : targetUrl;
    const effOriginMatch = effectiveUrl.match(/^(https?:\/\/[^/]+)/i);
    const effectiveOrigin = effOriginMatch ? effOriginMatch[1] : origin;
    const html = res.body;
    const unescapedHtml = unescapeJsHexUnicode(decodeHtmlEntitiesLite(html));
    const isSiteWrapper =
      /animelatinohd\.com\/(?:(?:api\/)?stream|v|embed)\//i.test(effectiveUrl) ||
      /data-page\s*=\s*["']\{&quot;/i.test(html);

    // Site internal stream / Inertia wrapper -> try ALL inner iframes, redirects, data-page URLs, JSON payloads
    if (isSiteWrapper) {
      const wrappedUrls = extractWrapperCandidateUrls(html, effectiveOrigin, effectiveUrl, true);
      let tnmrInnerFallback = null;
      const innerNotes = [];
      for (let w = 0; w < wrappedUrls.length && w < 14; w++) {
        const nextUrl = wrappedUrls[w];
        if (!nextUrl || visited[nextUrl]) continue;
        const inner = await resolveSingleHostEmbed(nextUrl, effectiveUrl, curDepth + 1, visited);
        if (inner.ok) {
          if (hasTnmrStream(inner.streams)) {
            if (!tnmrInnerFallback) tnmrInnerFallback = inner;
          } else {
            return inner;
          }
        } else {
          const hostTag = alhdExtractHost(nextUrl) || "url";
          innerNotes.push(hostTag + ":" + (inner.reason || "fail"));
        }
      }
      if (tnmrInnerFallback) return tnmrInnerFallback;
      lastFail = {
        ok: false,
        reason:
          "wrapper-empty(" +
          wrappedUrls.length +
          (innerNotes.length > 0 ? ";" + innerNotes.slice(0, 4).join(",") : "") +
          ")",
        status: status,
        len: html.length,
        finalUrl: effectiveUrl,
      };
      continue;
    }

    // 1. Check ALL packed Dean Edwards JS blocks (supports radix 2..62)
    if (html.indexOf("eval(function(p,a,c,k,e,") !== -1) {
      const unpackedList = unpackAllDeanEdwards(html);
      let sawHlsCandidate = false;
      for (let pIdx = 0; pIdx < unpackedList.length; pIdx++) {
        const unpacked = unescapeJsHexUnicode(unpackedList[pIdx]);
        if (!unpacked) continue;
        const urlCandidates = [];
        const hls2 = unpacked.match(/"hls2"\s*:\s*"([^"]+)"/);
        const hls4 = unpacked.match(/"hls4"\s*:\s*"([^"]+)"/);
        const hls3 = unpacked.match(/"hls3"\s*:\s*"([^"]+)"/);
        const fileM = unpacked.match(/["']?file["']?\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i);
        const directM3u8 = unpacked.match(/https?:\/\/[^\s"'\\<>`]+\.m3u8[^\s"'\\<>`]*/gi);
        const directMp4 = unpacked.match(/https?:\/\/[^\s"'\\<>`]+\.mp4(?:\?[^\s"'\\<>`]*)?/gi);

        if (hls4 && hls4[1]) urlCandidates.push(hls4[1]);
        if (fileM && fileM[1]) urlCandidates.push(fileM[1]);
        if (directM3u8) Array.prototype.push.apply(urlCandidates, directM3u8);
        if (hls2 && hls2[1]) urlCandidates.push(hls2[1]);
        if (hls3 && hls3[1]) urlCandidates.push(hls3[1]);

        const seenCand = {};
        for (let uIdx = 0; uIdx < urlCandidates.length; uIdx++) {
          let m3u8Url = String(urlCandidates[uIdx] || "").replace(/\\/g, "");
          if (m3u8Url.startsWith("/")) m3u8Url = effectiveOrigin + m3u8Url;
          if (!/^https?:\/\//i.test(m3u8Url) || isLikelyAdVideoUrl(m3u8Url) || seenCand[m3u8Url]) continue;
          seenCand[m3u8Url] = true;
          sawHlsCandidate = true;

          const checked = await verifyHlsWithHeaderFallback(m3u8Url, effectiveOrigin, refererUrl);
          if (checked) {
            return {
              ok: true,
              host: effectiveOrigin,
              streams: checked.streams,
              playbackHeaders: checked.playbackHeaders,
            };
          }
        }
        if (directMp4 && directMp4.length > 0) {
          for (let dIdx = 0; dIdx < directMp4.length; dIdx++) {
            const mp4Cand = directMp4[dIdx].replace(/\\/g, "");
            const mp4Hdrs = { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" };
            const mp4Check = await verifyDirectMp4Url(mp4Cand, mp4Hdrs, true);
            if (mp4Check.ok) {
              return {
                ok: true,
                host: effectiveOrigin,
                streams: { "720": mp4Cand },
                playbackHeaders: mp4Hdrs,
              };
            }
          }
        }
      }
      if (sawHlsCandidate) {
        lastFail = {
          ok: false,
          reason: "hls-verify-failed",
          status: status,
          len: html.length,
          finalUrl: effectiveUrl,
        };
      }
    }

    // 2. VOE encrypted payload (inline LUTs, external <script src> LUTs, OR base64 sources.hls)
    const voeMatch =
      html.match(/MKGMa\s*=\s*"([^"]{20,})"/) ||
      html.match(/\b[a-zA-Z0-9_]+\s*=\s*"([^"]{20,})"\s*;\s*function\b/) ||
      html.match(/<script[^>]*type=["']application\/json["'][^>]*>\s*\["([^"]{20,})"\]\s*<\/script>/i);
    if (voeMatch && voeMatch[1]) {
      let rawLuts = "";
      const inlineLuts = html.match(/var\s+_[0-9a-zA-Z]+\s*=\s*(\[[^\]]+\])/) || html.match(/(\[(?:'\W{2}'[,\]]){1,9})/);
      if (inlineLuts && inlineLuts[1]) {
        rawLuts = inlineLuts[1];
      } else {
        const extScriptMatch =
          html.match(/<script[^>]*type=["']application\/json["'][^>]*>\s*\["[^"]+"\]\s*<\/script>[\s\S]{0,400}?<script[^>]+src=["']([^"']+)["']/i) ||
          html.match(/<script[^>]+src=["']([^"']*(?:loader|player|voe|assets|app)[^"']*\.js[^"']*)["']/i);
        if (extScriptMatch && extScriptMatch[1]) {
          const extJsUrl = normalizeAbsoluteUrl(extScriptMatch[1], effectiveOrigin);
          if (extJsUrl) {
            const jsRes = await alhdRequest(extJsUrl, { "Referer": effectiveUrl });
            if (getStatusCode(jsRes) === 200 && jsRes.body) {
              const extLuts = jsRes.body.match(/(\[(?:'\W{2}'[,\]]){1,9})/) || jsRes.body.match(/(\[(?:"\W{2}"[,"\]]){1,9})/);
              if (extLuts && extLuts[1]) {
                rawLuts = extLuts[1];
              }
            }
          }
        }
      }
      if (!rawLuts) {
        rawLuts = "['@$','^^','~@','%?','*~','!!','#&']";
      }
      const decoded = voeDecodePayload(voeMatch[1], rawLuts);
      const voeUrl = decoded && (decoded.source || decoded.file || decoded.direct_access_url);
      if (voeUrl && !isLikelyAdVideoUrl(voeUrl)) {
        const voeHdrs = { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" };
        if (/\.m3u8($|\?)/i.test(voeUrl)) {
          const checkedVoe = await verifyHlsWithHeaderFallback(voeUrl, effectiveOrigin, effectiveUrl);
          if (checkedVoe) {
            return {
              ok: true,
              host: effectiveOrigin,
              streams: checkedVoe.streams,
              playbackHeaders: checkedVoe.playbackHeaders,
            };
          }
        } else {
          const mp4Check = await verifyDirectMp4Url(voeUrl, voeHdrs, false);
          if (mp4Check.ok) {
            return {
              ok: true,
              host: effectiveOrigin,
              streams: { "720": voeUrl },
              playbackHeaders: voeHdrs,
            };
          }
        }
      }
    }
    const voeB64Hls = html.match(/['"]hls['"]\s*:\s*['"]([A-Za-z0-9+/=]{16,})['"]/i);
    if (voeB64Hls && voeB64Hls[1]) {
      const decHls = alhdTryDecodeBase64Url(voeB64Hls[1]);
      if (decHls && !isLikelyAdVideoUrl(decHls)) {
        const checkedVoeB64 = await verifyHlsWithHeaderFallback(decHls, effectiveOrigin, effectiveUrl);
        if (checkedVoeB64) {
          return {
            ok: true,
            host: effectiveOrigin,
            streams: checkedVoeB64.streams,
            playbackHeaders: checkedVoeB64.playbackHeaders,
          };
        }
      }
    }

    // 3. Streamtape get_video reconstruction (match by URL OR HTML signature)
    if (/streamtape\.com/i.test(effectiveUrl) || /get_video\?id=/i.test(html)) {
      const stMatch = html.match(/innerHTML\s*=\s*["']([^"']+)["']\s*\+\s*\(['"]([^'"]+)['"]\)\.substring\((\d+)\)/);
      if (stMatch) {
        const pathPart = stMatch[1] + stMatch[2].slice(Number(stMatch[3]) || 0);
        const stUrl = pathPart.startsWith("//") ? "https:" + pathPart : normalizeAbsoluteUrl(pathPart, effectiveOrigin);
        if (/^https?:\/\//i.test(stUrl) && !isLikelyAdVideoUrl(stUrl)) {
          return {
            ok: true,
            host: effectiveOrigin,
            streams: { "720": stUrl + "&stream=1" },
            playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" },
          };
        }
      }
    }

    // 4. Doodstream pass_md5 (match by URL OR HTML signature)
    if (/dood\.|do7go|d000d|ds2play/i.test(effectiveUrl) || html.indexOf("/pass_md5/") !== -1) {
      const passM = html.match(/['"](\/pass_md5\/[^'"]+)['"]/);
      const tokenM = html.match(/token=([a-zA-Z0-9]+)/);
      if (passM && passM[1]) {
        const pRes = await alhdRequest(effectiveOrigin + passM[1], { "Referer": effectiveUrl });
        const doodUrl = pRes && pRes.body ? pRes.body.trim() : "";
        if (getStatusCode(pRes) === 200 && /^https?:\/\//i.test(doodUrl) && !isLikelyAdVideoUrl(doodUrl)) {
          const randStr = "abcdefghij";
          const suffix = tokenM ? "?token=" + tokenM[1] + "&expiry=" + Date.now() : "";
          return {
            ok: true,
            host: effectiveOrigin,
            streams: { "720": doodUrl + randStr + suffix },
            playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" },
          };
        }
      }
    }

    // 5. MP4Upload / YourUpload / Uqload / OK.ru (match by URL OR HTML signature)
    if (/mp4upload\.com/i.test(effectiveUrl) || /player\.src\s*\(/i.test(unescapedHtml)) {
      const mp4SrcMatch =
        unescapedHtml.match(/player\.src\s*\(\s*["']([^"']+\.mp4[^"']*)["']/i) ||
        unescapedHtml.match(/type:\s*["']video\/mp4["']\s*,\s*src:\s*["']([^"']+)["']/i) ||
        unescapedHtml.match(/src:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
      if (mp4SrcMatch && mp4SrcMatch[1]) {
        const mp4Hdrs = { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" };
        const mp4Check = await verifyDirectMp4Url(mp4SrcMatch[1], mp4Hdrs, false);
        if (mp4Check.ok) {
          return {
            ok: true,
            host: effectiveOrigin,
            streams: { "720": mp4SrcMatch[1] },
            playbackHeaders: mp4Hdrs,
          };
        }
      }
    }

    if (/ok\.ru|odnoklassniki/i.test(effectiveUrl) || /data-options=["']\{[^"']*flashvars/i.test(html)) {
      const optMatch = html.match(/data-options=["']([^"']+)["']/i);
      if (optMatch && optMatch[1]) {
        const unescaped = optMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
        const opts = safeJsonParse(unescaped);
        const metaStr = opts && opts.flashvars && opts.flashvars.metadata;
        const meta = typeof metaStr === "string" ? safeJsonParse(metaStr) : metaStr;
        if (meta && Array.isArray(meta.videos) && meta.videos.length > 0) {
          const okStreams = {};
          const qMap = { full: "1080", hd: "720", sd: "480", low: "360", lowest: "240", mobile: "144" };
          for (let v = 0; v < meta.videos.length; v++) {
            const vid = meta.videos[v];
            if (!vid || !vid.url) continue;
            const qKey = qMap[String(vid.name || "").toLowerCase()] || "720";
            okStreams[qKey] = String(vid.url);
          }
          if (Object.keys(okStreams).length > 0) {
            return {
              ok: true,
              host: effectiveOrigin,
              streams: okStreams,
              playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": "https://ok.ru/" },
            };
          }
        }
      }
    }

    if (/yourupload\.com/i.test(effectiveUrl)) {
      const yuMatch = unescapedHtml.match(/file\s*:\s*['"](https?:\/\/[^'"]+)['"]/i);
      if (yuMatch && yuMatch[1] && !isLikelyAdVideoUrl(yuMatch[1])) {
        return {
          ok: true,
          host: effectiveOrigin,
          streams: { "720": yuMatch[1] },
          playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": "https://www.yourupload.com/" },
        };
      }
    }

    if (/uqload\./i.test(effectiveUrl) || /sources\s*:\s*\[\s*["']https?:\/\/[^"']*uqload/i.test(unescapedHtml)) {
      const uqMatch = unescapedHtml.match(/sources\s*:\s*\[\s*["'](https?:\/\/[^"']+)["']/i);
      if (uqMatch && uqMatch[1] && !isLikelyAdVideoUrl(uqMatch[1])) {
        return {
          ok: true,
          host: effectiveOrigin,
          streams: { "720": uqMatch[1] },
          playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": effectiveOrigin + "/" },
        };
      }
    }

    // 6. Direct m3u8 URLs anywhere in HTML or unescaped scripts (verified >= 120s & non-ad)
    const rawM3u8All = unescapedHtml.match(/https?:\/\/[^\s"'\\<>`]+\.m3u8[^\s"'\\<>`]*/gi) || [];
    for (let mIdx = 0; mIdx < rawM3u8All.length && mIdx < 5; mIdx++) {
      const cleanM3u8 = rawM3u8All[mIdx].replace(/\\/g, "");
      if (isLikelyAdVideoUrl(cleanM3u8)) continue;
      const checkedDirect = await verifyHlsWithHeaderFallback(cleanM3u8, effectiveOrigin, refererUrl);
      if (checkedDirect) {
        return {
          ok: true,
          host: effectiveOrigin,
          streams: checkedDirect.streams,
          playbackHeaders: checkedDirect.playbackHeaders,
        };
      }
    }

    // 7. Inner iframe / meta / JS redirect fallback inside third-party page
    if (curDepth < 4) {
      const innerUrls = extractWrapperCandidateUrls(html, effectiveOrigin, effectiveUrl, false);
      for (let i = 0; i < innerUrls.length && i < 6; i++) {
        const subUrl = innerUrls[i];
        if (!subUrl || visited[subUrl]) continue;
        const innerAttempt = await resolveSingleHostEmbed(subUrl, effectiveUrl, curDepth + 1, visited);
        if (innerAttempt.ok) return innerAttempt;
      }
    }

    if (lastFail.reason === "no-stream") {
      lastFail = {
        ok: false,
        reason: "no-stream",
        status: status,
        len: html.length,
        finalUrl: effectiveUrl,
      };
    }
  }

  return lastFail;
}

function hasTnmrStream(streamsMap) {
  const keys = Object.keys(streamsMap || {});
  for (let i = 0; i < keys.length; i++) {
    if (/\.tnmr\.org\/hls2\//i.test(String(streamsMap[keys[i]] || ""))) {
      return true;
    }
  }
  return false;
}

async function isStreamMapCompatibleWithHeaders(streamsMap, testHeaders) {
  const keys = Object.keys(streamsMap || {});
  if (keys.length === 0) return false;
  const firstUrl = String(streamsMap[keys[0]] || "");
  if (!firstUrl) return false;
  if (/\.mp4($|\?)/i.test(firstUrl)) {
    const mp4Res = await verifyDirectMp4Url(firstUrl, testHeaders, false);
    return Boolean(mp4Res && mp4Res.ok);
  }
  const res = await alhdRequest(firstUrl, testHeaders, { rawHeaders: true });
  return getStatusCode(res) === 200 && Boolean(res.body) && res.body.indexOf("#EXTM3U") !== -1;
}

async function resolveEpisodePlayerTargets(targets, pageUrl) {
  const playbackHeadersDefault = {
    "User-Agent": ALHD_USER_AGENT,
    "Accept": "*/*",
    "Accept-Language": "es-MX,es-419;q=0.9,es;q=0.8,en;q=0.7",
  };
  let playbackHeaders = playbackHeadersDefault;
  const serverNotes = [];
  const availableLangs = [];
  const seenLang = {};

  const langOrder = ["LAT", "ESP", "SUB"];
  const byLang = { LAT: [], ESP: [], SUB: [] };

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t || !t.url) continue;
    const lCode = t.langCode || "SUB";
    if (!seenLang[lCode]) {
      seenLang[lCode] = true;
      availableLangs.push(langFullLabelFromCode(lCode));
    }
    if (!byLang[lCode]) byLang[lCode] = [];
    byLang[lCode].push(t);
  }

  const resolvedEntries = [];
  const tnmrBackupsByLang = {};
  const MAX_SERVERS_PER_LANG = 2;
  const MAX_ATTEMPTS_PER_LANG = 5;

  for (let li = 0; li < langOrder.length; li++) {
    const lCode = langOrder[li];
    const langTargets = byLang[lCode] || [];
    const langLabel = langFullLabelFromCode(lCode);
    let foundForLang = 0;
    let attemptsForLang = 0;
    const seenServerUrlForLang = {};

    for (let ti = 0; ti < langTargets.length; ti++) {
      const t = langTargets[ti];
      const shortUrl = t.url.length > 90 ? t.url.slice(0, 87) + "..." : t.url;
      if (seenServerUrlForLang[t.url]) continue;
      seenServerUrlForLang[t.url] = true;

      if (foundForLang >= MAX_SERVERS_PER_LANG || attemptsForLang >= MAX_ATTEMPTS_PER_LANG) {
        serverNotes.push(t.label + " (respaldo): " + shortUrl);
        continue;
      }

      attemptsForLang++;
      const attempt = await resolveSingleHostEmbed(t.url, pageUrl, 0, {});
      if (attempt.ok && attempt.streams && Object.keys(attempt.streams).length > 0) {
        const srvName = getFriendlyServerName(t.label, t.url);
        if (hasTnmrStream(attempt.streams)) {
          serverNotes.push(t.label + " (tnmr-fallback): " + shortUrl);
          if (!tnmrBackupsByLang[lCode]) {
            tnmrBackupsByLang[lCode] = {
              langCode: lCode,
              langLabel: langLabel,
              serverLabel: srvName,
              attempt: attempt,
              shortUrl: shortUrl,
              rawLabel: t.label,
            };
          }
        } else {
          resolvedEntries.push({
            langCode: lCode,
            langLabel: langLabel,
            serverLabel: srvName,
            attempt: attempt,
          });
          foundForLang++;
          serverNotes.push(t.label + " (OK): " + shortUrl);
        }
      } else {
        const failInfo = attempt && attempt.reason ? attempt.reason : "fail";
        const extraLen = attempt && typeof attempt.len === "number" ? ",len=" + attempt.len : "";
        serverNotes.push(t.label + " [" + failInfo + extraLen + "]: " + shortUrl);
      }
    }
  }

  for (let li = 0; li < langOrder.length; li++) {
    const lCode = langOrder[li];
    const hasLangResolved = resolvedEntries.some(function (e) {
      return e.langCode === lCode;
    });
    if (!hasLangResolved && tnmrBackupsByLang[lCode]) {
      const fb = tnmrBackupsByLang[lCode];
      resolvedEntries.push({
        langCode: fb.langCode,
        langLabel: fb.langLabel,
        serverLabel: fb.serverLabel,
        attempt: fb.attempt,
      });
      serverNotes.push(fb.rawLabel + " (tnmr OK): " + fb.shortUrl);
    }
  }

  const m3u8Uris = {};
  if (resolvedEntries.length > 0) {
    // Pick shared playbackHeaders from primary (preferring headerless if available)
    let anchor = resolvedEntries[0];
    for (let i = 0; i < resolvedEntries.length; i++) {
      if (resolvedEntries[i].attempt && resolvedEntries[i].attempt.playbackHeaders && !resolvedEntries[i].attempt.playbackHeaders.Referer && !resolvedEntries[i].attempt.playbackHeaders.Origin) {
        anchor = resolvedEntries[i];
        break;
      }
    }
    if (anchor.attempt && anchor.attempt.playbackHeaders) {
      playbackHeaders = anchor.attempt.playbackHeaders;
    }

    const compatibleEntries = [];
    for (let i = 0; i < resolvedEntries.length; i++) {
      const entry = resolvedEntries[i];
      const hdrs = entry.attempt.playbackHeaders || {};
      const sameRef = String(hdrs.Referer || "") === String(playbackHeaders.Referer || "");
      const sameOrg = String(hdrs.Origin || "") === String(playbackHeaders.Origin || "");
      if (i === 0 || (sameRef && sameOrg) || (!hdrs.Referer && !hdrs.Origin)) {
        compatibleEntries.push(entry);
      } else {
        const compat = await isStreamMapCompatibleWithHeaders(entry.attempt.streams, playbackHeaders);
        if (compat) {
          compatibleEntries.push(entry);
        } else {
          serverNotes.push(entry.langLabel + " · " + entry.serverLabel + " [header-incompatible]");
        }
      }
    }

    const singleCleanMode = compatibleEntries.length === 1;
    const seenKeys = {};
    for (let i = 0; i < compatibleEntries.length; i++) {
      const entry = compatibleEntries[i];
      const qKeys = Object.keys(entry.attempt.streams || {}).sort(function (a, b) {
        return (Number.parseInt(b, 10) || 0) - (Number.parseInt(a, 10) || 0);
      });
      if (singleCleanMode) {
        for (let qIdx = 0; qIdx < qKeys.length; qIdx++) {
          const q = qKeys[qIdx];
          if (!m3u8Uris[q]) m3u8Uris[q] = entry.attempt.streams[q];
        }
      } else {
        const maxPerSrv = Math.min(qKeys.length, 2);
        for (let qIdx = 0; qIdx < maxPerSrv; qIdx++) {
          const q = qKeys[qIdx];
          const qLabel = /^\d+$/.test(q) ? q + "p" : q;
          let key = entry.langLabel + " · " + entry.serverLabel + " (" + qLabel + ")";
          let suffix = 2;
          while (seenKeys[key]) {
            key = entry.langLabel + " · " + entry.serverLabel + " #" + suffix + " (" + qLabel + ")";
            suffix++;
          }
          seenKeys[key] = true;
          m3u8Uris[key] = entry.attempt.streams[q];
        }
      }
    }

    consoleLog(
      "info",
      "AnimeLatinoHD resolvio " +
        compatibleEntries.length +
        " servidor(es) (" +
        Object.keys(m3u8Uris).length +
        " opcion/es): " +
        Object.keys(m3u8Uris).slice(0, 6).join(", ")
    );
  }

  if (serverNotes.length > 0) {
    consoleLog(
      "info",
      "AnimeLatinoHD servidores (" + serverNotes.length + "): " + serverNotes.slice(0, 10).join(" | ")
    );
  }

  return {
    m3u8Uris: m3u8Uris,
    playbackHeaders: playbackHeaders,
    serverNotes: serverNotes,
    availableLangs: availableLangs,
  };
}

// ---------- Public Hedon Haven / KinoYomi Contract ----------
async function init() {
  consoleLog("info", "AnimeLatinoHD plugin v0.7.0 initialized");
  return true;
}

async function fetchCatalogCandidates(urls) {
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const res = await alhdRequest(url, { "Referer": ALHD_SITE + "/" });
    if (isCloudflareBlocked(res)) {
      return { blocked: true, items: [], lastUrl: url };
    }
    if (getStatusCode(res) === 200 && res.body) {
      const items = parseAnimeListFromHtml(res.body);
      if (items.length > 0) {
        return { blocked: false, items: items, lastUrl: url };
      }
      consoleLog(
        "warning",
        "AnimeLatinoHD HTTP 200 sin tarjetas reconocidas en " +
          url +
          " (len=" +
          res.body.length +
          ")"
      );
    }
  }
  return { blocked: false, items: [], lastUrl: urls[0] || ALHD_SITE };
}

async function getHomePage(page) {
  const pageNum = resolvePageNumber(page, "sawZeroHomePage");
  const candidateUrls = [
    ALHD_SITE + "/directorio" + (pageNum > 1 ? "?page=" + pageNum : ""),
  ];
  if (pageNum === 1) {
    candidateUrls.push(ALHD_SITE + "/");
    candidateUrls.push(ALHD_SITE + "/latinos");
  } else {
    candidateUrls.push(ALHD_SITE + "/latinos?page=" + pageNum);
  }

  const outcome = await fetchCatalogCandidates(candidateUrls);
  if (outcome.blocked) {
    consoleLog(
      "warning",
      "www.animelatinohd.com devolvio Cloudflare 403 desde IP cloud. En KinoYomi/Android funciona directo."
    );
    return [];
  }
  return outcome.items;
}

function buildSearchUrlCandidates(queryText, pageNum) {
  const eq = formEncodeQuery(queryText);
  const p = pageNum > 1 ? "&page=" + pageNum : "";
  const map = {
    directorio_search: ALHD_SITE + "/directorio?search=" + eq + p,
    directorio_q: ALHD_SITE + "/directorio?q=" + eq + p,
    buscar_q: ALHD_SITE + "/buscar?q=" + eq + p,
    directorio_nombre: ALHD_SITE + "/directorio?nombre=" + eq + p,
  };
  if (alhdSession.searchRouteKind && map[alhdSession.searchRouteKind]) {
    const first = map[alhdSession.searchRouteKind];
    const rest = Object.keys(map)
      .filter(function (k) {
        return k !== alhdSession.searchRouteKind;
      })
      .map(function (k) {
        return { kind: k, url: map[k] };
      });
    return [{ kind: alhdSession.searchRouteKind, url: first }].concat(rest);
  }
  return [
    { kind: "directorio_search", url: map.directorio_search },
    { kind: "directorio_q", url: map.directorio_q },
    { kind: "buscar_q", url: map.buscar_q },
    { kind: "directorio_nombre", url: map.directorio_nombre },
  ];
}

async function fetchAlhdSearch(queryText, pageNum) {
  const candidates = buildSearchUrlCandidates(queryText, pageNum);
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    const res = await alhdRequest(cand.url, { "Referer": ALHD_SITE + "/directorio" });
    if (isCloudflareBlocked(res)) {
      return { blocked: true, items: [] };
    }
    const status = getStatusCode(res);
    if (status === 404 || status === 0 || !res.body) continue;
    if (status === 200) {
      const items = parseAnimeListFromHtml(res.body);
      if (items.length > 0) {
        alhdSession.searchRouteKind = cand.kind;
        return { blocked: false, items: items };
      }
      // If page returned valid 200 (likely empty search results), still remember working route if none locked
      if (!alhdSession.searchRouteKind && cand.kind === "directorio_search") {
        // continue checking other param formats just in case `q=` works instead of `search=`
        continue;
      }
      return { blocked: false, items: [] };
    }
  }
  return { blocked: false, items: [] };
}

async function lookupJikanTitles(rawQuery) {
  const clean = String(rawQuery || "").trim();
  if (!clean) return [];
  const url = "https://api.jikan.moe/v4/anime?q=" + encodeURIComponent(clean) + "&limit=5";
  const res = await alhdRequest(url, { "Accept": "application/json" }, { json: true });
  if (getStatusCode(res) !== 200 || !res.body) return [];
  const parsed = safeJsonParse(res.body);
  const rows = parsed && Array.isArray(parsed.data) ? parsed.data : [];
  const titles = [];
  const seen = {};
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const candidates = [r.title, r.title_english];
    for (let c = 0; c < candidates.length; c++) {
      const t = cleanText(candidates[c]);
      if (t && !seen[t.toLowerCase()]) {
        seen[t.toLowerCase()] = true;
        titles.push(t);
      }
    }
  }
  return titles;
}

async function getSearchSuggestions(query) {
  const q = String(query || "").trim();
  if (!q) return [];
  const res = await fetchAlhdSearch(q, 1);
  if (res.items.length > 0) {
    return res.items.slice(0, 10).map(function (it) {
      return it.title;
    });
  }
  return [];
}

async function getSearchResults(search, page) {
  const rawQuery =
    typeof search === "string"
      ? search
      : String((search && (search.searchString || search.query)) || "");
  const q = rawQuery.replace(/\s+/g, " ").trim();
  const pageNum = resolvePageNumber(page, "sawZeroSearchPage");
  if (!q) return getHomePage(0);

  const cacheKey = foldAccents(q).toLowerCase();
  const effectiveQ = alhdSearchQueryCache[cacheKey] || q;
  const queryTokens = extractSignificantTokens(q);
  const queryMeta = extractSeasonMarkerInfo(q);

  const primary = await fetchAlhdSearch(effectiveQ, pageNum);
  if (primary.blocked) {
    consoleLog("warning", "www.animelatinohd.com devolvio Cloudflare 403 al buscar '" + q + "'.");
    return [];
  }

  let primaryMaxScore = 0;
  for (let i = 0; i < primary.items.length; i++) {
    const sc = scoreCardRelevance(primary.items[i], queryTokens, [], queryMeta);
    if (sc > primaryMaxScore) primaryMaxScore = sc;
  }

  if (primary.items.length > 0 && (queryTokens.length === 0 || primaryMaxScore > 0 || pageNum > 1)) {
    alhdSearchQueryCache[cacheKey] = effectiveQ;
    return primary.items.slice().sort(function (a, b) {
      return (
        scoreCardRelevance(b, queryTokens, [], queryMeta) -
        scoreCardRelevance(a, queryTokens, [], queryMeta)
      );
    });
  }

  if (pageNum === 1) {
    const jikanTitles = await lookupJikanTitles(q);
    const altTokens = [];
    for (let i = 0; i < jikanTitles.length && i < 2; i++) {
      Array.prototype.push.apply(altTokens, extractSignificantTokens(jikanTitles[i]));
    }

    const retries = [];
    const seenQ = {};
    seenQ[cacheKey] = true;
    const enqueue = function (cand) {
      const c = String(cand || "").replace(/\s+/g, " ").trim();
      const k = foldAccents(c).toLowerCase();
      if (!c || seenQ[k]) return;
      seenQ[k] = true;
      retries.push(c);
    };
    if (queryTokens.length >= 2) enqueue(queryTokens.join(" "));
    for (let i = 0; i < jikanTitles.length && i < 2; i++) enqueue(jikanTitles[i]);
    if (foldAccents(q) !== q.toLowerCase()) enqueue(foldAccents(q));
    if (queryTokens.length >= 1) enqueue(queryTokens[0]);

    const merged = [];
    const seenId = {};
    for (let r = 0; r < retries.length && r < 4; r++) {
      const attempt = await fetchAlhdSearch(retries[r], 1);
      if (attempt.blocked) break;
      for (let i = 0; i < attempt.items.length; i++) {
        if (!seenId[attempt.items[i].iD]) {
          seenId[attempt.items[i].iD] = true;
          merged.push(attempt.items[i]);
        }
      }
      if (attempt.items.length > 0) {
        alhdSearchQueryCache[cacheKey] = retries[r];
        break;
      }
    }
    if (merged.length > 0) {
      return merged.sort(function (a, b) {
        return (
          scoreCardRelevance(b, queryTokens, altTokens, queryMeta) -
          scoreCardRelevance(a, queryTokens, altTokens, queryMeta)
        );
      });
    }
  }

  return primary.items;
}

function parseAiredTimestamp(airedStr) {
  const s = String(airedStr || "").trim();
  if (!s) return 0;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const ym = s.match(/\b((?:19|20)\d{2})\b/);
  if (ym && ym[1]) return Date.UTC(Number(ym[1]), 0, 1);
  return 0;
}

function isSameFranchiseSeasonCandidate(baseTitle, candTitle, candAuthorName) {
  const baseInfo = extractSeasonMarkerInfo(baseTitle);
  const candInfo = extractSeasonMarkerInfo(candTitle);
  if (candInfo.isMovieOrOva && !baseInfo.isMovieOrOva) return false;
  if (/pel[ií]cula/i.test(String(candAuthorName || "")) && !baseInfo.isMovieOrOva) return false;
  if (!baseInfo.baseNormalized || !candInfo.baseNormalized) return false;
  if (baseInfo.baseNormalized === candInfo.baseNormalized) return true;

  const bt = baseInfo.baseTokens;
  const ct = candInfo.baseTokens;
  if (bt.length < 2 || ct.length < 2) return false;
  const shorter = bt.length <= ct.length ? bt : ct;
  const longer = bt.length <= ct.length ? ct : bt;
  for (let i = 0; i < shorter.length; i++) {
    if (shorter[i] !== longer[i]) return false;
  }
  return shorter.length >= 3 || baseInfo.seasonHint > 0 || candInfo.seasonHint > 0 || baseInfo.partHint > 0 || candInfo.partHint > 0;
}

function extractFranchiseSearchPhrase(title) {
  const raw = String(title || "")
    .replace(/\b\d+(?:st|nd|rd|th)\s+Season\b/gi, "")
    .replace(/\b(?:Season|Temporada)\s+\d+\b/gi, "")
    .replace(/\b(?:Part|Parte|Cour)\s*\d+\b/gi, "")
    .replace(/\b(?:II|III|IV)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const dashIdx = raw.indexOf(" - ");
  if (dashIdx > 0) {
    const beforeDash = raw.slice(0, dashIdx).trim();
    if (extractSignificantTokens(beforeDash).length >= 2) {
      return beforeDash;
    }
  }
  return raw;
}

async function enrichAnimeDetailWithFranchiseSeasons(baseDetail) {
  if (!baseDetail || !baseDetail.slug) return baseDetail;
  const rawType = String(baseDetail.type || "TV").toLowerCase();
  if (rawType === "movie" || rawType === "pelicula" || rawType === "película") {
    return baseDetail;
  }
  if (baseDetail.franchiseEnriched && Array.isArray(baseDetail.seasons) && baseDetail.seasons.length > 0) {
    return baseDetail;
  }

  const baseInfo = extractSeasonMarkerInfo(baseDetail.title || baseDetail.slug);
  const franchiseKey = baseInfo.baseNormalized || baseDetail.slug;
  if (alhdFranchiseCache[franchiseKey] && alhdFranchiseCache[franchiseKey].length > 0) {
    baseDetail.seasons = alhdFranchiseCache[franchiseKey];
    baseDetail.franchiseEnriched = true;
    return baseDetail;
  }

  const siblingSlugs = [baseDetail.slug];
  const seenSlug = {};
  seenSlug[baseDetail.slug] = true;

  const pushSibling = function (slugVal, titleVal, authorVal) {
    const cleanS = String(slugVal || "").trim();
    if (!cleanS || seenSlug[cleanS]) return;
    if (isSameFranchiseSeasonCandidate(baseDetail.title, titleVal, authorVal)) {
      seenSlug[cleanS] = true;
      siblingSlugs.push(cleanS);
    }
  };

  if (Array.isArray(baseDetail.recommendations)) {
    for (let i = 0; i < baseDetail.recommendations.length; i++) {
      const rec = baseDetail.recommendations[i];
      if (!rec || !rec.iD) continue;
      const recRef = parseAlhdId(rec.iD);
      if (recRef.slug) pushSibling(recRef.slug, rec.title, rec.authorName);
    }
  }

  if (siblingSlugs.length < 3) {
    const searchPhrase = extractFranchiseSearchPhrase(baseDetail.title);
    if (searchPhrase && searchPhrase.length >= 3) {
      const sr = await fetchAlhdSearch(searchPhrase, 1);
      if (sr && !sr.blocked && Array.isArray(sr.items)) {
        for (let i = 0; i < sr.items.length; i++) {
          const it = sr.items[i];
          if (!it || !it.iD) continue;
          const itRef = parseAlhdId(it.iD);
          if (itRef.slug) pushSibling(itRef.slug, it.title, it.authorName);
        }
      }
    }
  }

  const limitedSlugs = siblingSlugs.slice(0, 6);
  if (limitedSlugs.length <= 1) {
    baseDetail.franchiseEnriched = true;
    return baseDetail;
  }

  const siblingDetails = await Promise.all(
    limitedSlugs.map(function (s) {
      if (s === baseDetail.slug) return Promise.resolve(baseDetail);
      return fetchAnimeDetailCached(s, false, false);
    })
  );

  const validSiblings = [];
  for (let i = 0; i < siblingDetails.length; i++) {
    const sd = siblingDetails[i];
    if (!sd || !Array.isArray(sd.seasons) || sd.seasons.length === 0) continue;
    const sType = String(sd.type || "TV").toLowerCase();
    if (sType === "movie" || sType === "pelicula" || sType === "película") continue;
    const mInfo = extractSeasonMarkerInfo((sd.title || "") + " " + (sd.slug || ""));
    validSiblings.push({
      detail: sd,
      airedTs: parseAiredTimestamp(sd.aired),
      seasonHint: mInfo.seasonHint,
      partHint: mInfo.partHint,
    });
  }

  if (validSiblings.length <= 1) {
    baseDetail.franchiseEnriched = true;
    return baseDetail;
  }

  validSiblings.sort(function (a, b) {
    if (a.airedTs > 0 && b.airedTs > 0 && a.airedTs !== b.airedTs) {
      return a.airedTs - b.airedTs;
    }
    const sa = a.seasonHint > 0 ? a.seasonHint : 1;
    const sb = b.seasonHint > 0 ? b.seasonHint : 1;
    if (sa !== sb) return sa - sb;
    const pa = a.partHint > 0 ? a.partHint : 1;
    const pb = b.partHint > 0 ? b.partHint : 1;
    if (pa !== pb) return pa - pb;
    return String(a.detail.slug || "").length - String(b.detail.slug || "").length;
  });

  const combinedSeasons = [];
  let nextSeasonNum = 1;

  for (let i = 0; i < validSiblings.length; i++) {
    const entry = validSiblings[i];
    const sd = entry.detail;
    const rawEps = [];
    for (let s = 0; s < sd.seasons.length; s++) {
      if (sd.seasons[s] && Array.isArray(sd.seasons[s].episodes)) {
        Array.prototype.push.apply(rawEps, sd.seasons[s].episodes);
      }
    }
    if (rawEps.length === 0) continue;

    let mergedIntoPrev = false;
    if (entry.partHint >= 2 && combinedSeasons.length > 0) {
      const prevSeason = combinedSeasons[combinedSeasons.length - 1];
      const prevEps = prevSeason.episodes;
      const lastPrevNum = prevEps.length > 0 ? prevEps[prevEps.length - 1].episodeNumber : 0;
      const firstCurNum = rawEps[0].episodeNumber || 1;
      if (firstCurNum > lastPrevNum) {
        const cloned = rawEps.map(function (ep) {
          return Object.assign({}, ep, { seasonNumber: prevSeason.seasonNumber });
        });
        Array.prototype.push.apply(prevSeason.episodes, cloned);
        prevSeason.episodeCount = prevSeason.episodes.length;
        mergedIntoPrev = true;
      }
    }

    if (!mergedIntoPrev) {
      const assignedSeason = nextSeasonNum++;
      const cloned = rawEps.map(function (ep) {
        return Object.assign({}, ep, { seasonNumber: assignedSeason });
      });
      combinedSeasons.push({
        seasonNumber: assignedSeason,
        episodeCount: cloned.length,
        episodes: cloned,
      });
    }
  }

  if (combinedSeasons.length > 0) {
    alhdFranchiseCache[franchiseKey] = combinedSeasons;
    for (let i = 0; i < validSiblings.length; i++) {
      const sib = validSiblings[i].detail;
      sib.seasons = combinedSeasons;
      sib.franchiseEnriched = true;
      alhdAnimeCache[sib.slug] = sib;
    }
  }

  baseDetail.franchiseEnriched = true;
  return baseDetail;
}

async function fetchAnimeDetailCached(slug, forceRefresh, includeFranchise) {
  if (!slug) return null;
  let detail = null;
  if (!forceRefresh && alhdAnimeCache[slug] && alhdAnimeCache[slug].seasons.length > 0) {
    detail = alhdAnimeCache[slug];
  } else {
    const url = ALHD_SITE + "/anime/" + slug;
    const res = await alhdRequest(url, { "Referer": ALHD_SITE + "/directorio" });
    if (isCloudflareBlocked(res) || getStatusCode(res) !== 200 || !res.body) {
      return null;
    }
    detail = parseAnimeDetailFromResponse(res.body, slug);
  }
  if (detail && includeFranchise) {
    await enrichAnimeDetailWithFranchiseSeasons(detail);
  }
  return detail;
}

async function getSeriesEpisodes(videoID, seasonNumber) {
  const ref = parseAlhdId(videoID);
  if (!ref.slug) {
    return { seasons: [], seasonNumber: Number(seasonNumber) || 1, availableSeasons: [], episodes: [] };
  }
  const detail = await fetchAnimeDetailCached(ref.slug, false, true);
  const seasons = detail && Array.isArray(detail.seasons) ? detail.seasons : [];
  if (seasons.length === 0) {
    return { seasons: [], seasonNumber: Number(seasonNumber) || 1, availableSeasons: [], episodes: [] };
  }

  const availableSeasons = seasons.map(function (s) {
    return String(s.seasonNumber);
  });
  const hasExplicitSeason =
    typeof seasonNumber !== "undefined" && seasonNumber !== null && Number(seasonNumber) > 0;
  const targetNum = hasExplicitSeason ? Number(seasonNumber) : seasons[0].seasonNumber;
  const targetSeason = seasons.find(function (s) {
    return s.seasonNumber === targetNum;
  });

  return {
    seasons: seasons,
    seasonNumber: targetNum,
    availableSeasons: availableSeasons,
    episodes: targetSeason ? targetSeason.episodes : hasExplicitSeason ? [] : seasons[0].episodes,
  };
}

async function getVideoMetadata(videoID, uvp) {
  const ref = parseAlhdId(videoID);
  if (!ref.slug) {
    consoleLog("error", "ID de AnimeLatinoHD invalido: " + videoID);
    return null;
  }

  let detail = null;
  let epParsed = null;
  let targetEpLabel = ref.episodeLabel || "";
  let blocked = false;

  if (ref.kind === "episode") {
    const epUrl = ALHD_SITE + "/ver/" + ref.slug + "/" + (ref.episodeLabel || ref.episodeNumber);
    const epRes = await alhdRequest(epUrl, { "Referer": ALHD_SITE + "/anime/" + ref.slug });
    if (isCloudflareBlocked(epRes)) {
      blocked = true;
    } else if (getStatusCode(epRes) === 200 && epRes.body) {
      epParsed = extractPlayersFromEpisodeHtml(
        epRes.body,
        ref.slug,
        ref.episodeLabel || String(ref.episodeNumber)
      );
      if (epParsed.anime) {
        detail = parseAnimeDetailFromResponse(epRes.body, ref.slug);
      }
    }
    const fullSeries = await fetchAnimeDetailCached(ref.slug, false, false);
    if (fullSeries && fullSeries.seasons.length > 0) {
      detail = fullSeries;
    }
  } else {
    detail = await fetchAnimeDetailCached(ref.slug, true, true);
    if (!detail) {
      const checkRes = await alhdRequest(ALHD_SITE + "/anime/" + ref.slug);
      if (isCloudflareBlocked(checkRes)) blocked = true;
    }
  }

  if (blocked) {
    consoleLog(
      "warning",
      "www.animelatinohd.com devolvio Cloudflare 403 para " + ref.slug + ". En KinoYomi/Android carga directo."
    );
    return buildAlhdMetadata({
      iD: makeAnimeSeriesId(ref.slug),
      mediaType: "series",
      m3u8Uris: {},
      title: (uvp && uvp.title) || humanizeSlug(ref.slug),
      authorID: "anime--" + ref.slug,
      authorName: (uvp && uvp.authorName) || "AnimeLatinoHD",
      authorAvatar: (uvp && uvp.thumbnail) || ALHD_FALLBACK_ICON,
      description:
        "Cloudflare WAF (HTTP 403) activo desde IP cloud para www.animelatinohd.com/anime/" +
        ref.slug +
        ". En KinoYomi desde Android carga la ficha, temporadas, episodios y servidores Latino/Castellano/Subtitulado directamente.",
      seasons: [],
      activeEpisode: null,
      universalVideoPreview: uvp || null,
    });
  }

  if (!detail) {
    detail = {
      slug: ref.slug,
      title: (uvp && uvp.title) || humanizeSlug(ref.slug),
      altTitle: "",
      poster: (uvp && uvp.thumbnail) || ALHD_FALLBACK_ICON,
      banner: (uvp && uvp.thumbnail) || ALHD_FALLBACK_ICON,
      description: "",
      genres: [],
      aired: "",
      type: "TV",
      statusText: "",
      voteAverage: 0,
      views: 0,
      seasons: [],
      recommendations: [],
    };
  }

  const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
  const allEpisodes = [];
  for (let sIdx = 0; sIdx < seasons.length; sIdx++) {
    if (seasons[sIdx] && Array.isArray(seasons[sIdx].episodes)) {
      Array.prototype.push.apply(allEpisodes, seasons[sIdx].episodes);
    }
  }

  let activeEpObj = null;
  let activeWatchUrl = ALHD_SITE + "/anime/" + ref.slug;

  if (ref.kind !== "episode") {
    if (allEpisodes.length > 0) {
      let firstEp = allEpisodes[0];
      const slugMatchEp = allEpisodes.find(function (e) {
        return e.slug && e.slug.indexOf("/ver/" + ref.slug + "/") === 0;
      });
      if (slugMatchEp) firstEp = slugMatchEp;
      targetEpLabel = firstEp.episodeLabel || String(firstEp.episodeNumber);
      activeEpObj = {
        iD: firstEp.iD,
        seasonNumber: firstEp.seasonNumber || 1,
        episodeNumber: firstEp.episodeNumber || 1,
        title: firstEp.title || "Episodio " + targetEpLabel,
      };
      activeWatchUrl =
        firstEp.slug && firstEp.slug.indexOf("/ver/") === 0
          ? ALHD_SITE + firstEp.slug
          : ALHD_SITE + "/ver/" + ref.slug + "/" + targetEpLabel;
    } else {
      consoleLog(
        "warning",
        "AnimeLatinoHD sin episodios detectados en /anime/" +
          ref.slug +
          " — probando ruta directa /ver/" +
          ref.slug +
          "/1"
      );
      targetEpLabel = "1";
      activeWatchUrl = ALHD_SITE + "/ver/" + ref.slug + "/1";
    }

    const epRes = await alhdRequest(activeWatchUrl, { "Referer": ALHD_SITE + "/anime/" + ref.slug });
    const epStatus = getStatusCode(epRes);
    if (epStatus === 200 && epRes.body && !isCloudflareBlocked(epRes)) {
      epParsed = extractPlayersFromEpisodeHtml(epRes.body, ref.slug, targetEpLabel);
      if (allEpisodes.length === 0 && (epParsed.targets.length > 0 || epParsed.episodeInfo)) {
        const synthEp = {
          iD: makeEpisodeId(ref.slug, "1"),
          postId: 1,
          slug: "/ver/" + ref.slug + "/1",
          seasonNumber: 1,
          episodeNumber: 1,
          episodeLabel: "1",
          title: "Episodio 1",
          overview: detail.title + " · Episodio 1",
          duration: 24 * 60,
          thumbnail: detail.banner || detail.poster || ALHD_FALLBACK_ICON,
        };
        seasons.push({ seasonNumber: 1, episodeCount: 1, episodes: [synthEp] });
        allEpisodes.push(synthEp);
        activeEpObj = {
          iD: synthEp.iD,
          seasonNumber: 1,
          episodeNumber: 1,
          title: synthEp.title,
        };
      }
    } else {
      consoleLog(
        "warning",
        "AnimeLatinoHD probe /ver/" +
          ref.slug +
          "/" +
          targetEpLabel +
          " respondio HTTP " +
          epStatus
      );
    }
  } else {
    const epLabelStr = String(targetEpLabel || ref.episodeNumber || 1);
    const expectedEpId = makeEpisodeId(ref.slug, epLabelStr);
    const expectedEpPath = "/ver/" + ref.slug + "/" + epLabelStr;
    let matched = allEpisodes.find(function (e) {
      return e.iD === expectedEpId || e.slug === expectedEpPath;
    });
    if (!matched) {
      matched = allEpisodes.find(function (e) {
        return String(e.episodeLabel || e.episodeNumber) === epLabelStr;
      });
    }
    const epMarkerInfo = extractSeasonMarkerInfo((detail ? detail.title : "") + " " + ref.slug);
    const fallbackEpSeason = epMarkerInfo.seasonHint > 0 ? epMarkerInfo.seasonHint : 1;
    activeEpObj = matched
      ? {
          iD: matched.iD,
          seasonNumber: matched.seasonNumber || fallbackEpSeason,
          episodeNumber: matched.episodeNumber || 1,
          title: matched.title,
        }
      : {
          iD: expectedEpId,
          seasonNumber: fallbackEpSeason,
          episodeNumber: ref.episodeNumber || 1,
          title: "Episodio " + epLabelStr,
        };
    activeWatchUrl = ALHD_SITE + expectedEpPath;
  }

  let resolved = {
    m3u8Uris: {},
    playbackHeaders: { "User-Agent": ALHD_USER_AGENT, "Referer": ALHD_SITE + "/" },
    serverNotes: [],
  };
  if (epParsed && epParsed.targets.length > 0) {
    resolved = await resolveEpisodePlayerTargets(epParsed.targets, activeWatchUrl);
    if (Object.keys(resolved.m3u8Uris).length === 0) {
      consoleLog(
        "warning",
        "AnimeLatinoHD encontro " +
          epParsed.targets.length +
          " servidor(es) en " +
          activeWatchUrl +
          " pero ninguno devolvio HLS/MP4: " +
          resolved.serverNotes.slice(0, 4).join(" | ")
      );
    }
  } else if (epParsed) {
    consoleLog(
      "warning",
      "AnimeLatinoHD 0 reproductores en " +
        activeWatchUrl +
        " (flightLen=" +
        (epParsed.flightLen || 0) +
        ", apiHints=" +
        (epParsed.apiHints && epParsed.apiHints.length > 0 ? epParsed.apiHints.join(",") : "none") +
        ")"
    );
  }

  const rawType = String(detail.type || "TV").toLowerCase();
  const isSingleMovie =
    (rawType === "movie" || rawType === "pelicula") && allEpisodes.length <= 1;

  const cleanDescription = cleanText(detail.description || "");
  const fallbackDescription = detail.title || "AnimeLatinoHD";

  const displayTitle = activeEpObj
    ? detail.title +
      " · S" +
      pad2(activeEpObj.seasonNumber) +
      "E" +
      pad2(activeEpObj.episodeNumber)
    : detail.title;

  return buildAlhdMetadata({
    iD: ref.kind === "episode" ? activeEpObj.iD : makeAnimeSeriesId(ref.slug),
    mediaType: isSingleMovie ? "movie" : "series",
    m3u8Uris: resolved.m3u8Uris,
    playbackHttpHeaders: resolved.playbackHeaders,
    title: displayTitle,
    authorID: "anime--" + ref.slug,
    authorName: detail.title,
    authorAvatar: detail.poster || ALHD_FALLBACK_ICON,
    description: cleanDescription || fallbackDescription,
    viewsTotal: detail.views || 0,
    tags: detail.genres,
    categories: detail.genres.length > 0 ? detail.genres : ["Anime", "Series"],
    uploadDate: detail.aired ? Math.floor((Date.parse(detail.aired) || 0) / 1000) : 0,
    activeEpisode: activeEpObj,
    seasons: seasons,
    ratingsPositiveTotal: detail.voteAverage ? Math.round(detail.voteAverage * 10) : 0,
    ratingsTotal: 100,
    universalVideoPreview:
      uvp ||
      buildAlhdPreview({
        iD: makeAnimeSeriesId(ref.slug),
        title: detail.title,
        thumbnail: detail.poster,
        authorName: isSingleMovie ? "Película Anime" : "Serie Anime",
        authorID: "anime--" + ref.slug,
      }),
  });
}

async function getAuthorPage(authorID) {
  const raw = String(authorID || "animes--catalog").trim();
  if (raw.indexOf("anime--") === 0 || raw.indexOf("show--") === 0) {
    const slug = raw.replace(/^(?:anime--|show--)/, "");
    const detail = await fetchAnimeDetailCached(slug, false, true);
    let totalEps = 0;
    if (detail && Array.isArray(detail.seasons)) {
      for (let s = 0; s < detail.seasons.length; s++) {
        totalEps += Number(detail.seasons[s].episodeCount || 0);
      }
    }
    return {
      iD: raw,
      name: (detail && detail.title) || humanizeSlug(slug),
      plugin: PLUGIN_CODE_NAME,
      avatar: (detail && detail.poster) || ALHD_FALLBACK_ICON,
      banner: (detail && detail.banner) || null,
      aliases: [],
      description: (detail && detail.description) || "Serie en AnimeLatinoHD",
      advancedDescription: {},
      externalLinks: {},
      viewsTotal: (detail && detail.views) || 0,
      videosTotal: totalEps,
      subscribers: 0,
      rank: null,
      rawHtml: "",
      unavailableFields: ["rank", "subscribers"],
      scrapeFailException: null,
    };
  }

  const label = raw
    .replace(/^(all|animes)--catalog$/i, "Directorio de Series")
    .replace(/^(populares|trending)--catalog$/i, "Series Populares")
    .replace(/^latinos?--catalog$/i, "Audio Latino")
    .replace(/^castellanos?--catalog$/i, "Audio Castellano")
    .replace(/^(movies|peliculas)--catalog$/i, "Películas Anime")
    .replace(/^(tvshows|series)--catalog$/i, "Series TV")
    .replace(/^calendario--catalog$/i, "Emisión / Calendario")
    .replace(/^genero--/i, "Género: ");

  return {
    iD: raw,
    name: label,
    plugin: PLUGIN_CODE_NAME,
    avatar: ALHD_FALLBACK_ICON,
    banner: null,
    aliases: [],
    description: "Catálogo " + label + " en animelatinohd.com",
    advancedDescription: {},
    externalLinks: {},
    viewsTotal: 0,
    videosTotal: 0,
    subscribers: 0,
    rank: null,
    rawHtml: "",
    unavailableFields: ["banner", "rank", "subscribers"],
    scrapeFailException: null,
  };
}

async function getAuthorVideos(authorID, rawHtmlOrPage, maybePage) {
  const raw = String(authorID || "animes--catalog").trim();
  const pageArg = typeof maybePage !== "undefined" ? maybePage : rawHtmlOrPage;
  const pageNum = resolvePageNumber(pageArg, "sawZeroAuthorPage");

  if (raw.indexOf("anime--") === 0 || raw.indexOf("show--") === 0) {
    const slug = raw.replace(/^(?:anime--|show--)/, "");
    const epData = await getSeriesEpisodes(makeAnimeSeriesId(slug));
    const eps = epData && Array.isArray(epData.episodes) ? epData.episodes : [];
    return eps.slice((pageNum - 1) * 24, pageNum * 24).map(function (ep) {
      return buildAlhdPreview({
        iD: ep.iD,
        title: "S" + pad2(ep.seasonNumber || 1) + "E" + pad2(ep.episodeNumber) + " · " + ep.title,
        thumbnail: ep.thumbnail,
        duration: ep.duration,
        authorName: "Episodio " + (ep.episodeLabel || ep.episodeNumber),
        authorID: raw,
      });
    });
  }

  const pageSuffix = pageNum > 1 ? "?page=" + pageNum : "";
  let candidates = [ALHD_SITE + "/directorio" + pageSuffix];

  if (raw === "latino--catalog" || raw === "latinos--catalog") {
    candidates = [ALHD_SITE + "/latinos" + pageSuffix, ALHD_SITE + "/latino" + pageSuffix];
  } else if (raw === "castellano--catalog" || raw === "castellanos--catalog") {
    candidates = [ALHD_SITE + "/castellanos" + pageSuffix, ALHD_SITE + "/castellano" + pageSuffix];
  } else if (raw === "calendario--catalog") {
    candidates = [ALHD_SITE + "/calendario"];
  } else if (raw === "populares--catalog" || raw === "trending--catalog") {
    candidates = [
      ALHD_SITE + "/directorio?sort=popular" + (pageNum > 1 ? "&page=" + pageNum : ""),
      ALHD_SITE + "/directorio" + pageSuffix,
    ];
  } else if (raw === "movies--catalog" || raw === "peliculas--catalog") {
    candidates = [
      ALHD_SITE + "/directorio?tipo=movie" + (pageNum > 1 ? "&page=" + pageNum : ""),
      ALHD_SITE + "/directorio?type=movie" + (pageNum > 1 ? "&page=" + pageNum : ""),
    ];
  } else if (raw === "tvshows--catalog" || raw === "series--catalog") {
    candidates = [
      ALHD_SITE + "/directorio?tipo=tv" + (pageNum > 1 ? "&page=" + pageNum : ""),
      ALHD_SITE + "/directorio" + pageSuffix,
    ];
  } else if (raw.indexOf("genero--") === 0) {
    const gSlug = encodeURIComponent(raw.slice(8));
    candidates = [
      ALHD_SITE + "/genero/" + gSlug + pageSuffix,
      ALHD_SITE + "/directorio?genre=" + gSlug + (pageNum > 1 ? "&page=" + pageNum : ""),
    ];
  }

  const outcome = await fetchCatalogCandidates(candidates);
  if (outcome.blocked) {
    consoleLog("warning", "www.animelatinohd.com devolvio Cloudflare 403 en " + outcome.lastUrl);
    return [];
  }
  return outcome.items;
}

async function getVideoSuggestions(videoID, _topic, page) {
  if (Number(page) > 0) return [];
  const ref = parseAlhdId(videoID);
  if (!ref.slug) return [];
  const detail = await fetchAnimeDetailCached(ref.slug, false);
  if (!detail) return [];
  if (detail.recommendations && detail.recommendations.length > 0) {
    return detail.recommendations.slice(0, 12);
  }
  if (detail.genres && detail.genres.length > 0) {
    return getAuthorVideos("genero--" + detail.genres[0].toLowerCase(), 0);
  }
  return [];
}

async function getComments() {
  return [];
}

function parseExternalLink(url) {
  const raw = String(url || "").trim();
  if (!/animelatinohd\.com/i.test(raw)) {
    return { type: "unknown", iD: null, searchRequest: null, pageCount: null };
  }
  const parsed = safeParseUrl(raw);
  const path = parsed.pathname.replace(/\/+$/, "") || "/";
  const page = Number.parseInt(parsed.params.page || "0", 10) || 0;

  if (/^\/ver\/[^/?#]+\/[^/?#]+$/i.test(path) || /^\/anime\/[^/?#]+$/i.test(path)) {
    const ref = parseAlhdId(path);
    return {
      type: "videoPage",
      iD:
        ref.kind === "episode"
          ? makeEpisodeId(ref.slug, ref.episodeLabel || ref.episodeNumber)
          : makeAnimeSeriesId(ref.slug),
      searchRequest: null,
      pageCount: null,
    };
  }

  if (parsed.params.search || parsed.params.q) {
    return {
      type: "searchResultsPage",
      iD: null,
      searchRequest: {
        searchString: parsed.params.search || parsed.params.q || "",
        sortingType: "Relevance",
        dateRange: "All time",
        minQuality: null,
        maxQuality: null,
        minDuration: null,
        maxDuration: null,
        minFramesPerSecond: null,
        maxFramesPerSecond: null,
        virtualReality: false,
        categoriesInclude: [],
        categoriesExclude: [],
        keywordsInclude: [],
        keywordsExclude: [],
        historySearch: false,
      },
      pageCount: page,
    };
  }

  if (/^\/latinos?$/i.test(path)) {
    return { type: "authorPage", iD: "latino--catalog", searchRequest: null, pageCount: null };
  }
  if (/^\/castellanos?$/i.test(path)) {
    return { type: "authorPage", iD: "castellano--catalog", searchRequest: null, pageCount: null };
  }
  if (/^\/calendario$/i.test(path)) {
    return { type: "authorPage", iD: "calendario--catalog", searchRequest: null, pageCount: null };
  }
  const genreMatch = path.match(/^\/genero\/([^/?#]+)$/i);
  if (genreMatch) {
    return {
      type: "authorPage",
      iD: "genero--" + genreMatch[1],
      searchRequest: null,
      pageCount: null,
    };
  }

  return { type: "homePage", iD: null, searchRequest: null, pageCount: page };
}

async function downloadThumbnail(thumbnailUrl, headers) {
  try {
    const cleanUrl = alhdResolveMediaUrl(thumbnailUrl, "poster");
    if (!cleanUrl) return [];
    const res = await alhdRequest(
      cleanUrl,
      Object.assign({ "Referer": ALHD_SITE + "/" }, headers || {}),
      { binary: true }
    );
    if (getStatusCode(res) === 200) {
      if (res.isLegacyBase64Host) return res.rawBodyBase64 || "";
      return res.bodyBytes || [];
    }
    return res.isLegacyBase64Host ? "" : [];
  } catch (e) {
    consoleLog("error", "[AnimeLatinoHD] downloadThumbnail error: " + e.message);
    return [];
  }
}

function getProgressThumbnails() {
  return [];
}

function cancelGetProgressThumbnails() {
  return true;
}

async function runFunctionalityTest() {
  const home = await getHomePage(0);
  const resTest = await alhdRequest(ALHD_SITE + "/directorio");
  const blocked = isCloudflareBlocked(resTest);
  let sampleSeries = null;
  if (home.length > 0) {
    sampleSeries = await getVideoMetadata(home[0].iD, home[0]);
  }
  return {
    plugin: PLUGIN_CODE_NAME,
    cloudflareBlockedFromThisIp: blocked,
    homeSeriesCount: home.length,
    sampleTitle: sampleSeries ? sampleSeries.title : null,
    sampleMediaType: sampleSeries ? sampleSeries.mediaType : null,
    sampleSeasons:
      sampleSeries && Array.isArray(sampleSeries.seasons) ? sampleSeries.seasons.length : 0,
    sampleEpisodes:
      sampleSeries && sampleSeries.seasons && sampleSeries.seasons[0]
        ? sampleSeries.seasons[0].episodeCount
        : 0,
    sampleStreamsFound:
      sampleSeries && sampleSeries.m3u8Uris ? Object.keys(sampleSeries.m3u8Uris).length : 0,
  };
}

// ==== END: ./plugin-src/main.js ====

