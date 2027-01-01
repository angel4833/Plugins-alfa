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
