export interface YouTubeLiveSuggestion {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  embedUrl: string;
  isLive: boolean;
  isUpcoming: boolean;
  scheduledText?: string;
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

const GENERIC_TEAM_TOKENS = new Set([
  'team',
  'club',
  'fc',
  'sc',
  'cf',
  'ac',
  'afc',
  'united',
  'city',
  'real',
  'inter',
  'xi',
  'men',
  'women',
  'u19',
  'u21',
  'u23',
  'under',
  'national',
  'sport',
  'sports',
  'cricket',
  'football',
  'live',
  'the',
  'and',
  'of',
  'super',
  'kings',
  'royal',
  'knight',
  'riders',
  'strikers',
  'challengers',
  'capitals',
  'giants',
  'sunrisers',
  'warriors',
]);

const TEAM_ALIAS_MAP: Record<string, string[]> = {
  bangladesh: ['ban', 'bd', 'tigers', 'বাংলাদেশ'],
  'বাংলাদেশ': ['bangladesh', 'ban', 'bd', 'tigers'],
  india: ['ind', 'ভারত'],
  'ভারত': ['india', 'ind'],
  pakistan: ['pak', 'পাকিস্তান'],
  'পাকিস্তান': ['pakistan', 'pak'],
  australia: ['aus', 'অস্ট্রেলিয়া', 'অস্ট্রেলিয়া'],
  'অস্ট্রেলিয়া': ['australia', 'aus'],
  england: ['eng', 'ইংল্যান্ড'],
  'ইংল্যান্ড': ['england', 'eng'],
  'south africa': ['rsa', 'sa', 'proteas', 'দক্ষিণ আফ্রিকা'],
  'new zealand': ['nz', 'nzl', 'blackcaps', 'নিউজিল্যান্ড'],
  'sri lanka': ['sl', 'srilanka', 'শ্রীলঙ্কা'],
  'west indies': ['wi', 'windies', 'ওয়েস্ট ইন্ডিজ'],
  afghanistan: ['afg', 'আফগানিস্তান'],
  zimbabwe: ['zim', 'জিম্বাবুয়ে'],
  ireland: ['ire', 'আয়ারল্যান্ড'],
  netherlands: ['ned', 'নেদারল্যান্ডস'],
  scotland: ['sco', 'স্কটল্যান্ড'],
  nepal: ['nep', 'নেপাল'],
  'real madrid': ['madrid', 'rma', 'রিয়াল মাদ্রিদ'],
  barcelona: ['barca', 'fcb', 'বার্সেলোনা'],
  'fc barcelona': ['barcelona', 'barca', 'fcb', 'বার্সেলোনা'],
  'manchester united': ['man utd', 'man united', 'mufc', 'ম্যানইউ'],
  'manchester city': ['man city', 'mcfc', 'ম্যান সিটি'],
  'paris saint-germain': ['psg', 'paris', 'পিএসজি'],
  psg: ['paris saint-germain', 'paris'],
  'bayern munich': ['bayern', 'fcb', 'বায়ার্ন'],
  liverpool: ['lfc', 'লিভারপুল'],
  arsenal: ['afc', 'আর্সেনাল'],
  chelsea: ['cfc', 'চেলসি'],
  'tottenham hotspur': ['tottenham', 'spurs'],
  'atletico madrid': ['atletico', 'atm'],
  'inter milan': ['inter', 'internazionale'],
  'ac milan': ['milan'],
  'kolkata knight riders': ['kkr', 'kolkata'],
  'mumbai indians': ['mi', 'mumbai'],
  'chennai super kings': ['csk', 'chennai'],
  'royal challengers bengaluru': ['rcb', 'bengaluru', 'bangalore'],
  'royal challengers bangalore': ['rcb', 'bangalore', 'bengaluru'],
  'sunrisers hyderabad': ['srh', 'hyderabad'],
  'rajasthan royals': ['rr', 'rajasthan'],
  'delhi capitals': ['dc', 'delhi'],
  'punjab kings': ['pbks', 'punjab'],
  'lucknow super giants': ['lsg', 'lucknow'],
  'gujarat titans': ['gt', 'gujarat'],
};

const NON_MATCH_GAMING_RE =
  /\b(?:ea\s*sports|fc\s*2[456]|fc2[456]|efootball|pes\s*20\d\d|fifa\s*2[2345]|cricket\s*2[24]|real\s*cricket|wcc[23]|dream\s*league|gameplay|ps[45]|xbox)\b/i;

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

function toAsciiSearchAlias(team: string): string {
  const low = team.toLowerCase().trim();
  const aliases = TEAM_ALIAS_MAP[low];
  if (aliases) {
    const eng = aliases.find((a) => /^[a-z0-9\s-]+$/i.test(a) && a.length >= 4);
    if (eng) return eng;
  }
  return team;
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

function hasBoundedToken(hay: string, token: string): boolean {
  const clean = token.trim().toLowerCase();
  if (!clean) return false;
  if (/[^\u0000-\u007F]/.test(clean)) {
    return hay.includes(clean);
  }
  if (clean.length >= 5 && hay.includes(clean)) {
    return true;
  }
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(hay);
}

function matchesTeamInText(team: string, hay: string): boolean {
  if (!team) return false;
  const low = team.toLowerCase().trim();
  if (hasBoundedToken(hay, low)) return true;

  const aliases = TEAM_ALIAS_MAP[low];
  if (aliases && aliases.some((alias) => hasBoundedToken(hay, alias))) {
    return true;
  }

  const words = low
    .split(/[\s\-_]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !GENERIC_TEAM_TOKENS.has(w));

  return words.some((w) => hasBoundedToken(hay, w));
}

function formatUpcomingStartTime(upcomingEventData: any): string | undefined {
  const rawText = getRunsText(upcomingEventData?.upcomingEventText).trim();
  if (rawText) return rawText;

  const startSec = Number(upcomingEventData?.startTime);
  if (Number.isFinite(startSec) && startSec > 0) {
    try {
      return new Date(startSec * 1000).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function scoreMatchRelevance(
  title: string,
  channel: string,
  isLive: boolean,
  isUpcoming: boolean,
  t1: string,
  t2: string,
  sport: string
): number {
  let score = isLive ? 100 : isUpcoming ? 65 : 0;
  const hay = `${title} ${channel}`.toLowerCase();

  const m1 = matchesTeamInText(t1, hay);
  const m2 = matchesTeamInText(t2, hay);

  if (m1) score += 40;
  if (m2) score += 40;
  if (m1 && m2) score += 30;
  if (/\blive\b|\bলাইভ\b|\bstreaming\b/i.test(hay)) score += 10;
  if (sport === 'football' && /\bfootball|soccer|goal|match|la liga|premier|champions|uefa|fifa\b/i.test(hay)) {
    score += 8;
  } else if (sport !== 'football' && /\bcricket|t20|odi|test|ipl|bpl|psl|bbl|wicket|score\b/i.test(hay)) {
    score += 8;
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
  sport: string,
  customQuery = ''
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
  const nowSec = Math.floor(Date.now() / 1000);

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

    const hay = `${title} ${channelName}`.toLowerCase();
    if (NON_MATCH_GAMING_RE.test(hay)) continue;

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

    // Past streamed VODs often have "Streamed X days ago" / "X hours ago"
    if (/\bstreamed\b|\bago\b/i.test(publishedText)) continue;

    const hasUpcomingData = Boolean(vr.upcomingEventData);
    const startSec = Number(vr.upcomingEventData?.startTime);
    if (hasUpcomingData && Number.isFinite(startSec) && startSec > 0 && nowSec - startSec > 24 * 3600) {
      continue;
    }

    const isUpcoming =
      hasUpcomingData ||
      /\bUPCOMING\b|\bPREMIERE\b/i.test(`${badgesText} ${overlaysText}`) ||
      /\bwaiting\b/i.test(viewersText);

    const isLive =
      !isUpcoming &&
      (/\bLIVE\b/i.test(badgesText) ||
        /\bLIVE\b/i.test(overlaysText) ||
        /\bwatching\b/i.test(viewersText));

    // Strictly exclude regular uploaded / non-live / non-upcoming videos
    if (!isLive && !isUpcoming) continue;

    // Strictly require matching at least one team of the match (or custom query keywords)
    const hasTeamFilter = Boolean(t1 || t2);
    if (hasTeamFilter) {
      const m1 = matchesTeamInText(t1, hay);
      const m2 = matchesTeamInText(t2, hay);
      if (!m1 && !m2) continue;
    } else if (customQuery) {
      const qWords = customQuery
        .toLowerCase()
        .split(/[\s\-_]+/)
        .filter((w) => w.length >= 3 && !GENERIC_TEAM_TOKENS.has(w));
      if (qWords.length > 0 && !qWords.some((w) => hasBoundedToken(hay, w))) continue;
    }

    const scheduledText = isUpcoming ? formatUpcomingStartTime(vr.upcomingEventData) : undefined;

    const thumbs = vr.thumbnail?.thumbnails;
    const thumbnailUrl =
      (Array.isArray(thumbs) && thumbs.length > 0 && thumbs[thumbs.length - 1]?.url) ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const relevanceScore = scoreMatchRelevance(title, channelName, isLive, isUpcoming, t1, t2, sport);

    suggestions.push({
      videoId,
      title,
      channelName,
      thumbnailUrl: thumbnailUrl.startsWith('//') ? `https:${thumbnailUrl}` : thumbnailUrl,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`,
      isLive,
      isUpcoming,
      scheduledText,
      viewersText: viewersText || undefined,
      publishedText: publishedText || undefined,
      score: relevanceScore,
    });
  }

  return suggestions
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return 0;
    })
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
  const q1 = toAsciiSearchAlias(t1);
  const q2 = toAsciiSearchAlias(t2);
  const sportNorm = String(params.sport || 'cricket').toLowerCase().includes('football')
    ? 'football'
    : 'cricket';

  const customQ = String(params.query || '').trim();
  const baseMatchText = customQ
    ? customQ
    : q1 && q2
      ? `${q1} vs ${q2}`
      : q1 || q2 || (sportNorm === 'football' ? 'football' : 'cricket');

  const liveQuery = `${baseMatchText} ${sportNorm} live match`;
  const searchPageUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(liveQuery)}&sp=EgJAAQ%253D%253D`;

  try {
    const mergedMap = new Map<string, YouTubeLiveSuggestion>();
    const mergeResults = (items: YouTubeLiveSuggestion[]) => {
      for (const item of items) {
        const prev = mergedMap.get(item.videoId);
        if (!prev || item.score > prev.score) {
          mergedMap.set(item.videoId, item);
        }
      }
    };

    // 1. Live-filtered search + unfiltered search (strictly parsed for isLive || isUpcoming only)
    const unFilteredMatchQuery = q1 && q2 ? `${q1} vs ${q2} live` : `${baseMatchText} live`;
    const [liveHtml, upcomingHtml] = await Promise.all([
      fetchYouTubeSearchHtml(liveQuery, true),
      fetchYouTubeSearchHtml(unFilteredMatchQuery, false),
    ]);

    mergeResults(parseYouTubeSuggestionsFromHtml(liveHtml, t1, t2, sportNorm, customQ));
    mergeResults(parseYouTubeSuggestionsFromHtml(upcomingHtml, t1, t2, sportNorm, customQ));

    // 2. If still nothing found and both teams exist, check individual team live/upcoming streams
    if (mergedMap.size === 0 && !customQ && q1 && q2) {
      const [t1Html, t2Html] = await Promise.all([
        fetchYouTubeSearchHtml(`${q1} ${sportNorm} live`, false),
        fetchYouTubeSearchHtml(`${q2} ${sportNorm} live`, false),
      ]);
      mergeResults(parseYouTubeSuggestionsFromHtml(t1Html, t1, t2, sportNorm));
      mergeResults(parseYouTubeSuggestionsFromHtml(t2Html, t1, t2, sportNorm));
    }

    const suggestions = Array.from(mergedMap.values())
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
        return 0;
      })
      .slice(0, 10);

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
