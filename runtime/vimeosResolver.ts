const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const ALLOWED_EMBED_HOSTS = new Set(["vimeos.net", "videoapp.zip"]);

export interface VimeosResolveResult {
  ok: boolean;
  embedUrl: string;
  resolvedFrom: string;
  masterUrl?: string;
  credential?: string;
  streams?: Record<string, string>;
  playbackHeaders?: Record<string, string>;
  error?: string;
}

function assertAllowedHost(urlStr: string): URL {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Unsupported protocol");
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = Array.from(ALLOWED_EMBED_HOSTS).some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
  if (!allowed) {
    throw new Error(`Host not allowed for resolver: ${host}`);
  }
  return parsed;
}

function parseMasterPlaylistVariants(m3u8Text: string, masterUrl: string): Record<string, string> {
  const streams: Record<string, string> = {};
  const audioTracks: string[] = [];
  let maxHeight = 0;
  let usesAudioGroup = false;
  const lines = m3u8Text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith("#EXT-X-MEDIA:") && /TYPE=AUDIO/i.test(line)) {
      usesAudioGroup = true;
      const nameMatch = line.match(/NAME="([^"]+)"/i) || line.match(/LANGUAGE="([^"]+)"/i);
      if (nameMatch && nameMatch[1] && !audioTracks.includes(nameMatch[1])) {
        audioTracks.push(nameMatch[1]);
      }
      continue;
    }
    if (line.startsWith("#EXT-X-STREAM-INF")) {
      if (/AUDIO="/i.test(line)) usesAudioGroup = true;
      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
      const nextLine = (lines[i + 1] || "").trim();
      if (nextLine && !nextLine.startsWith("#")) {
        const height = resMatch ? resMatch[1] : "720";
        const qNum = Number.parseInt(height, 10) || 0;
        if (qNum > maxHeight) maxHeight = qNum;
        streams[height] = new URL(nextLine, masterUrl).toString();
      }
    }
  }

  if (usesAudioGroup || audioTracks.length > 1) {
    const label = `${maxHeight > 0 ? `${maxHeight}p` : "Auto"} · Multi-Audio (${audioTracks.join(", ") || "Dual"})`;
    return { [label]: masterUrl };
  }
  if (Object.keys(streams).length === 0) {
    streams["master"] = masterUrl;
  }
  return streams;
}

export async function resolveVimeosEmbed(inputUrl: string): Promise<VimeosResolveResult> {
  let targetUrl = inputUrl;
  try {
    const parsed = assertAllowedHost(targetUrl);

    // Unwrap videoapp.zip wrapper iframe -> vimeos.net embed URL
    if (parsed.hostname.toLowerCase().endsWith("videoapp.zip")) {
      const wrapRes = await fetch(targetUrl, {
        headers: {
          "User-Agent": USER_AGENT,
          "Referer": "https://pelisplus.la/",
        },
        signal: AbortSignal.timeout(10000),
      });
      const wrapHtml = await wrapRes.text();
      const iframeMatch = wrapHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch || !iframeMatch[1]) {
        return {
          ok: false,
          embedUrl: inputUrl,
          resolvedFrom: parsed.hostname,
          error: "Could not locate inner iframe in videoapp.zip",
        };
      }
      targetUrl = iframeMatch[1];
      assertAllowedHost(targetUrl);
    }

    const step1 = await fetch(targetUrl, {
      headers: {
        "User-Agent": USER_AGENT,
        "Referer": "https://pelisplus.la/",
      },
      signal: AbortSignal.timeout(10000),
    });
    const html1 = await step1.text();
    const cookies =
      typeof step1.headers.getSetCookie === "function"
        ? step1.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ")
        : "";

    const inputs = [...html1.matchAll(/name=["']([^"']+)["']\s+value=["']([^"']*)["']/gi)];
    if (inputs.length === 0) {
      const directM3u8 = html1.match(/https?:\/\/[^\s"'<>\\]+\.m3u8[^\s"'<>\\]*/i);
      if (directM3u8) {
        return {
          ok: true,
          embedUrl: inputUrl,
          resolvedFrom: targetUrl,
          masterUrl: directM3u8[0],
          streams: { "720": directM3u8[0] },
          playbackHeaders: { "User-Agent": USER_AGENT, "Referer": "https://vimeos.net/" },
        };
      }
      return {
        ok: false,
        embedUrl: inputUrl,
        resolvedFrom: targetUrl,
        error: `No playback challenge form found on vimeos (HTTP ${step1.status})`,
      };
    }

    const actionMatch = html1.match(/<form[^>]+id=["']playback["'][^>]+action=["']([^"']+)["']/i);
    const postUrl = actionMatch ? new URL(actionMatch[1], targetUrl).toString() : targetUrl;
    const formBody = new URLSearchParams(inputs.map((m) => [m[1], m[2]])).toString();

    const step2 = await fetch(postUrl, {
      method: "POST",
      headers: {
        "User-Agent": USER_AGENT,
        "Referer": targetUrl,
        "Origin": new URL(targetUrl).origin,
        "Content-Type": "application/x-www-form-urlencoded",
        ...(cookies ? { Cookie: cookies } : {}),
      },
      body: formBody,
      signal: AbortSignal.timeout(10000),
    });
    const html2 = await step2.text();

    const grantMatch = html2.match(/XVSPlaybackGuard\.create\((\{[^}]+\})\)/);
    if (!grantMatch || !grantMatch[1]) {
      return {
        ok: false,
        embedUrl: inputUrl,
        resolvedFrom: postUrl,
        error: `Playback grant missing after POST (HTTP ${step2.status})`,
      };
    }

    const grant = JSON.parse(grantMatch[1]) as { url: string; credential: string };
    const playbackHeaders: Record<string, string> = {
      "User-Agent": USER_AGENT,
      "Referer": "https://vimeos.net/",
      "Origin": "https://vimeos.net",
      "X-XVS-Playback": grant.credential,
    };

    let streams: Record<string, string> = { "720": grant.url };
    try {
      const m3u8Res = await fetch(grant.url, {
        headers: playbackHeaders,
        signal: AbortSignal.timeout(8000),
      });
      if (m3u8Res.ok) {
        const m3u8Text = await m3u8Res.text();
        if (m3u8Text.includes("#EXTM3U")) {
          streams = parseMasterPlaylistVariants(m3u8Text, grant.url);
        }
      }
    } catch {
      // Keep master URL fallback if variant enumeration fails
    }

    return {
      ok: true,
      embedUrl: inputUrl,
      resolvedFrom: postUrl,
      masterUrl: grant.url,
      credential: grant.credential,
      streams,
      playbackHeaders,
    };
  } catch (err) {
    return {
      ok: false,
      embedUrl: inputUrl,
      resolvedFrom: targetUrl,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
