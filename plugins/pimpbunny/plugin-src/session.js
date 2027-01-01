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
