export interface YouTubeLiveSuggestion {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  embedUrl: string;
  isLive: boolean;
  viewersText?: string;
  publishedText?: string;
  score: number;
}

export interface YouTubeLiveSearchResult {
  success: boolean;
  query: string;
  searchPageUrl: string;
  suggestions: YouTubeLiveSuggestion[];
  error?: string;
}

const GENERIC_TEAM_RE = /^(?:team\s*[12ab]|টিম\s*[এবি১২12]|দল\s*[এবি১২12]|tm[12ab]|t[12]|home|away|match\s*\d*)$/i;

function cleanTeamName(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/^(?:track|watch|live|stream|summary)\s+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || GENERIC_TEAM_RE.test(cleaned)) return '';
  return cleaned;
}

function getRunsText(obj: any): string {
  if (!obj) return '';
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => r?.text || '').join('');
  }
  return '';
}

function extractBalancedJsonObject(html: string, marker: string): any | null {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function collectVideoRenderers(node: any, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, out);
    }
    return out;
  }
  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    out.push(node.videoRenderer);
  }
  for (const key of Object.keys(node)) {
    if (key === 'videoRenderer') continue;
    const val = node[key];
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out);
    }
  }
  return out;
}

function scoreMatchRelevance(
  title: string,
  channel: string,
  isLive: boolean,
  t1: string,
  t2: string,
  sport: string
): number {
  let score = isLive ? 50 : 0;
  const hay = `${title} ${channel}`.toLowerCase();

  const checkTeamWords = (team: string) => {
    if (!team) return false;
    const low = team.toLowerCase();
    if (hay.includes(low)) return true;
    const words = low.split(/[\s\-_]+/).filter((w) => w.length >= 3);
    return words.some((w) => hay.includes(w));
  };

  if (checkTeamWords(t1)) score += 25;
  if (checkTeamWords(t2)) score += 25;
  if (/\blive\b|\bলাইভ\b|\bstreaming\b/i.test(hay)) score += 12;
  if (sport === 'football' && /\bfootball|soccer|goal|match|la liga|premier|champions|uefa|fifa\b/i.test(hay)) {
    score += 8;
  } else if (sport !== 'football' && /\bcricket|t20|odi|test|ipl|bpl|psl|bbl|wicket|score\b/i.test(hay)) {
    score += 8;
  }
  if (/\bhighlights\b|\breaction\b|\bfull match replay\b/i.test(hay) && !isLive) {
    score -= 10;
  }
  return score;
}

async function fetchYouTubeSearchHtml(query: string, liveOnlyFilter: boolean): Promise<string> {
  const spParam = liveOnlyFilter ? '&sp=EgJAAQ%253D%253D' : '';
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spParam}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timeout);
  }
}

function parseYouTubeSuggestionsFromHtml(
  html: string,
  t1: string,
  t2: string,
  sport: string
): YouTubeLiveSuggestion[] {
  if (!html) return [];
  const data =
    extractBalancedJsonObject(html, 'var ytInitialData =') ||
    extractBalancedJsonObject(html, 'window["ytInitialData"] =') ||
    extractBalancedJsonObject(html, 'ytInitialData =');

  if (!data) return [];

  const renderers = collectVideoRenderers(data);
  const seen = new Set<string>();
  const suggestions: YouTubeLiveSuggestion[] = [];

  for (const vr of renderers) {
    const videoId = String(vr.videoId || '').trim();
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const title = getRunsText(vr.title).trim();
    if (!title) continue;

    const channelName =
      getRunsText(vr.ownerText).trim() ||
      getRunsText(vr.longBylineText).trim() ||
      getRunsText(vr.shortBylineText).trim() ||
      'YouTube Live';

    const badgesText = Array.isArray(vr.badges)
      ? vr.badges
          .map((b: any) => b?.metadataBadgeRenderer?.label || b?.metadataBadgeRenderer?.style || '')
          .join(' ')
      : '';

    const overlaysText = Array.isArray(vr.thumbnailOverlays)
      ? vr.thumbnailOverlays
          .map((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style || getRunsText(o?.thumbnailOverlayTimeStatusRenderer?.text))
          .join(' ')
      : '';

    const viewersText = getRunsText(vr.viewCountText).trim();
    const publishedText = getRunsText(vr.publishedTimeText).trim();

    const isLive =
      /LIVE/i.test(badgesText) ||
      /LIVE/i.test(overlaysText) ||
      /watching/i.test(viewersText);

    const thumbs = vr.thumbnail?.thumbnails;
    const thumbnailUrl =
      (Array.isArray(thumbs) && thumbs.length > 0 && thumbs[thumbs.length - 1]?.url) ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const relevanceScore = scoreMatchRelevance(title, channelName, isLive, t1, t2, sport);

    suggestions.push({
      videoId,
      title,
      channelName,
      thumbnailUrl: thumbnailUrl.startsWith('//') ? `https:${thumbnailUrl}` : thumbnailUrl,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`,
      isLive,
      viewersText: viewersText || undefined,
      publishedText: publishedText || undefined,
      score: relevanceScore,
    });
  }

  return suggestions
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

export async function searchYouTubeLiveMatches(params: {
  team1?: string;
  team2?: string;
  sport?: 'cricket' | 'football' | string;
  query?: string;
}): Promise<YouTubeLiveSearchResult> {
  const t1 = cleanTeamName(params.team1);
  const t2 = cleanTeamName(params.team2);
  const sportNorm = String(params.sport || 'cricket').toLowerCase().includes('football')
    ? 'football'
    : 'cricket';

  const customQ = String(params.query || '').trim();
  const baseMatchText = customQ
    ? customQ
    : t1 && t2
      ? `${t1} vs ${t2}`
      : t1 || t2 || (sportNorm === 'football' ? 'football' : 'cricket');

  const liveQuery = `${baseMatchText} ${sportNorm} live match`;
  const searchPageUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(liveQuery)}&sp=EgJAAQ%253D%253D`;

  try {
    // 1. Try YouTube Live-filtered search first
    const liveHtml = await fetchYouTubeSearchHtml(liveQuery, true);
    let suggestions = parseYouTubeSuggestionsFromHtml(liveHtml, t1, t2, sportNorm);

    // 2. If few results with strict Live filter, broaden without sp filter
    if (suggestions.length < 3) {
      const broadQuery = t1 && t2 ? `${t1} vs ${t2} live` : `${baseMatchText} live`;
      const broadHtml = await fetchYouTubeSearchHtml(broadQuery, false);
      const broadSuggestions = parseYouTubeSuggestionsFromHtml(broadHtml, t1, t2, sportNorm);
      const existingIds = new Set(suggestions.map((s) => s.videoId));
      for (const item of broadSuggestions) {
        if (!existingIds.has(item.videoId)) {
          existingIds.add(item.videoId);
          suggestions.push(item);
        }
      }
      suggestions = suggestions.sort((a, b) => b.score - a.score).slice(0, 10);
    }

    return {
      success: true,
      query: liveQuery,
      searchPageUrl,
      suggestions,
    };
  } catch (err: any) {
    return {
      success: false,
      query: liveQuery,
      searchPageUrl,
      suggestions: [],
      error: err?.message || 'YouTube search failed',
    };
  }
}
