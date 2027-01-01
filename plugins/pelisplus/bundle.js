var PELISPLUS_RESOLVER_BASE = "https://ais-dev-emcj7yzbxw4232okunk5rt-715462187088.us-east1.run.app";

// ==== START: ./plugin-src/bridge-functions.js ====
/// Host bridge functions aligned with the Hedon Haven QuickJS plugin contract.

async function httpRequest(url, headers) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "headers": headers || {}
  }));
  return JSON.parse(response);
}

// Extended POST bridge attempt for hosts (e.g. KinoYomi) that support method/body on httpRequest.
// GET-only hosts ignore method/body and perform a GET, which the caller detects and falls back cleanly.
async function httpPostForm(url, headers, body) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "method": "POST",
    "headers": headers || {},
    "body": body || ""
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
// Pelisplus session, per-host cookie jar, pure-JS crypto helpers, and Hedon Haven / KinoYomi HTTP normalization.

const pelisplusSession = {
  cookiesByHost: {},
};

const PELISPLUS_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

// Optional external GET-to-POST resolver URL for vimeos.net embeds when host only allows GET.
var PELISPLUS_RESOLVER_BASE = typeof PELISPLUS_RESOLVER_BASE !== "undefined" ? PELISPLUS_RESOLVER_BASE : "";

function setResolverBaseUrl(url) {
  PELISPLUS_RESOLVER_BASE = String(url || "").replace(/\/+$/, "");
  return PELISPLUS_RESOLVER_BASE;
}

function pelisplusExtractOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1] : "";
}

function pelisplusExtractHost(url) {
  const m = String(url || "").match(/^https?:\/\/([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

function pelisplusResolveRelativeUrl(nextUrl, masterUrl) {
  const u = String(nextUrl || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (u.indexOf("//") === 0) return "https:" + u;
  const origin = pelisplusExtractOrigin(masterUrl);
  if (u.indexOf("/") === 0) return origin ? origin + u : u;
  const baseDir = String(masterUrl || "").split("?")[0].split("#")[0];
  const lastSlash = baseDir.lastIndexOf("/");
  const prefix = lastSlash !== -1 ? baseDir.slice(0, lastSlash + 1) : (origin ? origin + "/" : "");
  return prefix + u.replace(/^\.\//, "");
}

function pelisplusIsPelisplusHost(host) {
  return host === "pelisplus.la" || host.endsWith(".pelisplus.la");
}

function pelisplusCookieHeaderForHost(host) {
  if (!host) return "";
  const jar = pelisplusSession.cookiesByHost[host];
  if (!jar) return "";
  return Object.keys(jar)
    .map(function (key) {
      return key + "=" + jar[key];
    })
    .join("; ");
}

function pelisplusDefaultHeaders(extraHeaders) {
  const headers = Object.assign(
    {
      "User-Agent": PELISPLUS_USER_AGENT,
      "Accept": "application/json, text/html, application/xhtml+xml, */*;q=0.8",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
      "Referer": "https://pelisplus.la/",
    },
    extraHeaders || {}
  );
  const cookie = pelisplusCookieHeaderForHost("pelisplus.la");
  if (cookie && !headers.Cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

function pelisplusBuildHeadersForUrl(url, extraHeaders) {
  const host = pelisplusExtractHost(url);
  if (!host || pelisplusIsPelisplusHost(host)) {
    return pelisplusDefaultHeaders(extraHeaders);
  }
  const headers = Object.assign(
    {
      "User-Agent": PELISPLUS_USER_AGENT,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
    },
    extraHeaders || {}
  );
  const cookie = pelisplusCookieHeaderForHost(host);
  if (cookie && !headers.Cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

function pelisplusRememberCookies(headers, host) {
  if (!headers || !host) return;
  const raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
  const values = Array.isArray(raw) ? raw : [raw];
  if (!pelisplusSession.cookiesByHost[host]) {
    pelisplusSession.cookiesByHost[host] = {};
  }
  const jar = pelisplusSession.cookiesByHost[host];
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
        jar[name] = val;
      }
    }
  }
}

function pelisplusDecodeBase64Bytes(base64Str) {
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

function pelisplusBytesToUtf8(bytes) {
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

function pelisplusUtf8ToBytes(str) {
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

function pelisplusDecodeBase64Utf8(base64Str) {
  if (!base64Str) return "";
  return pelisplusBytesToUtf8(pelisplusDecodeBase64Bytes(base64Str));
}

function pelisplusNormalizeResponse(response, options) {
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
    const decodedBody = opts.binary ? "" : pelisplusDecodeBase64Utf8(rawBodyBase64);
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

async function pelisplusRequest(url, headers, options) {
  const host = pelisplusExtractHost(url);
  const requestHeaders = pelisplusBuildHeadersForUrl(url, headers || {});
  const rawResponse = await httpRequest(url, requestHeaders);
  if (rawResponse && rawResponse.headers && host) {
    pelisplusRememberCookies(rawResponse.headers, host);
  }
  return pelisplusNormalizeResponse(rawResponse, options);
}

async function pelisplusPostForm(url, headers, body, options) {
  const host = pelisplusExtractHost(url);
  const requestHeaders = pelisplusBuildHeadersForUrl(
    url,
    Object.assign({ "Content-Type": "application/x-www-form-urlencoded" }, headers || {})
  );
  const rawResponse = await httpPostForm(url, requestHeaders, body);
  if (rawResponse && rawResponse.headers && host) {
    pelisplusRememberCookies(rawResponse.headers, host);
  }
  return pelisplusNormalizeResponse(rawResponse, options);
}

// ---------- Pure-JS SHA-256 & AES-256-CBC (QuickJS compatible for backup Embed69 decryption) ----------
const PELISPLUS_SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function pelisplusSha256Bytes(str) {
  const bytes = typeof str === "string" ? pelisplusUtf8ToBytes(str) : str;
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
      const temp1 = (h + S1 + ch + PELISPLUS_SHA256_K[j] + w[j]) | 0;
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

function pelisplusSha256Hex(str) {
  const bytes = pelisplusSha256Bytes(str);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    hex += h.length === 1 ? "0" + h : h;
  }
  return hex;
}

const PELISPLUS_AES_SBOX = [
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

const PELISPLUS_AES_INV_SBOX = (function () {
  const inv = new Array(256);
  for (let i = 0; i < 256; i++) inv[PELISPLUS_AES_SBOX[i]] = i;
  return inv;
})();

const PELISPLUS_AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function pelisplusAesGmul(a, b) {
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

function pelisplusAesExpandKey256(keyBytes) {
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
      temp[0] = PELISPLUS_AES_SBOX[temp[1]] ^ PELISPLUS_AES_RCON[rconIter++];
      temp[1] = PELISPLUS_AES_SBOX[temp[2]];
      temp[2] = PELISPLUS_AES_SBOX[temp[3]];
      temp[3] = PELISPLUS_AES_SBOX[t];
    } else if (bytesGenerated % (nk * 4) === 16) {
      for (let i = 0; i < 4; i++) temp[i] = PELISPLUS_AES_SBOX[temp[i]];
    }
    for (let i = 0; i < 4; i++) {
      w[bytesGenerated] = w[bytesGenerated - nk * 4] ^ temp[i];
      bytesGenerated++;
    }
  }
  return w;
}

function pelisplusAesDecryptBlock(block, roundKeys) {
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
    for (let i = 0; i < 16; i++) s[i] = PELISPLUS_AES_INV_SBOX[s[i]];
  };
  const invMixColumns = function () {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i]     = pelisplusAesGmul(a0, 14) ^ pelisplusAesGmul(a1, 11) ^ pelisplusAesGmul(a2, 13) ^ pelisplusAesGmul(a3, 9);
      s[i + 1] = pelisplusAesGmul(a0, 9)  ^ pelisplusAesGmul(a1, 14) ^ pelisplusAesGmul(a2, 11) ^ pelisplusAesGmul(a3, 13);
      s[i + 2] = pelisplusAesGmul(a0, 13) ^ pelisplusAesGmul(a1, 9)  ^ pelisplusAesGmul(a2, 14) ^ pelisplusAesGmul(a3, 11);
      s[i + 3] = pelisplusAesGmul(a0, 11) ^ pelisplusAesGmul(a1, 13) ^ pelisplusAesGmul(a2, 9)  ^ pelisplusAesGmul(a3, 14);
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

function pelisplusDecryptAesCbcBase64(encryptedBase64, keyBytes32) {
  try {
    const raw = pelisplusDecodeBase64Bytes(encryptedBase64);
    if (raw.length < 32 || (raw.length - 16) % 16 !== 0) return null;
    const iv = raw.slice(0, 16);
    const roundKeys = pelisplusAesExpandKey256(keyBytes32.slice(0, 32));
    const plain = [];
    let prev = iv;
    for (let i = 16; i < raw.length; i += 16) {
      const blk = raw.slice(i, i + 16);
      const dec = pelisplusAesDecryptBlock(blk, roundKeys);
      for (let j = 0; j < 16; j++) plain.push(dec[j] ^ prev[j]);
      prev = blk;
    }
    const pad = plain[plain.length - 1];
    if (pad < 1 || pad > 16) return null;
    for (let i = plain.length - pad; i < plain.length; i++) {
      if (plain[i] !== pad) return null;
    }
    return pelisplusBytesToUtf8(plain.slice(0, plain.length - pad)).replace(/`/g, "").trim();
  } catch (_) {
    return null;
  }
}

// ==== END: ./plugin-src/session.js ====

// ==== START: ./plugin-src/main.js ====
const PLUGIN_CODE_NAME = "com.angel4833.pelisplus";
const PELISPLUS_SITE = "https://pelisplus.la";
const PELISPLUS_API = "https://pelisplus.la/wp-api/v1";
const PELISPLUS_IMAGE_BASE = "https://pelisplus.la/wp-content/uploads";
const TMDB_STILL_BASE = "https://image.tmdb.org/t/p/w500";
const PELISPLUS_FALLBACK_ICON =
  "https://pelisplus.la/wp-content/uploads/2025/07/cropped-pngtree-cute-doodle-of-letter-p-in-red-color-png-image_13223087-192x192.png";

const PELISPLUS_GENRES = {
  "109": "Drama",
  "40": "Comedia",
  "72": "Suspense",
  "55": "Accion",
  "191": "Animacion",
  "56": "Terror",
  "275": "Crimen",
  "22": "Aventura",
  "89": "Romance",
  "274": "Familia",
  "122": "Misterio",
  "21": "Ciencia ficcion",
  "381": "Fantasia",
  "1156": "Sci-Fi & Fantasy",
  "1157": "Action & Adventure",
  "154": "Documental",
};

function getStatusCode(response) {
  if (!response) return 0;
  const raw = typeof response.statusCode !== "undefined" ? response.statusCode : response.status;
  return Number(typeof raw !== "undefined" ? raw : 0) || 0;
}

async function init() {
  consoleLog("info", "Pelisplus plugin v0.3.0 initialized successfully");
  return true;
}

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#8217;/gi, "'")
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

function normalizeImageUrl(pathOrUrl) {
  if (!pathOrUrl) return "";
  const trimmed = String(pathOrUrl).trim();
  if (!trimmed || /^data:/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf("//") === 0) return "https:" + trimmed;
  if (trimmed.indexOf("/wp-content/") === 0) return PELISPLUS_SITE + trimmed;
  if (trimmed.indexOf("/") === 0) return PELISPLUS_IMAGE_BASE + trimmed;
  return PELISPLUS_IMAGE_BASE + "/" + trimmed.replace(/^\/+/, "");
}

function normalizeStillUrl(stillPath, fallbackPoster) {
  if (stillPath) {
    const trimmed = String(stillPath).trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^\/(?:thumbs|backdrops|logos)\//i.test(trimmed)) {
      return PELISPLUS_IMAGE_BASE + trimmed;
    }
    if (trimmed.indexOf("/") === 0) {
      return TMDB_STILL_BASE + trimmed;
    }
  }
  return fallbackPoster || PELISPLUS_FALLBACK_ICON;
}

function makeCompositeId(type, postId, slug) {
  const safeType = String(type || "movies").replace(/[^a-z0-9_-]/gi, "") || "movies";
  const safePostId = String(postId || "0").replace(/[^0-9]/g, "") || "0";
  const safeSlug = String(slug || "").replace(/^\/+|\/+$/g, "");
  return safeType + "--" + safePostId + "--" + safeSlug;
}

function parseCompositeId(videoId) {
  let raw = String(videoId || "").trim();
  raw = raw.replace(/^https?:\/\/[^/]+/i, "");

  const routeMatch = raw.match(/^\/?(peliculas|series|animes|episodio)\/([^/?#]+)\/?$/i);
  if (routeMatch) {
    const route = routeMatch[1].toLowerCase();
    const postType =
      route === "series"
        ? "tvshows"
        : route === "animes"
        ? "animes"
        : route === "episodio"
        ? "episodes"
        : "movies";
    let decodedSlug = routeMatch[2];
    try {
      decodedSlug = decodeURIComponent(decodedSlug);
    } catch (_) {}
    return { type: postType, postId: 0, slug: decodedSlug };
  }

  const parts = raw.split("--");
  if (parts.length >= 3 && /^\d+$/.test(parts[1])) {
    return {
      type: parts[0] || "movies",
      postId: Number.parseInt(parts[1], 10) || 0,
      slug: parts.slice(2).join("--"),
    };
  }
  if (/^\d+$/.test(raw)) {
    return { type: "movies", postId: Number.parseInt(raw, 10), slug: "" };
  }
  return { type: "movies", postId: 0, slug: raw.replace(/^\/+|\/+$/g, "") };
}

function getTypeRouteSegment(type) {
  if (type === "tvshows") return "series";
  if (type === "animes") return "animes";
  if (type === "episodes") return "episodio";
  return "peliculas";
}

function getVideoUriFromID(videoID) {
  const parsed = parseCompositeId(videoID);
  const route = getTypeRouteSegment(parsed.type);
  const slugPart = parsed.slug || String(parsed.postId || videoID);
  return PELISPLUS_SITE + "/" + route + "/" + encodeURIComponent(slugPart);
}

function safeJsonParse(rawText) {
  try {
    return JSON.parse(String(rawText || ""));
  } catch (_) {
    return null;
  }
}

function pad2(num) {
  const n = Number(num) || 0;
  return n < 10 ? "0" + n : String(n);
}

function mapPostToUniversalPreview(post) {
  if (!post || !post._id) return null;
  const postType = post.type || "movies";
  const slug = post.slug || String(post._id);
  const id = makeCompositeId(postType, post._id, slug);
  const poster = normalizeImageUrl(post.images && (post.images.poster || post.images.backdrop));
  const runtimeMinutes = Number.parseFloat(String(post.runtime || "0")) || 0;
  const durationSeconds = runtimeMinutes > 0 ? Math.round(runtimeMinutes * 60) : 0;
  const ratingFloat = Number.parseFloat(String(post.rating || "0")) || 0;
  const ratingsPositivePercent = ratingFloat > 0 ? Math.min(100, Math.round(ratingFloat * 10)) : null;
  const releaseYear = post.release_date ? String(post.release_date).slice(0, 4) : "";

  const isShow = postType === "tvshows" || postType === "animes";
  const categoryAuthorId = isShow ? "show--" + postType + "--" + post._id + "--" + slug : postType + "--catalog";
  const categoryAuthorName = postType === "tvshows" ? "Series" : postType === "animes" ? "Animes" : "Peliculas";
  const headers = pelisplusDefaultHeaders();

  const unavailableFields = ["previewVideo", "previewVideoHttpHeaders", "maxQuality"];
  if (!poster) unavailableFields.push("thumbnail");
  if (ratingsPositivePercent === null) unavailableFields.push("ratingsPositivePercent");

  return {
    iD: id,
    title: cleanText(post.title || post.original_title || slug),
    plugin: PLUGIN_CODE_NAME,
    thumbnail: poster || null,
    thumbnailHttpHeaders: headers,
    thumbnailBinary: null,
    previewVideo: null,
    previewVideoHttpHeaders: null,
    duration: durationSeconds,
    viewsTotal: Number.parseInt(String(post.vote_count || "0"), 10) || 0,
    ratingsPositivePercent: ratingsPositivePercent,
    maxQuality: null,
    virtualReality: false,
    authorName: releaseYear ? categoryAuthorName + " · " + releaseYear : categoryAuthorName,
    authorID: categoryAuthorId,
    verifiedAuthor: true,
    lastWatched: null,
    addedOn: null,
    unavailableFields: unavailableFields,
    scrapeFailException: null,
  };
}

function mapEpisodeToUniversalPreview(ep, parentShow) {
  if (!ep || !ep._id) return null;
  const epSlug = ep.slug || String(ep._id);
  const epId = makeCompositeId("episodes", ep._id, epSlug);
  const sNum = Number(ep.season_number) || 1;
  const eNum = Number(ep.episode_number) || 1;
  const showPoster = parentShow && parentShow.images
    ? normalizeImageUrl(parentShow.images.poster || parentShow.images.backdrop)
    : "";
  const thumb = normalizeStillUrl(ep.still_path, showPoster);
  const runtimeMinutes = Number.parseFloat(String(ep.runtime || "0")) || 0;
  const durationSeconds = runtimeMinutes > 0 ? Math.round(runtimeMinutes * 60) : 0;
  const ratingFloat = Number.parseFloat(String(ep.vote_average || "0")) || 0;
  const ratingsPositivePercent = ratingFloat > 0 ? Math.min(100, Math.round(ratingFloat * 10)) : null;

  const parentType = (parentShow && parentShow.type) || "tvshows";
  const parentId = (parentShow && parentShow._id) || 0;
  const parentSlug = (parentShow && parentShow.slug) || "";
  const showAuthorId = parentId
    ? "show--" + parentType + "--" + parentId + "--" + parentSlug
    : parentType + "--catalog";
  const showTitle = cleanText((parentShow && parentShow.title) || "Serie");
  const rawTitle = cleanText(ep.title || "Temporada " + sNum + " Episodio " + eNum);
  const formattedTitle = "S" + pad2(sNum) + "E" + pad2(eNum) + " · " + rawTitle;

  return {
    iD: epId,
    title: formattedTitle,
    plugin: PLUGIN_CODE_NAME,
    thumbnail: thumb || null,
    thumbnailHttpHeaders: pelisplusDefaultHeaders(),
    thumbnailBinary: null,
    previewVideo: null,
    previewVideoHttpHeaders: null,
    duration: durationSeconds,
    viewsTotal: Number.parseInt(String(ep.vote_count || "0"), 10) || 0,
    ratingsPositivePercent: ratingsPositivePercent,
    maxQuality: null,
    virtualReality: false,
    authorName: showTitle,
    authorID: showAuthorId,
    verifiedAuthor: true,
    lastWatched: null,
    addedOn: null,
    unavailableFields: ["previewVideo", "previewVideoHttpHeaders", "maxQuality"],
    scrapeFailException: null,
  };
}

function safeParseUrl(uriString) {
  const m = String(uriString || "").match(/^https?:\/\/[^/?#]+([^?#]*)(?:\?([^#]*))?/i);
  if (!m) throw new Error("Invalid URI: " + uriString);
  const params = {};
  if (m[2]) {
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
  return { pathname: m[1] || "/", params: params };
}

async function parseExternalLink(uriString) {
  try {
    const parsed = safeParseUrl(uriString);
    const pathname = parsed.pathname;
    const params = parsed.params;
    const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    const page = Number.parseInt(params.page || params.p || "0", 10) || 0;

    if (normalizedPath === "/" || normalizedPath === "/peliculas" || normalizedPath === "/series" || normalizedPath === "/animes") {
      return { type: "homePage", iD: null, searchRequest: null, pageCount: page };
    }

    if (normalizedPath.indexOf("/search") === 0) {
      const slugQuery = normalizedPath.replace(/^\/search\/?/, "");
      return {
        type: "searchResultsPage",
        iD: null,
        searchRequest: {
          searchString: decodeURIComponent(params.q || params.s || slugQuery || ""),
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

    const mediaMatch = normalizedPath.match(/^\/(peliculas|series|animes|episodio)\/([^/?#]+)$/i);
    if (mediaMatch) {
      const routeType = mediaMatch[1].toLowerCase();
      const postType =
        routeType === "series"
          ? "tvshows"
          : routeType === "animes"
          ? "animes"
          : routeType === "episodio"
          ? "episodes"
          : "movies";
      const slug = decodeURIComponent(mediaMatch[2]);
      return {
        type: "videoPage",
        iD: makeCompositeId(postType, 0, slug),
        searchRequest: null,
        pageCount: null,
      };
    }

    return { type: "unknown", iD: null, searchRequest: null, pageCount: null };
  } catch (e) {
    consoleLog("error", "Error parsing external link: " + e.message);
    return { type: "unknown", iD: null, searchRequest: null, pageCount: null };
  }
}

async function getHomePage(page) {
  try {
    const pageNum = (Number(page) || 0) + 1;
    const moviesUrl = PELISPLUS_API + "/listing/movies?page=" + pageNum + "&orderBy=latest&order=desc&postType=movies&postsPerPage=16";
    const seriesUrl = PELISPLUS_API + "/listing/tvshows?page=" + pageNum + "&orderBy=latest&order=desc&postType=tvshows&postsPerPage=8";
    const animesUrl = PELISPLUS_API + "/listing/animes?page=" + pageNum + "&orderBy=latest&order=desc&postType=animes&postsPerPage=6";

    const responses = await Promise.all([
      pelisplusRequest(moviesUrl),
      pelisplusRequest(seriesUrl),
      pelisplusRequest(animesUrl),
    ]);
    const moviesResp = responses[0];
    const seriesResp = responses[1];
    const animesResp = responses[2];

    const extractPosts = function (resp) {
      if (getStatusCode(resp) !== 200 || !resp.body) return [];
      const parsed = safeJsonParse(resp.body);
      return parsed && parsed.data && Array.isArray(parsed.data.posts) ? parsed.data.posts : [];
    };

    const moviesPosts = extractPosts(moviesResp);
    const seriesPosts = extractPosts(seriesResp);
    const animesPosts = extractPosts(animesResp);

    const movies = [];
    for (let i = 0; i < moviesPosts.length; i++) {
      const item = mapPostToUniversalPreview(moviesPosts[i]);
      if (item) movies.push(item);
    }

    const series = [];
    for (let i = 0; i < seriesPosts.length; i++) {
      const item = mapPostToUniversalPreview(seriesPosts[i]);
      if (item) series.push(item);
    }

    const animes = [];
    for (let i = 0; i < animesPosts.length; i++) {
      const item = mapPostToUniversalPreview(animesPosts[i]);
      if (item) animes.push(item);
    }

    const combined = [];
    let mi = 0;
    let si = 0;
    let ai = 0;
    while (mi < movies.length || si < series.length || ai < animes.length) {
      if (mi < movies.length) combined.push(movies[mi++]);
      if (mi < movies.length) combined.push(movies[mi++]);
      if (si < series.length) combined.push(series[si++]);
      if (ai < animes.length) combined.push(animes[ai++]);
    }

    consoleLog(
      "info",
      "Loaded " + combined.length + " Pelisplus items (" + movies.length + " movies, " + series.length + " series, " + animes.length + " animes) on page " + pageNum
    );
    return combined;
  } catch (e) {
    consoleLog("error", "Home page fetch failed: " + e.message);
    return [];
  }
}

async function downloadThumbnail(uri, thumbnailHttpHeaders) {
  try {
    if (!uri) return [];
    const response = await pelisplusRequest(uri, thumbnailHttpHeaders || {}, { binary: true });
    if (getStatusCode(response) === 200) {
      if (response.isLegacyBase64Host) {
        return response.rawBodyBase64 || "";
      }
      return response.bodyBytes || [];
    }
    consoleLog("error", "Thumbnail download failed: " + getStatusCode(response));
    return response.isLegacyBase64Host ? "" : [];
  } catch (e) {
    consoleLog("error", "Thumbnail download error: " + e.message);
    return [];
  }
}

async function getSearchSuggestions(searchString) {
  try {
    const q = String(searchString || "").trim().toLowerCase();
    if (!q) return [];
    const response = await pelisplusRequest(PELISPLUS_API + "/autocomplete");
    if (getStatusCode(response) !== 200) return [];
    const json = safeJsonParse(response.body);
    const list = (json && Array.isArray(json.data)) ? json.data : [];
    const matches = [];
    for (let i = 0; i < list.length && matches.length < 10; i++) {
      const entry = list[i];
      const title = cleanText(typeof entry === "string" ? entry : (entry && (entry.title || entry.name)));
      if (title && title.toLowerCase().indexOf(q) !== -1) {
        matches.push(title);
      }
    }
    return matches;
  } catch (e) {
    consoleLog("warning", "Search suggestions failed: " + e.message);
    return [];
  }
}

async function getSearchResults(request, page) {
  try {
    const qRaw = (request && request.searchString) || "";
    const qTrimmed = qRaw.trim();
    if (!qTrimmed) return [];
    const pageNum = (Number(page) || 0) + 1;
    const url = PELISPLUS_API + "/search?postType=any&q=" + encodeURIComponent(qTrimmed) + "&page=" + pageNum + "&postsPerPage=24";
    const response = await pelisplusRequest(url);
    if (getStatusCode(response) !== 200) {
      consoleLog("warning", "Search results status " + getStatusCode(response) + " for " + url);
      return [];
    }
    const json = safeJsonParse(response.body);
    const posts = (json && json.data && Array.isArray(json.data.posts)) ? json.data.posts : [];
    const results = [];
    for (let i = 0; i < posts.length; i++) {
      const item = mapPostToUniversalPreview(posts[i]);
      if (item) results.push(item);
    }
    consoleLog("info", 'Search "' + qTrimmed + '" returned ' + results.length + " results");
    return results;
  } catch (e) {
    consoleLog("error", "Search results fetch failed: " + e.message);
    return [];
  }
}

async function fetchSinglePostDetails(parsedId) {
  const candidates = parsedId.slug
    ? (parsedId.type ? [parsedId.type, "movies", "tvshows", "animes", "episodes"] : ["movies", "tvshows", "animes", "episodes"])
    : [];
  const seenTypes = {};
  for (let i = 0; i < candidates.length; i++) {
    const t = candidates[i];
    if (seenTypes[t]) continue;
    seenTypes[t] = true;
    const url = PELISPLUS_API + "/single/" + t + "?slug=" + encodeURIComponent(parsedId.slug) + "&postType=" + t;
    const resp = await pelisplusRequest(url);
    if (getStatusCode(resp) === 200) {
      const json = safeJsonParse(resp.body);
      if (json && !json.error && json.data) {
        if (t === "episodes" && json.data.episode && json.data.episode._id) {
          return { kind: "episode", episode: json.data.episode, serie: json.data.serie || null };
        }
        if (json.data._id) {
          return { kind: "post", post: json.data };
        }
      }
    }
  }
  return null;
}

async function fetchSeasonEpisodesPage(showPostId, seasonNumber, pageNum) {
  const url = PELISPLUS_API + "/single/episodes/list?_id=" + showPostId + "&season=" + seasonNumber + "&page=" + pageNum + "&postsPerPage=50";
  const resp = await pelisplusRequest(url);
  if (getStatusCode(resp) !== 200) return null;
  const json = safeJsonParse(resp.body);
  if (!json || json.error || !json.data) return null;
  return json.data;
}

async function fetchAllSeriesSeasons(showPostId, parentShow) {
  const firstData = await fetchSeasonEpisodesPage(showPostId, 1, 1);
  if (!firstData) return { seasons: [], allEpisodes: [], seasonNumbers: [] };

  const rawSeasons = Array.isArray(firstData.seasons) && firstData.seasons.length > 0
    ? firstData.seasons
    : ["1"];
  const seasonNums = rawSeasons
    .map(function (s) { return Number.parseInt(String(s), 10); })
    .filter(function (n) { return !Number.isNaN(n) && n > 0; })
    .sort(function (a, b) { return a - b; });

  if (seasonNums.length === 0) seasonNums.push(1);

  const seasons = [];
  const allEpisodes = [];
  const showPoster = parentShow && parentShow.images
    ? normalizeImageUrl(parentShow.images.poster || parentShow.images.backdrop)
    : "";

  for (let sIdx = 0; sIdx < seasonNums.length; sIdx++) {
    const sNum = seasonNums[sIdx];
    const seasonData = sNum === 1 ? firstData : await fetchSeasonEpisodesPage(showPostId, sNum, 1);
    if (!seasonData) continue;

    let rawEpList = Array.isArray(seasonData.posts) ? seasonData.posts.slice() : [];
    const lastPage = Number(seasonData.pagination && seasonData.pagination.last_page) || 1;
    for (let p = 2; p <= lastPage && p <= 5; p++) {
      const nextData = await fetchSeasonEpisodesPage(showPostId, sNum, p);
      if (nextData && Array.isArray(nextData.posts)) {
        rawEpList = rawEpList.concat(nextData.posts);
      }
    }

    rawEpList.sort(function (a, b) {
      return (Number(a.episode_number) || 0) - (Number(b.episode_number) || 0);
    });

    const mappedEpisodes = [];
    for (let eIdx = 0; eIdx < rawEpList.length; eIdx++) {
      const ep = rawEpList[eIdx];
      if (!ep || !ep._id) continue;
      const epSlug = ep.slug || String(ep._id);
      const epCompositeId = makeCompositeId("episodes", ep._id, epSlug);
      const runtimeMin = Number.parseFloat(String(ep.runtime || "0")) || 0;
      const epObj = {
        iD: epCompositeId,
        postId: ep._id,
        slug: epSlug,
        seasonNumber: Number(ep.season_number) || sNum,
        episodeNumber: Number(ep.episode_number) || (eIdx + 1),
        title: cleanText(ep.title || ("Episodio " + (eIdx + 1))),
        overview: cleanText(ep.overview || ""),
        duration: runtimeMin > 0 ? Math.round(runtimeMin * 60) : 0,
        thumbnail: normalizeStillUrl(ep.still_path, showPoster),
      };
      mappedEpisodes.push(epObj);

      const preview = mapEpisodeToUniversalPreview(ep, parentShow);
      if (preview) allEpisodes.push(preview);
    }

    seasons.push({
      seasonNumber: sNum,
      episodeCount: mappedEpisodes.length,
      episodes: mappedEpisodes,
    });
  }

  return { seasons: seasons, allEpisodes: allEpisodes, seasonNumbers: seasonNums };
}

async function getSeriesEpisodes(videoId, season) {
  try {
    const parsed = parseCompositeId(videoId);
    let postId = parsed.postId;
    let parentShow = null;

    const fetched = await fetchSinglePostDetails(parsed);
    if (fetched && fetched.kind === "post") {
      parentShow = fetched.post;
      postId = parentShow._id;
    } else if (fetched && fetched.kind === "episode" && fetched.serie) {
      parentShow = fetched.serie;
      postId = parentShow._id;
    }

    if (!postId) return { seasons: [], episodes: [] };

    if (typeof season !== "undefined" && season !== null && Number(season) > 0) {
      const sNum = Number(season);
      const data = await fetchSeasonEpisodesPage(postId, sNum, 1);
      const posts = (data && Array.isArray(data.posts)) ? data.posts : [];
      const previews = [];
      for (let i = 0; i < posts.length; i++) {
        const preview = mapEpisodeToUniversalPreview(posts[i], parentShow);
        if (preview) previews.push(preview);
      }
      return {
        seasonNumber: sNum,
        availableSeasons: (data && data.seasons) || [String(sNum)],
        episodes: previews,
      };
    }

    return await fetchAllSeriesSeasons(postId, parentShow);
  } catch (e) {
    consoleLog("error", "getSeriesEpisodes failed: " + e.message);
    return { seasons: [], episodes: [] };
  }
}

// ---------- Multi-Language & Multi-Server Normalization ----------
function normalizeLanguageInfo(langRaw, isSubtitle) {
  const raw = String(langRaw || "").trim();
  const low = raw
    .toLowerCase()
    .replace(/á/g, "a")
    .replace(/é/g, "e")
    .replace(/í/g, "i")
    .replace(/ó/g, "o")
    .replace(/ú/g, "u");

  if (!low && isSubtitle) {
    return { bucketKey: "sub", label: "Subtitulado", priority: 3 };
  }
  if (!low) {
    return { bucketKey: "lat", label: "Latino", priority: 0 };
  }

  const tokens = low
    .split(/[-/,+|]+/)
    .map(function (t) { return t.trim(); })
    .filter(function (t) { return Boolean(t); });

  const hasLatino = low.indexOf("latino") !== -1 || low === "lat" || low === "es-419";
  const hasCastellano = low.indexOf("castellano") !== -1 || low.indexOf("espana") !== -1 || low === "esp" || (low.indexOf("espanol") !== -1 && !hasLatino);
  const hasSub = isSubtitle || low.indexOf("subtitul") !== -1 || low === "sub" || low.indexOf("sub ") !== -1;
  const hasJap = low.indexOf("japones") !== -1 || low.indexOf("japanese") !== -1 || low === "jp";
  const hasIng = low.indexOf("ingles") !== -1 || low.indexOf("english") !== -1 || low === "en";
  const hasPort = low.indexOf("portugues") !== -1 || low.indexOf("portuguese") !== -1 || low === "pt";

  const prettyTokens = [];
  const normCodes = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.indexOf("subtitul") !== -1 || t === "sub") {
      if (normCodes.indexOf("sub") === -1) {
        normCodes.push("sub");
        prettyTokens.push(t.indexOf("latino") !== -1 ? "Sub Latino" : "Subtitulado");
      }
    } else if (t.indexOf("latino") !== -1 || t === "lat") {
      if (normCodes.indexOf("lat") === -1) {
        normCodes.push("lat");
        prettyTokens.push("Latino");
      }
    } else if (t.indexOf("castellano") !== -1 || t === "esp" || t.indexOf("espana") !== -1 || t.indexOf("espanol") !== -1) {
      if (normCodes.indexOf("esp") === -1) {
        normCodes.push("esp");
        prettyTokens.push("Castellano");
      }
    } else if (t.indexOf("ingles") !== -1 || t.indexOf("english") !== -1 || t === "en") {
      if (normCodes.indexOf("en") === -1) {
        normCodes.push("en");
        prettyTokens.push("Inglés");
      }
    } else if (t.indexOf("portugues") !== -1 || t === "pt") {
      if (normCodes.indexOf("pt") === -1) {
        normCodes.push("pt");
        prettyTokens.push("Portugués");
      }
    } else if (t.indexOf("japones") !== -1 || t === "jp") {
      if (normCodes.indexOf("ja") === -1) {
        normCodes.push("ja");
        prettyTokens.push("Japonés");
      }
    } else {
      const cap = t.charAt(0).toUpperCase() + t.slice(1);
      if (normCodes.indexOf(t) === -1) {
        normCodes.push(t);
        prettyTokens.push(cap);
      }
    }
  }

  if (isSubtitle && normCodes.indexOf("sub") === -1 && !hasSub) {
    normCodes.push("sub");
    prettyTokens.push("Subtitulado");
  }

  let priority = 4;
  if (hasLatino && !hasSub) priority = normCodes.length > 1 ? 0 : 1;
  else if (hasCastellano) priority = 2;
  else if (hasSub || hasJap) priority = 3;
  else if (hasIng || hasPort) priority = 4;

  const bucketKey = normCodes.length > 0 ? normCodes.slice().sort().join("+") : low;
  const label = prettyTokens.length > 0 ? prettyTokens.join(" / ") : raw;
  return { bucketKey: bucketKey, label: label, priority: priority };
}

function classifyEmbedServer(embedUrl, declaredServer) {
  const url = String(embedUrl || "");
  const decl = String(declaredServer || "").trim();
  const host = pelisplusExtractHost(url);

  if (/vimeos\.net/i.test(host)) {
    return { family: "vimeos", label: "Vimeos", priority: 0 };
  }
  if (/videoapp\.zip/i.test(host)) {
    return { family: "videoapp", label: "VideoApp", priority: 1 };
  }
  if (/vidhide|morencius|minochinos|mivalyo|dinisglows|dhtpre|smoothpre|movearnpre|dingtezuni|taylorplayer|callistanise/i.test(host + " " + decl)) {
    return { family: "vidhide", label: "VidHide", priority: 2 };
  }
  if (/streamwish|strwish|hlswish|vibuxer|hglink|swdyu|cybervynx|dumbalag/i.test(host + " " + decl)) {
    return { family: "streamwish", label: "StreamWish", priority: 3 };
  }
  if (/filemoon|fmoon|byse/i.test(host + " " + decl)) {
    return { family: "filemoon", label: "Filemoon", priority: 4 };
  }
  if (/voe\.sx|voe\.|jilliandescribe|alejandro|reputationsheriff/i.test(host + " " + decl)) {
    return { family: "voe", label: "VOE", priority: 5 };
  }
  if (/lulustream|lulu\.st|luluvdo/i.test(host + " " + decl)) {
    return { family: "lulustream", label: "LuluStream", priority: 6 };
  }
  if (/goodstream/i.test(host + " " + decl)) {
    return { family: "goodstream", label: "GoodStream", priority: 7 };
  }
  if (/dood|d000d|do7go|ds2play/i.test(host + " " + decl)) {
    return { family: "dood", label: "DoodStream", priority: 8 };
  }
  if (/ok\.ru|odnoklassniki/i.test(host + " " + decl)) {
    return { family: "okru", label: "OK.ru", priority: 9 };
  }
  if (/embed69\.org|pelisserieshoy\.com/i.test(host)) {
    return { family: "embed69", label: "Embed69", priority: 10 };
  }
  if (/xupalace\.org/i.test(host)) {
    return { family: "xupalace", label: "Xupalace", priority: 11 };
  }

  let fallbackLabel = decl;
  if (!fallbackLabel || /^online$/i.test(fallbackLabel)) {
    fallbackLabel = host ? host.replace(/^www\./, "").split(".")[0] : "Server";
    fallbackLabel = fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1);
  }
  return { family: "generic", label: fallbackLabel, priority: 12 };
}

function normalizeRotatedHost(url) {
  return String(url || "")
    .replace(/^https:\/\/morencius\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/minochinos\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/mivalyo\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/dinisglows\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/dhtpre\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/smoothpre\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/movearnpre\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/dingtezuni\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/taylorplayer\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/vidhidevip\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/vidhidefast\.com/i, "https://vidhidepro.com")
    .replace(/^https:\/\/callistanise\.com/i, "https://vidhidepro.com")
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
    .replace(/^https:\/\/do7go\.com/i, "https://dood.la")
    .replace(/^https:\/\/d000d\.com/i, "https://dood.la")
    .replace(/^https:\/\/ds2play\.com/i, "https://dood.la");
}

function parseStreamsFromEmbedHtml(html) {
  const source = String(html || "");
  const streams = {};
  const m3u8Matches = source.match(/https?:\/\/[^\s"'<>\\]+\.m3u8[^\s"'<>\\]*/gi) || [];
  for (let i = 0; i < m3u8Matches.length; i++) {
    const u = m3u8Matches[i].replace(/\\/g, "");
    const qMatch = u.match(/(\d{3,4})p/i);
    const q = qMatch ? qMatch[1] : String(1080 - i * 100);
    if (!streams[q]) streams[q] = u;
  }
  const mp4Matches = source.match(/https?:\/\/[^\s"'<>\\]+\.mp4(?:\?[^\s"'<>\\]*)?/gi) || [];
  for (let i = 0; i < mp4Matches.length; i++) {
    const u = mp4Matches[i].replace(/\\/g, "");
    const qMatch = u.match(/(\d{3,4})p/i);
    const q = qMatch ? qMatch[1] : "720";
    if (!streams[q]) streams[q] = u;
  }
  return streams;
}

function parseMasterM3u8Details(m3u8Text, masterUrl) {
  const streams = {};
  const audioTracks = [];
  const seenAudio = {};
  let maxHeight = 0;
  let usesAudioGroup = false;
  const lines = String(m3u8Text || "").split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.indexOf("#EXT-X-MEDIA:") === 0 && /TYPE=AUDIO/i.test(line)) {
      usesAudioGroup = true;
      const nameM = line.match(/NAME="([^"]+)"/i);
      const langM = line.match(/LANGUAGE="([^"]+)"/i);
      const trackLabel = cleanText((nameM && nameM[1]) || (langM && langM[1]) || "Audio");
      if (trackLabel && !seenAudio[trackLabel.toLowerCase()]) {
        seenAudio[trackLabel.toLowerCase()] = true;
        audioTracks.push(trackLabel);
      }
      continue;
    }

    if (line.indexOf("#EXT-X-STREAM-INF") === 0) {
      if (/AUDIO="/i.test(line)) {
        usesAudioGroup = true;
      }
      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
      const nextLine = (lines[i + 1] || "").trim();
      if (nextLine && nextLine.indexOf("#") !== 0) {
        const quality = resMatch ? resMatch[1] : "720";
        const qNum = Number.parseInt(quality, 10) || 0;
        if (qNum > maxHeight) maxHeight = qNum;
        const absUrl = pelisplusResolveRelativeUrl(nextLine, masterUrl);
        if (absUrl && !streams[quality]) {
          streams[quality] = absUrl;
        }
      }
    }
  }

  if (Object.keys(streams).length === 0) {
    streams["720"] = masterUrl;
  }

  return {
    streams: streams,
    masterUrl: masterUrl,
    maxHeight: maxHeight,
    audioTracks: audioTracks,
    hasExternalAudio: usesAudioGroup || audioTracks.length > 1,
  };
}

function buildUrlEncodedPairs(pairs) {
  const parts = [];
  for (let i = 0; i < pairs.length; i++) {
    parts.push(encodeURIComponent(pairs[i][0]) + "=" + encodeURIComponent(pairs[i][1]));
  }
  return parts.join("&");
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
    const decoded1 = pelisplusBytesToUtf8(pelisplusDecodeBase64Bytes(txt));
    if (!decoded1) return null;
    let step4 = "";
    for (let i = 0; i < decoded1.length; i++) {
      step4 += String.fromCharCode((decoded1.charCodeAt(i) - 3 + 256) % 256);
    }
    const rev = step4.split("").reverse().join("");
    return safeJsonParse(pelisplusBytesToUtf8(pelisplusDecodeBase64Bytes(rev)));
  } catch (_) {
    return null;
  }
}

function parseVideoAppHints(embedUrl) {
  const m = String(embedUrl || "").match(/videoapp\.zip\/e\/(movie|tv|anime)\/(\d+)(?:\/(\d+)\/(\d+))?/i);
  if (!m) return null;
  return {
    mediaKind: m[1].toLowerCase(),
    tmdbId: m[2],
    season: m[3] ? Number.parseInt(m[3], 10) : 0,
    episode: m[4] ? Number.parseInt(m[4], 10) : 0,
  };
}

async function unwrapVideoAppEmbed(embedUrl) {
  const wrapResp = await pelisplusRequest(embedUrl, { "Referer": PELISPLUS_SITE + "/" });
  const status = getStatusCode(wrapResp);
  if (status !== 200 || !wrapResp.body) {
    return { ok: false, reason: "videoapp HTTP " + status };
  }
  if (/Contenido no disponible|El enlace del reproductor no es v/i.test(wrapResp.body)) {
    return { ok: false, reason: "no disponible" };
  }
  const iframeMatch = wrapResp.body.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (!iframeMatch || !iframeMatch[1]) {
    return { ok: false, reason: "sin iframe interno" };
  }
  const innerRaw = iframeMatch[1].replace(/&amp;/gi, "&");
  const canonicalUrl = innerRaw.split("?")[0];
  return {
    ok: true,
    innerUrl: innerRaw,
    canonicalUrl: canonicalUrl,
  };
}

async function tryDirectVimeosPost(targetUrl) {
  const step1 = await pelisplusRequest(targetUrl, { "Referer": PELISPLUS_SITE + "/" });
  const s1Code = getStatusCode(step1);
  if (s1Code !== 200 || !step1.body) {
    return { ok: false, reason: "vimeos step1 HTTP " + s1Code };
  }

  if (/data-xvs-enc-status=["']1["']|El video se est[aá] procesando|Video is processing/i.test(step1.body)) {
    return { ok: false, encoding: true, reason: "procesando video" };
  }
  if (/File was deleted|Video not found|no existe/i.test(step1.body)) {
    return { ok: false, reason: "eliminado" };
  }

  const directStreams = parseStreamsFromEmbedHtml(step1.body);
  if (Object.keys(directStreams).length > 0) {
    return {
      ok: true,
      streams: directStreams,
      masterUrl: directStreams[Object.keys(directStreams)[0]],
      maxHeight: 0,
      audioTracks: [],
      hasExternalAudio: false,
      playbackHeaders: { "User-Agent": PELISPLUS_USER_AGENT, "Referer": targetUrl },
      isVimeos: true,
    };
  }

  const inputRegex = /name=["']([^"']+)["']\s+value=["']([^"']*)["']/gi;
  const pairs = [];
  let m;
  while ((m = inputRegex.exec(step1.body)) !== null) {
    pairs.push([m[1], m[2]]);
  }
  if (pairs.length === 0) {
    return { ok: false, reason: "sin formulario playback" };
  }

  const actionMatch = step1.body.match(/<form[^>]+id=["']playback["'][^>]+action=["']([^"']+)["']/i);
  let postUrl = targetUrl;
  if (actionMatch && actionMatch[1]) {
    postUrl = pelisplusResolveRelativeUrl(actionMatch[1], targetUrl);
  }

  const targetOrigin = pelisplusExtractOrigin(targetUrl) || "https://vimeos.net";
  const formBody = buildUrlEncodedPairs(pairs);
  const step2 = await pelisplusPostForm(
    postUrl,
    {
      "Referer": targetUrl,
      "Origin": targetOrigin,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    formBody
  );

  const html2 = String((step2 && step2.body) || "");
  const grantMatch = html2.match(/XVSPlaybackGuard\.create\((\{[^}]+\})\)/);
  if (grantMatch && grantMatch[1]) {
    const grant = safeJsonParse(grantMatch[1]);
    if (grant && grant.url && grant.credential) {
      const playbackHeaders = {
        "User-Agent": PELISPLUS_USER_AGENT,
        "Referer": targetOrigin + "/",
        "Origin": targetOrigin,
        "X-XVS-Playback": grant.credential,
      };
      let parsedMaster = {
        streams: { "720": grant.url },
        masterUrl: grant.url,
        maxHeight: 720,
        audioTracks: [],
        hasExternalAudio: false,
      };
      const m3u8Resp = await pelisplusRequest(grant.url, playbackHeaders);
      if (getStatusCode(m3u8Resp) === 200 && m3u8Resp.body && m3u8Resp.body.indexOf("#EXTM3U") !== -1) {
        parsedMaster = parseMasterM3u8Details(m3u8Resp.body, grant.url);
      }
      return {
        ok: true,
        streams: parsedMaster.streams,
        masterUrl: parsedMaster.masterUrl,
        maxHeight: parsedMaster.maxHeight,
        audioTracks: parsedMaster.audioTracks,
        hasExternalAudio: parsedMaster.hasExternalAudio,
        playbackHeaders: playbackHeaders,
        isVimeos: true,
      };
    }
  }

  if (/id=["']playback["']/i.test(html2)) {
    return { ok: false, postIgnored: true, reason: "GET sin POST (pg_challenge)" };
  }
  return { ok: false, reason: "vimeos step2 HTTP " + getStatusCode(step2) };
}

async function resolveM3u8WithOptionalMaster(m3u8Url, origin) {
  const playbackHeaders = {
    "User-Agent": PELISPLUS_USER_AGENT,
    "Referer": origin + "/",
    "Origin": origin,
  };
  let parsed = {
    streams: {},
    masterUrl: m3u8Url,
    maxHeight: 0,
    audioTracks: [],
    hasExternalAudio: false,
  };
  const masterRes = await pelisplusRequest(m3u8Url, playbackHeaders);
  if (getStatusCode(masterRes) === 200 && masterRes.body && masterRes.body.indexOf("#EXTM3U") !== -1) {
    parsed = parseMasterM3u8Details(masterRes.body, m3u8Url);
  } else {
    const tierMatch = m3u8Url.match(/_,([a-z,]+),\.urlset/);
    const q = tierMatch && tierMatch[1].indexOf("x") !== -1 ? "1080" : "720";
    parsed.streams[q] = m3u8Url;
    parsed.maxHeight = Number.parseInt(q, 10) || 720;
  }
  return {
    ok: true,
    streams: parsed.streams,
    masterUrl: parsed.masterUrl,
    maxHeight: parsed.maxHeight,
    audioTracks: parsed.audioTracks,
    hasExternalAudio: parsed.hasExternalAudio,
    playbackHeaders: playbackHeaders,
    isVimeos: false,
  };
}

async function extractFromSingleEmbedHost(rawEmbedUrl, refererUrl) {
  const candidates = [];
  const normalized = normalizeRotatedHost(rawEmbedUrl);
  if (normalized && normalized !== rawEmbedUrl) {
    candidates.push(normalized);
  }
  candidates.push(rawEmbedUrl);

  let lastReason = "sin streams";

  for (let c = 0; c < candidates.length; c++) {
    let targetUrl = candidates[c];
    let origin = pelisplusExtractOrigin(targetUrl) || PELISPLUS_SITE;

    let res = await pelisplusRequest(targetUrl, {
      "Referer": refererUrl || PELISPLUS_SITE + "/",
    });
    let code = getStatusCode(res);
    if (code !== 200 || !res.body) {
      lastReason = "HTTP " + code;
      continue;
    }

    let html = res.body;

    // Handle JS window.location or meta refresh redirects (common on VOE mirrors)
    for (let hops = 0; hops < 2; hops++) {
      const jsRedir =
        html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i) ||
        html.match(/location\.replace\(['"](https?:\/\/[^'"]+)['"]\)/i) ||
        html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+url=([^"'>\s]+)/i);
      if (jsRedir && jsRedir[1] && jsRedir[1] !== targetUrl) {
        targetUrl = jsRedir[1];
        origin = pelisplusExtractOrigin(targetUrl) || origin;
        const rNext = await pelisplusRequest(targetUrl, { "Referer": origin + "/" });
        if (getStatusCode(rNext) === 200 && rNext.body) {
          html = rNext.body;
          continue;
        }
      }
      break;
    }

    // 1. OK.ru data-options JSON
    if (/ok\.ru|odnoklassniki/i.test(targetUrl)) {
      const dataOptsMatch = html.match(/data-options="([^"]+)"/i);
      if (dataOptsMatch && dataOptsMatch[1]) {
        const unescaped = dataOptsMatch[1].replace(/&quot;/gi, '"').replace(/&amp;/gi, "&");
        const optsJson = safeJsonParse(unescaped);
        const metaRaw = optsJson && optsJson.flashvars && optsJson.flashvars.metadata;
        const meta = typeof metaRaw === "string" ? safeJsonParse(metaRaw) : metaRaw;
        if (meta) {
          if (meta.hlsManifestUrl) {
            return await resolveM3u8WithOptionalMaster(meta.hlsManifestUrl, origin);
          }
          if (Array.isArray(meta.videos) && meta.videos.length > 0) {
            const streams = {};
            for (let vi = 0; vi < meta.videos.length; vi++) {
              const v = meta.videos[vi];
              if (!v || !v.url) continue;
              const qName = String(v.name || "").toLowerCase();
              const q = qName === "full" ? "1080" : qName === "hd" ? "720" : qName === "sd" ? "480" : qName === "low" ? "360" : "720";
              streams[q] = v.url;
            }
            if (Object.keys(streams).length > 0) {
              return {
                ok: true,
                streams: streams,
                masterUrl: "",
                maxHeight: 0,
                audioTracks: [],
                hasExternalAudio: false,
                playbackHeaders: { "User-Agent": PELISPLUS_USER_AGENT, "Referer": origin + "/" },
                isVimeos: false,
              };
            }
          }
        }
      }
    }

    // 2. DoodStream pass_md5
    if (/dood|d000d|do7go|ds2play/i.test(targetUrl)) {
      const passMatch = html.match(/\/pass_md5\/[^'"\s]+/);
      if (passMatch) {
        const passUrl = origin + passMatch[0];
        const tokenM = passMatch[0].split("/");
        const token = tokenM[tokenM.length - 1] || "";
        const passRes = await pelisplusRequest(passUrl, { "Referer": targetUrl });
        if (getStatusCode(passRes) === 200 && passRes.body && /^https?:\/\//i.test(passRes.body.trim())) {
          const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
          let rnd = "";
          for (let ri = 0; ri < 10; ri++) {
            rnd += chars.charAt(Math.floor(Math.random() * chars.length));
          }
          const finalMp4 = passRes.body.trim() + rnd + "?token=" + encodeURIComponent(token) + "&expiry=" + Date.now();
          return {
            ok: true,
            streams: { "720": finalMp4 },
            masterUrl: "",
            maxHeight: 720,
            audioTracks: [],
            hasExternalAudio: false,
            playbackHeaders: { "User-Agent": PELISPLUS_USER_AGENT, "Referer": origin + "/" },
            isVimeos: false,
          };
        }
      }
    }

    // 3. VOE encrypted JSON / MKGMa block or sources
    const voeMatch =
      html.match(/MKGMa="([^"]+)"/) ||
      html.match(/<script[^>]*type=["']application\/json["'][^>]*>\["([^"]+)"\]<\/script>/i);
    const lutsMatch = html.match(/var\s+_[0-9a-zA-Z]+\s*=\s*(\[[^\]]+\])/);
    if (voeMatch && lutsMatch) {
      const decoded = voeDecodePayload(voeMatch[1], lutsMatch[1]);
      if (decoded && (decoded.source || decoded.direct_access_url)) {
        const streamUrl = String(decoded.source || decoded.direct_access_url).replace(/\\/g, "");
        if (/\.m3u8/i.test(streamUrl)) {
          return await resolveM3u8WithOptionalMaster(streamUrl, origin);
        }
        return {
          ok: true,
          streams: { "720": streamUrl },
          masterUrl: "",
          maxHeight: 720,
          audioTracks: [],
          hasExternalAudio: false,
          playbackHeaders: { "User-Agent": PELISPLUS_USER_AGENT, "Referer": origin + "/" },
          isVimeos: false,
        };
      }
    }

    const voeSourcesM3u8 = html.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/i);
    if (voeSourcesM3u8 && voeSourcesM3u8[1]) {
      let sUrl = voeSourcesM3u8[1].replace(/\\/g, "");
      if (!/^https?:\/\//i.test(sUrl)) {
        const decB64 = pelisplusDecodeBase64Utf8(sUrl);
        if (/^https?:\/\//i.test(decB64)) sUrl = decB64;
      }
      if (/^https?:\/\//i.test(sUrl)) {
        return await resolveM3u8WithOptionalMaster(sUrl, origin);
      }
    }

    // 4. Packed Dean Edwards JS (VidHide / StreamWish / Filemoon / EarnVids / LuluStream)
    const evalIdx = html.indexOf("eval(function(p,a,c,k,e,");
    if (evalIdx !== -1) {
      const unpacked = unpackDeanEdwards(html.slice(evalIdx));
      if (unpacked) {
        const urlCandidates = [];
        const hls4 = unpacked.match(/"hls4"\s*:\s*"([^"]+)"/);
        const hls3 = unpacked.match(/"hls3"\s*:\s*"([^"]+)"/);
        const hls2 = unpacked.match(/"hls2"\s*:\s*"([^"]+)"/);
        const fileM = unpacked.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i);
        const directM3u8 = unpacked.match(/https?:\/\/[^\s"'\\<>]+\.m3u8[^\s"'\\<>]*/i);

        if (hls4 && hls4[1]) urlCandidates.push(hls4[1]);
        if (hls3 && hls3[1]) urlCandidates.push(hls3[1]);
        if (hls2 && hls2[1]) urlCandidates.push(hls2[1]);
        if (fileM && fileM[1]) urlCandidates.push(fileM[1]);
        if (directM3u8 && directM3u8[0]) urlCandidates.push(directM3u8[0]);

        for (let uIdx = 0; uIdx < urlCandidates.length; uIdx++) {
          let m3u8Url = urlCandidates[uIdx].replace(/\\/g, "");
          if (m3u8Url.indexOf("/") === 0) m3u8Url = origin + m3u8Url;
          if (/^https?:\/\//i.test(m3u8Url)) {
            return await resolveM3u8WithOptionalMaster(m3u8Url, origin);
          }
        }
      }
    }

    // 5. Direct m3u8 or mp4 in HTML
    const directStreams = parseStreamsFromEmbedHtml(html);
    if (Object.keys(directStreams).length > 0) {
      const firstKey = Object.keys(directStreams)[0];
      if (/\.m3u8/i.test(directStreams[firstKey])) {
        return await resolveM3u8WithOptionalMaster(directStreams[firstKey], origin);
      }
      return {
        ok: true,
        streams: directStreams,
        masterUrl: "",
        maxHeight: 0,
        audioTracks: [],
        hasExternalAudio: false,
        playbackHeaders: { "User-Agent": PELISPLUS_USER_AGENT, "Referer": origin + "/" },
        isVimeos: false,
      };
    }

    // 6. Nested iframe fallback (only once if host wraps player in an iframe)
    const nestedIframe = html.match(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (nestedIframe && nestedIframe[1] && nestedIframe[1] !== targetUrl && !/googletagmanager|doubleclick|facebook/i.test(nestedIframe[1])) {
      const nestedTry = await extractFromSingleEmbedHost(nestedIframe[1], targetUrl);
      if (nestedTry.ok) return nestedTry;
    }
  }

  return { ok: false, reason: lastReason };
}

function deriveEmbed69KeyBytes(html) {
  const linkChall = html.match(/const\s+LINK_CHALLENGE\s*=\s*['"]([^'"]+)['"]/);
  const linkSalt = html.match(/const\s+LINK_SALT\s*=\s*['"]([^'"]+)['"]/);
  if (linkChall && linkSalt) {
    return pelisplusSha256Bytes(linkChall[1] + linkSalt[1]);
  }

  const powChall = html.match(/const\s+POW_CHALLENGE\s*=\s*['"]([^'"]+)['"]/);
  const powDiff = html.match(/const\s+POW_DIFFICULTY\s*=\s*(\d+)/);
  const powSalt = html.match(/const\s+POW_SALT\s*=\s*['"]([^'"]+)['"]/);
  if (powChall && powDiff && powSalt) {
    const difficulty = Math.min(5, Number.parseInt(powDiff[1], 10) || 3);
    let prefix = "";
    for (let i = 0; i < difficulty; i++) prefix += "0";
    for (let nonce = 0; nonce < 250000; nonce++) {
      const hex = pelisplusSha256Hex(powChall[1] + String(nonce));
      if (hex.indexOf(prefix) === 0) {
        return pelisplusSha256Bytes(powChall[1] + String(nonce) + powSalt[1]);
      }
    }
  }
  return null;
}

async function resolveEmbed69MultiLang(embedUrl, refererUrl) {
  const res = await pelisplusRequest(embedUrl, {
    "Referer": refererUrl || PELISPLUS_SITE + "/",
  });
  if (getStatusCode(res) !== 200 || !res.body) {
    return [];
  }

  const html = res.body;
  const dataLinkMatch = html.match(/let\s+dataLink\s*=\s*(\[[\s\S]*?\]);/);
  if (!dataLinkMatch) {
    const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframeMatch && iframeMatch[1]) {
      const single = await extractFromSingleEmbedHost(iframeMatch[1], embedUrl);
      if (single.ok) {
        return [{
          langLabel: "Latino",
          serverLabel: classifyEmbedServer(iframeMatch[1], "").label,
          result: single,
        }];
      }
    }
    return [];
  }

  const keyBytes = deriveEmbed69KeyBytes(html);
  const dataLink = safeJsonParse(dataLinkMatch[1]);
  if (!keyBytes || !Array.isArray(dataLink)) {
    return [];
  }

  const langOrder = { LAT: 0, ESP: 1, SUB: 2 };
  const langNames = { LAT: "Latino", ESP: "Castellano", SUB: "Subtitulado" };
  const sortedLangs = dataLink.slice().sort(function (a, b) {
    const la = String((a && a.video_language) || "");
    const lb = String((b && b.video_language) || "");
    const oa = typeof langOrder[la] === "number" ? langOrder[la] : 9;
    const ob = typeof langOrder[lb] === "number" ? langOrder[lb] : 9;
    return oa - ob;
  });

  const resolvedEntries = [];
  for (let l = 0; l < sortedLangs.length; l++) {
    const langGroup = sortedLangs[l];
    const langCode = String(langGroup.video_language || "LAT");
    const langLabel = langNames[langCode] || langCode;
    const embeds = Array.isArray(langGroup.sortedEmbeds) ? langGroup.sortedEmbeds : [];

    const candidates = [];
    for (let e = 0; e < embeds.length; e++) {
      const srv = embeds[e];
      if (!srv || !srv.link) continue;
      const plainUrl = pelisplusDecryptAesCbcBase64(srv.link, keyBytes);
      if (!plainUrl || !/^https?:\/\//i.test(plainUrl)) continue;
      const cls = classifyEmbedServer(plainUrl, srv.servername);
      candidates.push({ url: plainUrl, cls: cls });
    }
    candidates.sort(function (a, b) {
      return a.cls.priority - b.cls.priority;
    });

    for (let c = 0; c < candidates.length; c++) {
      const cand = candidates[c];
      const attempt = await extractFromSingleEmbedHost(cand.url, embedUrl);
      if (attempt.ok) {
        resolvedEntries.push({
          langLabel: langLabel,
          serverLabel: cand.cls.label,
          result: attempt,
        });
        break;
      }
    }
  }

  return resolvedEntries;
}

async function resolveXupalaceMultiLang(embedUrl, refererUrl) {
  const xRes = await pelisplusRequest(embedUrl, { "Referer": refererUrl || PELISPLUS_SITE + "/" });
  if (getStatusCode(xRes) !== 200 || !xRes.body) return [];

  const goRegex = /(?:go_to_player|go_to_playerVast)\(['"]([^'"]+)['"]/gi;
  const innerUrls = [];
  let gm;
  while ((gm = goRegex.exec(xRes.body)) !== null) {
    if (gm[1]) innerUrls.push(gm[1]);
  }
  innerUrls.sort(function (a, b) {
    return classifyEmbedServer(a, "").priority - classifyEmbedServer(b, "").priority;
  });

  const resolvedEntries = [];
  for (let i = 0; i < innerUrls.length && resolvedEntries.length < 3; i++) {
    const innerUrl = innerUrls[i];
    if (/embed69\.org|pelisserieshoy\.com/i.test(innerUrl)) {
      const e69List = await resolveEmbed69MultiLang(innerUrl, embedUrl);
      for (let k = 0; k < e69List.length; k++) resolvedEntries.push(e69List[k]);
      if (e69List.length > 0) break;
    } else {
      const attempt = await extractFromSingleEmbedHost(innerUrl, embedUrl);
      if (attempt.ok) {
        resolvedEntries.push({
          langLabel: "Latino",
          serverLabel: classifyEmbedServer(innerUrl, "").label,
          result: attempt,
        });
      }
    }
  }
  return resolvedEntries;
}

async function lookupImdbIdByTitle(rawTitle, year, preferSeries) {
  const clean = String(rawTitle || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/·\s*S\d+E\d+.*$/i, "")
    .replace(/\b(?:temporada|season)\s*\d+.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";

  const normalizedTarget = clean.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const slug = clean
    .toLowerCase()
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
    const url = "https://v3.sg.media-imdb.com/suggestion/" + qPrefix + "/" + encodeURIComponent(queries[qi]) + ".json";
    const res = await pelisplusRequest(url, { "Accept": "application/json" });
    if (getStatusCode(res) !== 200 || !res.body) continue;
    const json = safeJsonParse(res.body);
    const items = json && Array.isArray(json.d) ? json.d : [];
    if (items.length === 0) continue;

    let bestId = "";
    let bestScore = -1;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !item.id || String(item.id).indexOf("tt") !== 0) continue;
      const qid = String(item.qid || item.q || "").toLowerCase();
      if (qid.indexOf("videogame") !== -1) continue;

      let score = 0;
      const candNorm = String(item.l || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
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

async function tryImdbBackupServers(postContext) {
  if (!postContext || !postContext.title) return [];
  const preferSeries = Boolean(postContext.season && postContext.episode);
  const titles = [];
  if (postContext.originalTitle) titles.push(postContext.originalTitle);
  if (postContext.title && titles.indexOf(postContext.title) === -1) titles.push(postContext.title);

  let imdbId = "";
  for (let i = 0; i < titles.length && !imdbId; i++) {
    imdbId = await lookupImdbIdByTitle(titles[i], postContext.year, preferSeries);
  }
  if (!imdbId) return [];

  const urls = [];
  if (preferSeries) {
    urls.push({ kind: "embed69", url: "https://embed69.org/f/" + imdbId + "-" + postContext.season + "x" + postContext.episode });
    urls.push({ kind: "embed69", url: "https://embed69.org/f/" + imdbId + "-" + postContext.season + "x" + pad2(postContext.episode) });
    urls.push({ kind: "xupalace", url: "https://xupalace.org/video/" + imdbId + "-" + postContext.season + "x" + postContext.episode });
  } else {
    urls.push({ kind: "embed69", url: "https://embed69.org/f/" + imdbId });
    urls.push({ kind: "xupalace", url: "https://xupalace.org/video/" + imdbId });
  }

  for (let u = 0; u < urls.length; u++) {
    const cand = urls[u];
    const entries = cand.kind === "embed69"
      ? await resolveEmbed69MultiLang(cand.url, PELISPLUS_SITE + "/")
      : await resolveXupalaceMultiLang(cand.url, PELISPLUS_SITE + "/");
    if (entries.length > 0) {
      return entries;
    }
  }
  return [];
}

function appendResolvedEntryToMap(m3u8Uris, entry, isSingleCleanMode) {
  const res = entry.result;
  if (!res || !res.streams) return;

  if (res.hasExternalAudio && res.masterUrl) {
    const tracksStr = res.audioTracks && res.audioTracks.length > 0
      ? res.audioTracks.join(", ")
      : entry.langLabel;
    const resTag = res.maxHeight > 0 ? res.maxHeight + "p" : "Auto";
    const key = isSingleCleanMode
      ? resTag + " · Multi-Audio (" + tracksStr + ")"
      : entry.langLabel + " · " + entry.serverLabel + " · Multi-Audio (" + tracksStr + ") [" + resTag + "]";
    if (!m3u8Uris[key]) {
      m3u8Uris[key] = res.masterUrl;
    }
    return;
  }

  const keys = Object.keys(res.streams).sort(function (a, b) {
    return (Number.parseInt(b, 10) || 0) - (Number.parseInt(a, 10) || 0);
  });

  if (isSingleCleanMode) {
    for (let k = 0; k < keys.length; k++) {
      if (!m3u8Uris[keys[k]]) {
        m3u8Uris[keys[k]] = res.streams[keys[k]];
      }
    }
    return;
  }

  const maxPerServer = Math.min(keys.length, 3);
  for (let k = 0; k < maxPerServer; k++) {
    const q = keys[k];
    const qLabel = /^\d+$/.test(q) ? q + "p" : q;
    const key = entry.langLabel + " · " + entry.serverLabel + " (" + qLabel + ")";
    if (!m3u8Uris[key]) {
      m3u8Uris[key] = res.streams[q];
    }
  }
}

async function resolveEmbedStreams(embeds, postContext) {
  const m3u8Uris = {};
  let playbackHeaders = pelisplusDefaultHeaders();
  const serverNotes = [];
  const resolvedEntries = [];
  const resolvedLangBuckets = {};
  const attemptedUrls = {};
  const audioLanguagesFound = [];
  const seenAudioLangLabel = {};

  const recordAudioLabel = function (lbl) {
    const clean = String(lbl || "").trim();
    if (clean && !seenAudioLangLabel[clean.toLowerCase()]) {
      seenAudioLangLabel[clean.toLowerCase()] = true;
      audioLanguagesFound.push(clean);
    }
  };

  const normalizedEmbeds = [];
  for (let i = 0; i < embeds.length; i++) {
    const embed = embeds[i];
    if (!embed || !embed.url) continue;
    const embedUrl = String(embed.url).trim();
    const langInfo = normalizeLanguageInfo(embed.lang, Boolean(embed.subtitle));
    const cls = classifyEmbedServer(embedUrl, embed.server);
    normalizedEmbeds.push({
      index: i,
      url: embedUrl,
      quality: embed.quality || "HD",
      langRaw: embed.lang || "",
      langInfo: langInfo,
      cls: cls,
    });
  }

  normalizedEmbeds.sort(function (a, b) {
    if (a.langInfo.priority !== b.langInfo.priority) {
      return a.langInfo.priority - b.langInfo.priority;
    }
    if (a.cls.priority !== b.cls.priority) {
      return a.cls.priority - b.cls.priority;
    }
    return a.index - b.index;
  });

  for (let i = 0; i < normalizedEmbeds.length; i++) {
    const item = normalizedEmbeds[i];
    let targetUrl = item.url;
    let cls = item.cls;
    const bucketKey = item.langInfo.bucketKey;

    // Skip videoapp wrapper for the exact same already-resolved language bucket to save HTTP round-trips
    if (cls.family === "videoapp" && resolvedLangBuckets[bucketKey]) {
      serverNotes.push(cls.label + " (" + item.langInfo.label + ", " + item.quality + "): omitido (idioma ya resuelto)");
      continue;
    }

    // Limit resolved streams to distinct language buckets (or 1 backup server when primary is generic)
    if (resolvedLangBuckets[bucketKey] && cls.family !== "vimeos") {
      // Allow at most 1 non-vimeos alternative server ONLY if primary had different language coverage; otherwise skip redundant same-language server
      if (resolvedEntries.length >= 2) {
        serverNotes.push(cls.label + " (" + item.langInfo.label + ", " + item.quality + "): respaldo disponible");
        continue;
      }
    }

    if (cls.family === "videoapp") {
      const unwrapped = await unwrapVideoAppEmbed(targetUrl);
      if (!unwrapped.ok) {
        serverNotes.push(cls.label + " (" + item.langInfo.label + "): " + unwrapped.reason);
        continue;
      }
      targetUrl = unwrapped.innerUrl;
      cls = classifyEmbedServer(targetUrl, "");
      if (attemptedUrls[unwrapped.canonicalUrl]) {
        serverNotes.push("VideoApp -> " + cls.label + " (" + item.langInfo.label + "): enlace duplicado");
        continue;
      }
    }

    const canonUrl = targetUrl.split("?")[0];
    if (attemptedUrls[canonUrl]) {
      continue;
    }
    attemptedUrls[canonUrl] = true;

    let attempt = null;
    if (cls.family === "vimeos") {
      try {
        attempt = await tryDirectVimeosPost(targetUrl);
        if (!attempt.ok && attempt.postIgnored && PELISPLUS_RESOLVER_BASE) {
          const resolverEndpoint = PELISPLUS_RESOLVER_BASE + "/api/resolve/vimeos?url=" + encodeURIComponent(targetUrl);
          const rResp = await pelisplusRequest(resolverEndpoint, { "Accept": "application/json" });
          if (getStatusCode(rResp) === 200) {
            const rJson = safeJsonParse(rResp.body);
            if (rJson && rJson.ok && rJson.streams) {
              attempt = {
                ok: true,
                streams: rJson.streams,
                masterUrl: rJson.masterUrl || "",
                maxHeight: 0,
                audioTracks: [],
                hasExternalAudio: false,
                playbackHeaders: rJson.playbackHeaders || playbackHeaders,
                isVimeos: true,
              };
            }
          }
        }
      } catch (e) {
        attempt = { ok: false, reason: e.message };
      }
    } else if (cls.family === "embed69") {
      const e69List = await resolveEmbed69MultiLang(targetUrl, PELISPLUS_SITE + "/");
      for (let k = 0; k < e69List.length; k++) {
        resolvedEntries.push(e69List[k]);
        resolvedLangBuckets[bucketKey] = true;
        recordAudioLabel(e69List[k].langLabel);
      }
      serverNotes.push(cls.label + " (" + item.langInfo.label + "): " + (e69List.length > 0 ? e69List.length + " idioma(s)" : "sin streams"));
      continue;
    } else if (cls.family === "xupalace") {
      const xList = await resolveXupalaceMultiLang(targetUrl, PELISPLUS_SITE + "/");
      for (let k = 0; k < xList.length; k++) {
        resolvedEntries.push(xList[k]);
        resolvedLangBuckets[bucketKey] = true;
        recordAudioLabel(xList[k].langLabel);
      }
      serverNotes.push(cls.label + " (" + item.langInfo.label + "): " + (xList.length > 0 ? xList.length + " opcion(es)" : "sin streams"));
      continue;
    } else {
      try {
        attempt = await extractFromSingleEmbedHost(targetUrl, PELISPLUS_SITE + "/");
      } catch (e) {
        attempt = { ok: false, reason: e.message };
      }
    }

    if (attempt && attempt.ok) {
      resolvedEntries.push({
        langLabel: item.langInfo.label,
        serverLabel: cls.label,
        result: attempt,
      });
      resolvedLangBuckets[bucketKey] = true;
      if (attempt.audioTracks && attempt.audioTracks.length > 0) {
        for (let ai = 0; ai < attempt.audioTracks.length; ai++) {
          recordAudioLabel(attempt.audioTracks[ai]);
        }
      } else {
        recordAudioLabel(item.langInfo.label);
      }
      serverNotes.push("✓ " + cls.label + " (" + item.langInfo.label + ", " + item.quality + ")");
    } else {
      const failReason = (attempt && attempt.reason) || "no disponible";
      serverNotes.push("✗ " + cls.label + " (" + item.langInfo.label + ", " + item.quality + "): " + failReason);
    }
  }

  // Last-resort IMDb rescue when ALL Pelisplus native servers fail (e.g. Vimeos still encoding)
  if (resolvedEntries.length === 0 && postContext) {
    try {
      const backupEntries = await tryImdbBackupServers(postContext);
      for (let bi = 0; bi < backupEntries.length; bi++) {
        resolvedEntries.push(backupEntries[bi]);
        recordAudioLabel(backupEntries[bi].langLabel);
        serverNotes.push("✓ Respaldo (" + backupEntries[bi].langLabel + " · " + backupEntries[bi].serverLabel + ")");
      }
    } catch (e) {
      consoleLog("warning", "Backup IMDb lookup failed: " + e.message);
    }
  }

  const singleCleanMode = resolvedEntries.length === 1;
  for (let i = 0; i < resolvedEntries.length; i++) {
    appendResolvedEntryToMap(m3u8Uris, resolvedEntries[i], singleCleanMode);
  }

  // Prefer Vimeos playback headers when any Vimeos stream succeeded (Vimeos strictly checks X-XVS-Playback + Referer)
  let chosenHeaders = null;
  for (let i = 0; i < resolvedEntries.length; i++) {
    if (resolvedEntries[i].result && resolvedEntries[i].result.isVimeos && resolvedEntries[i].result.playbackHeaders) {
      chosenHeaders = resolvedEntries[i].result.playbackHeaders;
      break;
    }
  }
  if (!chosenHeaders && resolvedEntries.length > 0 && resolvedEntries[0].result && resolvedEntries[0].result.playbackHeaders) {
    chosenHeaders = resolvedEntries[0].result.playbackHeaders;
  }
  if (chosenHeaders) {
    playbackHeaders = chosenHeaders;
  }

  return {
    m3u8Uris: m3u8Uris,
    playbackHeaders: playbackHeaders,
    serverNotes: serverNotes,
    audioLanguages: audioLanguagesFound,
  };
}

async function getVideoMetadata(videoId, uvp) {
  try {
    const parsed = parseCompositeId(videoId);
    const fetched = await fetchSinglePostDetails(parsed);

    let post = null;
    let episode = null;
    if (fetched && fetched.kind === "episode") {
      episode = fetched.episode;
      post = fetched.serie || null;
    } else if (fetched && fetched.kind === "post") {
      post = fetched.post;
    }

    const postType = episode
      ? "episodes"
      : (post && post.type) || parsed.type || "movies";
    const postId = episode ? episode._id : ((post && post._id) || parsed.postId);

    if (!postId) {
      consoleLog("error", "Could not resolve Pelisplus postId for " + videoId);
      return null;
    }

    let targetPlayableId = postId;
    let activeEpisodeInfo = null;
    let seasonsData = { seasons: [], allEpisodes: [], seasonNumbers: [] };

    if (postType === "episodes" && episode) {
      targetPlayableId = episode._id;
      activeEpisodeInfo = {
        iD: makeCompositeId("episodes", episode._id, episode.slug || String(episode._id)),
        seasonNumber: Number(episode.season_number) || 1,
        episodeNumber: Number(episode.episode_number) || 1,
        title: cleanText(episode.title || ""),
      };
      if (post && post._id) {
        seasonsData = await fetchAllSeriesSeasons(post._id, post);
      }
    } else if (postType === "tvshows" || postType === "animes") {
      seasonsData = await fetchAllSeriesSeasons(postId, post);
      if (seasonsData.seasons.length > 0 && seasonsData.seasons[0].episodes.length > 0) {
        const firstEp = seasonsData.seasons[0].episodes[0];
        targetPlayableId = firstEp.postId;
        activeEpisodeInfo = {
          iD: firstEp.iD,
          seasonNumber: firstEp.seasonNumber,
          episodeNumber: firstEp.episodeNumber,
          title: firstEp.title,
        };
      }
    }

    const playerUrl = PELISPLUS_API + "/player?postId=" + targetPlayableId + "&demo=0";
    const playerResp = await pelisplusRequest(playerUrl);
    const playerJson = safeJsonParse(playerResp.body);
    const embeds = (playerJson && playerJson.data && Array.isArray(playerJson.data.embeds))
      ? playerJson.data.embeds
      : [];

    const releaseYear = post && post.release_date
      ? Number.parseInt(String(post.release_date).slice(0, 4), 10) || 0
      : 0;
    const postContext = {
      title: cleanText((post && (post.title || post.original_title)) || (uvp && uvp.title) || ""),
      originalTitle: cleanText((post && post.original_title) || ""),
      year: releaseYear,
      season: activeEpisodeInfo ? activeEpisodeInfo.seasonNumber : 0,
      episode: activeEpisodeInfo ? activeEpisodeInfo.episodeNumber : 0,
    };

    const resolved = await resolveEmbedStreams(embeds, postContext);

    const baseTitle = cleanText((post && (post.title || post.original_title)) || (uvp && uvp.title) || parsed.slug || String(postId));
    const fullTitle = activeEpisodeInfo
      ? (postType === "episodes"
          ? baseTitle + " · S" + pad2(activeEpisodeInfo.seasonNumber) + "E" + pad2(activeEpisodeInfo.episodeNumber)
          : baseTitle + " (S" + pad2(activeEpisodeInfo.seasonNumber) + "E" + pad2(activeEpisodeInfo.episodeNumber) + ")")
      : baseTitle;

    const showPoster = normalizeImageUrl(
      (post && post.images && (post.images.poster || post.images.backdrop)) || (uvp && uvp.thumbnail)
    );
    const poster = episode && episode.still_path
      ? normalizeStillUrl(episode.still_path, showPoster)
      : showPoster;

    const runtimeMinutes = Number.parseFloat(
      String((episode && episode.runtime) || (post && post.runtime) || "0")
    ) || 0;
    const durationSeconds = runtimeMinutes > 0 ? Math.round(runtimeMinutes * 60) : ((uvp && uvp.duration) || 0);
    const ratingFloat = Number.parseFloat(String((post && post.rating) || "0")) || 0;
    const likes = Number.parseInt(String((post && post.vote_count) || "0"), 10) || 0;

    const genres = [];
    if (post && Array.isArray(post.genres)) {
      for (let i = 0; i < post.genres.length; i++) {
        const gid = String(post.genres[i]);
        if (PELISPLUS_GENRES[gid]) genres.push(PELISPLUS_GENRES[gid]);
      }
    }

    const overview = cleanText((episode && episode.overview) || (post && post.overview) || "");
    const languagesSummary = resolved.audioLanguages && resolved.audioLanguages.length > 0
      ? "\n\nIdiomas disponibles: " + resolved.audioLanguages.join(" · ")
      : "";
    const seasonsSummary = seasonsData.seasons.length > 0
      ? "\n\nTemporadas (" + seasonsData.seasons.length + "): " + seasonsData.seasons
          .map(function (s) { return "T" + s.seasonNumber + " (" + s.episodeCount + " eps)"; })
          .join(" · ")
      : "";
    const serversSummary = resolved.serverNotes.length > 0
      ? "\n\nServidores (" + resolved.serverNotes.length + "):\n- " + resolved.serverNotes.join("\n- ")
      : "";

    let uploadDate = Math.floor(Date.now() / 1000);
    if (post && post.release_date) {
      const ts = Date.parse(String(post.release_date));
      if (!Number.isNaN(ts)) uploadDate = Math.floor(ts / 1000);
    }

    const parentType = (post && post.type) || (postType === "animes" ? "animes" : postType === "tvshows" ? "tvshows" : "movies");
    const parentId = (post && post._id) || postId;
    const parentSlug = (post && post.slug) || parsed.slug || String(parentId);
    const isSeriesLike = parentType === "tvshows" || parentType === "animes" || postType === "episodes";
    const authorID = isSeriesLike ? "show--" + parentType + "--" + parentId + "--" + parentSlug : parentType + "--catalog";
    const authorName = isSeriesLike
      ? baseTitle
      : (parentType === "tvshows" ? "Series" : parentType === "animes" ? "Animes" : "Peliculas");

    const safePreview = (uvp && uvp.iD)
      ? Object.assign({}, uvp, {
          plugin: PLUGIN_CODE_NAME,
          thumbnail: poster || uvp.thumbnail || null,
          thumbnailBinary: null,
        })
      : {
          iD: videoId,
          title: fullTitle,
          plugin: PLUGIN_CODE_NAME,
          thumbnail: poster || null,
          thumbnailHttpHeaders: pelisplusDefaultHeaders(),
          thumbnailBinary: null,
          previewVideo: null,
          previewVideoHttpHeaders: null,
          duration: durationSeconds,
          viewsTotal: likes,
          ratingsPositivePercent: ratingFloat > 0 ? Math.min(100, Math.round(ratingFloat * 10)) : null,
          maxQuality: null,
          virtualReality: false,
          authorName: authorName,
          authorID: authorID,
          verifiedAuthor: true,
          lastWatched: null,
          addedOn: null,
          unavailableFields: ["previewVideo", "previewVideoHttpHeaders", "maxQuality"],
          scrapeFailException: null,
        };

    return {
      iD: videoId,
      plugin: PLUGIN_CODE_NAME,
      mediaType: postType,
      m3u8Uris: resolved.m3u8Uris,
      playbackHttpHeaders: resolved.playbackHeaders,
      title: fullTitle,
      universalVideoPreview: safePreview,
      authorID: authorID,
      authorName: authorName,
      authorSubscriberCount: null,
      authorAvatar: showPoster || PELISPLUS_FALLBACK_ICON,
      actors: [],
      description: (overview + languagesSummary + seasonsSummary + serversSummary).trim(),
      viewsTotal: likes,
      tags: genres,
      categories: genres,
      uploadDate: uploadDate,
      ratingsPositiveTotal: likes,
      ratingsNegativeTotal: null,
      ratingsTotal: likes,
      virtualReality: false,
      chapters: null,
      activeEpisode: activeEpisodeInfo,
      seasons: seasonsData.seasons,
      rawHtml: playerResp.body || "",
      unavailableFields: ["authorSubscriberCount", "ratingsNegativeTotal", "chapters"],
      scrapeFailException: null,
    };
  } catch (e) {
    consoleLog("error", "Video metadata fetch failed: " + e.message);
    return null;
  }
}

async function getProgressThumbnails(videoID, rawHtml) {
  return [];
}

function cancelGetProgressThumbnails() {}

function getCommentUriFromID(commentID, videoID) {
  return getVideoUriFromID(videoID) + "#comment-" + commentID;
}

async function getComments(videoID, rawHtml, page) {
  return [];
}

async function getVideoSuggestions(videoID, rawHtml, page) {
  try {
    if (Number(page) > 0) return [];
    const parsed = parseCompositeId(videoID);
    const fetched = await fetchSinglePostDetails(parsed);

    let showPost = null;
    if (fetched && fetched.kind === "episode" && fetched.serie) {
      showPost = fetched.serie;
    } else if (fetched && fetched.kind === "post" && (fetched.post.type === "tvshows" || fetched.post.type === "animes")) {
      showPost = fetched.post;
    }

    if (showPost && showPost._id) {
      const seasonsData = await fetchAllSeriesSeasons(showPost._id, showPost);
      const siblings = seasonsData.allEpisodes.filter(function (ep) { return ep.iD !== videoID; });
      if (siblings.length > 0) {
        return siblings;
      }
    }

    const postId = (fetched && fetched.kind === "post" && fetched.post._id) || parsed.postId;
    if (!postId) return [];
    const url = PELISPLUS_API + "/single/related?postId=" + postId + "&page=1&tab=connections&postsPerPage=12";
    const response = await pelisplusRequest(url);
    if (getStatusCode(response) !== 200) return [];
    const json = safeJsonParse(response.body);
    const posts = (json && json.data && Array.isArray(json.data.posts)) ? json.data.posts : [];
    const results = [];
    for (let i = 0; i < posts.length; i++) {
      const item = mapPostToUniversalPreview(posts[i]);
      if (item && item.iD !== videoID) results.push(item);
    }
    return results;
  } catch (e) {
    consoleLog("warning", "Video suggestions failed: " + e.message);
    return [];
  }
}

function parseShowAuthorId(authorID) {
  const raw = String(authorID || "");
  if (raw.indexOf("show--") === 0) {
    const rest = raw.slice(6);
    const parts = rest.split("--");
    if (parts.length >= 3) {
      return {
        isShow: true,
        type: parts[0] || "tvshows",
        postId: Number.parseInt(parts[1], 10) || 0,
        slug: parts.slice(2).join("--"),
      };
    }
  }
  const clean = raw.split("--")[0] || "movies";
  return { isShow: false, type: clean, postId: 0, slug: "" };
}

function getAuthorUriFromID(authorID) {
  const info = parseShowAuthorId(authorID);
  if (info.isShow && info.slug) {
    return PELISPLUS_SITE + "/" + getTypeRouteSegment(info.type) + "/" + encodeURIComponent(info.slug);
  }
  return PELISPLUS_SITE + "/" + getTypeRouteSegment(info.type);
}

async function getAuthorPage(authorID) {
  const info = parseShowAuthorId(authorID);
  if (info.isShow && info.slug) {
    const fetched = await fetchSinglePostDetails({ type: info.type, postId: info.postId, slug: info.slug });
    const show = fetched && fetched.kind === "post" ? fetched.post : null;
    if (show) {
      const poster = normalizeImageUrl(show.images && (show.images.poster || show.images.backdrop));
      const banner = normalizeImageUrl(show.images && show.images.backdrop);
      const seasonsData = await fetchAllSeriesSeasons(show._id, show);
      return {
        iD: authorID,
        name: cleanText(show.title || info.slug),
        plugin: PLUGIN_CODE_NAME,
        avatar: poster || PELISPLUS_FALLBACK_ICON,
        banner: banner || null,
        aliases: [],
        description: cleanText(show.overview || ""),
        advancedDescription: {
          "Temporadas": String(seasonsData.seasons.length || 1),
          "Episodios": String(seasonsData.allEpisodes.length || 0),
        },
        externalLinks: { "Sitio": getAuthorUriFromID(authorID) },
        viewsTotal: 0,
        videosTotal: seasonsData.allEpisodes.length,
        subscribers: 0,
        rank: null,
        rawHtml: "",
        unavailableFields: ["rank"],
        scrapeFailException: null,
      };
    }
  }

  const label = info.type === "tvshows" ? "Series" : info.type === "animes" ? "Animes" : "Peliculas";
  return {
    iD: info.type + "--catalog",
    name: "Pelisplus · " + label,
    plugin: PLUGIN_CODE_NAME,
    avatar: PELISPLUS_FALLBACK_ICON,
    banner: null,
    aliases: [],
    description: "Catalogo oficial de " + label.toLowerCase() + " en pelisplus.la",
    advancedDescription: {},
    externalLinks: { "Sitio": getAuthorUriFromID(authorID) },
    viewsTotal: 0,
    videosTotal: 0,
    subscribers: 0,
    rank: null,
    rawHtml: "",
    unavailableFields: ["banner", "rank"],
    scrapeFailException: null,
  };
}

async function getAuthorVideos(authorID, rawHtmlOrPage, maybePage) {
  try {
    let pageNum = 0;
    if (typeof maybePage !== "undefined") {
      pageNum = Number(maybePage) || 0;
    } else {
      pageNum = Number(rawHtmlOrPage) || 0;
    }

    const info = parseShowAuthorId(authorID);
    if (info.isShow && info.postId) {
      let show = null;
      if (info.slug) {
        const fetched = await fetchSinglePostDetails({ type: info.type, postId: info.postId, slug: info.slug });
        if (fetched && fetched.kind === "post") show = fetched.post;
      }
      const seasonsData = await fetchAllSeriesSeasons(info.postId, show);
      const pageSize = 24;
      const start = pageNum * pageSize;
      return seasonsData.allEpisodes.slice(start, start + pageSize);
    }

    const postType = info.type || "movies";
    const apiPage = pageNum + 1;
    const url = PELISPLUS_API + "/listing/" + postType + "?page=" + apiPage + "&orderBy=latest&order=desc&postType=" + postType + "&postsPerPage=24";
    const response = await pelisplusRequest(url);
    if (getStatusCode(response) !== 200) return [];
    const json = safeJsonParse(response.body);
    const posts = (json && json.data && Array.isArray(json.data.posts)) ? json.data.posts : [];
    const results = [];
    for (let i = 0; i < posts.length; i++) {
      const item = mapPostToUniversalPreview(posts[i]);
      if (item) results.push(item);
    }
    return results;
  } catch (e) {
    consoleLog("error", "Author videos fetch failed: " + e.message);
    return [];
  }
}

async function runFunctionalityTest() {
  consoleLog("info", "Running real Pelisplus plugin functionality test");
  try {
    const homeItems = await getHomePage(0);
    if (!homeItems || homeItems.length === 0) {
      consoleLog("error", "Homepage listing returned zero entries");
      return false;
    }
    const sample = homeItems[0];
    const meta = await getVideoMetadata(sample.iD, sample);
    if (!meta || !meta.title) {
      consoleLog("error", "Video metadata failed for " + sample.iD);
      return false;
    }
    const streamCount = Object.keys(meta.m3u8Uris || {}).length;
    consoleLog("info", 'Metadata OK for "' + meta.title + '" (' + streamCount + " playable streams)");
    return streamCount > 0;
  } catch (e) {
    consoleLog("error", "Functionality test failed: " + e.message);
    return false;
  }
}

// ==== END: ./plugin-src/main.js ====

