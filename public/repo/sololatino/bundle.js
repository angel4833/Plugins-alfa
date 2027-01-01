var SOLOLATINO_RESOLVER_BASE = "https://ais-dev-emcj7yzbxw4232okunk5rt-715462187088.us-east1.run.app";

// ==== START: ./plugin-src/bridge-functions.js ====
/// Host bridge functions aligned with the Hedon Haven QuickJS plugin contract.

async function httpRequest(url, headers) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "headers": headers || {}
  }));
  return JSON.parse(response);
}

// Extended POST bridge helpers for hosts (e.g. KinoYomi) that support method/body on httpRequest.
// GET-only hosts ignore method/body and perform a GET, which the caller detects cleanly.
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


// ==== END: ./plugin-src/session.js ====

// ==== START: ./plugin-src/main.js ====
const PLUGIN_CODE_NAME = "com.angel4833.sololatino";
const SOLOLATINO_FALLBACK_ICON = "https://sololatino.net/favicon.ico";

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

const SOLO_STOPWORDS = {
  de: true, del: true, la: true, las: true, el: true, los: true,
  y: true, e: true, en: true, un: true, una: true, unos: true, unas: true,
  a: true, al: true, con: true, por: true, para: true, sin: true, su: true, sus: true,
  the: true, of: true, and: true, or: true, in: true, on: true, to: true, for: true,
};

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
    if (!t) continue;
    if (SOLO_STOPWORDS[t]) continue;
    if (t.length < 2) continue;
    filtered.push(t);
  }
  if (filtered.length > 0) return filtered;
  return rawTokens.filter(function (t) {
    return t.length > 0;
  });
}

function scoreCardRelevance(item, queryTokens, translatedTokens) {
  if (!item) return 0;
  const slugPart = String(item.iD || "")
    .replace(/^sl--[^-]+--/i, "")
    .replace(/^sl--path--/i, "")
    .replace(/[-_+/%]+/g, " ");
  const haystack = foldAccents(String(item.title || "") + " " + slugPart)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!haystack) return 0;

  let score = 0;
  if (Array.isArray(queryTokens) && queryTokens.length > 0) {
    const phrase = queryTokens.join(" ");
    if (phrase.length >= 4 && haystack.indexOf(phrase) !== -1) {
      score += 100;
    }
    let qMatched = 0;
    for (let i = 0; i < queryTokens.length; i++) {
      if (haystack.indexOf(queryTokens[i]) !== -1) {
        qMatched++;
        score += 20;
      }
    }
    if (qMatched === queryTokens.length) {
      score += 40;
    }
  }

  if (Array.isArray(translatedTokens) && translatedTokens.length > 0) {
    const tPhrase = translatedTokens.join(" ");
    if (tPhrase.length >= 4 && haystack.indexOf(tPhrase) !== -1) {
      score += 90;
    }
    let tMatched = 0;
    for (let i = 0; i < translatedTokens.length; i++) {
      if (haystack.indexOf(translatedTokens[i]) !== -1) {
        tMatched++;
        score += 15;
      }
    }
    if (tMatched === translatedTokens.length) {
      score += 35;
    }
  }

  return score;
}

function pad2(num) {
  const n = Number(num) || 0;
  return n < 10 ? "0" + n : String(n);
}

function normalizeAbsoluteUrl(rawUrl, baseOrigin) {
  const u = String(rawUrl || "").trim();
  if (!u || /^data:/i.test(u)) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith("//")) return "https:" + u;
  const origin = String(baseOrigin || SOLOLATINO_SITE).replace(/\/+$/, "");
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

function parseSoloLatinoId(videoID) {
  const raw = String(videoID || "").trim();
  if (!raw) return { kind: "path", path: "/" };

  if (/^https?:\/\/(?:www\.)?embed69\.org\/f\/([^/?#]+)/i.test(raw)) {
    const m = raw.match(/\/f\/([^/?#]+)/i);
    return { kind: "embed69", embedKey: m ? m[1] : "" };
  }
  if (raw.indexOf("embed69--") === 0) {
    return { kind: "embed69", embedKey: raw.slice("embed69--".length) };
  }

  let path = raw.replace(/^https?:\/\/[^/]+/i, "");
  if (raw.indexOf("sl--path--") === 0) {
    try {
      path = decodeURIComponent(raw.slice("sl--path--".length));
    } catch (_) {
      path = raw.slice("sl--path--".length);
    }
    return {
      kind: "path",
      path: path.startsWith("/") ? path : "/" + path,
    };
  }

  const typed = raw.match(/^sl--(peliculas?|series?|animes?|doramas?|episodios?)--(.+)$/i);
  if (typed) {
    return {
      kind: "path",
      mediaType: typed[1].toLowerCase(),
      slug: typed[2],
      path: "/" + typed[1].toLowerCase() + "/" + typed[2],
    };
  }

  if (!path.startsWith("/")) path = "/" + path;
  return { kind: "path", path: path };
}

function makeSoloLatinoId(urlOrPath) {
  const raw = String(urlOrPath || "").trim();
  if (!raw) return "sl--path--%2F";
  if (/^embed69--/i.test(raw)) return raw;
  if (/embed69\.org\/f\/([^/?#]+)/i.test(raw)) {
    const m = raw.match(/embed69\.org\/f\/([^/?#]+)/i);
    return "embed69--" + m[1];
  }
  let path = raw.replace(/^https?:\/\/[^/]+/i, "");
  if (!path.startsWith("/")) path = "/" + path;
  path = path.replace(/\/+$/, "") || "/";

  const singleSeg = path.match(
    /^\/(peliculas?|series?|animes?|doramas?|episodios?)\/([^/?#]+)$/i
  );
  if (singleSeg) {
    let decoded = singleSeg[2];
    try {
      decoded = decodeURIComponent(decoded);
    } catch (_) {}
    return "sl--" + singleSeg[1].toLowerCase() + "--" + decoded;
  }
  return "sl--path--" + encodeURIComponent(path);
}

function inferMediaTypeFromPath(path) {
  const p = String(path || "").toLowerCase();
  if (p.indexOf("/pelicula") !== -1) return "movies";
  if (p.indexOf("/anime") !== -1) return "animes";
  if (p.indexOf("/dorama") !== -1) return "doramas";
  if (p.indexOf("/episodio") !== -1) return "episodes";
  return "tvshows";
}

function getCategoryLabel(mediaType) {
  if (mediaType === "movies") return "Películas";
  if (mediaType === "animes") return "Animes";
  if (mediaType === "doramas") return "Doramas";
  if (mediaType === "episodes") return "Episodio";
  return "Series";
}

function buildSoloPreview(fields) {
  const headers = {
    "User-Agent": SOLOLATINO_USER_AGENT,
    "Referer": SOLOLATINO_SITE + "/",
  };
  const thumb = fields.thumbnail || null;
  const ratingsPct =
    typeof fields.ratingsPositivePercent === "number" ? fields.ratingsPositivePercent : null;

  const unavailableFields = ["previewVideo", "previewVideoHttpHeaders", "maxQuality"];
  if (ratingsPct === null) unavailableFields.push("ratingsPositivePercent");
  if (!thumb) unavailableFields.push("thumbnail");

  return {
    iD: String(fields.iD || ""),
    title: String(fields.title || "SoloLatino"),
    plugin: PLUGIN_CODE_NAME,
    thumbnail: thumb,
    thumbnailHttpHeaders: headers,
    thumbnailBinary: null,
    previewVideo: null,
    previewVideoHttpHeaders: null,
    duration: Number(fields.duration || 0) || 0,
    viewsTotal: Number(fields.viewsTotal || 0) || 0,
    ratingsPositivePercent: ratingsPct,
    maxQuality: null,
    virtualReality: false,
    authorName: String(fields.authorName || "SoloLatino"),
    authorID: String(fields.authorID || "peliculas--catalog"),
    verifiedAuthor: false,
    lastWatched: null,
    addedOn: null,
    unavailableFields: unavailableFields,
    scrapeFailException: null,
  };
}

function buildSoloMetadata(fields) {
  const playbackHeaders = fields.playbackHttpHeaders || {
    "User-Agent": SOLOLATINO_USER_AGENT,
    "Referer": SOLOLATINO_SITE + "/",
  };
  const tags = Array.isArray(fields.tags) ? fields.tags : [];
  const categories = Array.isArray(fields.categories) ? fields.categories : [];
  const seasons = Array.isArray(fields.seasons) ? fields.seasons : [];

  return {
    iD: String(fields.iD || ""),
    plugin: PLUGIN_CODE_NAME,
    mediaType: String(fields.mediaType || "movies"),
    m3u8Uris: fields.m3u8Uris || {},
    playbackHttpHeaders: playbackHeaders,
    title: String(fields.title || "SoloLatino"),
    authorID: String(fields.authorID || "peliculas--catalog"),
    authorName: String(fields.authorName || "SoloLatino"),
    authorAvatar: String(fields.authorAvatar || SOLOLATINO_FALLBACK_ICON),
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
    ratingsPositiveTotal: 0,
    ratingsNegativeTotal: null,
    ratingsTotal: 0,
    rawHtml: String(fields.rawHtml || "").replace(/src=["']data:[^"']*["']/gi, 'src=""'),
    unavailableFields: ["authorSubscriberCount", "ratingsNegativeTotal", "chapters"],
    scrapeFailException: null,
  };
}

async function init() {
  consoleLog("info", "SoloLatino plugin v0.3.3 initialized");
  return true;
}

function getVideoUriFromID(videoID) {
  const parsed = parseSoloLatinoId(videoID);
  if (parsed.kind === "embed69") {
    return "https://embed69.org/f/" + encodeURIComponent(parsed.embedKey);
  }
  return SOLOLATINO_SITE + parsed.path;
}

function getCommentUriFromID(commentID, videoID) {
  if (videoID) {
    return getVideoUriFromID(videoID);
  }
  return getVideoUriFromID(commentID);
}

function getAuthorUriFromID(authorID) {
  const raw = String(authorID || "").trim();
  if (raw.indexOf("show--") === 0) {
    const rest = raw.slice(6);
    try {
      const dec = decodeURIComponent(rest);
      return SOLOLATINO_SITE + (dec.startsWith("/") ? dec : "/" + dec);
    } catch (_) {
      return SOLOLATINO_SITE + (rest.startsWith("/") ? rest : "/" + rest);
    }
  }
  if (raw === "series--catalog" || raw === "tvshows--catalog") return SOLOLATINO_SITE + "/series";
  if (raw === "animes--catalog") return SOLOLATINO_SITE + "/animes";
  if (raw === "doramas--catalog") return SOLOLATINO_SITE + "/doramas";
  if (raw === "cartoons--catalog") {
    return SOLOLATINO_SITE + "/peliculas?genero=animacion&sort=popular";
  }
  if (raw.indexOf("genero--") === 0) {
    return SOLOLATINO_SITE + "/peliculas?genero=" + encodeURIComponent(raw.slice(8));
  }
  return SOLOLATINO_SITE + "/peliculas";
}

// ---------- Balanced HTML Block Extraction Helpers ----------
function extractBlocksByMarker(html, tagName, attrMatchRegex) {
  const source = String(html || "");
  const openTagRegex = new RegExp("<" + tagName + "\\b([^>]*)>", "gi");
  const tagTokenRegex = new RegExp("<(/?)" + tagName + "\\b[^>]*>", "gi");
  const blocks = [];
  let match;

  while ((match = openTagRegex.exec(source)) !== null) {
    const attrs = match[1] || "";
    if (!attrMatchRegex.test(attrs)) continue;

    const startIdx = match.index;
    tagTokenRegex.lastIndex = openTagRegex.lastIndex;
    let depth = 1;
    let endIdx = -1;
    let tok;

    while ((tok = tagTokenRegex.exec(source)) !== null) {
      if (tok[1] === "/") {
        depth--;
        if (depth === 0) {
          endIdx = tok.index + tok[0].length;
          break;
        }
      } else {
        depth++;
      }
    }

    if (endIdx !== -1) {
      blocks.push({
        attrs: attrs,
        html: source.slice(startIdx, endIdx),
      });
      openTagRegex.lastIndex = endIdx;
    }
  }
  return blocks;
}

function getAttr(tagOrHtml, attrName) {
  const re = new RegExp("(?:^|\\s)" + attrName + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i");
  const m = String(tagOrHtml || "").match(re);
  return m ? (m[1] !== undefined ? m[1] : m[2] || "") : "";
}

function parseCardsFromHtml(html) {
  const source = String(html || "");
  const results = [];
  const seen = {};

  const canonUrlKey = function (u) {
    return String(u || "").replace(/\/+$/, "").toLowerCase();
  };

  const extractTitleFromBlock = function (block, fallbackTag) {
    const titleMatch =
      block.match(
        /<(?:p|span|div|a|h1|h2|h3|h4)\b[^>]*\bclass\s*=\s*["'][^"']*card__title[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|span|div|a|h1|h2|h3|h4)>/i
      ) ||
      block.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i);
    const imgTag = block.match(/<img\b[^>]*>/i);
    const linkTag = fallbackTag || (block.match(/<a\b[^>]*>/i) || [""])[0];
    return cleanText(
      (titleMatch && titleMatch[1]) ||
        getAttr(linkTag, "title") ||
        getAttr(linkTag, "aria-label") ||
        (imgTag ? getAttr(imgTag[0], "alt") : "")
    );
  };

  const pushCardBlock = function (block, rawHref, openTag) {
    const href = normalizeAbsoluteUrl(rawHref, SOLOLATINO_SITE);
    const key = canonUrlKey(href);
    if (!href || !key || seen[key]) return;
    if (/\/(?:peliculas?|series?|animes?|doramas?)\/?$/i.test(href)) return;

    const title = extractTitleFromBlock(block, openTag);
    if (!title) return;

    const imgTag = block.match(/<img\b[^>]*>/i);
    const posterRaw = imgTag
      ? getAttr(imgTag[0], "src") ||
        getAttr(imgTag[0], "data-src") ||
        getAttr(imgTag[0], "data-lazy-src")
      : "";
    const poster = normalizeAbsoluteUrl(posterRaw, SOLOLATINO_SITE);

    const yearMatch = block.match(
      /<span\b[^>]*\bclass\s*=\s*["'][^"']*card__year[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
    );
    const yearText = yearMatch ? cleanText(yearMatch[1]) : "";
    const ratingMatch = block.match(
      /<span\b[^>]*\bclass\s*=\s*["'][^"']*card__rating[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
    );
    const ratingNum = ratingMatch ? Number.parseFloat(cleanText(ratingMatch[1])) : 0;

    const mediaType = inferMediaTypeFromPath(href);
    const id = makeSoloLatinoId(href);
    seen[key] = true;

    results.push(
      buildSoloPreview({
        iD: id,
        title: title,
        thumbnail: poster || null,
        duration: 0,
        viewsTotal: 0,
        ratingsPositivePercent:
          ratingNum > 0 ? Math.min(100, Math.round(ratingNum * 10)) : null,
        authorName: yearText
          ? getCategoryLabel(mediaType) + " · " + yearText
          : getCategoryLabel(mediaType),
        authorID:
          mediaType === "movies"
            ? "peliculas--catalog"
            : "show--" + encodeURIComponent(href.replace(/^https?:\/\/[^/]+/i, "")),
      })
    );
  };

  // Primary 1: Laravel Tailwind div.card (exact "card" class token so div.card-grid/card-list containers are NEVER swallowed)
  const exactCardClassRe = /\bclass\s*=\s*["'](?:[^"']*\s)?card(?:\s[^"']*)?["']/i;
  const divCardBlocks = extractBlocksByMarker(source, "div", exactCardClassRe);
  for (let i = 0; i < divCardBlocks.length; i++) {
    const block = divCardBlocks[i].html;
    const linkMatch = block.match(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/i);
    if (!linkMatch || !linkMatch[1]) continue;
    pushCardBlock(block, linkMatch[1], linkMatch[0]);
  }

  // Primary 2: <a class="card" href="..."> layouts used on search/archive grids
  const anchorCardBlocks = extractBlocksByMarker(source, "a", exactCardClassRe);
  for (let i = 0; i < anchorCardBlocks.length; i++) {
    const rawHref = getAttr("<a " + anchorCardBlocks[i].attrs + ">", "href");
    if (!rawHref) continue;
    pushCardBlock(anchorCardBlocks[i].html, rawHref, "<a " + anchorCardBlocks[i].attrs + ">");
  }

  // Fallback 1: DooPlay-style <article> items if encountered on mirror/archive pages
  const articleRegex = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let artMatch;
  while ((artMatch = articleRegex.exec(source)) !== null) {
    const content = artMatch[1];
    const hrefMatch = content.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    const titleMatch =
      content.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i) ||
      content.match(/\balt\s*=\s*["']([^"']+)["']/i);
    const imgMatch =
      content.match(/\bdata-src\s*=\s*["']([^"']+)["']/i) ||
      content.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch || !titleMatch) continue;
    const href = normalizeAbsoluteUrl(hrefMatch[1], SOLOLATINO_SITE);
    const key = canonUrlKey(href);
    const title = cleanText(titleMatch[1]);
    if (!href || !title || seen[key]) continue;
    seen[key] = true;
    const mediaType = inferMediaTypeFromPath(href);
    results.push(
      buildSoloPreview({
        iD: makeSoloLatinoId(href),
        title: title,
        thumbnail: imgMatch ? normalizeAbsoluteUrl(imgMatch[1], SOLOLATINO_SITE) : null,
        duration: 0,
        viewsTotal: 0,
        ratingsPositivePercent: null,
        authorName: getCategoryLabel(mediaType),
        authorID: mediaType === "movies" ? "peliculas--catalog" : mediaType + "--catalog",
      })
    );
  }

  if (results.length > 0) return results;

  // Fallback 2: generic anchor cards pointing directly to /pelicula(s)|/serie(s)|/anime(s)|/dorama(s)/<slug>
  const anchorRegex = /<a\b([^>]*\bhref\s*=\s*["'][^"']*\/(?:peliculas?|series?|animes?|doramas?)\/[^"'#?]+["'][^>]*)>([\s\S]*?)<\/a>/gi;
  let anMatch;
  while ((anMatch = anchorRegex.exec(source)) !== null) {
    const openA = "<a " + anMatch[1] + ">";
    const rawHref = getAttr(openA, "href");
    const href = normalizeAbsoluteUrl(rawHref, SOLOLATINO_SITE);
    const key = canonUrlKey(href);
    if (!href || seen[key]) continue;
    if (/\/(?:peliculas?|series?|animes?|doramas?)\/?$/i.test(href)) continue;
    if (/\/(?:genero|tag|page|buscar|year|anio)\//i.test(href)) continue;

    const body = anMatch[2] || "";
    const imgMatch = body.match(/<img\b[^>]*>/i);
    const title = cleanText(
      getAttr(openA, "title") ||
        getAttr(openA, "aria-label") ||
        (imgMatch ? getAttr(imgMatch[0], "alt") : "") ||
        body
    );
    if (!title || title.length < 2) continue;

    const posterRaw = imgMatch
      ? getAttr(imgMatch[0], "src") ||
        getAttr(imgMatch[0], "data-src") ||
        getAttr(imgMatch[0], "data-lazy-src")
      : "";
    const poster = normalizeAbsoluteUrl(posterRaw, SOLOLATINO_SITE);
    const mediaType = inferMediaTypeFromPath(href);
    seen[key] = true;
    results.push(
      buildSoloPreview({
        iD: makeSoloLatinoId(href),
        title: title,
        thumbnail: poster || null,
        duration: 0,
        viewsTotal: 0,
        ratingsPositivePercent: null,
        authorName: getCategoryLabel(mediaType),
        authorID:
          mediaType === "movies"
            ? "peliculas--catalog"
            : "show--" + encodeURIComponent(href.replace(/^https?:\/\/[^/]+/i, "")),
      })
    );
  }

  return results;
}

function tryDecodeMaybeBase64Url(val) {
  const raw = String(val || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.startsWith("//")) {
    return normalizeAbsoluteUrl(raw, SOLOLATINO_SITE);
  }
  if (/^[A-Za-z0-9+/=]{12,}$/.test(raw) && raw.length % 4 === 0) {
    const decoded = soloBytesToUtf8(soloBase64DecodeBytes(raw)).trim();
    if (/^https?:\/\//i.test(decoded)) return decoded;
  }
  return "";
}

function extractSeasonEpisodeFromContext(pageUrl, title, html) {
  const urlStr = String(pageUrl || "");
  const mUrl =
    urlStr.match(/(?:-|\/)(\d{1,3})x(\d{1,3})(?:[-/?#]|$)/i) ||
    urlStr.match(/temporada[-_](\d{1,3})[-_/]episodio[-_](\d{1,3})/i) ||
    urlStr.match(/s(\d{1,3})e(\d{1,3})/i);
  if (mUrl) {
    return {
      seasonNumber: Number.parseInt(mUrl[1], 10) || 1,
      episodeNumber: Number.parseInt(mUrl[2], 10) || 1,
    };
  }
  const tStr = String(title || "") + " " + String(html || "").slice(0, 6000);
  const mText =
    tStr.match(/\bS(\d{1,3})E(\d{1,3})\b/i) ||
    tStr.match(/\b(\d{1,3})x(\d{1,3})\b/i);
  if (mText) {
    return {
      seasonNumber: Number.parseInt(mText[1], 10) || 1,
      episodeNumber: Number.parseInt(mText[2], 10) || 1,
    };
  }
  return null;
}

function parseDetailHtml(html, pageUrl) {
  const source = String(html || "");
  const h1Match = source.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const w44Img = source.match(/<img\b[^>]*\bclass\s*=\s*["'][^"']*\bw-44\b[^"']*["'][^>]*>/i);
  const ogTitle = source.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);

  const title = cleanText(
    (h1Match && h1Match[1]) ||
      (w44Img ? getAttr(w44Img[0], "alt") : "") ||
      (ogTitle && ogTitle[1]) ||
      ""
  ).replace(/\s*[-|]\s*SoloLatino.*$/i, "");

  const ogImage = source.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  const poster = normalizeAbsoluteUrl(
    (w44Img ? getAttr(w44Img[0], "src") || getAttr(w44Img[0], "data-src") : "") ||
      (ogImage && ogImage[1]) ||
      "",
    SOLOLATINO_SITE
  );

  const bgMatch = source.match(/detail-hero__bg[^>]*style=["'][^"']*url\(['"]?([^'")]+)['"]?\)/i);
  const backdrop = bgMatch ? normalizeAbsoluteUrl(bgMatch[1], SOLOLATINO_SITE) : poster;

  const synopsisMatch =
    source.match(/<p\b[^>]*\bclass\s*=\s*["'][^"']*text-sm[^"']*leading-relaxed[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) ||
    source.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i);
  const description = cleanText(synopsisMatch ? synopsisMatch[1] : "");

  const yearBlock = source.match(/flex\s+flex-wrap\s+items-center\s+gap-4\s+text-sm[^>]*>([\s\S]*?)<\/div>/i);
  let year = 0;
  if (yearBlock) {
    const ym = cleanText(yearBlock[1]).match(/\b(19\d{2}|20\d{2})\b/);
    if (ym) year = Number.parseInt(ym[1], 10);
  }
  if (!year) {
    const slugYear = String(pageUrl || "").match(/-(19\d{2}|20\d{2})(?:\/|$)/);
    if (slugYear) year = Number.parseInt(slugYear[1], 10);
  }

  // Extract IMDb ID & TMDB ID if present anywhere in HTML
  const imdbMatch =
    source.match(/imdb\.com\/title\/(tt\d{6,9})/i) ||
    source.match(/embed69\.org\/f\/(tt\d{6,9})/i) ||
    source.match(/xupalace\.org\/video\/(tt\d{6,9})/i) ||
    source.match(/data-imdb(?:-id)?\s*=\s*["'](tt\d{6,9})["']/i) ||
    source.match(/["']imdb(?:_?id)?["']\s*[:=]\s*["'](tt\d{6,9})["']/i) ||
    source.match(/\b(tt\d{7,8})\b/i);
  const imdbId = imdbMatch ? imdbMatch[1] : "";

  const tmdbMatch =
    source.match(/themoviedb\.org\/(?:movie|tv)\/(\d+)/i) ||
    source.match(/data-tmdb(?:-id)?\s*=\s*["'](\d+)["']/i);
  const tmdbId = tmdbMatch ? tmdbMatch[1] : "";

  const genres = [];
  const seenGenres = {};
  const genreRegex = /<a\b[^>]*\bhref\s*=\s*["'][^"']*\/genero\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let gm;
  while ((gm = genreRegex.exec(source)) !== null) {
    const g = cleanText(gm[1]);
    if (g && !seenGenres[g]) {
      seenGenres[g] = true;
      genres.push(g);
    }
  }

  // Extract dynamic player API endpoints mentioned in inline <script> or HTML attributes
  const discoveredEndpoints = [];
  const seenEpUrls = {};
  const addEndpoint = function (rawPath) {
    const ep = String(rawPath || "").trim();
    if (!ep) return;
    if (/\/api\/player\/?$/i.test(ep)) return;
    const abs = ep.startsWith("http")
      ? ep
      : SOLOLATINO_SITE + (ep.startsWith("/") ? ep : "/" + ep);
    if (!seenEpUrls[abs]) {
      seenEpUrls[abs] = true;
      discoveredEndpoints.push(abs);
    }
  };
  const endpointRegex = /(?:fetch|axios\.post|url\s*[:=]|endpoint\s*[:=]|data-player-endpoint\s*=)\s*\(?\s*["'](\/[^"']*(?:player|embed|video|stream|source|server)[^"']*)["']/gi;
  let epm;
  while ((epm = endpointRegex.exec(source)) !== null) {
    addEndpoint(epm[1]);
  }
  const rawApiMatch = source.match(/["'](\/api\/[a-z0-9_/-]*(?:player|embed|link|server)[a-z0-9_/-]*)["']/gi);
  if (rawApiMatch) {
    for (let i = 0; i < rawApiMatch.length; i++) {
      addEndpoint(rawApiMatch[i].replace(/^["']|["']$/g, ""));
    }
  }

  // Seasons & Episodes: div[data-season-panel] > a.ep-item
  const seasons = [];
  const seasonBlocks = extractBlocksByMarker(source, "div", /\bdata-season-panel\s*=\s*["']\d+["']/i);
  for (let s = 0; s < seasonBlocks.length; s++) {
    const sAttr = getAttr(seasonBlocks[s].attrs, "data-season-panel");
    const seasonNum = Number.parseInt(sAttr, 10) || s + 1;
    const epRegex = /<a\b([^>]*\bep-item\b[^>]*)>([\s\S]*?)<\/a>/gi;
    const episodes = [];
    let em;
    let idx = 0;
    while ((em = epRegex.exec(seasonBlocks[s].html)) !== null) {
      idx++;
      const epAttrs = em[1];
      const epBody = em[2];
      const epHref = normalizeAbsoluteUrl(getAttr(epAttrs, "href"), SOLOLATINO_SITE);
      if (!epHref) continue;

      const epNumMatch = epBody.match(/<p\b[^>]*\bep-num\b[^>]*>([\s\S]*?)<\/p>/i);
      const epNumClean = epNumMatch ? cleanText(epNumMatch[1]).replace(/^e/i, "") : "";
      const epNum = Number.parseInt(epNumClean, 10) || idx;

      const epTitleMatch = epBody.match(
        /<p\b[^>]*\bclass\s*=\s*["'][^"']*font-semibold[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
      );
      const epTitle = cleanText((epTitleMatch && epTitleMatch[1]) || "Episodio " + epNum);
      const epImgTag = epBody.match(/<img\b[^>]*>/i);
      const epThumb = epImgTag
        ? normalizeAbsoluteUrl(
            getAttr(epImgTag[0], "src") || getAttr(epImgTag[0], "data-src"),
            SOLOLATINO_SITE
          )
        : poster;

      episodes.push({
        iD: makeSoloLatinoId(epHref),
        postId: idx,
        slug: epHref.replace(/^https?:\/\/[^/]+/i, ""),
        seasonNumber: seasonNum,
        episodeNumber: epNum,
        title: epTitle,
        overview: "",
        duration: 0,
        thumbnail: epThumb || poster || SOLOLATINO_FALLBACK_ICON,
      });
    }

    if (episodes.length > 0) {
      episodes.sort(function (a, b) {
        return a.episodeNumber - b.episodeNumber;
      });
      seasons.push({
        seasonNumber: seasonNum,
        episodeCount: episodes.length,
        episodes: episodes,
      });
    }
  }
  seasons.sort(function (a, b) {
    return a.seasonNumber - b.seasonNumber;
  });

  // Server buttons: button.server-btn[data-player-token] OR direct inline URLs
  const serverButtons = [];
  const directEmbedUrls = [];
  const seenDirectUrls = {};
  const pushDirectUrl = function (u, label) {
    const clean = String(u || "").trim();
    if (
      !clean ||
      !/^https?:\/\//i.test(clean) ||
      isIgnoredAdOrTrackingUrl(clean) ||
      clean.indexOf("facebook.com") !== -1 ||
      clean.indexOf("twitter.com") !== -1 ||
      clean.indexOf("disqus.com") !== -1 ||
      clean.indexOf("youtube.com") !== -1 ||
      clean.indexOf("youtu.be") !== -1 ||
      clean.indexOf("cloudflare") !== -1 ||
      seenDirectUrls[clean]
    ) {
      return;
    }
    seenDirectUrls[clean] = true;
    directEmbedUrls.push({ url: clean, label: label || "Directo" });
  };

  const btnRegex = /<button\b([^>]*\bserver-btn\b[^>]*)>([\s\S]*?)<\/button>/gi;
  let bm;
  while ((bm = btnRegex.exec(source)) !== null) {
    const attrs = bm[1];
    const label = cleanText(bm[2]) || getAttr(attrs, "data-server") || "Servidor";
    const lang = getAttr(attrs, "data-lang") || "";
    const directAttr =
      getAttr(attrs, "data-url") ||
      getAttr(attrs, "data-embed") ||
      getAttr(attrs, "data-src") ||
      getAttr(attrs, "data-iframe") ||
      getAttr(attrs, "data-link");
    const onclickAttr = getAttr(attrs, "onclick");
    const decodedDirect = tryDecodeMaybeBase64Url(directAttr);
    if (decodedDirect) {
      pushDirectUrl(decodedDirect, lang ? label + " (" + lang + ")" : label);
    } else if (onclickAttr) {
      const om = onclickAttr.match(/https?:\/\/[^'"\s)]+/i);
      if (om) pushDirectUrl(om[0], lang ? label + " (" + lang + ")" : label);
    }

    const token =
      getAttr(attrs, "data-player-token") ||
      getAttr(attrs, "data-token") ||
      getAttr(attrs, "data-player");
    if (token) {
      const tokenUrl = tryDecodeMaybeBase64Url(token);
      if (tokenUrl) {
        pushDirectUrl(tokenUrl, lang ? label + " (" + lang + ")" : label);
      } else {
        serverButtons.push({ token: token, label: label, lang: lang });
      }
    }
  }

  // Direct iframes already embedded on page
  const iframeRegex = /<iframe\b([^>]*)>/gi;
  let im;
  while ((im = iframeRegex.exec(source)) !== null) {
    const src = normalizeAbsoluteUrl(
      getAttr(im[1], "src") || getAttr(im[1], "data-src"),
      SOLOLATINO_SITE
    );
    pushDirectUrl(src, "Iframe");
  }

  // Known embed aggregator/host links already embedded in HTML or inline scripts
  const inlineEmbedRe =
    /https?:\/\/(?:www\.)?(?:embed69\.org\/f\/|xupalace\.org\/video\/|pelisserieshoy\.com\/|vidhigh-(?:player|embed|stream)\.com\/|filesunny-play\.com\/|vidhidepro\.com\/|vibuxer\.com\/|streamwish\.[a-z]+\/|filemoon\.[a-z]+\/|voe\.sx\/)[^\s"'\\<>]+/gi;
  let iem;
  while ((iem = inlineEmbedRe.exec(source)) !== null) {
    pushDirectUrl(iem[0].replace(/\\/g, ""), "Embebido");
  }

  // Recommendations: div[id*="scroll-related"]
  let recommendations = [];
  const relIdx = source.indexOf("scroll-related");
  if (relIdx !== -1) {
    recommendations = parseCardsFromHtml(source.slice(relIdx, relIdx + 30000));
  }

  return {
    url: pageUrl,
    title: title,
    poster: poster,
    backdrop: backdrop,
    description: description,
    year: year,
    imdbId: imdbId,
    tmdbId: tmdbId,
    seasonEp: extractSeasonEpisodeFromContext(pageUrl, title, source),
    genres: genres,
    seasons: seasons,
    serverButtons: serverButtons,
    directEmbedUrls: directEmbedUrls,
    discoveredEndpoints: discoveredEndpoints,
    recommendations: recommendations,
  };
}

// ---------- IMDb Suggestion Fallback (Public JSON CDN, no key required) ----------
async function lookupImdbIdByTitle(rawTitle, year, preferSeries) {
  const clean = foldAccents(
    String(rawTitle || "")
      .replace(/\([^)]*\)/g, " ")
      .replace(/·\s*S\d+E\d+.*$/i, "")
      .replace(/\b(?:temporada|season)\s*\d+.*$/i, "")
      .replace(/\s+/g, " ")
      .trim()
  );
  if (!clean) return "";

  const normalizedTarget = clean.replace(/[^a-z0-9]+/g, "");
  const slug = clean
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!slug) return "";

  const firstChar = slug.charAt(0).toLowerCase();
  const qPrefix = /^[a-z0-9]$/.test(firstChar) ? firstChar : "a";
  const queries = [slug];
  if (year && Number(year) > 1900) {
    queries.unshift(slug + "_" + year);
  }

  for (let qi = 0; qi < queries.length; qi++) {
    const url =
      "https://v3.sg.media-imdb.com/suggestion/" +
      qPrefix +
      "/" +
      encodeURIComponent(queries[qi]) +
      ".json";
    const res = await soloRequest(url, {
      "Accept": "application/json",
    });
    if (getStatusCode(res) !== 200 || !res.body) continue;
    const json = safeJsonParse(res.body);
    const items = json && Array.isArray(json.d) ? json.d : [];
    if (items.length === 0) continue;

    // Score best candidate
    let bestId = "";
    let bestScore = -1;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !item.id || String(item.id).indexOf("tt") !== 0) continue;
      const qid = String(item.qid || item.q || "").toLowerCase();
      if (qid.indexOf("videogame") !== -1) continue;

      let score = 0;
      const candNorm = foldAccents(item.l || "").replace(/[^a-z0-9]+/g, "");
      if (candNorm === normalizedTarget) score += 50;
      else if (candNorm.indexOf(normalizedTarget) !== -1 || normalizedTarget.indexOf(candNorm) !== -1) {
        score += 20;
      }
      if (preferSeries && (qid.indexOf("series") !== -1 || qid.indexOf("tv") !== -1)) {
        score += 25;
      } else if (!preferSeries && qid.indexOf("movie") !== -1) {
        score += 25;
      }
      if (year && item.y && Math.abs(Number(item.y) - Number(year)) <= 1) {
        score += 30;
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = String(item.id);
      }
    }
    if (bestId && bestScore >= 20) {
      return bestId;
    }
  }
  return "";
}

async function lookupImdbRawItems(rawQuery) {
  const clean = foldAccents(String(rawQuery || "").trim());
  if (!clean) return [];
  const slug = clean
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!slug) return [];

  const firstChar = slug.charAt(0).toLowerCase();
  const qPrefix = /^[a-z0-9]$/.test(firstChar) ? firstChar : "a";
  const url =
    "https://v3.sg.media-imdb.com/suggestion/" +
    qPrefix +
    "/" +
    encodeURIComponent(slug) +
    ".json";

  const res = await soloRequest(url, { "Accept": "application/json" });
  if (getStatusCode(res) !== 200 || !res.body) return [];
  const json = safeJsonParse(res.body);
  const items = json && Array.isArray(json.d) ? json.d : [];
  return items.filter(function (item) {
    if (!item || !item.id || String(item.id).indexOf("tt") !== 0 || !item.l) return false;
    const qid = String(item.qid || item.q || "").toLowerCase();
    return qid.indexOf("videogame") === -1;
  });
}

function buildImdbSuggestionsFromRaw(items, rawQuery) {
  const previews = [];
  const list = Array.isArray(items) ? items : [];
  for (let i = 0; i < list.length && previews.length < 16; i++) {
    const item = list[i];
    if (!item || !item.id || !item.l) continue;
    const qid = String(item.qid || item.q || "").toLowerCase();
    const isSeries = qid.indexOf("series") !== -1 || qid.indexOf("tv") !== -1;
    const embedKey = isSeries ? String(item.id) + "-1x1" : String(item.id);
    const poster = item.i && item.i.imageUrl ? String(item.i.imageUrl) : null;
    const yearStr = item.y ? " · " + String(item.y) : "";

    previews.push(
      buildSoloPreview({
        iD: "embed69--" + embedKey,
        title: cleanText(item.l) + (isSeries ? " (S01E01)" : ""),
        thumbnail: poster,
        duration: 0,
        viewsTotal: 0,
        ratingsPositivePercent: null,
        authorName: (isSeries ? "Series" : "Películas") + yearStr,
        authorID: isSeries ? "series--catalog" : "peliculas--catalog",
      })
    );
  }
  return previews;
}

async function lookupImdbSuggestionsForSearch(rawQuery) {
  const items = await lookupImdbRawItems(rawQuery);
  return buildImdbSuggestionsFromRaw(items, rawQuery);
}

function buildImdbFallbackTargets(imdbId, seasonEp) {
  const id = String(imdbId || "").trim();
  if (!/^tt\d{6,9}$/i.test(id)) return [];
  if (seasonEp && seasonEp.seasonNumber && seasonEp.episodeNumber) {
    const s = seasonEp.seasonNumber;
    const e = seasonEp.episodeNumber;
    return [
      {
        label: "Embed69 IMDb (" + id + " " + s + "x" + e + ")",
        url: "https://embed69.org/f/" + id + "-" + s + "x" + e,
        type: "iframe",
      },
      {
        label: "Embed69 IMDb (" + id + " " + s + "x" + pad2(e) + ")",
        url: "https://embed69.org/f/" + id + "-" + s + "x" + pad2(e),
        type: "iframe",
      },
      {
        label: "Xupalace IMDb (" + id + " " + s + "x" + e + ")",
        url: "https://xupalace.org/video/" + id + "-" + s + "x" + e,
        type: "iframe",
      },
    ];
  }
  return [
    {
      label: "Embed69 IMDb (" + id + ")",
      url: "https://embed69.org/f/" + id,
      type: "iframe",
    },
    {
      label: "Xupalace IMDb (" + id + ")",
      url: "https://xupalace.org/video/" + id,
      type: "iframe",
    },
  ];
}

// ---------- Stream & Embed Extractors (Embed69 / Xupalace / StreamWish / Filemoon / VOE) ----------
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
    .replace(/^https:\/\/uqload\.io/i, "https://uqload.com")
    .replace(/^https:\/\/do7go\.com/i, "https://dood.la")
    .replace(/^https:\/\/d000d\.com/i, "https://dood.la")
    .replace(/^https:\/\/ds2play\.com/i, "https://dood.la");
}

function unpackDeanEdwards(packedHtml) {
  const match = String(packedHtml || "").match(
    /eval\(function\(p,a,c,k,e,[rd]\)\{[\s\S]*?\}\s*\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/
  );
  if (!match) return "";
  let p = match[1];
  const radix = Number.parseInt(match[2], 10) || 36;
  const dict = match[4].split("|");

  const toBase = function (num, b) {
    const chars = "0123456789abcdefghijklmnopqrstuvwxyz";
    let out = "";
    let n = num;
    if (n === 0) return "0";
    while (n > 0) {
      out = chars[n % b] + out;
      n = Math.floor(n / b);
    }
    return out || "0";
  };

  p = p.replace(/\b\w+\b/g, function (word) {
    const idx = Number.parseInt(word, radix);
    if (!Number.isNaN(idx) && idx >= 0 && idx < dict.length && dict[idx]) {
      return dict[idx];
    }
    return !Number.isNaN(idx) ? toBase(idx, radix) : word;
  });
  return p;
}

function parseMasterM3u8Variants(m3u8Text, masterUrl) {
  const streams = {};
  const lines = String(m3u8Text || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF") === 0) {
      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
      const nextLine = (lines[i + 1] || "").trim();
      if (nextLine && nextLine.indexOf("#") !== 0) {
        const quality = resMatch ? resMatch[1] : "720";
        const absUrl = resolveRelativeUrl(nextLine, masterUrl);
        if (absUrl && !streams[quality]) {
          streams[quality] = absUrl;
        }
      }
    }
  }
  return streams;
}

function isIgnoredAdOrTrackingUrl(rawUrl) {
  const u = String(rawUrl || "").trim();
  if (!u) return true;
  return /(?:latgw\.fun|agithethe\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.|exoclick\.com|juicyads\.com|trafficjunky\.net|popads\.net|popcash\.net)|(?:\.xml|\.png|\.jpe?g|\.gif|\.webp)(?:$|\?)/i.test(
    u
  );
}

async function verifyAndBuildHlsStreams(m3u8Url, playbackHeaders) {
  const masterRes = await soloRequest(m3u8Url, playbackHeaders);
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

    const checks = await Promise.all(
      vKeys.map(function (q) {
        return soloRequest(variants[q], playbackHeaders).then(function (vRes) {
          const ok =
            getStatusCode(vRes) === 200 &&
            Boolean(vRes.body) &&
            vRes.body.indexOf("#EXTM3U") !== -1;
          return { q: q, url: variants[q], ok: ok };
        });
      })
    );

    const verified = {};
    let bestVerifiedQ = "";
    let bestVerifiedNum = -1;
    for (let i = 0; i < checks.length; i++) {
      if (checks[i].ok) {
        verified[checks[i].q] = checks[i].url;
        const qNum = Number.parseInt(checks[i].q, 10) || 0;
        if (qNum >= bestVerifiedNum) {
          bestVerifiedNum = qNum;
          bestVerifiedQ = checks[i].q;
        }
      }
    }
    if (Object.keys(verified).length === 0) return null;

    // When HLS uses separate #EXT-X-MEDIA TYPE=AUDIO playlists (e.g. VidHigh master.txt),
    // returning the sub-playlist drops audio completely. Preserve the master URL instead.
    if (/#EXT-X-MEDIA:[^\r\n]*TYPE\s*=\s*AUDIO/i.test(body)) {
      const masterOut = {};
      masterOut[bestVerifiedQ || "720"] = m3u8Url;
      return masterOut;
    }

    return verified;
  }

  if (body.indexOf("#EXTINF") !== -1) {
    const tierMatch = m3u8Url.match(/_,([a-z,]+),\.urlset/);
    const q = tierMatch && tierMatch[1].indexOf("x") !== -1 ? "1080" : "720";
    const single = {};
    single[q] = m3u8Url;
    return single;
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
    const decoded1 = soloBytesToUtf8(soloBase64DecodeBytes(txt));
    if (!decoded1) return null;
    let step4 = "";
    for (let i = 0; i < decoded1.length; i++) {
      step4 += String.fromCharCode((decoded1.charCodeAt(i) - 3 + 256) % 256);
    }
    const rev = step4.split("").reverse().join("");
    return safeJsonParse(soloBytesToUtf8(soloBase64DecodeBytes(rev)));
  } catch (_) {
    return null;
  }
}

const VIDHIGH_AES_KEY_BYTES = soloHexToBytes("1d54a1d53c1d56e1d6811d53c1d6831d");
const VIDHIGH_AES_IV_BYTES = soloHexToBytes("1f5101f5dd1f5111f6aa1f6e126a1766");

async function resolveViteTrackingPlayer(targetUrl, html) {
  const isViteHost =
    /vidhigh-(?:player|embed|stream)\.com|filesunny-play\.com/i.test(targetUrl) ||
    (html && (html.indexOf("__PRV_AH") !== -1 || html.indexOf("/api/stream") !== -1));
  if (!isViteHost) return null;

  const parsed = safeParseUrl(targetUrl);
  const pathParts = String(parsed.pathname || "").split("/").filter(Boolean);
  const slug = pathParts.length > 0 ? pathParts[pathParts.length - 1] : "";
  if (!slug) return null;

  const originMatch = String(targetUrl || "").match(/^(https?:\/\/[^/]+)/i);
  const primaryOrigin = originMatch ? originMatch[1] : "";
  if (!primaryOrigin) return null;

  const originsToTry = [primaryOrigin];
  if (html && html.indexOf("__PRV_AH") !== -1) {
    const ahMatch = html.match(/__PRV_AH\s*=\s*(\{[\s\S]*?\})\s*;/);
    const ahObj = ahMatch ? safeJsonParse(ahMatch[1]) : null;
    if (ahObj && Array.isArray(ahObj.h)) {
      for (let i = 0; i < ahObj.h.length; i++) {
        const h = String(ahObj.h[i] || "").trim();
        if (h && /^[a-z0-9.-]+$/i.test(h)) {
          const altOrigin = "https://" + h;
          if (originsToTry.indexOf(altOrigin) === -1) originsToTry.push(altOrigin);
        }
      }
    }
  }

  const pvParam = parsed.params && parsed.params.pv ? "&pv=" + encodeURIComponent(parsed.params.pv) : "";
  const encSlug = soloEncryptAes128CbcHex(slug, VIDHIGH_AES_KEY_BYTES, VIDHIGH_AES_IV_BYTES);
  if (!encSlug) return null;

  for (let i = 0; i < originsToTry.length; i++) {
    const origin = originsToTry[i];
    const trackUrl =
      origin + "/api/stream/tracking?c=" + encSlug + pvParam + "&transport=body";
    const trackRes = await soloRequest(trackUrl, {
      "Referer": targetUrl,
      "Origin": origin,
      "Accept": "application/json, text/plain, */*",
    });
    const code = getStatusCode(trackRes);
    if (code !== 200 && code !== 204) continue;

    let encPayload = soloGetHeader(trackRes.headers, "x-tracking");
    if (!encPayload && trackRes.body) {
      const jsonBody = safeJsonParse(trackRes.body);
      if (jsonBody && jsonBody.tracking) encPayload = String(jsonBody.tracking);
      else if (/^[0-9a-fA-F]{32,}$/.test(trackRes.body.trim())) encPayload = trackRes.body.trim();
    }
    if (!encPayload) continue;

    const decText = soloDecryptAes128CbcHex(encPayload, VIDHIGH_AES_KEY_BYTES, VIDHIGH_AES_IV_BYTES);
    const payload = safeJsonParse(decText);
    if (!payload) continue;

    const streamObj = payload.stream || payload;
    const hlsCandidates = [];
    if (streamObj.hls) hlsCandidates.push(String(streamObj.hls));
    if (streamObj.file) hlsCandidates.push(String(streamObj.file));
    if (Array.isArray(streamObj.sources)) {
      for (let s = 0; s < streamObj.sources.length; s++) {
        if (streamObj.sources[s] && streamObj.sources[s].file) {
          hlsCandidates.push(String(streamObj.sources[s].file));
        }
      }
    }

    for (let uIdx = 0; uIdx < hlsCandidates.length; uIdx++) {
      let streamUrl = hlsCandidates[uIdx].replace(/\\/g, "").trim();
      if (streamUrl.startsWith("/")) streamUrl = origin + streamUrl;
      if (!/^https?:\/\//i.test(streamUrl)) continue;
      const playbackHeaders = {
        "User-Agent": SOLOLATINO_USER_AGENT,
        "Referer": origin + "/",
        "Origin": origin,
      };
      const verified = await verifyAndBuildHlsStreams(streamUrl, playbackHeaders);
      if (verified) {
        return {
          ok: true,
          host: origin,
          streams: verified,
          playbackHeaders: playbackHeaders,
        };
      }
    }
  }
  return null;
}

async function resolveSingleHostEmbed(rawEmbedUrl, refererUrl) {
  if (isIgnoredAdOrTrackingUrl(rawEmbedUrl)) return { ok: false };
  const candidates = [];
  const normalized = normalizeRotatedHost(rawEmbedUrl);
  // Try compatible normalized StreamWish/Filemoon/Dood mirrors first, otherwise try original URL directly
  if (normalized && normalized !== rawEmbedUrl) {
    candidates.push(normalized);
  }
  candidates.push(rawEmbedUrl);

  for (let c = 0; c < candidates.length; c++) {
    const targetUrl = candidates[c];
    if (isIgnoredAdOrTrackingUrl(targetUrl)) continue;
    const originMatch = targetUrl.match(/^(https?:\/\/[^/]+)/i);
    const origin = originMatch ? originMatch[1] : "https://embed69.org";

    const res = await soloRequest(targetUrl, {
      "Referer": refererUrl || "https://embed69.org/",
    });
    if (getStatusCode(res) !== 200 || !res.body) continue;

    const html = res.body;

    // 0. Check Vite encrypted /api/stream/tracking hosts (VidHigh / FileSunny)
    const viteResolved = await resolveViteTrackingPlayer(targetUrl, html);
    if (viteResolved && viteResolved.ok) {
      return viteResolved;
    }

    // 1. Check packed Dean Edwards JS (StreamWish / Vibuxer / Filemoon / EarnVids)
    const evalIdx = html.indexOf("eval(function(p,a,c,k,e,");
    if (evalIdx !== -1) {
      const unpacked = unpackDeanEdwards(html.slice(evalIdx));
      if (unpacked) {
        const urlCandidates = [];
        const hls2 = unpacked.match(/"hls2"\s*:\s*"([^"]+)"/);
        const hls4 = unpacked.match(/"hls4"\s*:\s*"([^"]+)"/);
        const hls3 = unpacked.match(/"hls3"\s*:\s*"([^"]+)"/);
        const fileM = unpacked.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i);
        const directM3u8 = unpacked.match(/https?:\/\/[^\s"'\\<>]+\.m3u8[^\s"'\\<>]*/i);

        // Prefer hls2 (signed 36h CDN) first, then hls4 (/stream proxy), then file/direct, then hls3 (.txt)
        if (hls2 && hls2[1]) urlCandidates.push(hls2[1]);
        if (hls4 && hls4[1]) urlCandidates.push(hls4[1]);
        if (fileM && fileM[1]) urlCandidates.push(fileM[1]);
        if (directM3u8 && directM3u8[0]) urlCandidates.push(directM3u8[0]);
        if (hls3 && hls3[1]) urlCandidates.push(hls3[1]);

        const seenCandUrls = {};
        for (let uIdx = 0; uIdx < urlCandidates.length; uIdx++) {
          let m3u8Url = urlCandidates[uIdx].replace(/\\/g, "");
          if (m3u8Url.startsWith("/")) {
            m3u8Url = origin + m3u8Url;
          }
          if (!/^https?:\/\//i.test(m3u8Url) || seenCandUrls[m3u8Url]) continue;
          seenCandUrls[m3u8Url] = true;

          const playbackHeaders = {
            "User-Agent": SOLOLATINO_USER_AGENT,
            "Referer": origin + "/",
            "Origin": origin,
          };
          const verifiedStreams = await verifyAndBuildHlsStreams(m3u8Url, playbackHeaders);
          if (verifiedStreams) {
            return {
              ok: true,
              host: origin,
              streams: verifiedStreams,
              playbackHeaders: playbackHeaders,
            };
          }
        }
      }
    }

    // 2. VOE encrypted JSON block
    const voeMatch =
      html.match(/MKGMa="([^"]+)"/) ||
      html.match(/<script[^>]*type=["']application\/json["'][^>]*>\["([^"]+)"\]<\/script>/i);
    const lutsMatch = html.match(/var\s+_[0-9a-zA-Z]+\s*=\s*(\[[^\]]+\])/);
    if (voeMatch && lutsMatch) {
      const decoded = voeDecodePayload(voeMatch[1], lutsMatch[1]);
      if (decoded && (decoded.source || decoded.direct_access_url)) {
        const streamUrl = decoded.source || decoded.direct_access_url;
        return {
          ok: true,
          host: origin,
          streams: { "720": streamUrl },
          playbackHeaders: {
            "User-Agent": SOLOLATINO_USER_AGENT,
            "Referer": origin + "/",
          },
        };
      }
    }

    // 3. Direct m3u8/mp4 URL in HTML (verified for m3u8)
    const rawM3u8 = html.match(/https?:\/\/[^\s"'\\<>]+\.m3u8[^\s"'\\<>]*/i);
    if (rawM3u8 && rawM3u8[0]) {
      const cleanM3u8 = rawM3u8[0].replace(/\\/g, "");
      const hdrs = {
        "User-Agent": SOLOLATINO_USER_AGENT,
        "Referer": origin + "/",
      };
      const verifiedDirect = await verifyAndBuildHlsStreams(cleanM3u8, hdrs);
      if (verifiedDirect) {
        return {
          ok: true,
          host: origin,
          streams: verifiedDirect,
          playbackHeaders: hdrs,
        };
      }
    }
    const rawMp4 = html.match(/https?:\/\/[^\s"'\\<>]+\.mp4(?:\?[^\s"'\\<>]*)?/i);
    if (rawMp4 && rawMp4[0]) {
      return {
        ok: true,
        host: origin,
        streams: { "720": rawMp4[0].replace(/\\/g, "") },
        playbackHeaders: {
          "User-Agent": SOLOLATINO_USER_AGENT,
          "Referer": origin + "/",
        },
      };
    }
  }

  return { ok: false };
}

function deriveEmbed69KeyBytes(html) {
  const linkChall = html.match(/const\s+LINK_CHALLENGE\s*=\s*['"]([^'"]+)['"]/);
  const linkSalt = html.match(/const\s+LINK_SALT\s*=\s*['"]([^'"]+)['"]/);
  if (linkChall && linkSalt) {
    return soloSha256Bytes(linkChall[1] + linkSalt[1]);
  }

  const powChall = html.match(/const\s+POW_CHALLENGE\s*=\s*['"]([^'"]+)['"]/);
  const powDiff = html.match(/const\s+POW_DIFFICULTY\s*=\s*(\d+)/);
  const powSalt = html.match(/const\s+POW_SALT\s*=\s*['"]([^'"]+)['"]/);
  if (powChall && powDiff && powSalt) {
    const difficulty = Math.min(5, Number.parseInt(powDiff[1], 10) || 3);
    let prefix = "";
    for (let i = 0; i < difficulty; i++) prefix += "0";
    for (let nonce = 0; nonce < 250000; nonce++) {
      const hex = soloSha256Hex(powChall[1] + String(nonce));
      if (hex.indexOf(prefix) === 0) {
        return soloSha256Bytes(powChall[1] + String(nonce) + powSalt[1]);
      }
    }
  }
  return null;
}

async function resolveEmbed69FromHtml(html, embedUrl) {
  const dataLinkMatch = String(html || "").match(/let\s+dataLink\s*=\s*(\[[\s\S]*?\]);/);
  if (!dataLinkMatch) {
    const iframeMatch = String(html || "").match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframeMatch && iframeMatch[1]) {
      const single = await resolveSingleHostEmbed(iframeMatch[1], embedUrl);
      if (single.ok) {
        return {
          m3u8Uris: single.streams,
          playbackHeaders: single.playbackHeaders,
          serverNotes: ["Iframe (" + single.host + ")"],
        };
      }
    }
    return { m3u8Uris: {}, playbackHeaders: null, serverNotes: [] };
  }

  const keyBytes = deriveEmbed69KeyBytes(html);
  const dataLink = safeJsonParse(dataLinkMatch[1]);
  if (!keyBytes || !Array.isArray(dataLink)) {
    return { m3u8Uris: {}, playbackHeaders: null, serverNotes: [] };
  }

  // Order languages: LAT -> ESP -> SUB -> others
  const langOrder = { LAT: 0, ESP: 1, SUB: 2 };
  const sortedLangs = dataLink.slice().sort(function (a, b) {
    const la = String((a && a.video_language) || "");
    const lb = String((b && b.video_language) || "");
    const oa = typeof langOrder[la] === "number" ? langOrder[la] : 9;
    const ob = typeof langOrder[lb] === "number" ? langOrder[lb] : 9;
    return oa - ob;
  });

  const decryptedList = [];
  const serverNotes = [];
  for (let l = 0; l < sortedLangs.length; l++) {
    const langGroup = sortedLangs[l];
    const langCode = String(langGroup.video_language || "LAT");
    const embeds = Array.isArray(langGroup.sortedEmbeds) ? langGroup.sortedEmbeds : [];
    for (let e = 0; e < embeds.length; e++) {
      const srv = embeds[e];
      if (!srv || !srv.link) continue;
      const plainUrl = soloDecryptAesCbcBase64(srv.link, keyBytes);
      if (!plainUrl || !/^https?:\/\//i.test(plainUrl)) continue;
      const srvName = String(srv.servername || "server");
      serverNotes.push("[" + langCode + "] " + srvName + ": " + plainUrl);
      // Prioritize VidHigh / FileSunny / StreamWish / Vibuxer first, then Filemoon / Lulu, then VOE
      const priority =
        /vidhigh|filesunny|hglink|vibuxer|streamwish|strwish|swdyu|cybervynx|dumbalag/i.test(plainUrl)
          ? 0
          : /filemoon|lulu/i.test(plainUrl)
          ? 1
          : /voe\.sx/i.test(plainUrl)
          ? 2
          : 3;
      decryptedList.push({
        langCode: langCode,
        srvName: srvName,
        url: plainUrl,
        priority: priority,
      });
    }
  }

  decryptedList.sort(function (a, b) {
    return a.priority - b.priority;
  });

  const m3u8Uris = {};
  let playbackHeaders = null;

  for (let i = 0; i < decryptedList.length && Object.keys(m3u8Uris).length === 0; i++) {
    const target = decryptedList[i];
    const attempt = await resolveSingleHostEmbed(target.url, embedUrl);
    if (attempt.ok && attempt.streams) {
      const sKeys = Object.keys(attempt.streams);
      for (let k = 0; k < sKeys.length; k++) {
        m3u8Uris[sKeys[k]] = attempt.streams[sKeys[k]];
      }
      playbackHeaders = attempt.playbackHeaders;
      consoleLog(
        "info",
        "Embed69 [" + target.langCode + " · " + target.srvName + "] resolvio " + sKeys.length + " stream(s)"
      );
      break;
    }
  }

  return { m3u8Uris: m3u8Uris, playbackHeaders: playbackHeaders, serverNotes: serverNotes };
}

async function resolveEmbed69Page(embedUrl, refererUrl) {
  const res = await soloRequest(embedUrl, {
    "Referer": refererUrl || SOLOLATINO_SITE + "/",
  });
  if (getStatusCode(res) !== 200 || !res.body) {
    return { m3u8Uris: {}, playbackHeaders: null, serverNotes: [] };
  }
  return resolveEmbed69FromHtml(res.body, embedUrl);
}

async function resolvePlayerTargets(targets, pageUrl) {
  const m3u8Uris = {};
  let playbackHeaders = {
    "User-Agent": SOLOLATINO_USER_AGENT,
    "Referer": SOLOLATINO_SITE + "/",
  };
  const serverNotes = [];

  for (let i = 0; i < targets.length && Object.keys(m3u8Uris).length === 0; i++) {
    const t = targets[i];
    if (!t || !t.url) continue;
    const url = String(t.url).trim();
    if (isIgnoredAdOrTrackingUrl(url)) continue;
    const label = t.label ? String(t.label) : "Servidor";

    if (/\.mp4($|\?)/i.test(url) || /\.m3u8($|\?)/i.test(url) || t.type === "mp4") {
      serverNotes.push(label + " (Directo): " + url);
      if (/\.m3u8($|\?)/i.test(url)) {
        const verified = await verifyAndBuildHlsStreams(url, playbackHeaders);
        if (verified) Object.assign(m3u8Uris, verified);
      } else {
        m3u8Uris["1080"] = url;
      }
      continue;
    }

    if (/xupalace\.org\/video/i.test(url)) {
      serverNotes.push(label + " (Xupalace): " + url);
      const xRes = await soloRequest(url, { "Referer": pageUrl || SOLOLATINO_SITE + "/" });
      if (getStatusCode(xRes) === 200 && xRes.body) {
        // Strictly match go_to_player(...) and ignore go_to_playerVast(...) VAST ad loaders
        const goRegex = /\bgo_to_player\s*\(\s*['"]([^'"]+)['"]/gi;
        const innerUrls = [];
        let gm;
        while ((gm = goRegex.exec(xRes.body)) !== null) {
          const candUrl = String(gm[1] || "").trim();
          if (!candUrl || isIgnoredAdOrTrackingUrl(candUrl)) continue;
          innerUrls.push(candUrl);
          serverNotes.push("  -> " + candUrl);
        }

        // Prioritize VidHigh / FileSunny / StreamWish / Vibuxer / Embed69
        innerUrls.sort(function (a, b) {
          const score = function (u) {
            if (/vidhigh|filesunny|vibuxer|hglink|streamwish|swdyu|cybervynx|strwish/i.test(u)) return 0;
            if (/embed69|pelisserieshoy/i.test(u)) return 1;
            if (/filemoon|lulu/i.test(u)) return 2;
            return 3;
          };
          return score(a) - score(b);
        });
        for (let k = 0; k < innerUrls.length && Object.keys(m3u8Uris).length === 0; k++) {
          const innerUrl = innerUrls[k];
          if (/embed69\.org|pelisserieshoy\.com/i.test(innerUrl)) {
            const e69 = await resolveEmbed69Page(innerUrl, url);
            if (Object.keys(e69.m3u8Uris).length > 0) {
              Object.assign(m3u8Uris, e69.m3u8Uris);
              if (e69.playbackHeaders) playbackHeaders = e69.playbackHeaders;
            }
          } else {
            const attempt = await resolveSingleHostEmbed(innerUrl, url);
            if (attempt.ok && attempt.streams) {
              Object.assign(m3u8Uris, attempt.streams);
              if (attempt.playbackHeaders) playbackHeaders = attempt.playbackHeaders;
            }
          }
        }

        // Always evaluate dataLink when inner go_to_player URLs yielded no streams
        if (Object.keys(m3u8Uris).length === 0 && xRes.body.indexOf("dataLink") !== -1) {
          const e69 = await resolveEmbed69FromHtml(xRes.body, url);
          if (e69.serverNotes.length > 0) {
            Array.prototype.push.apply(serverNotes, e69.serverNotes);
          }
          if (Object.keys(e69.m3u8Uris).length > 0) {
            Object.assign(m3u8Uris, e69.m3u8Uris);
            if (e69.playbackHeaders) playbackHeaders = e69.playbackHeaders;
          }
        }
      }
      continue;
    }

    if (/embed69\.org|pelisserieshoy\.com/i.test(url)) {
      serverNotes.push(label + " (Embed69): " + url);
      const e69 = await resolveEmbed69Page(url, pageUrl);
      if (e69.serverNotes.length > 0) {
        Array.prototype.push.apply(serverNotes, e69.serverNotes);
      }
      if (Object.keys(m3u8Uris).length === 0 && Object.keys(e69.m3u8Uris).length > 0) {
        Object.assign(m3u8Uris, e69.m3u8Uris);
        if (e69.playbackHeaders) playbackHeaders = e69.playbackHeaders;
      }
      continue;
    }

    serverNotes.push(label + ": " + url);
    if (Object.keys(m3u8Uris).length === 0) {
      const attempt = await resolveSingleHostEmbed(url, pageUrl);
      if (attempt.ok && attempt.streams) {
        Object.assign(m3u8Uris, attempt.streams);
        if (attempt.playbackHeaders) playbackHeaders = attempt.playbackHeaders;
      }
    }
  }

  return { m3u8Uris: m3u8Uris, playbackHeaders: playbackHeaders, serverNotes: serverNotes };
}

const soloDeadPostEndpoints = {};

function isPostEndpointDead(endpoint, deadEndpoints) {
  if (deadEndpoints && deadEndpoints[endpoint]) return true;
  const exp = soloDeadPostEndpoints[endpoint];
  if (exp && Date.now() < exp) return true;
  return false;
}

function markPostEndpointDead(endpoint, deadEndpoints, ttlMs) {
  if (deadEndpoints) deadEndpoints[endpoint] = true;
  soloDeadPostEndpoints[endpoint] = Date.now() + (ttlMs || 5 * 60 * 1000);
}

async function fetchPlayerUrlForToken(token, pageUrl, candidateEndpoints, deadEndpoints) {
  const endpoints = Array.isArray(candidateEndpoints) && candidateEndpoints.length > 0
    ? candidateEndpoints
    : [SOLOLATINO_SITE + "/api/player-url"];

  let hasLiveEndpoint = false;
  for (let ei = 0; ei < endpoints.length; ei++) {
    if (!isPostEndpointDead(endpoints[ei], deadEndpoints)) {
      hasLiveEndpoint = true;
      break;
    }
  }
  if (!hasLiveEndpoint) return null;

  const sess = await ensureLaravelSession(false, pageUrl);
  if (sess.blocked) return null;

  for (let ei = 0; ei < endpoints.length; ei++) {
    const endpoint = endpoints[ei];
    if (isPostEndpointDead(endpoint, deadEndpoints)) continue;

    const attemptPost = async function (sessionState) {
      const payload = { t: token };
      if (sessionState.csrfToken) {
        payload._token = sessionState.csrfToken;
      }
      const hdrs = { "Referer": pageUrl };
      if (sessionState.csrfToken) hdrs["X-CSRF-TOKEN"] = sessionState.csrfToken;
      if (sessionState.xsrfToken) hdrs["X-XSRF-TOKEN"] = sessionState.xsrfToken;
      if (sessionState.cookie) hdrs["Cookie"] = sessionState.cookie;
      return soloPostJson(endpoint, payload, hdrs);
    };

    let res = await attemptPost(sess);
    let code = getStatusCode(res);

    if (code === 419) {
      const refreshed = await ensureLaravelSession(true, pageUrl);
      res = await attemptPost(refreshed);
      code = getStatusCode(res);
    }

    if (code === 403) {
      markPostEndpointDead(endpoint, deadEndpoints, 5 * 60 * 1000);
      continue;
    }

    if (code === 404 || code === 405) {
      markPostEndpointDead(endpoint, deadEndpoints, 15 * 60 * 1000);
      continue;
    }

    if (code === 200 && res.body) {
      const parsed = safeJsonParse(res.body);
      if (parsed && (parsed.url || parsed.embed || parsed.src)) {
        return {
          url: String(parsed.url || parsed.embed || parsed.src),
          type: String(parsed.type || "iframe"),
        };
      }
    }
  }
  return null;
}

// ---------- Public Hedon Haven / KinoYomi Contract ----------
async function getHomePage(page) {
  const pageNum = Math.max(0, Number(page) || 0) + 1;
  const pageSuffix = pageNum > 1 ? "?page=" + pageNum : "";
  const responses = await Promise.all([
    soloRequest(SOLOLATINO_SITE + "/peliculas" + pageSuffix),
    soloRequest(SOLOLATINO_SITE + "/series" + pageSuffix),
    soloRequest(SOLOLATINO_SITE + "/animes" + pageSuffix),
  ]);
  const peliculasRes = responses[0];
  const seriesRes = responses[1];
  const animesRes = responses[2];

  if (
    isBlockedOrGate(peliculasRes) &&
    isBlockedOrGate(seriesRes) &&
    isBlockedOrGate(animesRes)
  ) {
    consoleLog(
      "warning",
      "sololatino.net devolvio bloqueo/Cloudflare 403 en catalogo. Usando encabezados de navegador o respaldo."
    );
    return [];
  }

  const movies = getStatusCode(peliculasRes) === 200 && !isBrowserGatePage(peliculasRes)
    ? parseCardsFromHtml(peliculasRes.body)
    : [];
  const series = getStatusCode(seriesRes) === 200 && !isBrowserGatePage(seriesRes)
    ? parseCardsFromHtml(seriesRes.body)
    : [];
  const animes = getStatusCode(animesRes) === 200 && !isBrowserGatePage(animesRes)
    ? parseCardsFromHtml(animesRes.body)
    : [];

  const combined = [];
  let mi = 0, si = 0, ai = 0;
  while (mi < movies.length || si < series.length || ai < animes.length) {
    if (mi < movies.length) combined.push(movies[mi++]);
    if (si < series.length) combined.push(series[si++]);
    if (ai < animes.length) combined.push(animes[ai++]);
  }

  consoleLog(
    "info",
    "SoloLatino pagina " +
      pageNum +
      ": " +
      combined.length +
      " titulos (" +
      movies.length +
      " pelis, " +
      series.length +
      " series, " +
      animes.length +
      " animes)"
  );
  return combined.slice(0, 24);
}

async function getSearchSuggestions(query) {
  const q = String(query || "").trim();
  if (!q) return [];
  const results = await getSearchResults({ searchString: q }, 0);
  return results.slice(0, 8).map(function (r) {
    return r.title;
  });
}

const soloSearchQueryCache = {};

async function fetchSoloSearchQuery(queryText, pageNum) {
  // IMPORTANT: Never hit /?s= (WordPress route) — sololatino.net blocks it with HTTP 403 & triggers WebView bot-gate.
  const searchUrl =
    pageNum > 1
      ? SOLOLATINO_SITE + "/buscar?q=" + formEncodeQuery(queryText) + "&page=" + pageNum
      : SOLOLATINO_SITE + "/buscar?q=" + formEncodeQuery(queryText);
  const res = await soloRequest(searchUrl, {
    "Referer": SOLOLATINO_SITE + "/peliculas",
  });
  const blocked = isBlockedOrGate(res);
  const status = getStatusCode(res);
  const items = !blocked && status === 200 ? parseCardsFromHtml(res.body) : [];
  return {
    query: queryText,
    blocked: blocked,
    status: status,
    items: items,
  };
}

function rankSearchItems(items, queryTokens, translatedTokens) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items
    .map(function (item, idx) {
      return {
        item: item,
        idx: idx,
        score: scoreCardRelevance(item, queryTokens, translatedTokens),
      };
    })
    .sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    })
    .map(function (entry) {
      return entry.item;
    });
}

async function getSearchResults(search, page) {
  const q =
    typeof search === "string"
      ? search.trim()
      : String((search && (search.searchString || search.query)) || "").trim();
  if (!q) return getHomePage(page);

  const pageNum = Math.max(0, Number(page) || 0) + 1;
  const cacheKey = foldAccents(q).toLowerCase();
  const effectiveQ =
    pageNum > 1 && soloSearchQueryCache[cacheKey] ? soloSearchQueryCache[cacheKey] : q;

  const queryTokens = extractSignificantTokens(q);
  const primary = await fetchSoloSearchQuery(effectiveQ, pageNum);

  if (primary.blocked) {
    consoleLog(
      "warning",
      "sololatino.net bloqueo /buscar?q=" +
        effectiveQ +
        " (HTTP " +
        primary.status +
        "); activando busqueda de respaldo IMDb/Embed69."
    );
    return pageNum === 1 ? await lookupImdbSuggestionsForSearch(q) : [];
  }

  let primaryMaxScore = 0;
  for (let i = 0; i < primary.items.length; i++) {
    const sc = scoreCardRelevance(primary.items[i], queryTokens, []);
    if (sc > primaryMaxScore) primaryMaxScore = sc;
  }

  // Fast path: primary site query returned cards that actually match the search query
  if (primary.items.length > 0 && (queryTokens.length === 0 || primaryMaxScore > 0 || pageNum > 1)) {
    soloSearchQueryCache[cacheKey] = effectiveQ;
    return rankSearchItems(primary.items, queryTokens, []);
  }

  // On page 1, when strict multi-word Spanish query returns 0 real matches at HTTP 200
  // (common when titles carry accents like "Samurái", stopwords like "de", or English titles like "Blue Eye Samurai"),
  // automatically retry with stopword-free keywords, IMDb canonical title, and ranked partial keywords.
  if (pageNum === 1) {
    const imdbItems = await lookupImdbRawItems(q);
    const translatedTokens = [];
    const seenTranslatedTok = {};
    const altTitles = [];
    for (let i = 0; i < imdbItems.length && altTitles.length < 2; i++) {
      const t = cleanText(imdbItems[i].l);
      if (!t) continue;
      altTitles.push(t);
      const tTokens = extractSignificantTokens(t);
      for (let ti = 0; ti < tTokens.length; ti++) {
        if (!seenTranslatedTok[tTokens[ti]]) {
          seenTranslatedTok[tTokens[ti]] = true;
          translatedTokens.push(tTokens[ti]);
        }
      }
    }

    const triedKeys = {};
    triedKeys[foldAccents(effectiveQ).toLowerCase()] = true;
    const retryQueries = [];
    const enqueueQuery = function (candidate) {
      const c = String(candidate || "").replace(/\s+/g, " ").trim();
      if (!c) return;
      const k = foldAccents(c).toLowerCase();
      if (triedKeys[k]) return;
      triedKeys[k] = true;
      retryQueries.push(c);
    };

    if (queryTokens.length >= 2) {
      enqueueQuery(queryTokens.join(" "));
    }
    for (let i = 0; i < altTitles.length; i++) {
      enqueueQuery(altTitles[i]);
    }
    const foldedQ = foldAccents(q);
    if (foldedQ !== q.toLowerCase()) {
      enqueueQuery(foldedQ);
    }
    if (queryTokens.length >= 3) {
      enqueueQuery(queryTokens.slice(1, 3).join(" "));
    }
    if (queryTokens.length >= 1) {
      enqueueQuery(queryTokens[0]);
      if (queryTokens.length >= 2) {
        let longest = queryTokens[0];
        for (let i = 1; i < queryTokens.length; i++) {
          if (queryTokens[i].length > longest.length) longest = queryTokens[i];
        }
        enqueueQuery(longest);
      }
    }

    const mergedById = {};
    const mergedList = [];
    let bestWinningQuery = effectiveQ;
    let bestTopScore = 0;
    const maxRetries = Math.min(5, retryQueries.length);

    for (let r = 0; r < maxRetries; r++) {
      const rq = retryQueries[r];
      const attempt = await fetchSoloSearchQuery(rq, 1);
      if (attempt.blocked) break;
      if (attempt.items.length === 0) continue;

      let attemptBest = 0;
      for (let idx = 0; idx < attempt.items.length; idx++) {
        const it = attempt.items[idx];
        const sc = scoreCardRelevance(it, queryTokens, translatedTokens);
        if (sc > attemptBest) attemptBest = sc;
        if (!mergedById[it.iD]) {
          mergedById[it.iD] = true;
          mergedList.push(it);
        }
      }
      if (attemptBest > bestTopScore) {
        bestTopScore = attemptBest;
        bestWinningQuery = rq;
      }
      // Stop retrying early once we find a strong match on sololatino.net
      if (attemptBest >= 40) {
        break;
      }
    }

    if (mergedList.length > 0) {
      const ranked = rankSearchItems(mergedList, queryTokens, translatedTokens);
      const matchingOnly = ranked.filter(function (it) {
        return scoreCardRelevance(it, queryTokens, translatedTokens) > 0;
      });
      if (matchingOnly.length > 0) {
        soloSearchQueryCache[cacheKey] = bestWinningQuery;
        return matchingOnly;
      }
    }

    if (primary.items.length > 0) {
      return primary.items;
    }

    if (imdbItems.length > 0) {
      return buildImdbSuggestionsFromRaw(imdbItems, q);
    }
  }

  return primary.items;
}

async function getSeriesEpisodes(videoID, seasonNumber) {
  const pageUrl = getVideoUriFromID(videoID);
  const res = await soloRequest(pageUrl);
  if (isBlockedOrGate(res) || getStatusCode(res) !== 200 || !res.body) {
    return { seasonNumber: Number(seasonNumber) || 1, availableSeasons: [], episodes: [] };
  }
  const parsed = parseDetailHtml(res.body, pageUrl);
  if (parsed.seasons.length === 0) {
    return { seasonNumber: 1, availableSeasons: [], episodes: [] };
  }
  const availableSeasons = parsed.seasons.map(function (s) {
    return String(s.seasonNumber);
  });
  if (
    typeof seasonNumber !== "undefined" &&
    seasonNumber !== null &&
    Number(seasonNumber) > 0
  ) {
    const target = parsed.seasons.find(function (s) {
      return s.seasonNumber === Number(seasonNumber);
    });
    return {
      seasonNumber: Number(seasonNumber),
      availableSeasons: availableSeasons,
      episodes: target ? target.episodes : [],
    };
  }
  return {
    seasons: parsed.seasons,
    availableSeasons: availableSeasons,
    episodes: parsed.seasons[0].episodes,
  };
}

async function getVideoMetadata(videoID, uvp) {
  const parsedId = parseSoloLatinoId(videoID);

  // Direct Embed69 support (useful both for testing and direct embed69 links)
  if (parsedId.kind === "embed69") {
    let embedUrl = "https://embed69.org/f/" + encodeURIComponent(parsedId.embedKey);
    let e69 = await resolveEmbed69Page(embedUrl, SOLOLATINO_SITE + "/");
    if (Object.keys(e69.m3u8Uris).length === 0 && /^tt\d+$/i.test(parsedId.embedKey)) {
      const epEmbedUrl = "https://embed69.org/f/" + encodeURIComponent(parsedId.embedKey + "-1x1");
      const epTry = await resolveEmbed69Page(epEmbedUrl, SOLOLATINO_SITE + "/");
      if (Object.keys(epTry.m3u8Uris).length > 0 || epTry.serverNotes.length > 0) {
        embedUrl = epEmbedUrl;
        e69 = epTry;
      }
    }
    const streamsCount = Object.keys(e69.m3u8Uris).length;
    const preview =
      uvp ||
      buildSoloPreview({
        iD: makeSoloLatinoId(embedUrl),
        title: "Embed69 (" + parsedId.embedKey + ")",
        thumbnail: SOLOLATINO_FALLBACK_ICON,
        authorName: "SoloLatino",
        authorID: "peliculas--catalog",
      });

    return buildSoloMetadata({
      iD: makeSoloLatinoId(embedUrl),
      mediaType: "movies",
      m3u8Uris: e69.m3u8Uris,
      playbackHttpHeaders: e69.playbackHeaders || {
        "User-Agent": SOLOLATINO_USER_AGENT,
        "Referer": embedUrl,
      },
      title: (uvp && uvp.title) || "Embed69 (" + parsedId.embedKey + ")",
      authorID: "peliculas--catalog",
      authorName: "SoloLatino · Embed69",
      authorAvatar: SOLOLATINO_FALLBACK_ICON,
      description:
        "Resolución directa de Embed69 (" +
        parsedId.embedKey +
        ") con descifrado AES-256-CBC.\n\nServidores (" +
        e69.serverNotes.length +
        "):\n- " +
        e69.serverNotes.join("\n- ") +
        (streamsCount === 0 ? "\n\nSin streams .m3u8 activos." : ""),
      tags: ["Latino", "Embed69"],
      categories: ["Películas"],
      uploadDate: Math.floor(Date.now() / 1000),
      activeEpisode: null,
      seasons: [],
      universalVideoPreview: preview,
      rawHtml: "",
    });
  }

  const pageUrl = getVideoUriFromID(videoID);
  const res = await soloRequest(pageUrl, {
    "Referer": SOLOLATINO_SITE + "/peliculas",
  });

  if (isBlockedOrGate(res)) {
    const fallbackTitle = cleanText(
      (uvp && uvp.title) ||
        pageUrl
          .replace(/^https?:\/\/[^/]+\/(?:peliculas?|series?|animes?|doramas?|episodios?)\//i, "")
          .replace(/[-_]+/g, " ")
    );
    const isSeriesLike = inferMediaTypeFromPath(pageUrl) !== "movies";
    const yearM = pageUrl.match(/-(19\d{2}|20\d{2})(?:\/|$)/);
    const yearNum = yearM ? Number.parseInt(yearM[1], 10) : 0;
    const seasonEp = extractSeasonEpisodeFromContext(pageUrl, fallbackTitle, "");

    let rescued = { m3u8Uris: {}, playbackHeaders: null, serverNotes: [] };
    if (fallbackTitle) {
      const imdbId = await lookupImdbIdByTitle(fallbackTitle, yearNum, isSeriesLike);
      if (imdbId) {
        const fbTargets = buildImdbFallbackTargets(imdbId, seasonEp);
        if (fbTargets.length > 0) {
          rescued = await resolvePlayerTargets(fbTargets, pageUrl);
        }
      }
    }

    consoleLog(
      "warning",
      "sololatino.net devolvio bloqueo/gate 403 para " +
        pageUrl +
        (Object.keys(rescued.m3u8Uris).length > 0
          ? " — streams rescatados via respaldo Embed69/Xupalace."
          : ".")
    );
    return buildSoloMetadata({
      iD: makeSoloLatinoId(pageUrl),
      mediaType: inferMediaTypeFromPath(pageUrl),
      m3u8Uris: rescued.m3u8Uris,
      playbackHttpHeaders: rescued.playbackHeaders || {
        "User-Agent": SOLOLATINO_USER_AGENT,
        "Referer": SOLOLATINO_SITE + "/",
      },
      title: fallbackTitle || "SoloLatino",
      authorID: "peliculas--catalog",
      authorName: (uvp && uvp.authorName) || "SoloLatino",
      authorAvatar: (uvp && uvp.thumbnail) || SOLOLATINO_FALLBACK_ICON,
      description:
        rescued.serverNotes.length > 0
          ? "Respaldo directo activado por bloqueo en origen.\n\nServidores (" +
            rescued.serverNotes.length +
            "):\n- " +
            rescued.serverNotes.join("\n- ")
          : "sololatino.net devolvio bloqueo HTTP 403 para esta ficha.",
      tags: [],
      categories: [getCategoryLabel(inferMediaTypeFromPath(pageUrl))],
      uploadDate: 0,
      activeEpisode: null,
      seasons: [],
      universalVideoPreview: uvp || null,
      rawHtml: "",
    });
  }

  if (getStatusCode(res) !== 200 || !res.body) {
    consoleLog("error", "SoloLatino HTTP " + getStatusCode(res) + " para " + pageUrl);
    return null;
  }

  const detail = parseDetailHtml(res.body, pageUrl);
  let activeEpisode = null;
  let serverButtons = detail.serverButtons;
  let directEmbedUrls = detail.directEmbedUrls.slice();
  let discoveredEndpoints = detail.discoveredEndpoints.slice();
  let activePageUrl = pageUrl;
  let activeImdbId = detail.imdbId;
  let activeSeasonEp = detail.seasonEp;

  // Auto-load Episode 1 for series/animes/doramas when on the root show page
  if (
    serverButtons.length === 0 &&
    directEmbedUrls.length === 0 &&
    detail.seasons.length > 0 &&
    detail.seasons[0].episodes.length > 0
  ) {
    const firstEp = detail.seasons[0].episodes[0];
    const epUrl = getVideoUriFromID(firstEp.iD);
    const epRes = await soloRequest(epUrl);
    if (getStatusCode(epRes) === 200 && epRes.body && !isBlockedOrGate(epRes)) {
      const epDetail = parseDetailHtml(epRes.body, epUrl);
      serverButtons = epDetail.serverButtons;
      directEmbedUrls = directEmbedUrls.concat(epDetail.directEmbedUrls);
      if (epDetail.discoveredEndpoints.length > 0) {
        discoveredEndpoints = epDetail.discoveredEndpoints.concat(discoveredEndpoints);
      }
      if (!activeImdbId && epDetail.imdbId) activeImdbId = epDetail.imdbId;
      activeSeasonEp = {
        seasonNumber: firstEp.seasonNumber,
        episodeNumber: firstEp.episodeNumber,
      };
      activePageUrl = epUrl;
      activeEpisode = {
        iD: firstEp.iD,
        seasonNumber: firstEp.seasonNumber,
        episodeNumber: firstEp.episodeNumber,
        title: firstEp.title,
      };
    }
  }

  // Build candidate POST endpoints (discovered script routes first, then standard Laravel routes)
  const postEndpoints = [];
  const seenEp = {};
  const registerEp = function (u) {
    if (u && !seenEp[u]) {
      seenEp[u] = true;
      postEndpoints.push(u);
    }
  };
  for (let i = 0; i < discoveredEndpoints.length; i++) {
    registerEp(discoveredEndpoints[i]);
  }
  registerEp(SOLOLATINO_SITE + "/api/player-url");

  const playerTargets = [];
  const deadEndpoints = {};

  for (let i = 0; i < directEmbedUrls.length; i++) {
    playerTargets.push({
      label: directEmbedUrls[i].label,
      url: directEmbedUrls[i].url,
      type: "iframe",
    });
  }

  for (let i = 0; i < serverButtons.length; i++) {
    let anyAlive = false;
    for (let epIdx = 0; epIdx < postEndpoints.length; epIdx++) {
      if (!isPostEndpointDead(postEndpoints[epIdx], deadEndpoints)) {
        anyAlive = true;
        break;
      }
    }
    if (!anyAlive) break;

    const btn = serverButtons[i];
    const resolved = await fetchPlayerUrlForToken(
      btn.token,
      activePageUrl,
      postEndpoints,
      deadEndpoints
    );
    if (resolved && resolved.url) {
      playerTargets.push({
        label: btn.lang ? btn.label + " (" + btn.lang + ")" : btn.label,
        url: resolved.url,
        type: resolved.type,
      });
    }
  }

  let resolvedStreams = await resolvePlayerTargets(playerTargets, activePageUrl);

  // If Laravel player endpoints returned 404 or yielded 0 playable streams,
  // automatically fall back to Embed69 + Xupalace via IMDb ID (HTML or public IMDb CDN).
  if (Object.keys(resolvedStreams.m3u8Uris).length === 0) {
    let fallbackImdb = activeImdbId;
    const isSeriesLike =
      detail.seasons.length > 0 ||
      Boolean(activeSeasonEp) ||
      inferMediaTypeFromPath(activePageUrl) !== "movies";

    if (!fallbackImdb) {
      const lookupTitle = detail.title || (uvp && uvp.title) || "";
      fallbackImdb = await lookupImdbIdByTitle(lookupTitle, detail.year, isSeriesLike);
      if (fallbackImdb) {
        consoleLog(
          "info",
          "SoloLatino fallback IMDb encontrado para \"" + lookupTitle + "\": " + fallbackImdb
        );
      }
    }

    if (fallbackImdb) {
      const fallbackTargets = buildImdbFallbackTargets(fallbackImdb, activeSeasonEp);
      if (fallbackTargets.length > 0) {
        consoleLog(
          "info",
          "SoloLatino intentando respaldo Embed69/Xupalace con IMDb " + fallbackImdb
        );
        const fbResolved = await resolvePlayerTargets(fallbackTargets, activePageUrl);
        if (Object.keys(fbResolved.m3u8Uris).length > 0) {
          resolvedStreams = {
            m3u8Uris: fbResolved.m3u8Uris,
            playbackHeaders: fbResolved.playbackHeaders,
            serverNotes: resolvedStreams.serverNotes.concat(fbResolved.serverNotes),
          };
        } else if (fbResolved.serverNotes.length > 0) {
          resolvedStreams.serverNotes = resolvedStreams.serverNotes.concat(fbResolved.serverNotes);
        }
      }
    }
  }

  const mediaType = detail.seasons.length > 0 ? "series" : inferMediaTypeFromPath(pageUrl);
  const seasonsSummary =
    detail.seasons.length > 0
      ? "\n\nTemporadas (" +
        detail.seasons.length +
        "): " +
        detail.seasons
          .map(function (s) {
            return "T" + s.seasonNumber + " (" + s.episodeCount + " eps)";
          })
          .join(" · ")
      : "";
  const serversSummary =
    resolvedStreams.serverNotes.length > 0
      ? "\n\nServidores (" +
        resolvedStreams.serverNotes.length +
        "):\n- " +
        resolvedStreams.serverNotes.join("\n- ")
      : "";

  const finalTitle = detail.title || (uvp && uvp.title) || "SoloLatino";
  const finalThumb = detail.poster || (uvp && uvp.thumbnail) || SOLOLATINO_FALLBACK_ICON;
  const fallbackPreview =
    uvp ||
    buildSoloPreview({
      iD: makeSoloLatinoId(pageUrl),
      title: finalTitle,
      thumbnail: finalThumb,
      duration: 0,
      viewsTotal: 0,
      ratingsPositivePercent: null,
      authorName: getCategoryLabel(inferMediaTypeFromPath(pageUrl)),
      authorID: inferMediaTypeFromPath(pageUrl) + "--catalog",
    });

  return buildSoloMetadata({
    iD: makeSoloLatinoId(pageUrl),
    mediaType: mediaType,
    m3u8Uris: resolvedStreams.m3u8Uris,
    playbackHttpHeaders: resolvedStreams.playbackHeaders,
    title: activeEpisode
      ? finalTitle +
        " · S" +
        pad2(activeEpisode.seasonNumber) +
        "E" +
        pad2(activeEpisode.episodeNumber)
      : finalTitle,
    authorID:
      detail.seasons.length > 0
        ? "show--" + encodeURIComponent(pageUrl.replace(/^https?:\/\/[^/]+/i, ""))
        : inferMediaTypeFromPath(pageUrl) + "--catalog",
    authorName: getCategoryLabel(inferMediaTypeFromPath(pageUrl)),
    authorAvatar: finalThumb || SOLOLATINO_FALLBACK_ICON,
    description: (detail.description + seasonsSummary + serversSummary).trim(),
    viewsTotal: 0,
    tags: detail.genres,
    categories:
      detail.genres.length > 0
        ? detail.genres
        : [getCategoryLabel(inferMediaTypeFromPath(pageUrl))],
    uploadDate: detail.year ? Math.floor(Date.UTC(detail.year, 0, 1) / 1000) : 0,
    activeEpisode: activeEpisode,
    seasons: detail.seasons,
    universalVideoPreview: fallbackPreview,
    rawHtml: res.body,
  });
}

async function getAuthorPage(authorID) {
  const raw = String(authorID || "peliculas--catalog").trim();
  if (raw.indexOf("show--") === 0) {
    const showPath = decodeURIComponent(raw.slice(6));
    const showUrl = SOLOLATINO_SITE + (showPath.startsWith("/") ? showPath : "/" + showPath);
    const res = await soloRequest(showUrl);
    if (getStatusCode(res) === 200 && res.body && !isBlockedOrGate(res)) {
      const detail = parseDetailHtml(res.body, showUrl);
      const totalEps = detail.seasons.reduce(function (acc, s) {
        return acc + (s.episodeCount || 0);
      }, 0);
      return {
        iD: raw,
        name: detail.title || "SoloLatino Series",
        plugin: PLUGIN_CODE_NAME,
        avatar: detail.poster || SOLOLATINO_FALLBACK_ICON,
        banner: detail.backdrop || null,
        aliases: [],
        description: detail.description || "Episodios en sololatino.net",
        advancedDescription: {},
        externalLinks: {},
        viewsTotal: 0,
        videosTotal: totalEps,
        subscribers: 0,
        rank: null,
        rawHtml: String(res.body || "").replace(/src=["']data:[^"']*["']/gi, 'src=""'),
        unavailableFields: ["rank", "subscribers"],
        scrapeFailException: null,
      };
    }
  }

  const label = raw
    .replace(/^(movies|peliculas)--catalog$/i, "Películas")
    .replace(/^(series|tvshows)--catalog$/i, "Series")
    .replace(/^animes--catalog$/i, "Animes")
    .replace(/^doramas--catalog$/i, "Doramas")
    .replace(/^genero--/i, "Género: ");

  return {
    iD: raw,
    name: label,
    plugin: PLUGIN_CODE_NAME,
    avatar: SOLOLATINO_FALLBACK_ICON,
    banner: null,
    aliases: [],
    description: "Catálogo " + label + " en sololatino.net",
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
  const raw = String(authorID || "peliculas--catalog").trim();
  const pageArg = typeof maybePage !== "undefined" ? maybePage : rawHtmlOrPage;
  const pageNum = Math.max(0, Number(pageArg) || 0) + 1;

  if (raw.indexOf("show--") === 0) {
    const showPath = decodeURIComponent(raw.slice(6));
    const epData = await getSeriesEpisodes(makeSoloLatinoId(showPath));
    const list = [];
    const seasons = epData.seasons || [];
    for (let s = 0; s < seasons.length; s++) {
      for (let e = 0; e < seasons[s].episodes.length; e++) {
        const ep = seasons[s].episodes[e];
        list.push(
          buildSoloPreview({
            iD: ep.iD,
            title: "S" + pad2(ep.seasonNumber) + "E" + pad2(ep.episodeNumber) + " · " + ep.title,
            thumbnail: ep.thumbnail,
            duration: ep.duration,
            viewsTotal: 0,
            ratingsPositivePercent: null,
            authorName: "SoloLatino",
            authorID: raw,
          })
        );
      }
    }
    return list.slice((pageNum - 1) * 24, pageNum * 24);
  }

  const pageSuffix = pageNum > 1 ? "?page=" + pageNum : "";
  let targetUrl = SOLOLATINO_SITE + "/peliculas" + pageSuffix;
  if (raw === "series--catalog" || raw === "tvshows--catalog") {
    targetUrl = SOLOLATINO_SITE + "/series" + pageSuffix;
  } else if (raw === "animes--catalog") {
    targetUrl = SOLOLATINO_SITE + "/animes" + pageSuffix;
  } else if (raw === "doramas--catalog") {
    targetUrl = SOLOLATINO_SITE + "/doramas" + pageSuffix;
  } else if (raw === "cartoons--catalog") {
    targetUrl = SOLOLATINO_SITE + "/peliculas?genero=animacion&sort=popular" + (pageNum > 1 ? "&page=" + pageNum : "");
  } else if (raw.indexOf("genero--") === 0) {
    targetUrl =
      SOLOLATINO_SITE +
      "/peliculas?genero=" +
      encodeURIComponent(raw.slice(8)) +
      (pageNum > 1 ? "&page=" + pageNum : "");
  }

  const res = await soloRequest(targetUrl);
  if (isBlockedOrGate(res)) {
    consoleLog("warning", "sololatino.net devolvio bloqueo/403 en " + targetUrl);
    return [];
  }
  return getStatusCode(res) === 200 ? parseCardsFromHtml(res.body) : [];
}

async function getVideoSuggestions(videoID, _topic, page) {
  if (Number(page) > 0) return [];
  const parsed = parseSoloLatinoId(videoID);
  if (parsed.kind === "embed69") return [];

  const pageUrl = getVideoUriFromID(videoID);
  const res = await soloRequest(pageUrl);
  if (getStatusCode(res) !== 200 || !res.body || isBlockedOrGate(res)) return [];
  const detail = parseDetailHtml(res.body, pageUrl);
  return detail.recommendations.slice(0, 12);
}

async function getComments() {
  return [];
}

function parseExternalLink(url) {
  const raw = String(url || "").trim();
  if (/embed69\.org\/f\/([^/?#]+)/i.test(raw)) {
    return {
      type: "videoPage",
      iD: makeSoloLatinoId(raw),
      searchRequest: null,
      pageCount: null,
    };
  }
  if (!/sololatino\.net/i.test(raw)) {
    return {
      type: "unknown",
      iD: null,
      searchRequest: null,
      pageCount: null,
    };
  }

  const parsed = safeParseUrl(raw);
  const normalizedPath =
    parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, "") : parsed.pathname;
  const page = Number.parseInt(parsed.params.page || parsed.params.p || "0", 10) || 0;

  if (/^\/(peliculas?|series?|animes?|doramas?|episodios?)\/[^/?#]+$/i.test(normalizedPath)) {
    return {
      type: "videoPage",
      iD: makeSoloLatinoId(normalizedPath),
      searchRequest: null,
      pageCount: null,
    };
  }
  if (/^\/buscar$/i.test(normalizedPath) || parsed.params.q || parsed.params.s) {
    return {
      type: "searchResultsPage",
      iD: null,
      searchRequest: {
        searchString: parsed.params.q || parsed.params.s || "",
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
  if (/^\/series$/i.test(normalizedPath)) {
    return { type: "authorPage", iD: "series--catalog", searchRequest: null, pageCount: null };
  }
  if (/^\/animes$/i.test(normalizedPath)) {
    return { type: "authorPage", iD: "animes--catalog", searchRequest: null, pageCount: null };
  }
  if (/^\/doramas$/i.test(normalizedPath)) {
    return { type: "authorPage", iD: "doramas--catalog", searchRequest: null, pageCount: null };
  }
  if (/^\/peliculas$/i.test(normalizedPath)) {
    return { type: "authorPage", iD: "peliculas--catalog", searchRequest: null, pageCount: null };
  }
  return {
    type: "homePage",
    iD: null,
    searchRequest: null,
    pageCount: page,
  };
}

async function downloadThumbnail(thumbnailUrl, headers) {
  try {
    const cleanUrl = normalizeAbsoluteUrl(thumbnailUrl, SOLOLATINO_SITE);
    if (!cleanUrl) return [];
    const res = await soloRequest(
      cleanUrl,
      Object.assign({ "Referer": SOLOLATINO_SITE + "/" }, headers || {}),
      { binary: true }
    );
    if (getStatusCode(res) === 200) {
      if (res.isLegacyBase64Host) {
        return res.rawBodyBase64 || "";
      }
      return res.bodyBytes || [];
    }
    return res.isLegacyBase64Host ? "" : [];
  } catch (e) {
    consoleLog("error", "[SoloLatino] downloadThumbnail error: " + e.message);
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
  const embedTest = await getVideoMetadata("embed69--tt0111301");
  return {
    plugin: PLUGIN_CODE_NAME,
    homeCount: Array.isArray(home) ? home.length : 0,
    embed69DecryptedServers:
      embedTest && embedTest.description
        ? (embedTest.description.match(/\[(LAT|ESP|SUB)\]/g) || []).length
        : 0,
    embed69StreamsFound:
      embedTest && embedTest.m3u8Uris ? Object.keys(embedTest.m3u8Uris).length : 0,
    embed69SampleStream:
      embedTest && embedTest.m3u8Uris ? Object.values(embedTest.m3u8Uris)[0] || null : null,
  };
}

// ==== END: ./plugin-src/main.js ====

