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
