var PIMPBUNNY_RESOLVER_BASE = "https://ais-dev-emcj7yzbxw4232okunk5rt-715462187088.us-east1.run.app";

// ==== START: ./plugin-src/bridge-functions.js ====
/// Host bridge functions aligned with the Hedon Haven QuickJS plugin contract.

async function httpRequest(url, headers) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "headers": headers || {}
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
// PimpBunny session, cookie jar, Bunny Shield challenge detection, and Hedon Haven cross-version normalization.

const PIMPBUNNY_SITE = "https://pimpbunny.com";
const PIMPBUNNY_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

var PIMPBUNNY_RESOLVER_BASE =
  typeof PIMPBUNNY_RESOLVER_BASE !== "undefined" ? PIMPBUNNY_RESOLVER_BASE : "";

const pimpBunnySession = { cookies: {} };

function setResolverBaseUrl(url) {
  PIMPBUNNY_RESOLVER_BASE = String(url || "").replace(/\/+$/, "");
  return PIMPBUNNY_RESOLVER_BASE;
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
      if (v) pimpBunnySession.cookies[k] = v;
    }
  }
  return pimpBunnyCookieHeader();
}

function pimpBunnyCookieHeader() {
  return Object.keys(pimpBunnySession.cookies)
    .map((key) => `${key}=${pimpBunnySession.cookies[key]}`)
    .join("; ");
}

function pimpBunnyDefaultHeaders(extraHeaders) {
  const headers = Object.assign(
    {
      "User-Agent": PIMPBUNNY_USER_AGENT,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Referer": `${PIMPBUNNY_SITE}/`,
    },
    extraHeaders || {}
  );
  const cookie = pimpBunnyCookieHeader();
  if (cookie && !headers.Cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

function pimpBunnyRememberCookies(headers) {
  if (!headers) return;
  const raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
  const values = Array.isArray(raw) ? raw : [raw];
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (!value) continue;
    const match = String(value).match(/^\s*([^=;]+)=([^;]*)/);
    if (match && match[2]) {
      pimpBunnySession.cookies[match[1].trim()] = match[2].trim();
    }
  }
}

function pimpBunnyDecodeBase64Bytes(base64Str) {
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

function pimpBunnyBytesToUtf8(bytes) {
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

function pimpBunnyNormalizeResponse(response, options) {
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
  const statusCode = Number(typeof rawStatus !== "undefined" ? rawStatus : 0);
  if (isLegacyBase64Host) {
    const rawBodyBase64 = typeof response.body === "string" ? response.body : "";
    const decodedBody = opts.binary ? "" : pimpBunnyBytesToUtf8(pimpBunnyDecodeBase64Bytes(rawBodyBase64));
    return {
      statusCode,
      status: statusCode,
      headers: response.headers || {},
      body: decodedBody,
      bodyBytes: [],
      rawBodyBase64,
      isLegacyBase64Host: true,
    };
  }
  return {
    statusCode,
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

function isBunnyShieldChallenge(response) {
  if (!response) return false;
  const rawStatus =
    typeof response.statusCode !== "undefined" ? response.statusCode : response.status;
  const status = Number(typeof rawStatus !== "undefined" ? rawStatus : 0);
  const headers = response.headers || {};
  if (String(headers["cdn-challenge"] || "").toLowerCase() === "true") return true;
  if (status === 403 || status === 503) {
    const body = String(response.body || "").toLowerCase();
    if (
      body.indexOf("bunny-shield") !== -1 ||
      body.indexOf("shield-challenge") !== -1 ||
      body.indexOf("data-pow=") !== -1 ||
      body.indexOf("establishing a secure connection") !== -1 ||
      body.indexOf("challenge-platform") !== -1 ||
      body.indexOf("just a moment") !== -1
    ) {
      return true;
    }
    if (body.length > 0 && body.length < 20000 && body.indexOf("<html") !== -1) {
      return true;
    }
  }
  return false;
}

function getUrlHost(rawUrl) {
  const m = String(rawUrl || "").match(/^https?:\/\/([^/:?#]+)/i);
  return m && m[1] ? m[1].toLowerCase() : "";
}

function isFirstPartyPimpBunnyHost(host) {
  const h = String(host || "").toLowerCase();
  return h === "pimpbunny.com" || h === "www.pimpbunny.com" || h.slice(-14) === ".pimpbunny.com";
}

function pimpBunnyMediaHeaders(extraHeaders, targetUrl, omitUserAgent) {
  const baseHeaders = {
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": `${PIMPBUNNY_SITE}/`,
  };
  if (!omitUserAgent) {
    baseHeaders["User-Agent"] = PIMPBUNNY_USER_AGENT;
  }
  const headers = Object.assign(baseHeaders, extraHeaders || {});
  const host = getUrlHost(targetUrl || "");
  const cookie = pimpBunnyCookieHeader();
  if (cookie && !headers.Cookie && (!host || isFirstPartyPimpBunnyHost(host))) {
    headers.Cookie = cookie;
  }
  return headers;
}

async function pimpBunnyRequest(url, headers, options) {
  const merged = pimpBunnyDefaultHeaders(headers || {});
  const rawResponse = await httpRequest(url, merged);
  if (rawResponse && rawResponse.headers) {
    pimpBunnyRememberCookies(rawResponse.headers);
  }
  return pimpBunnyNormalizeResponse(rawResponse, options);
}

async function pimpBunnyStreamRequest(url, explicitHeaders, options) {
  const sendHeaders = Object.assign(
    {
      "User-Agent": PIMPBUNNY_USER_AGENT,
      "Accept": "*/*",
    },
    explicitHeaders || {}
  );
  const rawResponse = await httpRequest(url, sendHeaders);
  if (rawResponse && rawResponse.headers && isFirstPartyPimpBunnyHost(getUrlHost(url))) {
    pimpBunnyRememberCookies(rawResponse.headers);
  }
  return pimpBunnyNormalizeResponse(rawResponse, options);
}

// ==== END: ./plugin-src/session.js ====

// ==== START: ./plugin-src/main.js ====
const PLUGIN_CODE_NAME = "com.angel4833.pimpbunny";
const BASE_URL = "https://pimpbunny.com";
const FALLBACK_AVATAR = "https://pimpbunny.com/favicon.ico";
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const CHANNEL_PROBE_TTL_MS = 24 * 60 * 60 * 1000;

let creatorVideoCache = null;
let cachedGenres = null;
let discoveredSortPattern = {
  popular: null,
  rating: null,
};
let discoveredStudioEndpoint = null;
let discoveredModelPagination = {};

function getStatusCode(res) {
  if (!res) return 0;
  const raw = typeof res.statusCode !== "undefined" ? res.statusCode : res.status;
  return Number(typeof raw !== "undefined" ? raw : 0);
}

function getHeaderCaseInsensitive(headers, targetKey) {
  if (!headers || typeof headers !== "object") return "";
  const lower = String(targetKey || "").toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === lower) {
      return String(headers[keys[i]] || "");
    }
  }
  return "";
}

function execAll(text, regex) {
  const results = [];
  const flags = regex.flags.indexOf("g") !== -1 ? regex.flags : regex.flags + "g";
  const re = new RegExp(regex.source, flags);
  const str = String(text || "");
  let match;
  while ((match = re.exec(str)) !== null) {
    results.push(match);
    if (match[0].length === 0) {
      re.lastIndex += 1;
    }
  }
  return results;
}

function unescapeHtml(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;|&apos;|&#8217;/gi, "'")
    .replace(/&#8211;/gi, "-")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, function (_, code) {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function cleanText(value) {
  return unescapeHtml(String(value || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function humanizeSlug(slug) {
  return String(slug || "")
    .replace(/^\/+|\/+$/g, "")
    .split(/[-_]+/)
    .filter(Boolean)
    .map(function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function slugifyName(name) {
  return cleanText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function absoluteUrl(value) {
  if (!value) return "";
  const trimmed = unescapeHtml(String(value))
    .replace(/^[\s"']+|[\s"']+$/g, "")
    .trim();
  if (!trimmed || /^data:/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return "https:" + trimmed;
  if (trimmed.startsWith("/")) return BASE_URL + trimmed;
  return BASE_URL + "/" + trimmed.replace(/^\/+/, "");
}

function cleanImageUrl(rawUrl) {
  const abs = absoluteUrl(rawUrl);
  if (!abs) return null;
  if (/\.svg(?:$|[?#])/i.test(abs)) return null;
  if (/\/(?:icons?|flags?|emoji|badges?|logos?)\//i.test(abs)) return null;
  if (/(?:favicon\.ico|placeholder|no[-_]?image|avatar[-_]?default|spacer\.gif|blank\.gif)/i.test(abs)) {
    return null;
  }
  return abs
    .replace(/([?&])(format|f|fm)=avif/gi, "$1$2=webp")
    .replace(/\?&/, "?")
    .replace(/[?&]+$/, "");
}

function parseSrcsetFirstUrl(srcsetStr) {
  const parts = String(srcsetStr || "")
    .split(",")
    .map(function (p) {
      return p.trim();
    })
    .filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const candidate = parts[i].split(/\s+/)[0];
    const cleaned = cleanImageUrl(candidate);
    if (cleaned) return cleaned;
  }
  return null;
}

function scoreImageCandidate(url) {
  const lower = String(url || "").toLowerCase();
  if (!lower) return -1;
  let score = 1;
  if (/\/contents\/models\/|\/models\/|\/avatars?\//i.test(lower)) score += 25;
  else if (/\/contents\/videos\/|\/contents\/categories\/|b-cdn\.net|\/_image|\/_astro\//i.test(lower))
    score += 12;
  if (/\.(?:webp|jpe?g|png)(?:$|[?#])/i.test(lower)) score += 5;
  if (/verified|badge|flag|icon|logo|sprite/i.test(lower)) score -= 20;
  return score;
}

function pickBestImageFromChunk(chunk) {
  const str = String(chunk || "");
  let bestUrl = null;
  let bestScore = -999;

  function consider(rawCandidate, isSrcset) {
    const cleaned = isSrcset ? parseSrcsetFirstUrl(rawCandidate) : cleanImageUrl(rawCandidate);
    if (!cleaned) return;
    const sc = scoreImageCandidate(cleaned);
    if (sc > bestScore) {
      bestScore = sc;
      bestUrl = cleaned;
    }
  }

  const imgTags = execAll(str, /<img\b[^>]*>/i);
  for (let i = 0; i < imgTags.length; i++) {
    const tag = imgTags[i][0];
    const attrs = [
      "data-original",
      "data-webp",
      "data-src",
      "data-lazy",
      "data-lazy-src",
      "data-bg",
      "src",
    ];
    for (let a = 0; a < attrs.length; a++) {
      const re = new RegExp(attrs[a] + "=[\"']([^\"']+)[\"']", "i");
      const m = tag.match(re);
      if (m && m[1]) {
        consider(m[1], false);
      }
    }
    const dsMatch = tag.match(/data-srcset=["']([^"']+)["']/i);
    if (dsMatch && dsMatch[1]) consider(dsMatch[1], true);
    const ssMatch = tag.match(/\bsrcset=["']([^"']+)["']/i);
    if (ssMatch && ssMatch[1]) consider(ssMatch[1], true);
  }

  const sourceTags = execAll(str, /<source\b[^>]*>/i);
  for (let i = 0; i < sourceTags.length; i++) {
    const tag = sourceTags[i][0];
    const ssMatch = tag.match(/(?:data-srcset|srcset|data-src|src)=["']([^"']+)["']/i);
    if (ssMatch && ssMatch[1]) {
      consider(ssMatch[1], /srcset/i.test(ssMatch[0]));
    }
  }

  const bgMatches = execAll(str, /(?:background-image\s*:\s*url\(|data-bg=)["']?([^"')]+)["')]/i);
  for (let i = 0; i < bgMatches.length; i++) {
    if (bgMatches[i] && bgMatches[i][1]) {
      consider(bgMatches[i][1], false);
    }
  }

  return bestUrl;
}

function parseDurationToSeconds(text) {
  const str = cleanText(text);
  if (!str) return 0;
  const iso = str.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (iso) {
    return (
      (Number.parseInt(iso[1] || "0", 10) || 0) * 3600 +
      (Number.parseInt(iso[2] || "0", 10) || 0) * 60 +
      (Number.parseInt(iso[3] || "0", 10) || 0)
    );
  }
  const timeMatch = str.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (!timeMatch) return 0;
  const parts = timeMatch[1].split(":").map(function (p) {
    return Number.parseInt(p.trim(), 10);
  });
  for (let i = 0; i < parts.length; i++) {
    if (!Number.isFinite(parts[i])) return 0;
  }
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseCompactNumber(text) {
  const raw = cleanText(text).toUpperCase().replace(/,/g, "");
  const match = raw.match(/(\d+(?:\.\d+)?)\s*([KMB])?/);
  if (!match) return 0;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return 0;
  const suffix = match[2] || "";
  if (suffix === "K") return Math.round(num * 1000);
  if (suffix === "M") return Math.round(num * 1000000);
  if (suffix === "B") return Math.round(num * 1000000000);
  return Math.round(num);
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
        params[decodeURIComponent(k.replace(/\+/g, " "))] = decodeURIComponent(v.replace(/\+/g, " "));
      } catch (_) {
        params[k] = v;
      }
    }
  }
  return { pathname: pathname, params: params };
}

function extractVideoSlug(rawId) {
  let s = String(rawId || "").trim();
  if (!s) return "";
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.split("?")[0].split("#")[0];
  s = s.replace(/^\/?(?:es|en|de|fr|it|pt|zh|ja|ru|tr)\//i, "/");
  if (s.indexOf("pb--") === 0) {
    s = s.slice(4);
  }
  const m = s.match(/^\/?videos\/([^/]+)\/?$/i);
  if (m && m[1]) {
    return m[1];
  }
  return s.replace(/^\/+|\/+$/g, "");
}

function extractCreatorSlug(rawAuthorId) {
  let s = String(rawAuthorId || "").trim();
  if (!s) return "";
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.split("?")[0].split("#")[0];
  s = s.replace(/^\/?(?:es|de|fr|it|pt|zh|ja|ru|tr)\//i, "/");
  if (s.indexOf("creator--") === 0) {
    s = s.slice("creator--".length);
  }
  const m = s.match(/^\/?onlyfans-creators\/([^/]+)\/?$/i);
  if (m && m[1]) {
    return m[1];
  }
  const modelsMatch = s.match(/^\/?models\/([^/]+)\/?$/i);
  if (modelsMatch && modelsMatch[1]) {
    return modelsMatch[1];
  }
  return s.replace(/^\/+|\/+$/g, "");
}

function extractGenreInput(rawGenre) {
  if (rawGenre && typeof rawGenre === "object") {
    const rawCandidate =
      rawGenre.url ||
      rawGenre.slug ||
      rawGenre.id ||
      rawGenre.iD ||
      rawGenre.name ||
      "";
    return extractGenreInput(rawCandidate);
  }
  let s = String(rawGenre || "").trim();
  if (!s) return { slug: "", section: "categories" };
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.split("?")[0].split("#")[0];
  s = s.replace(/^\/?(?:es|de|fr|it|pt|zh|ja|ru|tr)\//i, "/");

  let section = "categories";
  if (s.indexOf("tag--") === 0) {
    section = "tags";
    s = s.slice("tag--".length);
  } else if (s.indexOf("genre--") === 0) {
    s = s.slice("genre--".length);
  } else if (s.indexOf("category--") === 0) {
    s = s.slice("category--".length);
  }

  const catMatch = s.match(/^\/?(categories|tags)\/([^/]+)(?:\/\d+)?\/?$/i);
  if (catMatch && catMatch[2]) {
    section = catMatch[1].toLowerCase() === "tags" ? "tags" : "categories";
    return { slug: catMatch[2], section: section };
  }
  return {
    slug: slugifyName(s.replace(/^\/+|\/+$/g, "")) || s.replace(/^\/+|\/+$/g, ""),
    section: section,
  };
}

function extractStudioInput(rawStudio) {
  if (rawStudio && typeof rawStudio === "object") {
    const rawCandidate =
      rawStudio.url ||
      rawStudio.slug ||
      rawStudio.id ||
      rawStudio.iD ||
      rawStudio.authorID ||
      rawStudio.name ||
      "";
    return extractStudioInput(rawCandidate);
  }
  let s = String(rawStudio || "").trim();
  if (!s) return { slug: "", section: "channels", isCreator: false };
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.split("?")[0].split("#")[0];
  s = s.replace(/^\/?(?:es|de|fr|it|pt|zh|ja|ru|tr)\//i, "/");

  if (s.indexOf("creator--") === 0 || /^\/?(?:onlyfans-creators|models)\//i.test(s)) {
    return {
      slug: extractCreatorSlug(s),
      section: "onlyfans-creators",
      isCreator: true,
    };
  }

  let section = "channels";
  if (s.indexOf("studio--") === 0) {
    s = s.slice("studio--".length);
  } else if (s.indexOf("channel--") === 0) {
    s = s.slice("channel--".length);
  }

  const pathMatch = s.match(/^\/?(channels|studios|sites|networks)\/([^/]+)(?:\/\d+)?\/?$/i);
  if (pathMatch && pathMatch[2]) {
    return {
      slug: pathMatch[2],
      section: pathMatch[1].toLowerCase(),
      isCreator: false,
    };
  }
  return {
    slug: s.replace(/^\/+|\/+$/g, ""),
    section: section,
    isCreator: false,
  };
}

function isReservedVideoSlug(slug) {
  const clean = String(slug || "").trim().toLowerCase();
  return (
    !clean ||
    /^(top|latest|most-popular|popular|trending|top-rated|rating|best|categories|tags|search|models|onlyfans-creators|channels|studios|sites|networks|videos|feed|page)$/.test(
      clean
    ) ||
    /^\d{1,4}$/.test(clean)
  );
}

function isReservedTaxonomySlug(slug) {
  const clean = String(slug || "").trim().toLowerCase();
  return (
    !clean ||
    /^(top|latest|most-popular|popular|trending|top-rated|rating|best|categories|tags|search|models|onlyfans-creators|channels|studios|sites|networks|videos|feed|page|all|index)$/.test(
      clean
    ) ||
    /^\d{1,4}$/.test(clean)
  );
}

function normalizeSortMode(rawSort) {
  const s = String(rawSort || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
  if (!s || s === "latest" || s === "recent" || s === "newest" || s === "new" || s === "date") {
    return "latest";
  }
  if (
    s === "popular" ||
    s === "most-popular" ||
    s === "most-viewed" ||
    s === "views" ||
    s === "top" ||
    s === "trending" ||
    s === "hot"
  ) {
    return "popular";
  }
  if (s === "rating" || s === "top-rated" || s === "best" || s === "rated" || s === "likes") {
    return "rating";
  }
  return "latest";
}

function normalizeStreamQuality(rawLabel, rawUrl) {
  const label = String(rawLabel || "").toLowerCase().trim();
  if (label.indexOf("2k") !== -1 || label.indexOf("1440") !== -1) return "1440";
  if (label.indexOf("4k") !== -1 || label.indexOf("2160") !== -1) return "2160";
  if (label.indexOf("1080") !== -1 || label.indexOf("fhd") !== -1 || label.indexOf("fullhd") !== -1)
    return "1080";
  if (label.indexOf("720") !== -1 || label === "hd") return "720";
  if (label.indexOf("480") !== -1 || label === "sd") return "480";
  if (label.indexOf("360") !== -1) return "360";

  const urlMatch = String(rawUrl || "").match(/_(\d{3,4})p\.mp4/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1];

  const numericMatch = label.match(/(\d{3,4})/);
  if (numericMatch && numericMatch[1]) return numericMatch[1];

  return "720";
}

function unwrapAstroProps(node) {
  if (node === null || typeof node !== "object") {
    return node;
  }
  if (Array.isArray(node)) {
    if (node.length === 2 && node[0] === 0) {
      return unwrapAstroProps(node[1]);
    }
    if (node.length === 2 && node[0] === 1 && Array.isArray(node[1])) {
      return node[1].map(function (item) {
        return unwrapAstroProps(item);
      });
    }
    return node.map(function (item) {
      return unwrapAstroProps(item);
    });
  }
  const out = {};
  const keys = Object.keys(node);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    out[k] = unwrapAstroProps(node[k]);
  }
  return out;
}

function buildHedonPreview(fields) {
  const thumb = fields.thumbnail || null;
  const previewVid = fields.previewVideo || null;
  const thumbHeaders = pimpBunnyMediaHeaders(
    {
      "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      "Referer": BASE_URL + "/",
    },
    thumb || BASE_URL,
    true
  );
  const previewHeaders = previewVid
    ? pimpBunnyMediaHeaders({ "Referer": BASE_URL + "/" }, previewVid, true)
    : null;
  const ratingsPct =
    typeof fields.ratingsPositivePercent === "number" ? fields.ratingsPositivePercent : null;

  const unavailableFields = ["maxQuality"];
  if (ratingsPct === null) unavailableFields.push("ratingsPositivePercent");
  if (!thumb) unavailableFields.push("thumbnail");
  if (!previewVid) {
    unavailableFields.push("previewVideo", "previewVideoHttpHeaders");
  }

  return {
    iD: String(fields.iD || ""),
    title: String(fields.title || "Untitled"),
    plugin: PLUGIN_CODE_NAME,
    thumbnail: thumb,
    thumbnailHttpHeaders: thumbHeaders,
    thumbnailBinary: null,
    previewVideo: previewVid,
    previewVideoHttpHeaders: previewHeaders,
    duration: Number(fields.duration || 0) || 0,
    viewsTotal: Number(fields.viewsTotal || 0) || 0,
    ratingsPositivePercent: ratingsPct,
    maxQuality: null,
    virtualReality: false,
    authorName: String(fields.authorName || "PimpBunny"),
    authorID: String(fields.authorID || "unknown"),
    verifiedAuthor: false,
    lastWatched: null,
    addedOn: null,
    unavailableFields: unavailableFields,
    scrapeFailException: null,
  };
}

function logBunnyShieldIfBlocked(contextLabel, res) {
  if (!res) {
    consoleLog("error", "[PimpBunny] " + contextLabel + ": sin respuesta HTTP");
    return true;
  }
  if (isBunnyShieldChallenge(res)) {
    consoleLog(
      "warning",
      "[PimpBunny] " +
        contextLabel +
        ": Bunny Shield desafio CDN (HTTP " +
        getStatusCode(res) +
        "). Usa setClearanceCookie(cookie) si es necesario."
    );
    return true;
  }
  return false;
}

function buildSortedListingUrls(basePath, page, sortMode, queryKeyForPage) {
  const cleanBase =
    basePath.slice(-1) === "/" ? basePath : basePath + "/";
  const p = Number.isFinite(Number(page)) ? Math.max(0, Number(page)) : 0;
  const pageQueryKey = queryKeyForPage || "from_videos";
  const sort = normalizeSortMode(sortMode);
  const candidates = [];
  const seen = {};

  function pushUnique(u) {
    if (u && !seen[u]) {
      seen[u] = true;
      candidates.push(u);
    }
  }

  function pushPaginatedVariants(pathBase, extraQuery) {
    const absBase = pathBase.indexOf("http") === 0 ? pathBase : BASE_URL + pathBase;
    if (p <= 0) {
      pushUnique(extraQuery ? absBase + "?" + extraQuery : absBase);
      return;
    }
    if (extraQuery) {
      pushUnique(absBase + (p + 1) + "/?" + extraQuery);
      pushUnique(absBase + "?" + extraQuery + "&" + pageQueryKey + "=" + (p + 1));
      pushUnique(absBase + "?" + extraQuery + "&page=" + (p + 1));
      pushUnique(absBase + "page/" + (p + 1) + "/?" + extraQuery);
    } else {
      pushUnique(absBase + (p + 1) + "/");
      pushUnique(absBase + "?" + pageQueryKey + "=" + (p + 1));
      pushUnique(absBase + "?page=" + (p + 1));
      pushUnique(absBase + "page/" + (p + 1) + "/");
    }
  }

  if (sort === "popular") {
    const remembered = discoveredSortPattern.popular;
    if (remembered === "top") {
      pushPaginatedVariants(cleanBase + "top/", "");
    } else if (remembered === "most-popular") {
      pushPaginatedVariants(cleanBase + "most-popular/", "");
    } else if (remembered === "query_viewed") {
      pushPaginatedVariants(cleanBase, "sort_by=video_viewed");
    }
    pushPaginatedVariants(cleanBase + "top/", "");
    pushPaginatedVariants(cleanBase + "most-popular/", "");
    pushPaginatedVariants(cleanBase, "sort_by=video_viewed");
  } else if (sort === "rating") {
    const remembered = discoveredSortPattern.rating;
    if (remembered === "top-rated") {
      pushPaginatedVariants(cleanBase + "top-rated/", "");
    } else if (remembered === "rating") {
      pushPaginatedVariants(cleanBase + "rating/", "");
    } else if (remembered === "query_rating") {
      pushPaginatedVariants(cleanBase, "sort_by=rating");
    } else if (remembered === "top_query_rating") {
      pushPaginatedVariants(cleanBase + "top/", "sort_by=rating");
    }
    pushPaginatedVariants(cleanBase + "top-rated/", "");
    pushPaginatedVariants(cleanBase + "rating/", "");
    pushPaginatedVariants(cleanBase, "sort_by=rating");
    pushPaginatedVariants(cleanBase + "top/", "sort_by=rating");
  } else {
    pushPaginatedVariants(cleanBase, "");
  }

  return candidates;
}

function rememberSortPatternFromUrl(sort, url) {
  if (sort === "popular") {
    if (url.indexOf("/top/") !== -1) discoveredSortPattern.popular = "top";
    else if (url.indexOf("/most-popular/") !== -1) discoveredSortPattern.popular = "most-popular";
    else if (url.indexOf("sort_by=video_viewed") !== -1)
      discoveredSortPattern.popular = "query_viewed";
  } else if (sort === "rating") {
    if (url.indexOf("/top-rated/") !== -1) discoveredSortPattern.rating = "top-rated";
    else if (url.indexOf("/rating/") !== -1) discoveredSortPattern.rating = "rating";
    else if (url.indexOf("/top/?sort_by=rating") !== -1)
      discoveredSortPattern.rating = "top_query_rating";
    else if (url.indexOf("sort_by=rating") !== -1)
      discoveredSortPattern.rating = "query_rating";
  }
}

// ---------- Card & Taxonomy Parsers ----------

function parseAstroVideoCards(html) {
  const items = [];
  const seen = {};
  const text = String(html || "").replace(/src=["']data:image\/[^"']+["']/gi, 'src=""');
  const hasB6mAnchor = /<a[^>]*class=["'][^"']*b6m-video[^"']*["']/i.test(text);
  const splitRegex = hasB6mAnchor
    ? /<a[^>]*class=["'][^"']*b6m-video[^"']*["'][^>]*href=/i
    : /<div[^>]*class=["']col["'][^>]*>\s*<div[^>]*class=["'][^"']*_wrapper_[a-z0-9]+_\d+[^"']*["'][^>]*>/i;
  const blocks = text.split(splitRegex);

  for (let i = 1; i < blocks.length; i++) {
    const chunk = (hasB6mAnchor ? "<a href=" : "") + blocks[i].slice(0, 5000);
    const linkMatch = chunk.match(
      /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?(\/videos\/([^/"'?#]+)\/?)["'][^>]*>/i
    );
    if (!linkMatch) continue;
    const slug = decodeURIComponent(linkMatch[2] || "");
    if (isReservedVideoSlug(slug) || seen[slug]) continue;

    const thumbnail = pickBestImageFromChunk(chunk);
    const previewMatch = chunk.match(/data-preview(?:-url)?=["']([^"']+)["']/i);
    const previewVideo = previewMatch ? absoluteUrl(previewMatch[1]) : null;

    const durMatch = chunk.match(
      /<div[^>]*class=["'][^"']*_duration_[^"']*["'][^>]*>([^<]+)<\/div>/i
    );
    const duration = durMatch ? parseDurationToSeconds(durMatch[1]) : 0;

    let title = "";
    const titleAttrMatch = chunk.match(
      /<div[^>]*class=["'][^"']*_title_[^"']*["'][^>]*title=["']([^"']+)["'][^>]*>/i
    );
    if (titleAttrMatch && titleAttrMatch[1]) {
      title = cleanText(titleAttrMatch[1]);
    }
    if (!title) {
      const titleInnerMatch = chunk.match(
        /<div[^>]*class=["'][^"']*_title_[^"']*["'][^>]*>([^<]+)<\/div>/i
      );
      if (titleInnerMatch && titleInnerMatch[1]) {
        title = cleanText(titleInnerMatch[1]);
      }
    }
    if (!title) {
      const altMatch = chunk.match(/<img[^>]+alt=["']([^"']+)["']/i);
      if (altMatch && altMatch[1]) {
        title = cleanText(altMatch[1]);
      }
    }
    if (!title) {
      title = humanizeSlug(slug);
    }

    let authorID = "unknown";
    let authorName = "PimpBunny";
    const modelsBlockMatch = chunk.match(
      /<div[^>]*class=["'][^"']*_models_[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    );
    const authorSource = modelsBlockMatch ? modelsBlockMatch[1] : chunk;
    const creatorMatch = authorSource.match(
      /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(?:onlyfans-creators|models)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (creatorMatch) {
      const cSlug = extractCreatorSlug(creatorMatch[1]);
      const attrNameMatch = creatorMatch[2].match(/title=["']([^"']+)["']/i);
      const parsedName = attrNameMatch
        ? cleanText(attrNameMatch[1])
        : cleanText(creatorMatch[2]);
      if (cSlug && !isReservedTaxonomySlug(cSlug)) {
        authorID = cSlug;
        authorName = parsedName || humanizeSlug(cSlug);
      }
    }

    let viewsTotal = 0;
    let ratingsPositivePercent = null;
    const statsIdx = chunk.search(/class=["'][^"']*_stats_[^"']*["']/i);
    const statsBlock = statsIdx !== -1 ? chunk.slice(statsIdx, statsIdx + 1800) : "";
    const spanMatches = statsBlock ? execAll(statsBlock, /<span[^>]*>([^<]+)<\/span>/i) : [];
    if (spanMatches.length >= 1) {
      viewsTotal = parseCompactNumber(spanMatches[0][1]);
    }
    if (spanMatches.length >= 2) {
      const pctMatch = cleanText(spanMatches[1][1]).match(/(\d+(?:\.\d+)?)\s*%/);
      if (pctMatch) {
        ratingsPositivePercent = Math.round(Number.parseFloat(pctMatch[1]));
      }
    }

    seen[slug] = true;
    items.push(
      buildHedonPreview({
        iD: slug,
        title: title,
        thumbnail: thumbnail,
        previewVideo: previewVideo,
        duration: duration,
        viewsTotal: viewsTotal,
        ratingsPositivePercent: ratingsPositivePercent,
        authorName: authorName,
        authorID: authorID,
      })
    );
  }

  return items;
}

function parseLegacyUiCards(html) {
  const items = [];
  const seen = {};
  const strippedHtml = String(html || "").replace(/src=["']data:[^"']*["']/gi, 'src=""');
  const blocks = strippedHtml.split(/class=["'][^"']*ui-card-root[^"']*["']/i);

  for (let i = 1; i < blocks.length; i++) {
    const chunk = blocks[i].slice(0, 6000);
    const linkMatch = chunk.match(
      /href=["'](?:https?:\/\/pimpbunny\.com)?(\/videos\/([^/"'?#]+)\/?)["']/i
    );
    if (!linkMatch) continue;
    const slug = decodeURIComponent(linkMatch[2] || "");
    if (isReservedVideoSlug(slug) || seen[slug]) continue;

    const thumbnail = pickBestImageFromChunk(chunk);
    const previewMatch = chunk.match(/data-preview(?:-url)?=["']([^"']+)["']/i);
    const previewVideo = previewMatch ? absoluteUrl(previewMatch[1]) : null;

    const durMatch =
      chunk.match(/ui-card-duration[^"']*["'][^>]*>([^<]+)<\/div>/i) ||
      chunk.match(/>(\d{1,2}:\d{2}(?::\d{2})?)</);
    const duration = durMatch ? parseDurationToSeconds(durMatch[1]) : 0;

    const titleMatch = chunk.match(/ui-card-title[^"']*["'][^>]*>([^<]+)<\/div>/i);
    const altMatch = chunk.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const title = cleanText(
      (titleMatch && titleMatch[1]) || (altMatch && altMatch[1]) || humanizeSlug(slug)
    );

    let authorID = "unknown";
    let authorName = "PimpBunny";
    const modelMatch = chunk.match(
      /ui-card-related-models[\s\S]*?<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?\/(?:onlyfans-creators|models)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (modelMatch) {
      const cSlug = extractCreatorSlug(modelMatch[1]);
      if (cSlug && !isReservedTaxonomySlug(cSlug)) {
        authorID = cSlug;
        authorName = cleanText(modelMatch[2]) || humanizeSlug(cSlug);
      }
    }

    let viewsTotal = 0;
    const infoIdx = chunk.search(/ui-card-info__/i);
    if (infoIdx !== -1) {
      const spanM = chunk.slice(infoIdx, infoIdx + 1600).match(/<span[^>]*>([^<]+)<\/span>/i);
      if (spanM && spanM[1]) {
        viewsTotal = parseCompactNumber(spanM[1]);
      }
    }

    seen[slug] = true;
    items.push(
      buildHedonPreview({
        iD: slug,
        title: title,
        thumbnail: thumbnail,
        previewVideo: previewVideo,
        duration: duration,
        viewsTotal: viewsTotal,
        ratingsPositivePercent: null,
        authorName: authorName,
        authorID: authorID,
      })
    );
  }
  return items;
}

function parseFallbackVideoLinks(html) {
  const items = [];
  const seen = {};
  const strippedHtml = String(html || "").replace(/src=["']data:[^"']*["']/gi, 'src=""');
  const matches = execAll(
    strippedHtml,
    /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(\/videos\/([^/"'?#]+)\/?)["'][^>]*>([\s\S]*?)<\/a>/i
  );

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const slug = decodeURIComponent(m[2] || "");
    if (isReservedVideoSlug(slug) || seen[slug]) continue;
    const inner = m[3] || "";
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const title = cleanText(altMatch ? altMatch[1] : inner) || humanizeSlug(slug);
    seen[slug] = true;
    items.push(
      buildHedonPreview({
        iD: slug,
        title: title,
        thumbnail: pickBestImageFromChunk(inner),
        previewVideo: null,
        duration: 0,
        viewsTotal: 0,
        ratingsPositivePercent: null,
        authorName: "PimpBunny",
        authorID: "unknown",
      })
    );
  }

  return items;
}

function parseVideosFromHtml(html) {
  const astro = parseAstroVideoCards(html);
  if (astro.length > 0) return astro;
  const legacy = parseLegacyUiCards(html);
  if (legacy.length > 0) return legacy;
  return parseFallbackVideoLinks(html);
}

function buildCreatorModelItem(fields) {
  const slug = fields.slug;
  const name = fields.name || humanizeSlug(slug);
  const videoCount = Number(fields.videoCount || 0) || 0;
  const thumbnail = fields.thumbnail || null;
  const section = fields.section === "models" ? "models" : "onlyfans-creators";
  const localePrefix = fields.localePrefix || "";
  const profileUrl =
    BASE_URL + localePrefix + "/" + section + "/" + encodeURIComponent(slug) + "/";
  const preview = buildHedonPreview({
    iD: "creator--" + slug,
    title: videoCount > 0 ? name + " (" + videoCount + " videos)" : name,
    thumbnail: thumbnail,
    previewVideo: null,
    duration: 0,
    viewsTotal: videoCount,
    ratingsPositivePercent: null,
    authorName: name,
    authorID: slug,
  });

  return Object.assign({}, preview, {
    id: slug,
    slug: slug,
    name: name,
    url: profileUrl,
    avatar: thumbnail,
    avatarUrl: thumbnail,
    image: thumbnail,
    videoCount: videoCount,
  });
}

function extractCreatorsFromAstroProps(html) {
  const out = [];
  const seen = {};
  const islandMatches = execAll(
    String(html || ""),
    /<astro-island[^>]*props=["']([^"']+)["'][^>]*>/i
  );
  for (let i = 0; i < islandMatches.length; i++) {
    const rawProps = islandMatches[i][1];
    if (
      rawProps.indexOf("creator") === -1 &&
      rawProps.indexOf("model") === -1 &&
      rawProps.indexOf("avatar") === -1
    ) {
      continue;
    }
    let parsed = null;
    try {
      parsed = unwrapAstroProps(JSON.parse(unescapeHtml(rawProps)));
    } catch (_) {
      parsed = null;
    }
    if (!parsed || typeof parsed !== "object") continue;

    const lists = [];
    const keys = Object.keys(parsed);
    for (let k = 0; k < keys.length; k++) {
      const val = parsed[keys[k]];
      if (Array.isArray(val) && val.length > 0) lists.push(val);
    }
    for (let l = 0; l < lists.length; l++) {
      const arr = lists[l];
      for (let j = 0; j < arr.length; j++) {
        const entry = arr[j];
        if (!entry || typeof entry !== "object") continue;
        const slug = extractCreatorSlug(entry.slug || entry.url || entry.id || "");
        if (!slug || isReservedTaxonomySlug(slug) || seen[slug]) continue;
        const rawImg =
          entry.avatarUrl ||
          entry.avatar ||
          entry.image ||
          entry.photo ||
          entry.thumbnail ||
          entry.cover ||
          null;
        const img = rawImg ? cleanImageUrl(rawImg) : null;
        const name = cleanText(entry.name || entry.title || entry.displayName || "") || humanizeSlug(slug);
        if (!name || /^(?:onlyfans creators|creators|models)$/i.test(name)) continue;
        const videoCount = Number(entry.videoCount || entry.videosCount || entry.videos_count || entry.totalVideos || 0) || 0;
        seen[slug] = true;
        out.push(
          buildCreatorModelItem({
            slug: slug,
            name: name,
            section: "onlyfans-creators",
            thumbnail: img,
            videoCount: videoCount,
          })
        );
      }
    }
  }
  return out;
}

function parseCreatorsFromHtml(html) {
  const bySlug = {};
  const order = [];
  const rawHtml = String(html || "");
  const strippedHtml = rawHtml
    .replace(/<script(?![^>]*type=["']application\/json["'])[\s\S]*?<\/script>/gi, " ")
    .replace(/src=["']data:[^"']*["']/gi, 'src=""');
  const bodyWithoutChrome = strippedHtml
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ");

  function upsertCreator(slug, section, localePrefix, rawName, thumbnail, videoCount) {
    if (!slug || isReservedTaxonomySlug(slug)) return;
    const cleanedName = cleanText(rawName || "")
      .replace(/\(\s*\d+(?:,\d+)*\s*videos?\s*\)/i, "")
      .replace(/\b\d+(?:,\d+)*\s*videos?\b/i, "")
      .trim();
    if (/^(?:onlyfans creators|creators|creadoras|models|modelos|all models|view all|see all|ver todo)$/i.test(cleanedName)) {
      return;
    }
    const finalName = cleanedName || humanizeSlug(slug);
    if (!bySlug[slug]) {
      bySlug[slug] = {
        slug: slug,
        section: section || "onlyfans-creators",
        localePrefix: localePrefix || "",
        name: finalName,
        thumbnail: thumbnail || null,
        videoCount: Number(videoCount || 0) || 0,
      };
      order.push(slug);
    } else {
      if (!bySlug[slug].thumbnail && thumbnail) {
        bySlug[slug].thumbnail = thumbnail;
      }
      if (bySlug[slug].name === humanizeSlug(slug) && finalName !== humanizeSlug(slug)) {
        bySlug[slug].name = finalName;
      }
      if (!bySlug[slug].videoCount && videoCount > 0) {
        bySlug[slug].videoCount = videoCount;
      }
    }
  }

  let cardSplitRegex = null;
  if (bodyWithoutChrome.indexOf("ui-card-model") !== -1) {
    cardSplitRegex = /class=["'][^"']*ui-card-root[^"']*["']/i;
  } else if (/<div[^>]*class=["'][^"']*(?:model-card|creator-card|\bcol(?:-[a-z0-9-]+)*\b)[^"']*["'][^>]*>/i.test(bodyWithoutChrome)) {
    cardSplitRegex = /<div[^>]*class=["'][^"']*(?:model-card|creator-card|\bcol(?:-[a-z0-9-]+)*\b)[^"']*["'][^>]*>/i;
  } else if (/<div[^>]*class=["'][^"']*_wrapper_[a-z0-9]+_\d+[^"']*["'][^>]*>/i.test(bodyWithoutChrome)) {
    cardSplitRegex = /<div[^>]*class=["'][^"']*_wrapper_[a-z0-9]+_\d+[^"']*["'][^>]*>/i;
  } else {
    cardSplitRegex = /<a[^>]*class=["'][^"']*b6m-(?:model|creator)[^"']*["'][^>]*href=/i;
  }

  const blocks = bodyWithoutChrome.split(cardSplitRegex);
  const reAnchor = /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(onlyfans-creators|models)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i;

  for (let i = 1; i < blocks.length; i++) {
    const isB6m = /b6m-(?:model|creator)/i.test(cardSplitRegex.source);
    const chunk = (isB6m ? "<a href=" : "") + blocks[i].slice(0, 5000);
    const chunkCreatorLinks = execAll(
      chunk,
      /\/(?:onlyfans-creators|models)\/([^/"'?#]+)\/?/i
    );
    const distinctSlugsInChunk = {};
    for (let u = 0; u < chunkCreatorLinks.length; u++) {
      const candidateSlug = extractCreatorSlug(chunkCreatorLinks[u][1]);
      if (candidateSlug && !isReservedTaxonomySlug(candidateSlug)) {
        distinctSlugsInChunk[candidateSlug] = true;
      }
    }
    if (Object.keys(distinctSlugsInChunk).length > 1) {
      continue;
    }

    const linkMatch = chunk.match(reAnchor);
    if (!linkMatch) continue;
    const localePrefix = linkMatch[1] || "";
    const section = linkMatch[2].toLowerCase();
    const slug = extractCreatorSlug(linkMatch[3]);
    if (!slug || isReservedTaxonomySlug(slug)) continue;

    const thumbnail = pickBestImageFromChunk(chunk);
    let name = "";
    const titleAttr = chunk.match(/class=["'][^"']*(?:text-truncate|_title_|_name_)[^"']*["'][^>]*title=["']([^"']+)["']/i);
    if (titleAttr && titleAttr[1]) name = cleanText(titleAttr[1]);
    if (!name) {
      const truncateInner = chunk.match(
        /<(?:div|span|h2|h3|p)[^>]*class=["'][^"']*(?:text-truncate|_title_|_name_|model-name|creator-name)[^"']*["'][^>]*>([^<]+)<\/(?:div|span|h2|h3|p)>/i
      );
      if (truncateInner && truncateInner[1]) name = cleanText(truncateInner[1]);
    }
    if (!name) {
      const altMatch = chunk.match(/<img[^>]+alt=["']([^"']+)["']/i);
      if (altMatch && altMatch[1]) name = cleanText(altMatch[1]);
    }
    if (!name) {
      name = cleanText(linkMatch[4]);
    }

    const countMatch = chunk.match(/(\d+(?:,\d+)*)\s*(?:videos?|v[ií]deos?)/i);
    const videoCount = countMatch
      ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
      : 0;

    upsertCreator(slug, section, localePrefix, name, thumbnail, videoCount);
  }

  // Pass 2: anchor scan (also merges missing photos when image & name use separate anchors/wrappers)
  const anchorMatches = execAll(
    bodyWithoutChrome,
    /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(onlyfans-creators|models)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
  );
  for (let i = 0; i < anchorMatches.length; i++) {
    const m = anchorMatches[i];
    const localePrefix = m[1] || "";
    const section = m[2].toLowerCase();
    const slug = extractCreatorSlug(m[3]);
    if (!slug || isReservedTaxonomySlug(slug)) continue;

    const inner = m[4] || "";
    const titleMatch = m[0].match(/title=["']([^"']+)["']/i);
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const rawLabel = cleanText((titleMatch && titleMatch[1]) || (altMatch && altMatch[1]) || inner);
    if (/^(?:onlyfans creators|creators|creadoras|models|modelos|all models|view all|see all|ver todo)$/i.test(rawLabel)) {
      continue;
    }

    let thumb = pickBestImageFromChunk(inner);
    let nearbyCount = 0;
    const innerCountMatch = inner.match(/(\d+(?:,\d+)*)\s*(?:videos?|v[ií]deos?)/i);
    if (innerCountMatch) {
      nearbyCount = Number.parseInt(String(innerCountMatch[1]).replace(/,/g, ""), 10) || 0;
    }

    if ((!thumb || !nearbyCount) && typeof m.index === "number") {
      const ctxStart = Math.max(0, m.index - 500);
      const ctxEnd = Math.min(bodyWithoutChrome.length, m.index + m[0].length + 500);
      const nearby = bodyWithoutChrome.slice(ctxStart, ctxEnd);
      const nearbyCreatorLinks = execAll(
        nearby,
        /\/(?:onlyfans-creators|models)\/([^/"'?#]+)\/?/i
      );
      const nearbyDistinct = {};
      for (let k = 0; k < nearbyCreatorLinks.length; k++) {
        const s = extractCreatorSlug(nearbyCreatorLinks[k][1]);
        if (s && !isReservedTaxonomySlug(s)) nearbyDistinct[s] = true;
      }
      if (Object.keys(nearbyDistinct).length <= 1) {
        if (!thumb) thumb = pickBestImageFromChunk(nearby);
        if (!nearbyCount) {
          const nc = nearby.match(/(\d+(?:,\d+)*)\s*(?:videos?|v[ií]deos?)/i);
          if (nc) nearbyCount = Number.parseInt(String(nc[1]).replace(/,/g, ""), 10) || 0;
        }
      }
    }

    upsertCreator(slug, section, localePrefix, rawLabel, thumb, nearbyCount);
  }

  if (order.length === 0) {
    return extractCreatorsFromAstroProps(rawHtml);
  }

  const fromAstro = extractCreatorsFromAstroProps(rawHtml);
  for (let i = 0; i < fromAstro.length; i++) {
    const a = fromAstro[i];
    if (bySlug[a.slug] && !bySlug[a.slug].thumbnail && a.thumbnail) {
      bySlug[a.slug].thumbnail = a.thumbnail;
    }
  }

  return order.map(function (slug) {
    return buildCreatorModelItem(bySlug[slug]);
  });
}

function cleanGenreDisplayName(rawName, slug) {
  let name = cleanText(rawName)
    .replace(/\(\s*\d+(?:,\d+)*\s*(?:videos?)?\s*\)/gi, "")
    .replace(/\b\d+(?:,\d+)*\s*videos?\b/gi, "")
    .replace(/\s+\d+$/, "")
    .trim();
  if (!name || /^\d+$/.test(name)) {
    name = humanizeSlug(slug);
  }
  return name;
}

function parseGenresFromHtml(html) {
  const bySlug = {};
  const order = [];
  const strippedHtml = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/src=["']data:[^"']*["']/gi, 'src=""');

  function registerGenre(slug, section, name, thumbnail, videoCount) {
    if (!slug || isReservedTaxonomySlug(slug)) return;
    const cleanName = cleanGenreDisplayName(name, slug);
    const url =
      BASE_URL +
      "/" +
      (section === "tags" ? "tags" : "categories") +
      "/" +
      encodeURIComponent(slug) +
      "/";
    const thumbHeaders = thumbnail
      ? pimpBunnyMediaHeaders(
          {
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            "Referer": BASE_URL + "/categories/",
          },
          thumbnail,
          true
        )
      : null;

    if (!bySlug[slug]) {
      bySlug[slug] = {
        id: slug,
        iD: slug,
        slug: slug,
        name: cleanName,
        title: cleanName,
        url: url,
        thumbnail: thumbnail || null,
        thumbnailHttpHeaders: thumbHeaders,
        videoCount: Number(videoCount || 0) || 0,
        plugin: PLUGIN_CODE_NAME,
      };
      order.push(slug);
    } else {
      if (!bySlug[slug].thumbnail && thumbnail) {
        bySlug[slug].thumbnail = thumbnail;
        bySlug[slug].thumbnailHttpHeaders = thumbHeaders;
      }
      if (!bySlug[slug].videoCount && videoCount > 0) {
        bySlug[slug].videoCount = videoCount;
      }
      if (bySlug[slug].name === humanizeSlug(slug) && cleanName !== bySlug[slug].name) {
        bySlug[slug].name = cleanName;
        bySlug[slug].title = cleanName;
      }
    }
  }

  const cardSplit =
    strippedHtml.indexOf("ui-card-root") !== -1
      ? /class=["'][^"']*ui-card-root[^"']*["']/i
      : /<div[^>]*class=["'][^"']*(?:_wrapper_[a-z0-9]+_\d+|category-card|b6m-category)[^"']*["'][^>]*>/i;
  const blocks = strippedHtml.split(cardSplit);
  for (let i = 1; i < blocks.length; i++) {
    const chunk = blocks[i].slice(0, 4000);
    const linkMatch = chunk.match(
      /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(categories|tags)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;
    const section = linkMatch[1].toLowerCase();
    const slug = decodeURIComponent(linkMatch[2] || "");
    const titleAttr = chunk.match(
      /class=["'][^"']*(?:_title_|text-truncate|ui-card-title)[^"']*["'][^>]*title=["']([^"']+)["']/i
    );
    const titleInner = chunk.match(
      /<(?:div|span|h2|h3)[^>]*class=["'][^"']*(?:_title_|text-truncate|ui-card-title)[^"']*["'][^>]*>([^<]+)<\/(?:div|span|h2|h3)>/i
    );
    const altMatch = chunk.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const rawName =
      (titleAttr && titleAttr[1]) ||
      (titleInner && titleInner[1]) ||
      (altMatch && altMatch[1]) ||
      linkMatch[3];
    const countMatch =
      chunk.match(/(\d+(?:,\d+)*)\s*videos?/i) ||
      chunk.match(/<span[^>]*class=["'][^"']*(?:count|total)[^"']*["'][^>]*>\s*(\d+(?:,\d+)*)\s*<\/span>/i);
    const count = countMatch
      ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
      : 0;
    registerGenre(slug, section, rawName, pickBestImageFromChunk(chunk), count);
  }

  const anchorMatches = execAll(
    strippedHtml,
    /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(categories|tags)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
  );
  for (let i = 0; i < anchorMatches.length; i++) {
    const m = anchorMatches[i];
    const section = m[1].toLowerCase();
    const slug = decodeURIComponent(m[2] || "");
    const inner = m[3] || "";
    const titleAttr = m[0].match(/title=["']([^"']+)["']/i);
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const rawName = (titleAttr && titleAttr[1]) || (altMatch && altMatch[1]) || inner;
    const countMatch = inner.match(/(\d+(?:,\d+)*)\s*videos?/i);
    const count = countMatch
      ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
      : 0;
    registerGenre(slug, section, rawName, pickBestImageFromChunk(inner), count);
  }

  return order.map(function (slug) {
    return bySlug[slug];
  });
}

function parseStudiosFromHtml(html) {
  const studios = [];
  const seen = {};
  const strippedHtml = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/src=["']data:[^"']*["']/gi, 'src=""');

  function addStudio(section, slug, rawName, thumbnail, videoCount) {
    const cleanSlug = decodeURIComponent(String(slug || "").trim());
    if (!cleanSlug || isReservedTaxonomySlug(cleanSlug) || seen[cleanSlug]) return;
    const name = cleanGenreDisplayName(rawName, cleanSlug);
    if (/^(?:channels|studios|sites|networks|all channels|all studios|view all)$/i.test(name)) {
      return;
    }
    const url =
      BASE_URL + "/" + section.toLowerCase() + "/" + encodeURIComponent(cleanSlug) + "/";
    const preview = buildHedonPreview({
      iD: "studio--" + cleanSlug,
      title: videoCount > 0 ? name + " (" + videoCount + " videos)" : name,
      thumbnail: thumbnail || null,
      previewVideo: null,
      duration: 0,
      viewsTotal: videoCount || 0,
      ratingsPositivePercent: null,
      authorName: name,
      authorID: "studio--" + cleanSlug,
    });
    seen[cleanSlug] = true;
    studios.push(
      Object.assign({}, preview, {
        id: cleanSlug,
        slug: cleanSlug,
        name: name,
        url: url,
        avatar: thumbnail || FALLBACK_AVATAR,
        avatarUrl: thumbnail || FALLBACK_AVATAR,
        videoCount: Number(videoCount || 0) || 0,
      })
    );
  }

  const cardSplit =
    strippedHtml.indexOf("ui-card-root") !== -1
      ? /class=["'][^"']*ui-card-root[^"']*["']/i
      : /<div[^>]*class=["'][^"']*(?:_wrapper_[a-z0-9]+_\d+|channel-card|studio-card)[^"']*["'][^>]*>/i;
  const blocks = strippedHtml.split(cardSplit);
  for (let i = 1; i < blocks.length; i++) {
    const chunk = blocks[i].slice(0, 4500);
    const linkMatch = chunk.match(
      /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(channels|studios|sites|networks)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;
    const titleInner = chunk.match(
      /<(?:div|span|h2|h3)[^>]*class=["'][^"']*(?:_title_|text-truncate|ui-card-title)[^"']*["'][^>]*>([^<]+)<\/(?:div|span|h2|h3)>/i
    );
    const altMatch = chunk.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const rawName = (titleInner && titleInner[1]) || (altMatch && altMatch[1]) || linkMatch[3];
    const countMatch = chunk.match(/(\d+(?:,\d+)*)\s*videos?/i);
    const videoCount = countMatch
      ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
      : 0;
    addStudio(
      linkMatch[1],
      linkMatch[2],
      rawName,
      pickBestImageFromChunk(chunk),
      videoCount
    );
  }

  if (studios.length === 0) {
    const bodyWithoutChrome = strippedHtml
      .replace(/<header[\s\S]*?<\/header>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ");
    const anchorMatches = execAll(
      bodyWithoutChrome,
      /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(channels|studios|sites|networks)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
    );
    for (let i = 0; i < anchorMatches.length; i++) {
      const m = anchorMatches[i];
      const inner = m[3] || "";
      const titleAttr = m[0].match(/title=["']([^"']+)["']/i);
      const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
      const rawName = (titleAttr && titleAttr[1]) || (altMatch && altMatch[1]) || inner;
      const countMatch = inner.match(/(\d+(?:,\d+)*)\s*videos?/i);
      const videoCount = countMatch
        ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
        : 0;
      addStudio(m[1], m[2], rawName, pickBestImageFromChunk(inner), videoCount);
    }
  }

  return studios;
}

// ---------- OpenPlayer, Actors & Stream Headers Parsers ----------

function normalizeHeaderObject(rawHeaders) {
  if (!rawHeaders || typeof rawHeaders !== "object" || Array.isArray(rawHeaders)) {
    return null;
  }
  const out = {};
  const keys = Object.keys(rawHeaders);
  for (let i = 0; i < keys.length; i++) {
    const k = String(keys[i] || "").trim();
    const v = rawHeaders[keys[i]];
    if (!k || v === null || typeof v === "undefined" || typeof v === "object") continue;
    out[k] = String(v);
  }
  return Object.keys(out).length > 0 ? out : null;
}

function collectSourceExplicitHeaders(entry, parsedProps) {
  const merged = {};
  const globalHdrs =
    normalizeHeaderObject(parsedProps && (parsedProps.headers || parsedProps.httpHeaders)) || null;
  const entryHdrs =
    normalizeHeaderObject(entry && (entry.headers || entry.httpHeaders)) || null;
  if (globalHdrs) Object.assign(merged, globalHdrs);
  if (entryHdrs) Object.assign(merged, entryHdrs);
  if (entry && entry.referer && !merged.Referer && !merged.referer) {
    merged.Referer = String(entry.referer);
  }
  if (entry && entry.origin && !merged.Origin && !merged.origin) {
    merged.Origin = String(entry.origin);
  }
  return Object.keys(merged).length > 0 ? merged : null;
}

function extractOpenPlayerData(html) {
  const m3u8Uris = {};
  const streamMeta = {};
  let thumbnailsInfo = null;
  let poster = null;
  let durationSeconds = 0;

  function registerSource(qualityKey, streamUrl, explicitHeaders) {
    const cleanUrl = unescapeHtml(String(streamUrl || "")).trim();
    if (!cleanUrl || /_preview\.mp4/i.test(cleanUrl) || /\.mp4\.jpg/i.test(cleanUrl)) {
      return;
    }
    if (!m3u8Uris[qualityKey]) {
      m3u8Uris[qualityKey] = cleanUrl;
      streamMeta[qualityKey] = {
        url: cleanUrl,
        explicitHeaders: explicitHeaders || null,
      };
    }
  }

  const islandMatches = execAll(
    String(html || ""),
    /<astro-island[^>]*props=["']([^"']+)["'][^>]*>/i
  );

  for (let i = 0; i < islandMatches.length; i++) {
    const fullTag = islandMatches[i][0];
    const rawProps = islandMatches[i][1];
    if (
      fullTag.indexOf("OpenPlayer") === -1 &&
      rawProps.indexOf("sources") === -1 &&
      rawProps.indexOf("videoId") === -1
    ) {
      continue;
    }

    const decodedProps = unescapeHtml(rawProps);
    let parsedProps = null;
    try {
      parsedProps = unwrapAstroProps(JSON.parse(decodedProps));
    } catch (_) {
      parsedProps = null;
    }

    if (parsedProps && typeof parsedProps === "object") {
      if (Array.isArray(parsedProps.sources)) {
        for (let s = 0; s < parsedProps.sources.length; s++) {
          const entry = parsedProps.sources[s];
          if (!entry || !entry.src) continue;
          const qualityKey = normalizeStreamQuality(entry.name || entry.quality, entry.src);
          registerSource(qualityKey, entry.src, collectSourceExplicitHeaders(entry, parsedProps));
        }
      }

      if (parsedProps.thumbnails && parsedProps.thumbnails.url) {
        thumbnailsInfo = {
          url: unescapeHtml(String(parsedProps.thumbnails.url)),
          count: Number(parsedProps.thumbnails.count || 0),
        };
      }
      if (parsedProps.poster) {
        poster = cleanImageUrl(parsedProps.poster);
      }
      if (parsedProps.duration) {
        durationSeconds = Number(parsedProps.duration) || 0;
      }
    }

    if (Object.keys(m3u8Uris).length === 0) {
      const sourcePairMatches = execAll(
        decodedProps,
        /"(?:name|quality)"\s*:\s*(?:\[0,\s*)?"([^"]+)"[\s\S]{0,180}?"src"\s*:\s*(?:\[0,\s*)?"(https?:\/\/[^"]+?\.(?:mp4|m3u8)[^"]*)"/i
      );
      for (let s = 0; s < sourcePairMatches.length; s++) {
        const qualityKey = normalizeStreamQuality(sourcePairMatches[s][1], sourcePairMatches[s][2]);
        registerSource(qualityKey, sourcePairMatches[s][2], null);
      }
    }
  }

  // Fallback: legacy KVS flashvars / direct mp4 / m3u8 URLs
  if (Object.keys(m3u8Uris).length === 0) {
    const cleanHtml = unescapeHtml(html);
    const kvsMatches = execAll(
      cleanHtml,
      /(video_url|video_alt_url\d*|src)\s*[:=]\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8)[^"']*)["']/i
    );
    for (let i = 0; i < kvsMatches.length; i++) {
      const streamUrl = kvsMatches[i][2];
      const q = normalizeStreamQuality("", streamUrl);
      registerSource(q, streamUrl, null);
    }
  }

  if (Object.keys(m3u8Uris).length === 0) {
    const cleanHtml = unescapeHtml(html);
    const rawStreamMatches = execAll(
      cleanHtml,
      /(https?:\/\/pimpbunny\.com\/(?:get_video|get_file)\/[^"'\s<>]+\.(?:mp4|m3u8)[^"'\s<>]*)/i
    );
    for (let i = 0; i < rawStreamMatches.length; i++) {
      const streamUrl = rawStreamMatches[i][1];
      const q = normalizeStreamQuality("", streamUrl);
      registerSource(q, streamUrl, null);
    }
  }

  if (Object.keys(m3u8Uris).length === 0) {
    const videoSrcMatches = execAll(
      String(html || ""),
      /<source[^>]+src=["']([^"']+\.(?:mp4|m3u8)[^"']*)["'][^>]*>/i
    );
    for (let i = 0; i < videoSrcMatches.length; i++) {
      const streamUrl = absoluteUrl(videoSrcMatches[i][1]);
      const labelMatch = videoSrcMatches[i][0].match(/(?:label|title|res)=["']([^"']+)["']/i);
      const q = normalizeStreamQuality(labelMatch ? labelMatch[1] : "", streamUrl);
      registerSource(q, streamUrl, null);
    }
  }

  const orderedUris = {};
  const orderedMeta = {};
  Object.keys(m3u8Uris)
    .sort(function (a, b) {
      return (Number.parseInt(b, 10) || 0) - (Number.parseInt(a, 10) || 0);
    })
    .forEach(function (key) {
      orderedUris[key] = m3u8Uris[key];
      orderedMeta[key] = streamMeta[key];
    });

  return {
    m3u8Uris: orderedUris,
    streamMeta: orderedMeta,
    thumbnailsInfo: thumbnailsInfo,
    poster: poster,
    durationSeconds: durationSeconds,
  };
}

function buildCandidateHeaderProfilesForStream(streamUrl, pageUrl, explicitHeaders) {
  const host = getUrlHost(streamUrl);
  const firstParty = isFirstPartyPimpBunnyHost(host);
  const cookie = pimpBunnyCookieHeader();
  const baseWithOrigin = {
    "User-Agent": PIMPBUNNY_USER_AGENT,
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": pageUrl,
    "Origin": BASE_URL,
  };
  const refererOnly = {
    "User-Agent": PIMPBUNNY_USER_AGENT,
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": pageUrl,
  };
  const headerless = {
    "User-Agent": PIMPBUNNY_USER_AGENT,
    "Accept": "*/*",
  };

  const candidates = [];
  if (explicitHeaders) {
    const mergedExplicit = Object.assign(
      {
        "User-Agent": PIMPBUNNY_USER_AGENT,
        "Accept": "*/*",
        "Referer": pageUrl,
      },
      explicitHeaders
    );
    if (firstParty && cookie && !mergedExplicit.Cookie) {
      mergedExplicit.Cookie = cookie;
    }
    candidates.push(mergedExplicit);
  }

  if (firstParty) {
    candidates.push({
      "Accept": "*/*",
      "Accept-Language": "en-US,en;q=0.9",
      "Referer": pageUrl,
      "Origin": BASE_URL,
    });
    if (cookie) {
      candidates.push(Object.assign({}, baseWithOrigin, { Cookie: cookie }));
      candidates.push(Object.assign({}, refererOnly, { Cookie: cookie }));
    }
    candidates.push(baseWithOrigin);
    candidates.push(refererOnly);
    candidates.push(headerless);
  } else {
    candidates.push(baseWithOrigin);
    candidates.push(refererOnly);
    candidates.push(headerless);
    if (cookie) {
      candidates.push(Object.assign({}, baseWithOrigin, { Cookie: cookie }));
    }
  }

  return candidates;
}

async function probeStreamHostHeaders(streamUrl, pageUrl, explicitHeaders) {
  const candidates = buildCandidateHeaderProfilesForStream(streamUrl, pageUrl, explicitHeaders);
  const fallbackHeaders = Object.assign({}, candidates[0]);

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    try {
      const probeReqHeaders = Object.assign({ "Range": "bytes=0-1" }, cand);
      const res = await pimpBunnyStreamRequest(streamUrl, probeReqHeaders, { binary: true });
      const status = getStatusCode(res);
      const ct = getHeaderCaseInsensitive(res && res.headers, "content-type").toLowerCase();
      if ((status === 200 || status === 206) && !isBunnyShieldChallenge(res) && ct.indexOf("text/html") === -1) {
        return {
          verified: true,
          headers: Object.assign({}, cand),
        };
      }
    } catch (_) {
      // Try next header profile
    }
  }

  return {
    verified: false,
    headers: fallbackHeaders,
  };
}

async function resolvePerStreamHeaders(m3u8Uris, streamMeta, pageUrl) {
  const keys = Object.keys(m3u8Uris || {});
  const defaultHeaders = pimpBunnyMediaHeaders(
    {
      "Referer": pageUrl,
      "Origin": BASE_URL,
    },
    pageUrl
  );

  if (keys.length === 0) {
    return {
      playbackHttpHeaders: defaultHeaders,
      streamHttpHeaders: {},
    };
  }

  const hostProbeCache = {};
  const streamHttpHeaders = {};

  for (let i = 0; i < keys.length; i++) {
    const q = keys[i];
    const url = m3u8Uris[q];
    const meta = (streamMeta && streamMeta[q]) || {};
    const host = getUrlHost(url) || "__default__";
    const explicitKey = meta.explicitHeaders ? JSON.stringify(meta.explicitHeaders) : "";
    const cacheKey = host + "::" + explicitKey;

    if (!hostProbeCache[cacheKey]) {
      hostProbeCache[cacheKey] = await probeStreamHostHeaders(url, pageUrl, meta.explicitHeaders || null);
    }
    streamHttpHeaders[q] = Object.assign({}, hostProbeCache[cacheKey].headers);
  }

  return {
    playbackHttpHeaders: Object.assign({}, streamHttpHeaders[keys[0]] || defaultHeaders),
    streamHttpHeaders: streamHttpHeaders,
  };
}

function extractMainDetailSliceForActors(cleanHtml) {
  const stripped = String(cleanHtml || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ");

  const h1Idx = stripped.search(/<h1\b/i);
  const searchAfter = h1Idx !== -1 ? h1Idx + 50 : 300;
  const tail = stripped.slice(searchAfter);

  const relMatch = tail.match(
    /(?:class=["'][^"']*(?:b6m-video|ui-card-root|related-videos|_related_)[^"']*["']|id=["']related[^>]*>|>\s*(?:Related Videos|Similar Videos|More Videos|Recommended)\s*<)/i
  );
  if (relMatch && typeof relMatch.index === "number" && relMatch.index > 120) {
    return stripped.slice(0, searchAfter + relMatch.index);
  }
  return stripped;
}

function findModelAvatarInHtml(mainSlice, slug, name) {
  const lowerSlug = String(slug || "").toLowerCase();
  const lowerName = String(name || "").toLowerCase();
  const imgMatches = execAll(mainSlice, /<img[^>]*>/i);
  for (let i = 0; i < imgMatches.length; i++) {
    const tag = imgMatches[i][0];
    const srcMatch =
      tag.match(/data-original=["']([^"']+)["']/i) ||
      tag.match(/data-webp=["']([^"']+)["']/i) ||
      tag.match(/data-src=["']([^"']+)["']/i) ||
      tag.match(/src=["']([^"']+)["']/i);
    if (!srcMatch || !srcMatch[1]) continue;
    const cleaned = cleanImageUrl(srcMatch[1]);
    if (!cleaned) continue;

    const altMatch = tag.match(/alt=["']([^"']+)["']/i);
    const altText = altMatch ? cleanText(altMatch[1]).toLowerCase() : "";
    const isModelPath = /\/contents\/models\/|\/avatars?\//i.test(cleaned);
    if (
      (isModelPath && (!lowerName || cleaned.toLowerCase().indexOf(lowerSlug) !== -1 || altText.indexOf(lowerName) !== -1)) ||
      (lowerSlug && cleaned.toLowerCase().indexOf(lowerSlug) !== -1 && isModelPath) ||
      (altText && lowerName && altText === lowerName && isModelPath)
    ) {
      return cleaned;
    }
  }
  return null;
}

function extractActorsFromVideoDetail(cleanHtml, ld, previewFallback, videoThumbnail) {
  const mainSlice = extractMainDetailSliceForActors(cleanHtml);
  const bySlug = {};
  const order = [];

  function addActor(slug, section, name, avatarUrl) {
    const cleanSlug = extractCreatorSlug(slug);
    if (!cleanSlug || isReservedTaxonomySlug(cleanSlug)) return;
    const cleanName = cleanText(name) || humanizeSlug(cleanSlug);
    if (/^(?:onlyfans creators|creators|models|all models|view all|see all|pimpbunny)$/i.test(cleanName)) {
      return;
    }
    const route = section === "models" ? "models" : "onlyfans-creators";
    const actorUrl = BASE_URL + "/" + route + "/" + encodeURIComponent(cleanSlug) + "/";
    const validAvatar =
      avatarUrl && avatarUrl !== FALLBACK_AVATAR && avatarUrl !== videoThumbnail
        ? avatarUrl
        : null;

    if (!bySlug[cleanSlug]) {
      bySlug[cleanSlug] = {
        id: cleanSlug,
        iD: cleanSlug,
        name: cleanName,
        url: actorUrl,
        avatarUrl: validAvatar,
        avatar: validAvatar,
      };
      order.push(cleanSlug);
    } else {
      if (!bySlug[cleanSlug].avatarUrl && validAvatar) {
        bySlug[cleanSlug].avatarUrl = validAvatar;
        bySlug[cleanSlug].avatar = validAvatar;
      }
      if (bySlug[cleanSlug].name === humanizeSlug(cleanSlug) && cleanName !== bySlug[cleanSlug].name) {
        bySlug[cleanSlug].name = cleanName;
      }
    }
  }

  const anchorMatches = execAll(
    mainSlice,
    /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?(?:\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr))?\/(onlyfans-creators|models)\/([^/"'?#]+)\/?["'][^>]*>([\s\S]*?)<\/a>/i
  );
  for (let i = 0; i < anchorMatches.length; i++) {
    const m = anchorMatches[i];
    const section = m[1].toLowerCase();
    const rawSlug = m[2];
    const inner = m[3] || "";
    const titleMatch = m[0].match(/title=["']([^"']+)["']/i);
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const parsedName = cleanText(
      (titleMatch && titleMatch[1]) || (altMatch && altMatch[1]) || inner
    );

    let avatar = pickBestImageFromChunk(inner);
    if (!avatar && typeof m.index === "number") {
      const ctxStart = Math.max(0, m.index - 220);
      const ctxEnd = Math.min(mainSlice.length, m.index + m[0].length + 120);
      const nearby = mainSlice.slice(ctxStart, ctxEnd);
      const creatorLinksInNearby = execAll(
        nearby,
        /\/(?:onlyfans-creators|models)\/[^/"'?#]+/i
      );
      if (creatorLinksInNearby.length <= 1) {
        const nearbyImg = pickBestImageFromChunk(nearby);
        if (nearbyImg && /\/contents\/models\/|avatar|creator/i.test(nearby)) {
          avatar = nearbyImg;
        }
      }
    }
    if (!avatar) {
      avatar = findModelAvatarInHtml(mainSlice, rawSlug, parsedName);
    }
    addActor(rawSlug, section, parsedName, avatar);
  }

  if (ld && (ld.actor || ld.actors || ld.creator)) {
    const ldRaw = [].concat(ld.actor || []).concat(ld.actors || []).concat(ld.creator || []);
    for (let i = 0; i < ldRaw.length; i++) {
      const entry = ldRaw[i];
      if (!entry) continue;
      if (typeof entry === "string") {
        const s = slugifyName(entry);
        if (s && bySlug[s]) addActor(s, "onlyfans-creators", entry, null);
        continue;
      }
      if (typeof entry === "object") {
        const entryUrl = String(entry.url || "");
        let entrySlug = "";
        let section = "onlyfans-creators";
        const urlMatch = entryUrl.match(/\/(onlyfans-creators|models)\/([^/"'?#]+)/i);
        if (urlMatch) {
          section = urlMatch[1].toLowerCase();
          entrySlug = urlMatch[2];
        } else if (entry.name) {
          entrySlug = slugifyName(entry.name);
        }
        if (!entrySlug) continue;
        const imgUrl =
          typeof entry.image === "string"
            ? cleanImageUrl(entry.image)
            : entry.image && entry.image.url
            ? cleanImageUrl(entry.image.url)
            : null;
        addActor(entrySlug, section, entry.name || humanizeSlug(entrySlug), imgUrl);
      }
    }
  }

  if (
    order.length === 0 &&
    previewFallback &&
    previewFallback.authorID &&
    previewFallback.authorID !== "unknown" &&
    !isReservedTaxonomySlug(previewFallback.authorID)
  ) {
    addActor(
      previewFallback.authorID,
      "onlyfans-creators",
      previewFallback.authorName || humanizeSlug(previewFallback.authorID),
      findModelAvatarInHtml(mainSlice, previewFallback.authorID, previewFallback.authorName)
    );
  }

  return order.map(function (slug) {
    return bySlug[slug];
  });
}

function extractJsonLd(source) {
  const blocks = execAll(
    source,
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i
  );
  for (let i = 0; i < blocks.length; i++) {
    const inner = String(blocks[i][1] || "").trim();
    try {
      const parsed = JSON.parse(inner);
      if (parsed && (parsed["@type"] === "VideoObject" || parsed.name || parsed.interactionStatistic)) {
        return parsed;
      }
    } catch (_) {}
  }
  return null;
}

async function extractPageDetailInfo(html, slug, previewFallback) {
  const cleanHtml = String(html || "").replace(/src=["']data:[^"']*["']/gi, 'src=""');
  const playerData = extractOpenPlayerData(cleanHtml);
  const ld = extractJsonLd(cleanHtml);

  let title = "";
  if (ld && ld.name) title = cleanText(ld.name);
  if (!title) {
    const h1Match = cleanHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) title = cleanText(h1Match[1]);
  }
  if (!title) {
    const ogTitleMatch = cleanHtml.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );
    if (ogTitleMatch) title = cleanText(ogTitleMatch[1]);
  }
  if (!title && previewFallback && previewFallback.title) {
    title = cleanText(previewFallback.title);
  }
  if (!title) title = humanizeSlug(slug);

  let description = "";
  if (ld && ld.description) description = cleanText(ld.description);
  if (!description) {
    const ogDescMatch = cleanHtml.match(
      /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i
    );
    if (ogDescMatch) description = cleanText(ogDescMatch[1]);
  }

  let thumbnail =
    playerData.poster || (ld && ld.thumbnailUrl ? cleanImageUrl(ld.thumbnailUrl) : null);
  if (!thumbnail) {
    const ogImgMatch = cleanHtml.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    );
    if (ogImgMatch) thumbnail = cleanImageUrl(ogImgMatch[1]);
  }
  if (!thumbnail && previewFallback && previewFallback.thumbnail) {
    thumbnail = cleanImageUrl(previewFallback.thumbnail);
  }

  const actors = extractActorsFromVideoDetail(cleanHtml, ld, previewFallback, thumbnail);

  let authorID = (previewFallback && previewFallback.authorID) || "unknown";
  let authorName = (previewFallback && previewFallback.authorName) || "PimpBunny";
  let authorAvatar = thumbnail || FALLBACK_AVATAR;

  if (actors.length > 0) {
    authorID = actors[0].iD;
    authorName = actors[0].name;
    if (actors[0].avatarUrl) {
      authorAvatar = actors[0].avatarUrl;
    }
  }
  if (authorAvatar === (thumbnail || FALLBACK_AVATAR)) {
    const modelImgMatch = cleanHtml.match(
      /<img[^>]+(?:data-original|src)=["']([^"']*\/contents\/models\/[^"']+)["']/i
    );
    if (modelImgMatch && modelImgMatch[1]) {
      const cleanedModelImg = cleanImageUrl(modelImgMatch[1]);
      if (cleanedModelImg) {
        authorAvatar = cleanedModelImg;
        if (actors.length > 0 && !actors[0].avatarUrl) {
          actors[0].avatarUrl = cleanedModelImg;
          actors[0].avatar = cleanedModelImg;
        }
      }
    }
  }

  const tags = [];
  const seenTags = {};
  const tagMatches = execAll(
    cleanHtml,
    /<a[^>]*href=["'](?:https?:\/\/pimpbunny\.com)?\/(?:tags|categories)\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/i
  );
  for (let i = 0; i < tagMatches.length; i++) {
    const tagText = cleanGenreDisplayName(tagMatches[i][1], "");
    const key = tagText.toLowerCase();
    if (tagText && !seenTags[key]) {
      seenTags[key] = true;
      tags.push(tagText);
    }
  }

  let viewsTotal = 0;
  let ratingsPositiveTotal = 0;
  if (ld && Array.isArray(ld.interactionStatistic)) {
    for (let i = 0; i < ld.interactionStatistic.length; i++) {
      const stat = ld.interactionStatistic[i];
      const iType =
        stat && stat.interactionType
          ? String(stat.interactionType["@type"] || stat.interactionType || "")
          : "";
      const cnt =
        Number.parseInt(String((stat && stat.userInteractionCount) || "0").replace(/,/g, ""), 10) ||
        0;
      if (/WatchAction/i.test(iType)) viewsTotal = cnt;
      if (/LikeAction/i.test(iType)) ratingsPositiveTotal = cnt;
    }
  }
  if (!viewsTotal) {
    const viewsMatch = cleanHtml.match(/([\d.,]+\s*[KMB]?)\s*(?:views|vistas)/i);
    viewsTotal = viewsMatch
      ? parseCompactNumber(viewsMatch[1])
      : Number((previewFallback && previewFallback.viewsTotal) || 0);
  }

  let duration =
    playerData.durationSeconds ||
    (ld && ld.duration ? parseDurationToSeconds(ld.duration) : 0) ||
    Number((previewFallback && previewFallback.duration) || 0);
  if (!duration) {
    const isoDurMatch = cleanHtml.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
    if (isoDurMatch) {
      duration =
        (Number.parseInt(isoDurMatch[1] || "0", 10) || 0) * 3600 +
        (Number.parseInt(isoDurMatch[2] || "0", 10) || 0) * 60 +
        (Number.parseInt(isoDurMatch[3] || "0", 10) || 0);
    }
  }

  let uploadDate = Math.floor(Date.now() / 1000);
  if (ld && ld.uploadDate) {
    const parsedTime = Date.parse(String(ld.uploadDate));
    if (!Number.isNaN(parsedTime)) {
      uploadDate = Math.floor(parsedTime / 1000);
    }
  }

  const safePreview = buildHedonPreview({
    iD: slug,
    title: title,
    thumbnail: thumbnail,
    previewVideo: (previewFallback && previewFallback.previewVideo) || null,
    duration: duration,
    viewsTotal: viewsTotal,
    ratingsPositivePercent:
      previewFallback && typeof previewFallback.ratingsPositivePercent === "number"
        ? previewFallback.ratingsPositivePercent
        : null,
    authorName: authorName,
    authorID: authorID,
  });

  const videoPageUrl = BASE_URL + "/videos/" + encodeURIComponent(slug) + "/";
  const resolvedHeaders = await resolvePerStreamHeaders(
    playerData.m3u8Uris,
    playerData.streamMeta,
    videoPageUrl
  );

  const unavailableFields = ["authorSubscriberCount", "ratingsNegativeTotal", "chapters"];
  if (actors.length === 0) {
    unavailableFields.push("actors");
  }

  return {
    iD: slug,
    plugin: PLUGIN_CODE_NAME,
    mediaType: "videos",
    m3u8Uris: playerData.m3u8Uris,
    playbackHttpHeaders: resolvedHeaders.playbackHttpHeaders,
    streamHttpHeaders: resolvedHeaders.streamHttpHeaders,
    title: title,
    universalVideoPreview: safePreview,
    authorID: authorID,
    authorName: authorName,
    authorSubscriberCount: null,
    authorAvatar: authorAvatar || FALLBACK_AVATAR,
    actors: actors,
    description: description || title,
    viewsTotal: viewsTotal,
    tags: tags.slice(0, 12),
    categories: tags.slice(0, 5),
    uploadDate: uploadDate,
    ratingsPositiveTotal: ratingsPositiveTotal,
    ratingsNegativeTotal: null,
    ratingsTotal: ratingsPositiveTotal,
    virtualReality: false,
    chapters: null,
    rawHtml: cleanHtml,
    unavailableFields: unavailableFields,
    scrapeFailException: null,
  };
}

// ---------- Hedon Haven / KinoYomi Exported Contract ----------

async function init() {
  consoleLog("info", "PimpBunny plugin v0.3.2 initialized");
  return true;
}

function getVideoUriFromID(videoID) {
  const slug = extractVideoSlug(videoID);
  return BASE_URL + "/videos/" + encodeURIComponent(slug) + "/";
}

function getAuthorUriFromID(authorID) {
  const raw = String(authorID || "").trim();
  if (!raw || raw === "all--catalog" || raw === "recent--catalog" || raw === "latest--catalog") {
    return BASE_URL + "/videos/";
  }
  if (raw === "top--catalog" || raw === "popular--catalog") {
    return BASE_URL + "/videos/top/";
  }
  if (raw === "rating--catalog") {
    return BASE_URL + "/videos/top-rated/";
  }
  if (raw === "creators--catalog") {
    return BASE_URL + "/onlyfans-creators/";
  }
  if (raw === "channels--catalog" || raw === "studios--catalog") {
    return BASE_URL + "/channels/";
  }
  if (raw.indexOf("genre--") === 0 || raw.indexOf("category--") === 0 || raw.indexOf("tag--") === 0) {
    const parsedGenre = extractGenreInput(raw);
    return (
      BASE_URL +
      "/" +
      parsedGenre.section +
      "/" +
      encodeURIComponent(parsedGenre.slug) +
      "/"
    );
  }
  if (raw.indexOf("studio--") === 0 || raw.indexOf("channel--") === 0) {
    const parsedStudio = extractStudioInput(raw);
    return BASE_URL + "/" + parsedStudio.section + "/" + encodeURIComponent(parsedStudio.slug) + "/";
  }
  const slug = extractCreatorSlug(raw);
  return BASE_URL + "/onlyfans-creators/" + encodeURIComponent(slug) + "/";
}

function getCommentUriFromID(commentID, videoID) {
  if (videoID) {
    return getVideoUriFromID(videoID) + "#comment-" + commentID;
  }
  return getVideoUriFromID(commentID);
}

async function fetchVideosWithSortCandidates(basePaths, page, sortMode, refererUrl, contextLabel) {
  const sort = normalizeSortMode(sortMode);
  const p = Number.isFinite(Number(page)) ? Math.max(0, Number(page)) : 0;

  for (let b = 0; b < basePaths.length; b++) {
    const candidates = buildSortedListingUrls(basePaths[b], p, sort, "from_videos");
    for (let i = 0; i < candidates.length; i++) {
      const url = candidates[i];
      const res = await pimpBunnyRequest(url, { Referer: refererUrl || BASE_URL + "/" });
      if (logBunnyShieldIfBlocked(contextLabel + "(" + sort + ", " + p + ")", res)) {
        return [];
      }
      if (getStatusCode(res) !== 200) {
        continue;
      }
      const videos = parseVideosFromHtml(res.body);
      if (videos.length > 0) {
        if (b === 0) {
          rememberSortPatternFromUrl(sort, url);
        }
        return videos;
      }
    }
  }

  return [];
}

async function getHomePage(pageOrOptions, sortModeArg) {
  try {
    let rawPage = pageOrOptions;
    let rawSort = sortModeArg;

    if (pageOrOptions && typeof pageOrOptions === "object" && !Array.isArray(pageOrOptions)) {
      rawPage = typeof pageOrOptions.page !== "undefined" ? pageOrOptions.page : 0;
      rawSort = pageOrOptions.sortMode || pageOrOptions.sort || pageOrOptions.sortingType || sortModeArg;
    } else if (typeof pageOrOptions === "string" && !/^\d+$/.test(pageOrOptions.trim())) {
      rawSort = pageOrOptions;
      rawPage = typeof sortModeArg !== "undefined" ? sortModeArg : 0;
    }

    const p = Number.isFinite(Number(rawPage)) ? Math.max(0, Number(rawPage)) : 0;
    const sortMode = normalizeSortMode(rawSort);

    const videos = await fetchVideosWithSortCandidates(
      ["/videos/"],
      p,
      sortMode,
      BASE_URL + "/",
      "getHomePage"
    );

    if (videos.length === 0 && sortMode === "rating") {
      return await fetchVideosWithSortCandidates(
        ["/videos/"],
        p,
        "popular",
        BASE_URL + "/",
        "getHomePage(rating-fallback)"
      );
    }

    return videos;
  } catch (e) {
    consoleLog("error", "[PimpBunny] getHomePage error: " + e.message);
    return [];
  }
}

async function getGenres(page) {
  try {
    const p = Number.isFinite(Number(page)) ? Math.max(0, Number(page)) : 0;
    const now = Date.now();
    if (p === 0 && cachedGenres && now - cachedGenres.ts < SEARCH_CACHE_TTL_MS) {
      return cachedGenres.items;
    }

    const urls =
      p <= 0
        ? [BASE_URL + "/categories/", BASE_URL + "/tags/", BASE_URL + "/videos/"]
        : [
            BASE_URL + "/categories/" + (p + 1) + "/",
            BASE_URL + "/categories/?page=" + (p + 1),
          ];

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const res = await pimpBunnyRequest(url, { Referer: BASE_URL + "/" });
      if (logBunnyShieldIfBlocked("getGenres(" + p + ")", res)) {
        return [];
      }
      if (getStatusCode(res) !== 200) continue;
      const genres = parseGenresFromHtml(res.body);
      if (genres.length > 0) {
        if (p === 0) {
          cachedGenres = { ts: now, items: genres };
        }
        return genres;
      }
    }

    return [];
  } catch (e) {
    consoleLog("error", "[PimpBunny] getGenres error: " + e.message);
    return [];
  }
}

async function getVideosByGenre(genre, pageOrSort, maybeSort) {
  try {
    let rawPage = pageOrSort;
    let rawSort = maybeSort;
    if (typeof pageOrSort === "string" && !/^\d+$/.test(pageOrSort.trim())) {
      rawSort = pageOrSort;
      rawPage = 0;
    }
    const p = Number.isFinite(Number(rawPage)) ? Math.max(0, Number(rawPage)) : 0;
    const sortMode = normalizeSortMode(rawSort);
    const parsed = extractGenreInput(genre);
    if (!parsed.slug) return [];

    const encodedSlug = encodeURIComponent(parsed.slug);
    const basePaths =
      parsed.section === "tags"
        ? ["/tags/" + encodedSlug + "/", "/categories/" + encodedSlug + "/"]
        : ["/categories/" + encodedSlug + "/", "/tags/" + encodedSlug + "/"];

    return await fetchVideosWithSortCandidates(
      basePaths,
      p,
      sortMode,
      BASE_URL + "/categories/",
      "getVideosByGenre(" + parsed.slug + ")"
    );
  } catch (e) {
    consoleLog("error", "[PimpBunny] getVideosByGenre error: " + e.message);
    return [];
  }
}

function getModelsSignature(models) {
  if (!Array.isArray(models) || models.length === 0) return "";
  return models
    .slice(0, 4)
    .map(function (m) {
      return (m && (m.slug || m.id || m.iD)) || "";
    })
    .join("|");
}

function resolvePaginationHref(rawHref, currentUrl) {
  const cleaned = unescapeHtml(String(rawHref || "")).trim();
  if (!cleaned || cleaned === "#" || /^javascript:/i.test(cleaned)) return "";
  if (cleaned.charAt(0) === "?") {
    const baseNoQuery = String(currentUrl || BASE_URL + "/onlyfans-creators/")
      .split("?")[0]
      .split("#")[0];
    return baseNoQuery + cleaned;
  }
  return absoluteUrl(cleaned);
}

function extractModelsPaginationFromHtml(html, currentPageNum, sortKey, currentUrl) {
  const str = String(html || "");
  const info = discoveredModelPagination[sortKey] || {
    template: null,
    nextUrls: {},
    page0Sig: "",
    sigsByPage: {},
    workingTemplate: null,
    localePrefix: "",
  };
  if (!info.sigsByPage) info.sigsByPage = {};

  if (
    /\/es\/onlyfans-creators\//i.test(str) ||
    (currentUrl && /\/es\/onlyfans-creators\//i.test(currentUrl))
  ) {
    info.localePrefix = "/es";
  }

  const targetNextNum = currentPageNum + 1;
  const relNext =
    str.match(/<(?:link|a)[^>]*rel=["']next["'][^>]*href=["']([^"']+)["'][^>]*>/i) ||
    str.match(/<(?:link|a)[^>]*href=["']([^"']+)["'][^>]*rel=["']next["'][^>]*>/i);
  if (relNext && relNext[1]) {
    const absNext = resolvePaginationHref(relNext[1], currentUrl);
    if (absNext) {
      info.nextUrls[targetNextNum] = absNext;
    }
  }

  const pageLinks = execAll(str, /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
  for (let i = 0; i < pageLinks.length; i++) {
    const rawHref = pageLinks[i][1] || "";
    if (
      rawHref.indexOf("onlyfans-creators") === -1 &&
      rawHref.indexOf("models") === -1 &&
      !/[?&](?:page|from_models|from|p)=\d+/i.test(rawHref)
    ) {
      continue;
    }
    const absHref = resolvePaginationHref(rawHref, currentUrl);
    if (!absHref) continue;

    const matchPagePath = absHref.match(
      /^(https?:\/\/[^?#]+\/(?:onlyfans-creators|models)(?:\/(?:top|most-popular|top-rated|rating))?(?:\/page)?\/)(\d+)(\/?(?:\?[^#]*)?)$/i
    );
    if (matchPagePath) {
      const pNum = Number.parseInt(matchPagePath[2], 10);
      if (pNum >= 2 && pNum <= 100) {
        const tmpl = matchPagePath[1] + "{PAGE}" + matchPagePath[3];
        if (!info.template) info.template = tmpl;
        info.nextUrls[pNum] = absHref;
        continue;
      }
    }

    const matchPageQuery = absHref.match(
      /^(https?:\/\/[^?#]+)\?([^#]*\b(?:page|from_models|from|p)=)(\d+)([^#]*)$/i
    );
    if (matchPageQuery) {
      const pNum = Number.parseInt(matchPageQuery[3], 10);
      if (pNum >= 2 && pNum <= 100) {
        const tmpl = matchPageQuery[1] + "?" + matchPageQuery[2] + "{PAGE}" + matchPageQuery[4];
        if (!info.template) info.template = tmpl;
        info.nextUrls[pNum] = absHref;
      }
    }
  }

  const baseRoot =
    (currentUrl && String(currentUrl).split("?")[0].split("#")[0]) ||
    BASE_URL + (info.localePrefix || "") + "/onlyfans-creators/";
  const kvsParams = execAll(str, /data-parameters=["']([^"']*\b(?:from_models|from):0*(\d+)[^"']*)["']/i);
  for (let i = 0; i < kvsParams.length; i++) {
    const pNum = Number.parseInt(kvsParams[i][2], 10);
    if (pNum >= 2 && pNum <= 100) {
      const sep = baseRoot.indexOf("?") === -1 ? "?" : "&";
      const kvsKey = /from_models/i.test(kvsParams[i][1]) ? "from_models" : "from";
      if (!info.nextUrls[pNum]) {
        info.nextUrls[pNum] = baseRoot + sep + kvsKey + "=" + pNum;
      }
    }
  }

  discoveredModelPagination[sortKey] = info;
  return info;
}

function buildModelsCandidateUrls(p, sortMode, paginationInfo) {
  const targetNum = p + 1;
  const sort = normalizeSortMode(sortMode);
  const info = paginationInfo || {};
  const candidates = [];
  const seen = {};

  function addUrl(u) {
    if (u && !seen[u]) {
      seen[u] = true;
      candidates.push(u);
    }
  }

  if (p > 0) {
    if (info.workingTemplate) {
      addUrl(info.workingTemplate.replace("{PAGE}", String(targetNum)));
    }
    if (info.nextUrls && info.nextUrls[targetNum]) {
      addUrl(info.nextUrls[targetNum]);
    }
    if (info.template) {
      addUrl(info.template.replace("{PAGE}", String(targetNum)));
    }
  }

  const localeRoots =
    info.localePrefix === "/es"
      ? [BASE_URL + "/es/onlyfans-creators/", BASE_URL + "/onlyfans-creators/", BASE_URL + "/models/"]
      : [BASE_URL + "/onlyfans-creators/", BASE_URL + "/es/onlyfans-creators/", BASE_URL + "/models/"];

  for (let r = 0; r < localeRoots.length; r++) {
    const root = localeRoots[r];
    if (sort === "popular") {
      if (p <= 0) {
        addUrl(root + "top/");
        addUrl(root + "most-popular/");
        addUrl(root + "?sort_by=model_viewed");
        addUrl(root);
      } else {
        addUrl(root + "top/" + targetNum + "/");
        addUrl(root + "top/page/" + targetNum + "/");
        addUrl(root + targetNum + "/?sort_by=model_viewed");
        addUrl(root + "page/" + targetNum + "/?sort_by=model_viewed");
        addUrl(root + "?sort_by=model_viewed&from_models=" + targetNum);
        addUrl(root + "?sort_by=model_viewed&page=" + targetNum);
        addUrl(root + "?sort_by=model_viewed&from=" + targetNum);
        addUrl(root + targetNum + "/");
        addUrl(root + "page/" + targetNum + "/");
      }
    } else if (sort === "rating") {
      if (p <= 0) {
        addUrl(root + "top-rated/");
        addUrl(root + "?sort_by=rating");
        addUrl(root);
      } else {
        addUrl(root + "top-rated/" + targetNum + "/");
        addUrl(root + "top-rated/page/" + targetNum + "/");
        addUrl(root + "?sort_by=rating&from_models=" + targetNum);
        addUrl(root + "?sort_by=rating&page=" + targetNum);
        addUrl(root + "?sort_by=rating&from=" + targetNum);
        addUrl(root + targetNum + "/");
        addUrl(root + "page/" + targetNum + "/");
      }
    } else {
      if (p <= 0) {
        addUrl(root);
      } else {
        addUrl(root + targetNum + "/");
        addUrl(root + "page/" + targetNum + "/");
        addUrl(root + "?page=" + targetNum);
        addUrl(root + "?from_models=" + targetNum);
        addUrl(root + "?from=" + targetNum);
        addUrl(root + "?p=" + targetNum);
      }
    }
  }

  return candidates;
}

function recordWorkingModelUrlPattern(sortKey, url, targetNum) {
  const info = discoveredModelPagination[sortKey] || {
    template: null,
    nextUrls: {},
    page0Sig: "",
    sigsByPage: {},
    workingTemplate: null,
    localePrefix: "",
  };
  const numStr = String(targetNum);
  const queryTmpl = url.replace(
    new RegExp("([?&](?:page|from_models|from|p)=)" + numStr + "(&|$)"),
    "$1{PAGE}$2"
  );
  if (queryTmpl !== url) {
    info.workingTemplate = queryTmpl;
  } else {
    const pathTmpl = url.replace(
      new RegExp("(\\/(?:onlyfans-creators|models)(?:\\/(?:top|most-popular|top-rated|rating))?(?:\\/page)?\\/)" + numStr + "(\\/|\\?|$)", "i"),
      "$1{PAGE}$2"
    );
    if (pathTmpl !== url) {
      info.workingTemplate = pathTmpl;
    }
  }
  discoveredModelPagination[sortKey] = info;
}

async function getModels(pageOrOptions, sortModeArg) {
  try {
    let rawPage = pageOrOptions;
    let rawSort = sortModeArg;
    if (pageOrOptions && typeof pageOrOptions === "object" && !Array.isArray(pageOrOptions)) {
      rawPage = typeof pageOrOptions.page !== "undefined" ? pageOrOptions.page : 0;
      rawSort = pageOrOptions.sortMode || pageOrOptions.sort || sortModeArg;
    } else if (typeof pageOrOptions === "string" && !/^\d+$/.test(pageOrOptions.trim())) {
      rawSort = pageOrOptions;
      rawPage = typeof sortModeArg !== "undefined" ? sortModeArg : 0;
    }

    const p = Number.isFinite(Number(rawPage)) ? Math.max(0, Number(rawPage)) : 0;
    const sortMode = normalizeSortMode(rawSort);
    const sortKey = "models::" + sortMode;

    if (p > 0 && (!discoveredModelPagination[sortKey] || !discoveredModelPagination[sortKey].page0Sig)) {
      const page0Models = await getModels(0, sortMode);
      if (!Array.isArray(page0Models) || page0Models.length === 0) {
        return [];
      }
    }

    const info = discoveredModelPagination[sortKey] || {};
    const sigsByPage = info.sigsByPage || {};
    const prevSig = p > 0 ? sigsByPage[p - 1] || "" : "";
    const candidates = buildModelsCandidateUrls(p, sortMode, info);

    for (let i = 0; i < candidates.length; i++) {
      const url = candidates[i];
      const res = await pimpBunnyRequest(url, { Referer: BASE_URL + "/" });
      if (logBunnyShieldIfBlocked("getModels(" + p + ")", res)) {
        return [];
      }
      if (getStatusCode(res) !== 200) continue;

      const models = parseCreatorsFromHtml(res.body);
      if (models.length === 0) continue;

      const sig = getModelsSignature(models);
      if (p > 0 && ((info.page0Sig && sig === info.page0Sig) || (prevSig && sig === prevSig))) {
        continue;
      }

      const updatedInfo = extractModelsPaginationFromHtml(res.body, p + 1, sortKey, url);
      if (!updatedInfo.sigsByPage) updatedInfo.sigsByPage = {};
      updatedInfo.sigsByPage[p] = sig;
      if (p === 0) {
        updatedInfo.page0Sig = sig;
        discoveredModelPagination[sortKey] = updatedInfo;
      } else {
        discoveredModelPagination[sortKey] = updatedInfo;
        recordWorkingModelUrlPattern(sortKey, url, p + 1);
      }
      return models;
    }

    return [];
  } catch (e) {
    consoleLog("error", "[PimpBunny] getModels error: " + e.message);
    return [];
  }
}

async function getChannels(pageOrOptions, sortModeArg) {
  try {
    let rawPage = pageOrOptions;
    let rawSort = sortModeArg;
    if (pageOrOptions && typeof pageOrOptions === "object" && !Array.isArray(pageOrOptions)) {
      rawPage = typeof pageOrOptions.page !== "undefined" ? pageOrOptions.page : 0;
      rawSort = pageOrOptions.sortMode || pageOrOptions.sort || sortModeArg;
    } else if (typeof pageOrOptions === "string" && !/^\d+$/.test(pageOrOptions.trim())) {
      rawSort = pageOrOptions;
      rawPage = typeof sortModeArg !== "undefined" ? sortModeArg : 0;
    }

    const p = Number.isFinite(Number(rawPage)) ? Math.max(0, Number(rawPage)) : 0;
    const sortMode = normalizeSortMode(rawSort);
    const now = Date.now();

    if (
      discoveredStudioEndpoint &&
      now - discoveredStudioEndpoint.ts < CHANNEL_PROBE_TTL_MS &&
      discoveredStudioEndpoint.basePath === "unsupported"
    ) {
      return [];
    }

    if (
      p > 0 &&
      (!discoveredStudioEndpoint ||
        discoveredStudioEndpoint.basePath === "unsupported" ||
        now - discoveredStudioEndpoint.ts >= CHANNEL_PROBE_TTL_MS)
    ) {
      return [];
    }

    const candidateSections =
      discoveredStudioEndpoint &&
      now - discoveredStudioEndpoint.ts < CHANNEL_PROBE_TTL_MS &&
      discoveredStudioEndpoint.basePath !== "unsupported"
        ? [discoveredStudioEndpoint.basePath]
        : ["/channels/", "/studios/"];

    for (let s = 0; s < candidateSections.length; s++) {
      const section = candidateSections[s];
      const baseRoot = BASE_URL + section;
      const urls =
        p <= 0
          ? sortMode === "popular"
            ? [baseRoot + "top/", baseRoot]
            : [baseRoot]
          : [baseRoot + (p + 1) + "/", baseRoot + "?from=" + (p + 1), baseRoot + "?page=" + (p + 1)];

      for (let u = 0; u < urls.length; u++) {
        const res = await pimpBunnyRequest(urls[u], { Referer: BASE_URL + "/" });
        if (logBunnyShieldIfBlocked("getChannels(" + p + ")", res)) {
          return [];
        }
        if (getStatusCode(res) !== 200) continue;
        const parsed = parseStudiosFromHtml(res.body);
        if (parsed.length > 0) {
          discoveredStudioEndpoint = { ts: now, basePath: section };
          return parsed;
        }
      }
    }

    if (p === 0) {
      discoveredStudioEndpoint = { ts: now, basePath: "unsupported" };
      consoleLog(
        "info",
        "[PimpBunny] getChannels/getStudios: el sitio no expone /channels/ o /studios/ actualmente."
      );
    }
    return [];
  } catch (e) {
    consoleLog("error", "[PimpBunny] getChannels error: " + e.message);
    return [];
  }
}

async function getStudios(pageOrOptions, sortModeArg) {
  return await getChannels(pageOrOptions, sortModeArg);
}

async function getVideosByStudio(studio, pageOrSort, maybeSort) {
  try {
    let rawPage = pageOrSort;
    let rawSort = maybeSort;
    if (typeof pageOrSort === "string" && !/^\d+$/.test(pageOrSort.trim())) {
      rawSort = pageOrSort;
      rawPage = 0;
    }
    const p = Number.isFinite(Number(rawPage)) ? Math.max(0, Number(rawPage)) : 0;
    const sortMode = normalizeSortMode(rawSort);
    const parsed = extractStudioInput(studio);
    if (!parsed.slug) return [];

    if (parsed.isCreator) {
      return await fetchVideosWithSortCandidates(
        ["/onlyfans-creators/" + encodeURIComponent(parsed.slug) + "/", "/models/" + encodeURIComponent(parsed.slug) + "/"],
        p,
        sortMode,
        BASE_URL + "/onlyfans-creators/",
        "getVideosByStudio(" + parsed.slug + ")"
      );
    }

    const enc = encodeURIComponent(parsed.slug);
    const orderedSections = [parsed.section, "channels", "studios", "sites", "onlyfans-creators"];
    const basePaths = [];
    const seen = {};
    for (let i = 0; i < orderedSections.length; i++) {
      const bp = "/" + orderedSections[i] + "/" + enc + "/";
      if (!seen[bp]) {
        seen[bp] = true;
        basePaths.push(bp);
      }
    }

    return await fetchVideosWithSortCandidates(
      basePaths,
      p,
      sortMode,
      BASE_URL + "/channels/",
      "getVideosByStudio(" + parsed.slug + ")"
    );
  } catch (e) {
    consoleLog("error", "[PimpBunny] getVideosByStudio error: " + e.message);
    return [];
  }
}

async function getAuthorVideos(authorID, rawHtmlOrPage, maybePage) {
  try {
    let rawHtml = null;
    let p = 0;
    if (typeof maybePage !== "undefined") {
      rawHtml = rawHtmlOrPage;
      p = Number.isFinite(Number(maybePage)) ? Math.max(0, Number(maybePage)) : 0;
    } else {
      p = Number.isFinite(Number(rawHtmlOrPage)) ? Math.max(0, Number(rawHtmlOrPage)) : 0;
    }

    const raw = String(authorID || "").trim();
    if (!raw || raw === "all--catalog" || raw === "recent--catalog" || raw === "latest--catalog") {
      return await getHomePage(p, "latest");
    }

    if (raw === "top--catalog" || raw === "popular--catalog") {
      return await getHomePage(p, "popular");
    }

    if (raw === "rating--catalog") {
      return await getHomePage(p, "rating");
    }

    if (raw === "creators--catalog") {
      return await getModels(p);
    }

    if (raw === "channels--catalog" || raw === "studios--catalog") {
      return await getChannels(p);
    }

    if (raw.indexOf("genre--") === 0 || raw.indexOf("category--") === 0 || raw.indexOf("tag--") === 0) {
      return await getVideosByGenre(raw, p);
    }

    if (raw.indexOf("studio--") === 0 || raw.indexOf("channel--") === 0) {
      return await getVideosByStudio(raw, p);
    }

    if (p === 0 && typeof rawHtml === "string" && rawHtml.length > 0) {
      const parsedFromCache = parseVideosFromHtml(rawHtml);
      if (parsedFromCache.length > 0) return parsedFromCache;
    }

    const slug = extractCreatorSlug(raw);
    if (!slug) return [];

    const baseUri = BASE_URL + "/onlyfans-creators/" + encodeURIComponent(slug) + "/";
    const url = p <= 0 ? baseUri : baseUri + (p + 1) + "/";
    const res = await pimpBunnyRequest(url, { Referer: BASE_URL + "/onlyfans-creators/" });
    if (logBunnyShieldIfBlocked("getAuthorVideos(" + slug + ", " + p + ")", res)) {
      return [];
    }
    let videos = getStatusCode(res) === 200 ? parseVideosFromHtml(res.body) : [];
    if (videos.length === 0 && p > 0) {
      const fallbackRes = await pimpBunnyRequest(baseUri + "?from_videos=" + (p + 1), {
        Referer: baseUri,
      });
      if (getStatusCode(fallbackRes) === 200 && fallbackRes.body) {
        videos = parseVideosFromHtml(fallbackRes.body);
      }
    }
    return videos;
  } catch (e) {
    consoleLog("error", "[PimpBunny] getAuthorVideos error: " + e.message);
    return [];
  }
}

async function getAuthorPage(authorID) {
  try {
    const raw = String(authorID || "").trim();
    const catalogNames = {
      "all--catalog": "Videos Recientes",
      "recent--catalog": "Videos Recientes",
      "latest--catalog": "Videos Recientes",
      "top--catalog": "Más Populares",
      "popular--catalog": "Más Populares",
      "rating--catalog": "Mejor Valorados",
      "creators--catalog": "Creadoras OnlyFans",
      "channels--catalog": "Canales y Estudios",
      "studios--catalog": "Canales y Estudios",
    };
    if (catalogNames[raw]) {
      return {
        iD: raw,
        name: catalogNames[raw],
        plugin: PLUGIN_CODE_NAME,
        avatar: FALLBACK_AVATAR,
        banner: null,
        aliases: [],
        description: "Catalogo " + catalogNames[raw] + " de PimpBunny",
        advancedDescription: {},
        externalLinks: {},
        viewsTotal: 0,
        videosTotal: 0,
        subscribers: 0,
        rank: null,
        rawHtml: "",
        unavailableFields: ["banner", "rank"],
        scrapeFailException: null,
      };
    }

    if (raw.indexOf("genre--") === 0 || raw.indexOf("category--") === 0 || raw.indexOf("tag--") === 0) {
      const parsedGenre = extractGenreInput(raw);
      return {
        iD: raw,
        name: humanizeSlug(parsedGenre.slug),
        plugin: PLUGIN_CODE_NAME,
        avatar: FALLBACK_AVATAR,
        banner: null,
        aliases: [],
        description: "Categoria " + humanizeSlug(parsedGenre.slug) + " en PimpBunny",
        advancedDescription: {},
        externalLinks: {},
        viewsTotal: 0,
        videosTotal: 0,
        subscribers: 0,
        rank: null,
        rawHtml: "",
        unavailableFields: ["banner", "rank"],
        scrapeFailException: null,
      };
    }

    if (raw.indexOf("studio--") === 0 || raw.indexOf("channel--") === 0) {
      const parsedStudio = extractStudioInput(raw);
      const studioUrl =
        BASE_URL + "/" + parsedStudio.section + "/" + encodeURIComponent(parsedStudio.slug) + "/";
      const res = await pimpBunnyRequest(studioUrl, { Referer: BASE_URL + "/" });
      if (logBunnyShieldIfBlocked("getAuthorPage(" + parsedStudio.slug + ")", res) || getStatusCode(res) !== 200) {
        return null;
      }
      const cleanHtml = String(res.body || "").replace(/src=["']data:[^"']*["']/gi, 'src=""');
      const h1Match = cleanHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const ogTitle = cleanHtml.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
      const name =
        cleanText((h1Match && h1Match[1]) || (ogTitle && ogTitle[1])) ||
        humanizeSlug(parsedStudio.slug);
      const avatarMatch = cleanHtml.match(
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
      );
      return {
        iD: raw,
        name: name,
        plugin: PLUGIN_CODE_NAME,
        avatar: (avatarMatch ? cleanImageUrl(avatarMatch[1]) : null) || FALLBACK_AVATAR,
        banner: null,
        aliases: [],
        description: "",
        advancedDescription: {},
        externalLinks: {},
        viewsTotal: 0,
        videosTotal: 0,
        subscribers: 0,
        rank: null,
        rawHtml: cleanHtml,
        unavailableFields: ["banner", "rank"],
        scrapeFailException: null,
      };
    }

    const slug = extractCreatorSlug(raw);
    const url = BASE_URL + "/onlyfans-creators/" + encodeURIComponent(slug) + "/";
    const res = await pimpBunnyRequest(url, { Referer: BASE_URL + "/onlyfans-creators/" });

    if (logBunnyShieldIfBlocked("getAuthorPage(" + slug + ")", res) || getStatusCode(res) !== 200) {
      return null;
    }

    const cleanHtml = String(res.body || "").replace(/src=["']data:[^"']*["']/gi, 'src=""');
    const h1Match = cleanHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const ogTitle = cleanHtml.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );
    const name = cleanText((h1Match && h1Match[1]) || (ogTitle && ogTitle[1])) || humanizeSlug(slug);

    const avatarMatch =
      cleanHtml.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      cleanHtml.match(
        /<img[^>]+(?:data-original|data-src|src)=["']([^"']*\/contents\/models\/[^"']+)["']/i
      );
    const avatar = (avatarMatch ? cleanImageUrl(avatarMatch[1]) : null) || FALLBACK_AVATAR;

    const countMatch = cleanHtml.match(/(\d+(?:,\d+)*)\s*videos?/i);
    const subsMatch = cleanHtml.match(/(\d+(?:,\d+)*)\s*(?:subscribers?|followers?)/i);
    const descMatch =
      cleanHtml.match(/<div[^>]*class=["'][^"']*bio[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
      cleanHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    return {
      iD: slug,
      name: name,
      plugin: PLUGIN_CODE_NAME,
      avatar: avatar,
      banner: null,
      aliases: [],
      description: descMatch ? cleanText(descMatch[1]) : "",
      advancedDescription: {},
      externalLinks: {},
      viewsTotal: 0,
      videosTotal: countMatch
        ? Number.parseInt(String(countMatch[1]).replace(/,/g, ""), 10) || 0
        : 0,
      subscribers: subsMatch
        ? Number.parseInt(String(subsMatch[1]).replace(/,/g, ""), 10) || 0
        : 0,
      rank: null,
      rawHtml: cleanHtml,
      unavailableFields: ["banner", "rank"],
      scrapeFailException: null,
    };
  } catch (e) {
    consoleLog("error", "[PimpBunny] getAuthorPage error: " + e.message);
    return null;
  }
}

async function getSearchSuggestions(searchQuery) {
  try {
    const q = cleanText(searchQuery);
    if (!q) return [];
    const results = await getSearchResults({ searchString: q }, 0);
    return results.slice(0, 8).map(function (item) {
      return item.title;
    });
  } catch (e) {
    return [];
  }
}

async function getSearchResults(searchQuery, page) {
  try {
    const rawQuery =
      typeof searchQuery === "string"
        ? searchQuery
        : String((searchQuery && searchQuery.searchString) || "");
    const query = rawQuery.trim();
    const p = Number.isFinite(Number(page)) ? Math.max(0, Number(page)) : 0;

    if (!query) {
      return await getHomePage(p, "latest");
    }

    const qEnc = encodeURIComponent(query);
    const url =
      p <= 0
        ? BASE_URL + "/search/?q=" + qEnc
        : BASE_URL + "/search/?q=" + qEnc + "&from_videos=" + (p + 1);
    const res = await pimpBunnyRequest(url, { Referer: BASE_URL + "/" });

    if (logBunnyShieldIfBlocked("getSearchResults(" + query + ", " + p + ")", res)) {
      return [];
    }
    if (getStatusCode(res) !== 200) {
      return [];
    }

    let items = parseVideosFromHtml(res.body);

    if (items.length === 0 && p === 0) {
      const slugCandidate = slugifyName(query);
      if (slugCandidate) {
        const creatorRes = await pimpBunnyRequest(
          BASE_URL + "/onlyfans-creators/" + slugCandidate + "/",
          { Referer: BASE_URL + "/onlyfans-creators/" }
        );
        if (getStatusCode(creatorRes) === 200) {
          items = parseVideosFromHtml(creatorRes.body);
        }
      }
    }

    if (items.length === 0 && p === 0) {
      const now = Date.now();
      if (!creatorVideoCache || now - creatorVideoCache.ts > SEARCH_CACHE_TTL_MS) {
        const homeItems = await getHomePage(0, "latest");
        creatorVideoCache = { ts: now, items: homeItems };
      }
      const lowerQ = query.toLowerCase();
      items = creatorVideoCache.items.filter(function (v) {
        return (
          v.title.toLowerCase().indexOf(lowerQ) !== -1 ||
          v.authorName.toLowerCase().indexOf(lowerQ) !== -1
        );
      });
    }

    return items;
  } catch (e) {
    consoleLog("error", "[PimpBunny] getSearchResults error: " + e.message);
    return [];
  }
}

async function getVideoMetadata(videoID, videoPreview) {
  try {
    const rawId = String(videoID || "").trim();

    if (
      rawId.indexOf("creator--") === 0 ||
      /^https?:\/\/[^/]+\/(?:onlyfans-creators|models)\//i.test(rawId)
    ) {
      const cSlug = extractCreatorSlug(rawId);
      const videos = await getAuthorVideos(cSlug, 0);
      if (videos.length === 0) {
        return null;
      }
      const firstMeta = await getVideoMetadata(videos[0].iD, videos[0]);
      if (firstMeta) {
        firstMeta.seasons = [
          {
            seasonNumber: 1,
            episodeCount: videos.length,
            episodes: videos.map(function (v, idx) {
              return {
                iD: v.iD,
                postId: idx + 1,
                slug: v.iD,
                seasonNumber: 1,
                episodeNumber: idx + 1,
                title: v.title,
                overview: v.authorName,
                duration: v.duration || 0,
                thumbnail: v.thumbnail || FALLBACK_AVATAR,
              };
            }),
          },
        ];
        firstMeta.activeEpisode = {
          iD: videos[0].iD,
          seasonNumber: 1,
          episodeNumber: 1,
          title: videos[0].title,
        };
      }
      return firstMeta;
    }

    if (
      rawId.indexOf("studio--") === 0 ||
      rawId.indexOf("channel--") === 0 ||
      /^https?:\/\/[^/]+\/(?:channels|studios|sites|networks)\//i.test(rawId)
    ) {
      const videos = await getVideosByStudio(rawId, 0);
      if (videos.length === 0) {
        return null;
      }
      const firstMeta = await getVideoMetadata(videos[0].iD, videos[0]);
      if (firstMeta) {
        firstMeta.seasons = [
          {
            seasonNumber: 1,
            episodeCount: videos.length,
            episodes: videos.map(function (v, idx) {
              return {
                iD: v.iD,
                postId: idx + 1,
                slug: v.iD,
                seasonNumber: 1,
                episodeNumber: idx + 1,
                title: v.title,
                overview: v.authorName,
                duration: v.duration || 0,
                thumbnail: v.thumbnail || FALLBACK_AVATAR,
              };
            }),
          },
        ];
        firstMeta.activeEpisode = {
          iD: videos[0].iD,
          seasonNumber: 1,
          episodeNumber: 1,
          title: videos[0].title,
        };
      }
      return firstMeta;
    }

    const slug = extractVideoSlug(rawId);
    if (!slug) {
      consoleLog("error", "Could not resolve PimpBunny slug from: " + rawId);
      return null;
    }

    const targetUrl = BASE_URL + "/videos/" + encodeURIComponent(slug) + "/";
    const res = await pimpBunnyRequest(targetUrl, { Referer: BASE_URL + "/videos/" });

    if (logBunnyShieldIfBlocked("getVideoMetadata(" + slug + ")", res)) {
      return null;
    }
    if (getStatusCode(res) !== 200) {
      consoleLog(
        "error",
        "[PimpBunny] getVideoMetadata HTTP " + getStatusCode(res) + " para " + targetUrl
      );
      return null;
    }

    return await extractPageDetailInfo(res.body, slug, videoPreview || null);
  } catch (e) {
    consoleLog("error", "[PimpBunny] getVideoMetadata error: " + e.message);
    return null;
  }
}

async function getSeriesEpisodes(videoID) {
  const rawId = String(videoID || "").trim();
  if (rawId.indexOf("creator--") === 0) {
    const videos = await getAuthorVideos(rawId, 0);
    return videos.map(function (v, idx) {
      return {
        iD: v.iD,
        postId: idx + 1,
        slug: v.iD,
        seasonNumber: 1,
        episodeNumber: idx + 1,
        title: v.title,
        overview: v.authorName,
        duration: v.duration || 0,
        thumbnail: v.thumbnail || FALLBACK_AVATAR,
      };
    });
  }
  if (rawId.indexOf("studio--") === 0 || rawId.indexOf("channel--") === 0) {
    const videos = await getVideosByStudio(rawId, 0);
    return videos.map(function (v, idx) {
      return {
        iD: v.iD,
        postId: idx + 1,
        slug: v.iD,
        seasonNumber: 1,
        episodeNumber: idx + 1,
        title: v.title,
        overview: v.authorName,
        duration: v.duration || 0,
        thumbnail: v.thumbnail || FALLBACK_AVATAR,
      };
    });
  }
  return [];
}

async function getVideoSuggestions(videoID, rawHtmlOrAuthorId, page) {
  try {
    const p = Number.isFinite(Number(page)) ? Math.max(0, Number(page)) : 0;
    const slug = extractVideoSlug(videoID);
    const secondArg = String(rawHtmlOrAuthorId || "");

    if (secondArg.indexOf("<") !== -1 && p === 0) {
      const fromHtml = parseVideosFromHtml(secondArg).filter(function (item) {
        return item.iD !== slug;
      });
      if (fromHtml.length > 0) return fromHtml.slice(0, 12);
    }

    if (slug && p === 0) {
      const res = await pimpBunnyRequest(
        BASE_URL + "/videos/" + encodeURIComponent(slug) + "/",
        {
          Referer: BASE_URL + "/videos/",
        }
      );
      if (!isBunnyShieldChallenge(res) && getStatusCode(res) === 200) {
        const related = parseVideosFromHtml(res.body).filter(function (item) {
          return item.iD !== slug;
        });
        if (related.length > 0) return related.slice(0, 12);
      }
    }

    if (
      secondArg &&
      secondArg.indexOf("<") === -1 &&
      secondArg !== "creators--catalog" &&
      secondArg !== "channels--catalog" &&
      secondArg !== "studios--catalog" &&
      secondArg !== "unknown"
    ) {
      return await getAuthorVideos(secondArg, p);
    }
    return [];
  } catch (e) {
    consoleLog("warning", "[PimpBunny] getVideoSuggestions error: " + e.message);
    return [];
  }
}

async function getProgressThumbnails() {
  return [];
}

function cancelGetProgressThumbnails() {
  return true;
}

async function getComments() {
  return [];
}

async function downloadThumbnail(thumbnailUrl, headers) {
  try {
    const cleanUrl = cleanImageUrl(thumbnailUrl);
    if (!cleanUrl) return [];
    const reqHeaders = pimpBunnyMediaHeaders(
      Object.assign(
        {
          "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          "Referer": BASE_URL + "/",
        },
        headers || {}
      ),
      cleanUrl,
      true
    );
    let res = await pimpBunnyRequest(cleanUrl, reqHeaders, { binary: true });
    if (getStatusCode(res) !== 200) {
      const fallbackHeaders = pimpBunnyMediaHeaders(
        Object.assign(
          {
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            "Referer": BASE_URL + "/",
          },
          headers || {}
        ),
        cleanUrl,
        false
      );
      res = await pimpBunnyStreamRequest(cleanUrl, fallbackHeaders, { binary: true });
    }
    if (getStatusCode(res) === 200) {
      if (res.isLegacyBase64Host) {
        return res.rawBodyBase64 || "";
      }
      return res.bodyBytes || [];
    }
    consoleLog("error", "[PimpBunny] Thumbnail download failed: HTTP " + getStatusCode(res));
    return res.isLegacyBase64Host ? "" : [];
  } catch (e) {
    consoleLog("error", "[PimpBunny] Thumbnail download error: " + e.message);
    return [];
  }
}

function parseExternalLink(url) {
  try {
    const parsed = safeParseUrl(url);
    const rawPathname = parsed.pathname.replace(/^\/(?:es|en|de|fr|it|pt|zh|ja|ru|tr)(?=\/|$)/i, "") || "/";
    const normalizedPath =
      rawPathname.length > 1 ? rawPathname.replace(/\/+$/, "") : rawPathname;
    const page = Number.parseInt(parsed.params.page || parsed.params.p || "0", 10) || 0;

    if (normalizedPath === "/" || normalizedPath === "/home" || normalizedPath === "/videos") {
      return {
        type: "homePage",
        iD: null,
        searchRequest: null,
        pageCount: page,
      };
    }

    if (normalizedPath === "/search") {
      return {
        type: "searchResultsPage",
        iD: null,
        searchRequest: {
          searchString: parsed.params.query || parsed.params.q || "",
          sortingType: parsed.params.sortingType || "Relevance",
          dateRange: parsed.params.dateRange || "All time",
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

    const videoMatch = normalizedPath.match(/^\/videos\/([^/?#]+)$/i);
    if (videoMatch && !isReservedVideoSlug(videoMatch[1])) {
      return {
        type: "videoPage",
        iD: videoMatch[1],
        searchRequest: null,
        pageCount: null,
      };
    }

    if (/^\/videos\/(?:top|most-popular)$/i.test(normalizedPath)) {
      return {
        type: "authorPage",
        iD: "top--catalog",
        searchRequest: null,
        pageCount: null,
      };
    }

    if (/^\/videos\/(?:top-rated|rating)$/i.test(normalizedPath)) {
      return {
        type: "authorPage",
        iD: "rating--catalog",
        searchRequest: null,
        pageCount: null,
      };
    }

    const paginatedCreatorsMatch = normalizedPath.match(/^\/(?:onlyfans-creators|models)(?:\/page)?\/(\d+)$/i);
    if (paginatedCreatorsMatch && paginatedCreatorsMatch[1]) {
      const parsedPage = Math.max(0, Number.parseInt(paginatedCreatorsMatch[1], 10) - 1);
      return {
        type: "authorPage",
        iD: "creators--catalog",
        searchRequest: null,
        pageCount: parsedPage,
      };
    }

    if (/^\/(?:onlyfans-creators|models)$/i.test(normalizedPath)) {
      return {
        type: "authorPage",
        iD: "creators--catalog",
        searchRequest: null,
        pageCount: page,
      };
    }

    if (/^\/(?:channels|studios)$/i.test(normalizedPath)) {
      return {
        type: "authorPage",
        iD: "channels--catalog",
        searchRequest: null,
        pageCount: null,
      };
    }

    const genreMatch = normalizedPath.match(/^\/(categories|tags)\/([^/?#]+)$/i);
    if (genreMatch && genreMatch[2] && !isReservedTaxonomySlug(genreMatch[2])) {
      const prefix = genreMatch[1].toLowerCase() === "tags" ? "tag--" : "genre--";
      return {
        type: "authorPage",
        iD: prefix + genreMatch[2],
        searchRequest: null,
        pageCount: null,
      };
    }

    const studioMatch = normalizedPath.match(/^\/(?:channels|studios|sites|networks)\/([^/?#]+)$/i);
    if (studioMatch && studioMatch[1] && !isReservedTaxonomySlug(studioMatch[1])) {
      return {
        type: "authorPage",
        iD: "studio--" + studioMatch[1],
        searchRequest: null,
        pageCount: null,
      };
    }

    const creatorMatch = normalizedPath.match(/^\/(?:onlyfans-creators|models)\/([^/?#]+)$/i);
    if (creatorMatch && creatorMatch[1]) {
      return {
        type: "authorPage",
        iD: creatorMatch[1],
        searchRequest: null,
        pageCount: null,
      };
    }

    return {
      type: "unknown",
      iD: null,
      searchRequest: null,
      pageCount: null,
    };
  } catch (e) {
    consoleLog("error", "[PimpBunny] parseExternalLink error: " + e.message);
    return {
      type: "unknown",
      iD: null,
      searchRequest: null,
      pageCount: null,
    };
  }
}

async function runFunctionalityTest() {
  const home = await getHomePage(0, "latest");
  if (!home || home.length === 0) {
    consoleLog("warning", "PimpBunny runFunctionalityTest: catalogo vacio o bloqueado por Bunny Shield");
    return false;
  }
  const first = home[0];
  const meta = await getVideoMetadata(first.iD, first);
  const streamCount = meta && meta.m3u8Uris ? Object.keys(meta.m3u8Uris).length : 0;
  consoleLog(
    "info",
    "PimpBunny test: " +
      home.length +
      ' videos, primero="' +
      first.title +
      '", streams=' +
      streamCount +
      ", actors=" +
      (meta && Array.isArray(meta.actors) ? meta.actors.length : 0)
  );
  return streamCount > 0;
}

// ==== END: ./plugin-src/main.js ====

