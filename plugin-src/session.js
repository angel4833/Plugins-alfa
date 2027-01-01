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
