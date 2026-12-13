/**
 * Pure Web-API shared utilities for Cloudflare Pages Edge live match parsers.
 * Zero Node dependencies (no fs, path, process, axios, cheerio).
 */

export async function fetchEdgeWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5500
): Promise<{ ok: boolean; status: number; url: string; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: init.redirect || 'follow',
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      url: res.url || url,
      text,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchEdgeJson(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 4500
): Promise<any | null> {
  try {
    const res = await fetchEdgeWithTimeout(
      url,
      {
        headers: {
          Accept: 'application/json',
          ...headers,
        },
      },
      timeoutMs
    );
    if (!res.ok || !res.text) return null;
    return JSON.parse(res.text);
  } catch {
    return null;
  }
}

export function unwrapRedirectUrl(rawUrl: string): string {
  let cleanUrl = String(rawUrl || '').trim();
  for (let i = 0; i < 2; i++) {
    try {
      const parsed = new URL(cleanUrl);
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();
      if (
        ((host.includes('google.') || host.includes('bing.') || host.includes('yahoo.')) &&
          (pathname === '/url' || pathname.startsWith('/url/'))) ||
        (host.includes('facebook.com') && pathname === '/l.php')
      ) {
        const targetParam =
          parsed.searchParams.get('url') ||
          parsed.searchParams.get('q') ||
          parsed.searchParams.get('u') ||
          parsed.searchParams.get('target');
        if (targetParam && /^https?:\/\//i.test(targetParam.trim())) {
          cleanUrl = targetParam.trim();
          continue;
        }
        throw new Error('Incomplete redirect URL (missing target match link)');
      }
    } catch (e: any) {
      if (e?.message?.includes('Incomplete redirect URL')) throw e;
    }
    break;
  }
  return cleanUrl;
}

export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return !isNaN(code) && code > 0 ? String.fromCharCode(code) : '';
    });
}

export function stripHtmlTags(str: string): string {
  return decodeHtmlEntities(String(str || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTitleAndMeta(html: string): {
  pageTitle: string;
  ogTitle: string;
  ogDesc: string;
  metaDesc: string;
} {
  const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const getMetaContent = (attr: 'property' | 'name', key: string): string => {
    const r1 = new RegExp(
      `<meta[^>]*\\b${attr}=["']${key}["'][^>]*\\bcontent=["']([\\s\\S]*?)["']`,
      'i'
    );
    const r2 = new RegExp(
      `<meta[^>]*\\bcontent=["']([\\s\\S]*?)["'][^>]*\\b${attr}=["']${key}["']`,
      'i'
    );
    const m = html.match(r1) || html.match(r2);
    return m && m[1] ? decodeHtmlEntities(m[1]).trim() : '';
  };

  return {
    pageTitle: titleM && titleM[1] ? decodeHtmlEntities(titleM[1]).replace(/\s+/g, ' ').trim() : '',
    ogTitle: getMetaContent('property', 'og:title'),
    ogDesc: getMetaContent('property', 'og:description'),
    metaDesc: getMetaContent('name', 'description'),
  };
}

export function extractAllJsonLd(html: string): any[] {
  const items: any[] = [];
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    try {
      const raw = (m[1] || '').trim();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) items.push(...parsed);
      else if (parsed && typeof parsed === 'object') items.push(parsed);
    } catch {}
  }
  return items;
}

export function extractTimeDatetime(html: string): string {
  const m = html.match(/<time[^>]*\bdatetime=["']([^"']+)["']/i);
  return m && m[1] ? m[1].trim() : '';
}

export function extractCrexAppRootState(rawHtml: string): Record<string, any> | null {
  if (!rawHtml) return null;
  const m = rawHtml.match(/<script[^>]*id=["']app-root-state["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m || !m[1]) return null;
  try {
    const decoded = m[1]
      .replace(/&q;/g, '"')
      .replace(/&s;/g, "'")
      .replace(/&a;/g, '&')
      .replace(/&l;/g, '<')
      .replace(/&g;/g, '>');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function extractNextData(rawHtml: string): any | null {
  if (!rawHtml) return null;
  const m = rawHtml.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m || !m[1]) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

export function extractBodyText(html: string, maxLen = 12000): string {
  const bodyM = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const raw = bodyM ? bodyM[1] : html;
  const noScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/>(\s*)</g, '> $1<');
  return stripHtmlTags(noScripts).slice(0, maxLen);
}

function extractBalancedElementHtml(html: string, startIndex: number): string {
  const openTagEnd = html.indexOf('>', startIndex);
  if (openTagEnd === -1) return '';
  const tagNameMatch = html.slice(startIndex, startIndex + 24).match(/^<([a-z0-9]+)/i);
  const tagName = (tagNameMatch?.[1] || 'div').toLowerCase();
  const tagRegex = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'gi');
  tagRegex.lastIndex = openTagEnd + 1;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(html)) !== null) {
    if (m[1]) depth--;
    else if (!m[0].endsWith('/>')) depth++;
    if (depth === 0) {
      return html.slice(startIndex, tagRegex.lastIndex);
    }
  }
  return html.slice(startIndex, Math.min(html.length, startIndex + 2500));
}

export function extractCrexResultBoxText(html: string): string {
  const m = html.match(/<[a-z0-9]+[^>]*class=["'][^"']*\b(?:result-box|match-status)\b[^"']*["'][^>]*>/i);
  if (!m || m.index === undefined) return '';
  const block = extractBalancedElementHtml(html, m.index);
  return stripHtmlTags(block);
}

export function extractCrexInningsDom(html: string): Array<{
  teamNameRaw: string;
  explicitScoreDom: string;
  fullText: string;
}> {
  const out: Array<{ teamNameRaw: string; explicitScoreDom: string; fullText: string }> = [];
  const startRegex = /<[a-z0-9]+[^>]*class=["'][^"']*\bteam-inning\b[^"']*["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = startRegex.exec(html)) !== null) {
    const block = extractBalancedElementHtml(html, m.index);
    const tNameM = block.match(/<[a-z0-9]+[^>]*class=["'][^"']*\bteam-name\b[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const teamNameRaw = tNameM ? stripHtmlTags(tNameM[1]) : '';
    const scorePieces: string[] = [];
    const scoreRegex = /<[a-z0-9]+[^>]*class=["'][^"']*\b(?:runs|team-score|score-over)\b[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/gi;
    let sm: RegExpExecArray | null;
    while ((sm = scoreRegex.exec(block)) !== null) {
      const s = stripHtmlTags(sm[1]);
      if (s) scorePieces.push(s);
    }
    out.push({
      teamNameRaw,
      explicitScoreDom: scorePieces.join(' ').trim(),
      fullText: stripHtmlTags(block),
    });
  }
  return out;
}

export function extractScoreboardContainersDom(html: string): string[] {
  const out: string[] = [];
  const regex =
    /<[a-z0-9]+[^>]*class=["'][^"']*\b(?:cb-hmscg-bat-txt|cb-hmscg-bwl-txt|ci-team-score|team-score-card|inning-card)\b[^"']*["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null && out.length < 16) {
    const block = extractBalancedElementHtml(html, m.index);
    const text = stripHtmlTags(block);
    if (text) out.push(text);
  }
  return out;
}

export function extractDomBowlingTables(
  html: string,
  isRawCode: (s?: string) => boolean
): Array<Array<{ name: string; overs: string; maidens: number; runs: number; wickets: number; economy: string }>> {
  const tablesOut: Array<
    Array<{ name: string; overs: string; maidens: number; runs: number; wickets: number; economy: string }>
  > = [];
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tableRegex.exec(html)) !== null) {
    const tableHtml = tm[1];
    const rowMatches = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    if (rowMatches.length < 2) continue;

    const firstRowCells = [...rowMatches[0][1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map((c) =>
      stripHtmlTags(c[1]).toLowerCase()
    );
    const hasBowlerCol = firstRowCells.some((h) => /bowler|bowling/.test(h));
    const hasOvCol = firstRowCells.some((h) => /^(?:o|ov|overs?)$/.test(h));
    const hasWktCol = firstRowCells.some((h) => /^(?:w|wkts?|wickets?)$/.test(h));
    if (!hasBowlerCol || (!hasOvCol && !hasWktCol)) continue;

    const oIdx = firstRowCells.findIndex((h) => /^(?:o|ov|overs?)$/.test(h));
    const mIdx = firstRowCells.findIndex((h) => /^(?:m|maidens?)$/.test(h));
    const rIdx = firstRowCells.findIndex((h) => /^(?:r|runs?)$/.test(h));
    const wIdx = firstRowCells.findIndex((h) => /^(?:w|wkts?|wickets?)$/.test(h));
    const eIdx = firstRowCells.findIndex((h) => /^(?:econ|er|eco)$/.test(h));

    const rowsOut: Array<{
      name: string;
      overs: string;
      maidens: number;
      runs: number;
      wickets: number;
      economy: string;
    }> = [];
    for (let r = 1; r < rowMatches.length; r++) {
      const cells = [...rowMatches[r][1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) =>
        stripHtmlTags(c[1])
      );
      if (cells.length < 4) continue;
      const rawName = (cells[0] || '')
        .replace(/\*+$/, '')
        .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!rawName || /^(?:bowler|bowling|total|extras)$/i.test(rawName) || isRawCode(rawName)) continue;
      const ovCell = (oIdx !== -1 ? cells[oIdx] : cells[1]) || '0';
      if (!/^\d+(?:\.\d+)?$/.test(ovCell)) continue;
      const mVal = parseInt((mIdx !== -1 ? cells[mIdx] : cells.length >= 6 ? cells[2] : '0') || '0', 10) || 0;
      const rVal = parseInt((rIdx !== -1 ? cells[rIdx] : cells.length >= 6 ? cells[3] : cells[2]) || '0', 10) || 0;
      const wVal = parseInt((wIdx !== -1 ? cells[wIdx] : cells.length >= 6 ? cells[4] : cells[3]) || '0', 10) || 0;
      const eCell = eIdx !== -1 ? cells[eIdx] : cells.length >= 6 ? cells[5] : cells[4];
      const eNum = parseFloat(String(eCell || '0'));
      rowsOut.push({
        name: rawName,
        overs: ovCell.includes('.') ? ovCell : `${ovCell}.0`,
        maidens: mVal,
        runs: rVal,
        wickets: wVal,
        economy: !isNaN(eNum) ? eNum.toFixed(2) : '0.00',
      });
    }
    if (rowsOut.length > 0) {
      tablesOut.push(rowsOut);
    }
  }
  return tablesOut;
}

export function isExplicitCricketUrl(url: string): boolean {
  const lowerUrl = (url || '').toLowerCase();
  return (
    lowerUrl.includes('crex.') ||
    lowerUrl.includes('cricbuzz.') ||
    lowerUrl.includes('espncricinfo.') ||
    lowerUrl.includes('cricinfo.') ||
    lowerUrl.includes('cricheroes.') ||
    lowerUrl.includes('cricclubs.') ||
    lowerUrl.includes('bcci.tv') ||
    lowerUrl.includes('icc-cricket.') ||
    lowerUrl.includes('/cricket/') ||
    lowerUrl.startsWith('demo://t20') ||
    lowerUrl.startsWith('demo://ban-vs-ind') ||
    lowerUrl.startsWith('demo://ind-vs-pak') ||
    lowerUrl.startsWith('demo://aus-vs-eng') ||
    lowerUrl.startsWith('demo://he-vs-ddw') ||
    lowerUrl.startsWith('demo://bpl') ||
    lowerUrl.startsWith('demo://upcoming') ||
    lowerUrl.startsWith('demo://cricbuzz')
  );
}

export const CRICKET_TEAM_MAP: Record<string, string> = {
  ban: 'BAN',
  bangladesh: 'BAN',
  ind: 'IND',
  india: 'IND',
  pak: 'PAK',
  pakistan: 'PAK',
  aus: 'AUS',
  australia: 'AUS',
  eng: 'ENG',
  england: 'ENG',
  nz: 'NZ',
  'new-zealand': 'NZ',
  sa: 'SA',
  rsa: 'SA',
  'south-africa': 'SA',
  wi: 'WI',
  'west-indies': 'WI',
  sl: 'SL',
  'sri-lanka': 'SL',
  afg: 'AFG',
  afghanistan: 'AFG',
  zim: 'ZIM',
  zimbabwe: 'ZIM',
  ire: 'IRE',
  ireland: 'IRE',
  ned: 'NED',
  netherlands: 'NED',
  sco: 'SCO',
  scotland: 'SCO',
  nep: 'NEP',
  nepal: 'NEP',
  jsy: 'JSY',
  jersey: 'JSY',
  can: 'CAN',
  canada: 'CAN',
  usa: 'USA',
  uae: 'UAE',
  oman: 'OMAN',
  oma: 'OMAN',
  hkg: 'HKG',
  'hong-kong': 'HKG',
  png: 'PNG',
  uga: 'UGA',
  uganda: 'UGA',
  ken: 'KEN',
  kenya: 'KEN',
  nam: 'NAM',
  namibia: 'NAM',
  csk: 'CSK',
  mi: 'MI',
  rcb: 'RCB',
  kkr: 'KKR',
  srh: 'SRH',
  dc: 'DC',
  rr: 'RR',
  pbks: 'PBKS',
  gt: 'GT',
  lsg: 'LSG',
  fba: 'FBA',
  'fortune-barishal': 'FBA',
  cv: 'CV',
  'comilla-victorians': 'CV',
  rriders: 'RGR',
  'rangpur-riders': 'RGR',
  dd: 'DD',
  'dhaka-capitals': 'DC',
  'chittagong-kings': 'CK',
  'khulna-tigers': 'KT',
  'sylhet-strikers': 'SYL',
  'sa-e': 'SA-E',
  sae: 'SA-E',
  'south-africa-emerging': 'SA-E',
  wp: 'WP',
  'western-province': 'WP',
  'eng-c': 'ENG-C',
  engc: 'ENG-C',
  engch: 'ENG-C',
  'england-champions': 'ENG-C',
  'ind-c': 'IND-C',
  indc: 'IND-C',
  indch: 'IND-C',
  'india-champions': 'IND-C',
  'aus-c': 'AUS-C',
  ausch: 'AUS-C',
  'pak-c': 'PAK-C',
  pakch: 'PAK-C',
  'sa-c': 'SA-C',
  sach: 'SA-C',
  'wi-c': 'WI-C',
  wich: 'WI-C',
  'ban-c': 'BAN-C',
  banch: 'BAN-C',
  vac: 'VAC',
  'vancouver-anchors': 'VAC',
  bbz: 'BBZ',
  'brampton-blitz': 'BBZ',
  tts: 'TTS',
  'toronto-sixers': 'TTS',
  mgm: 'MGM',
  'mississauga-masters': 'MGM',
  wrw: 'WRW',
  'white-rock-warriors': 'WRW',
  mrt: 'MRT',
  'montreal-royal-tigers': 'MRT',
  'ind-a': 'IND-A',
  'aus-a': 'AUS-A',
  'eng-a': 'ENG-A',
  'sa-a': 'SA-A',
  'pak-a': 'PAK-A',
  'ban-a': 'BAN-A',
  'nz-a': 'NZ-A',
  'sl-a': 'SL-A',
  'sa-w': 'SA-W',
  'ind-w': 'IND-W',
  'aus-w': 'AUS-W',
  'eng-w': 'ENG-W',
  'nz-w': 'NZ-W',
  'wi-w': 'WI-W',
  'pak-w': 'PAK-W',
  'ban-w': 'BAN-W',
  'sl-w': 'SL-W',
};

export function formatCricketTeamSlug(raw: string): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/^(?:live|score|scores|match|scoreboard|watch|cricket|series|fixtures|\d+(?:st|nd|rd|th)?)-+/i, '')
    .replace(
      /-(?:\d+(?:st|nd|rd|th)?|final|semi|qualifier|eliminator|super|group|match|t20i?|odi|test|live|score|scores|series|tour|cup|trophy|league|championship|challenge|provincial|division|legends|world|csa|icc|ipl|bpl|psl|bbl|cpl|hundred|mens|womens|warmup|warm-up|day|session|\d{3,})\b.*$/i,
      ''
    )
    .replace(/^-+|-+$/g, '')
    .trim();

  if (!cleaned) return '';
  if (CRICKET_TEAM_MAP[cleaned]) return CRICKET_TEAM_MAP[cleaned];

  const words = cleaned.split('-').filter(Boolean);
  if (words.length >= 2 && words[0].length <= 4 && /^(?:e|c|a|w|b|xi|u19)$/i.test(words[1])) {
    const prefix = CRICKET_TEAM_MAP[words[0]] || words[0].toUpperCase();
    return `${prefix}-${words[1].toUpperCase()}`;
  }
  if (words.length >= 2 && CRICKET_TEAM_MAP[`${words[0]}-${words[1]}`]) {
    return CRICKET_TEAM_MAP[`${words[0]}-${words[1]}`];
  }
  if (words.length >= 2 && CRICKET_TEAM_MAP[words[0]] && words.length > 2) {
    return CRICKET_TEAM_MAP[words[0]];
  }
  if (words.length >= 2 && words[words.length - 1] === 'emerging') {
    const baseSlug = words.slice(0, -1).join('-');
    const prefix = CRICKET_TEAM_MAP[baseSlug] || words.slice(0, -1).map((w) => w[0]?.toUpperCase() || '').join('');
    if (prefix) return `${prefix}-E`;
  }
  if (words.length >= 2 && words[words.length - 1] === 'champions') {
    const baseSlug = words.slice(0, -1).join('-');
    const prefix = CRICKET_TEAM_MAP[baseSlug] || words.slice(0, -1).map((w) => w[0]?.toUpperCase() || '').join('');
    if (prefix) return `${prefix}-C`;
  }
  if (words.length === 1 && words[0].length <= 4) {
    return words[0].toUpperCase();
  }
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export function matchCricketTeamToken(rawToken: string, t1: string, t2: string): string | null {
  const tok = (rawToken || '')
    .replace(/^(?:track|watch|live|stream|summary|opt|opted|won|need|needs)\s+/i, '')
    .replace(/[^A-Za-z0-9\s-]/g, '')
    .trim();
  if (!tok || tok.length < 2) return null;
  const slugTok = formatCricketTeamSlug(tok.toLowerCase().replace(/\s+/g, '-'));
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const nTok = norm(slugTok || tok);
  const nTokRaw = norm(tok);
  const n1 = norm(t1);
  const n2 = norm(t2);
  const n1Slug = norm(formatCricketTeamSlug(t1.toLowerCase().replace(/\s+/g, '-')));
  const n2Slug = norm(formatCricketTeamSlug(t2.toLowerCase().replace(/\s+/g, '-')));

  if (nTok === n1 || nTok === n1Slug || nTokRaw === n1 || nTokRaw === n1Slug) return t1;
  if (nTok === n2 || nTok === n2Slug || nTokRaw === n2 || nTokRaw === n2Slug) return t2;

  const hasSuffix = (s: string) => /-(?:e|c|a|w|b|xi|u19)$/i.test(s);
  if (
    !hasSuffix(nTok) &&
    !hasSuffix(n1) &&
    (n1.startsWith(nTok) || nTok.startsWith(n1) || n1.startsWith(nTokRaw) || nTokRaw.startsWith(n1))
  ) {
    return t1;
  }
  if (
    !hasSuffix(nTok) &&
    !hasSuffix(n2) &&
    (n2.startsWith(nTok) || nTok.startsWith(n2) || n2.startsWith(nTokRaw) || nTokRaw.startsWith(n2))
  ) {
    return t2;
  }

  return null;
}

export function isPlaceholderCricketTeam(s?: string): boolean {
  if (!s) return true;
  const trimmed = s.trim();
  return (
    !trimmed ||
    /^(?:team\s*[12ab]|টিম\s*[এবি১২12]|home|away|crex|cricket\s*exchange|cricbuzz|espncricinfo|live\s*cricket(?:\s*score)?|cricket\s*live|scoreboard)$/i.test(
      trimmed
    )
  );
}

export function extractTeamsFromCricketUrl(inputUrl: string): { team1: string; team2: string; fromUrl?: boolean } {
  try {
    const withoutQuery = (inputUrl || '').split('#')[0].split('?')[0];
    const segments = withoutQuery.replace(/^[a-z0-9]+:\/\//i, '').split('/').filter(Boolean);

    const vsSeg = segments.find((s) => /-vs-|-v-/i.test(s));
    if (vsSeg) {
      const parts = vsSeg.split(/-vs-|-v-/i);
      const t1 = formatCricketTeamSlug(parts[0] || '');
      const t2 = formatCricketTeamSlug(parts[1] || '');
      if (t1 && t2) {
        return { team1: t1, team2: t2, fromUrl: true };
      }
    }

    const ignore = new Set([
      'live-cricket-scores',
      'live-cricket-score',
      'cricket-scores',
      'cricket-match',
      'live-scores',
      'scoreboard',
      'live',
      'full-scorecard',
    ]);
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i];
      if (!seg.includes('-') || ignore.has(seg.toLowerCase()) || /^\d+$/.test(seg)) continue;
      const words = seg.split('-').filter(Boolean);
      if (words.length >= 2) {
        const t1 = formatCricketTeamSlug(words[0]);
        const t2 = formatCricketTeamSlug(words[1]);
        if (t1 && t2 && t1 !== t2) {
          return { team1: t1, team2: t2, fromUrl: true };
        }
      }
    }
  } catch {}
  return { team1: 'BAN', team2: 'IND', fromUrl: false };
}

export function isFootballMatch(url: string, content = ''): boolean {
  const lowerUrl = (url || '').toLowerCase();
  const lowerContent = (content || '').toLowerCase();

  if (isExplicitCricketUrl(lowerUrl)) {
    return false;
  }

  if (
    lowerUrl.startsWith('sofascore://') ||
    lowerUrl.startsWith('football://') ||
    lowerUrl.includes('sofascore.com/football') ||
    lowerUrl.includes('fotmob.com') ||
    lowerUrl.includes('flashscore.') ||
    lowerUrl.includes('livescore.') ||
    lowerUrl.includes('onefootball.com') ||
    lowerUrl.includes('goal.com') ||
    lowerUrl.includes('whoscored.com') ||
    lowerUrl.includes('besoccer.com') ||
    lowerUrl.includes('365scores.com') ||
    lowerUrl.includes('espn.com/soccer') ||
    lowerUrl.includes('espn.in/football') ||
    lowerUrl.includes('bbc.com/sport/football') ||
    lowerUrl.includes('bbc.co.uk/sport/football') ||
    lowerUrl.includes('fifa.com') ||
    lowerUrl.includes('uefa.com') ||
    lowerUrl.includes('aiscore.com') ||
    lowerUrl.includes('soccerway.com') ||
    lowerUrl.includes('futbol24.com') ||
    lowerUrl.includes('sofascore.app.link')
  ) {
    return true;
  }

  if (
    /\b(?:cricket|wickets?|overs?|innings|batsman|batter|bowler|cricinfo|cricbuzz|crex|t20i?|odi|ipl|bpl|psl|cpl|bbl|run\s*rate)\b/i.test(
      lowerUrl + ' ' + lowerContent
    )
  ) {
    return false;
  }

  if (lowerUrl.includes('sofascore.com') && !lowerUrl.includes('cricket')) {
    return true;
  }

  const clean = (lowerUrl + ' ' + lowerContent).toLowerCase();
  return (
    clean.includes('sofascore.com/football') ||
    clean.includes('/football/') ||
    clean.includes('/soccer/') ||
    clean.includes('laliga') ||
    clean.includes('la-liga') ||
    clean.includes('english-premier-league') ||
    clean.includes('uefa-champions-league') ||
    clean.includes('champions-league') ||
    clean.includes('serie-a') ||
    clean.includes('bundesliga') ||
    clean.includes('ligue-1') ||
    clean.includes('copa-america') ||
    clean.includes('saudi-pro-league') ||
    clean.includes('fifa') ||
    clean.includes('uefa') ||
    clean.includes('real-madrid') ||
    clean.includes('barcelona') ||
    clean.includes('arsenal') ||
    clean.includes('chelsea') ||
    clean.includes('man-city') ||
    clean.includes('manchester-city') ||
    clean.includes('manchester-united') ||
    clean.includes('man-utd') ||
    clean.includes('liverpool') ||
    clean.includes('bayern') ||
    clean.includes('dortmund') ||
    clean.includes('psg') ||
    clean.includes('paris-saint-germain') ||
    clean.includes('juventus') ||
    clean.includes('inter-milan') ||
    clean.includes('ac-milan') ||
    clean.includes('inter-miami') ||
    clean.includes('al-nassr') ||
    clean.includes('al-hilal') ||
    clean.includes('atletico-madrid') ||
    clean.includes('tottenham')
  );
}

const KNOWN_MULTIWORD_FOOTBALL_TEAMS = [
  'brighton-and-hove-albion',
  'wolverhampton-wanderers',
  'bosnia-and-herzegovina',
  'paris-saint-germain',
  'fatsa-belediyespor',
  'sebat-genclikspor',
  'republic-of-ireland',
  'manchester-united',
  'borussia-dortmund',
  'tottenham-hotspur',
  'nottingham-forest',
  'bashundhara-kings',
  'yeni-malatyaspor',
  'bayer-leverkusen',
  'newcastle-united',
  'sheffield-united',
  'northern-ireland',
  'fatih-karagumruk',
  'adana-demirspor',
  'alanya-1221-fsk',
  'atletico-madrid',
  'manchester-city',
  'west-ham-united',
  'athletic-bilbao',
  'north-macedonia',
  'alanya-1221-fk',
  'sanliurfaspor',
  'genclerbirligi',
  'crystal-palace',
  'leicester-city',
  'rayo-vallecano',
  'czech-republic',
  'dhaka-abahani',
  'orduspor-1967',
  'keciorengucu',
  'bayern-munich',
  'real-sociedad',
  'athletic-club',
  'united-states',
  'kars-36-spor',
  'istanbulspor',
  'karagumruk',
  'gaziantep-fk',
  'bandirmaspor',
  'umraniyespor',
  'erzurumspor',
  'alanya-1221',
  'mardin-1969',
  'real-madrid',
  'inter-miami',
  'inter-milan',
  'aston-villa',
  'leeds-united',
  'saudi-arabia',
  'boca-juniors',
  'south-africa',
  'east-bengal',
  'mohun-bagan',
  'sakaryaspor',
  'kocaelispor',
  'giresunspor',
  'antalyaspor',
  'trabzonspor',
  'basaksehir',
  'fenerbahce',
  'galatasaray',
  'rb-leipzig',
  'real-betis',
  'celta-vigo',
  'al-ittihad',
  'al-ettifaq',
  'river-plate',
  'south-korea',
  'new-zealand',
  'ivory-coast',
  'pendikspor',
  'samsunspor',
  'alanyaspor',
  'ankaraspor',
  'ankaragucu',
  'denizlispor',
  'aliaga-fk',
  'bodrum-fk',
  'manisa-fk',
  'corum-fk',
  'igdir-fk',
  'muglaspor',
  'sivas-68',
  'sivasspor',
  'konyaspor',
  'kasimpasa',
  'hatayspor',
  'bursaspor',
  'somaspor',
  'karsspor',
  'eyupspor',
  'rizespor',
  'boluspor',
  'amedspor',
  'adanaspor',
  'besiktas',
  'man-city',
  'ac-milan',
  'west-ham',
  'al-nassr',
  'al-hilal',
  'sao-paulo',
  'costa-rica',
  'man-utd',
  'al-ahli',
  'goztepe',
  'sariyer',
].sort((a, b) => b.length - a.length);

const SOFASCORE_BASE50_DIGITS = 'abcdefghijklmnopqr' + 'tuvwxyz' + 'ABCDEFGHIJKLMNOPQR' + 'TUVWXYZ';

function decodeSofascoreTeamId(code: string): number {
  let val = 0;
  let mul = 1;
  for (const ch of code) {
    const idx = SOFASCORE_BASE50_DIGITS.indexOf(ch);
    if (idx === -1) return 0;
    val += idx * mul;
    mul *= 50;
  }
  return val;
}

interface SofascoreTeamMeta {
  id: number;
  slug: string;
  displayName: string;
}

const SOFASCORE_KNOWN_TEAMS_LIST: SofascoreTeamMeta[] = [
  { id: 325526, slug: 'somaspor', displayName: 'Somaspor' },
  { id: 362070, slug: 'alanya-1221', displayName: 'Alanya 1221 FSK' },
  { id: 261256, slug: 'kars-36-spor', displayName: 'Kars 36 Spor' },
  { id: 296728, slug: 'fatsa-belediyespor', displayName: 'Fatsa Belediyespor' },
  { id: 4954, slug: 'fatih-karagumruk', displayName: 'Fatih Karagümrük' },
  { id: 3066, slug: 'istanbulspor', displayName: 'Istanbulspor' },
  { id: 3061, slug: 'galatasaray', displayName: 'Galatasaray' },
  { id: 3052, slug: 'fenerbahce', displayName: 'Fenerbahçe' },
  { id: 3050, slug: 'besiktas', displayName: 'Beşiktaş' },
  { id: 3051, slug: 'trabzonspor', displayName: 'Trabzonspor' },
  { id: 3086, slug: 'basaksehir-fk', displayName: 'Başakşehir FK' },
  { id: 6063, slug: 'kasimpasa', displayName: 'Kasımpaşa' },
  { id: 3076, slug: 'sivasspor', displayName: 'Sivasspor' },
  { id: 3056, slug: 'antalyaspor', displayName: 'Antalyaspor' },
  { id: 3085, slug: 'konyaspor', displayName: 'Konyaspor' },
  { id: 6362, slug: 'alanyaspor', displayName: 'Alanyaspor' },
  { id: 3064, slug: 'caykur-rizespor', displayName: 'Çaykur Rizespor' },
  { id: 7012, slug: 'gaziantep-fk', displayName: 'Gaziantep FK' },
  { id: 3091, slug: 'hatayspor', displayName: 'Hatayspor' },
  { id: 7040, slug: 'eyupspor', displayName: 'Eyüpspor' },
  { id: 3054, slug: 'goztepe', displayName: 'Göztepe' },
  { id: 3053, slug: 'samsunspor', displayName: 'Samsunspor' },
  { id: 205939, slug: 'bodrum-fk', displayName: 'Bodrum FK' },
  { id: 3081, slug: 'adana-demirspor', displayName: 'Adana Demirspor' },
  { id: 3059, slug: 'mke-ankaragucu', displayName: 'MKE Ankaragücü' },
  { id: 7029, slug: 'pendikspor', displayName: 'Pendikspor' },
  { id: 44323, slug: 'umraniyespor', displayName: 'Ümraniyespor' },
  { id: 3078, slug: 'sakaryaspor', displayName: 'Sakaryaspor' },
  { id: 3065, slug: 'kocaelispor', displayName: 'Kocaelispor' },
  { id: 4952, slug: 'bandirmaspor', displayName: 'Bandırmaspor' },
  { id: 3062, slug: 'genclerbirligi', displayName: 'Gençlerbirliği' },
  { id: 214138, slug: 'erzurumspor-fk', displayName: 'Erzurumspor FK' },
  { id: 3082, slug: 'boluspor', displayName: 'Boluspor' },
  { id: 7015, slug: 'ankara-keciorengucu', displayName: 'Keçiörengücü' },
  { id: 214141, slug: 'manisa-fk', displayName: 'Manisa FK' },
  { id: 117680, slug: 'corum-fk', displayName: 'Çorum FK' },
  { id: 168590, slug: 'amed-sportif-faaliyetler', displayName: 'Amedspor' },
  { id: 7028, slug: 'sanliurfaspor', displayName: 'Şanlıurfaspor' },
  { id: 397478, slug: 'igdir-fk', displayName: 'Iğdır FK' },
  { id: 397472, slug: 'orduspor-1967', displayName: 'Orduspor 1967' },
  { id: 7023, slug: 'muglaspor', displayName: 'Muğlaspor' },
  { id: 4957, slug: 'sariyer', displayName: 'Sarıyer' },
  { id: 3057, slug: 'ankaraspor', displayName: 'Ankaraspor' },
  { id: 2829, slug: 'real-madrid', displayName: 'Real Madrid' },
  { id: 2817, slug: 'barcelona', displayName: 'Barcelona' },
  { id: 2836, slug: 'atletico-madrid', displayName: 'Atlético Madrid' },
  { id: 2833, slug: 'sevilla', displayName: 'Sevilla' },
  { id: 2819, slug: 'villarreal', displayName: 'Villarreal' },
  { id: 2824, slug: 'real-sociedad', displayName: 'Real Sociedad' },
  { id: 2825, slug: 'athletic-club', displayName: 'Athletic Club' },
  { id: 2816, slug: 'real-betis', displayName: 'Real Betis' },
  { id: 2828, slug: 'valencia', displayName: 'Valencia' },
  { id: 24264, slug: 'girona-fc', displayName: 'Girona' },
  { id: 42, slug: 'arsenal', displayName: 'Arsenal' },
  { id: 38, slug: 'chelsea', displayName: 'Chelsea' },
  { id: 17, slug: 'manchester-city', displayName: 'Manchester City' },
  { id: 44, slug: 'liverpool', displayName: 'Liverpool' },
  { id: 35, slug: 'manchester-united', displayName: 'Manchester United' },
  { id: 33, slug: 'tottenham-hotspur', displayName: 'Tottenham Hotspur' },
  { id: 39, slug: 'newcastle-united', displayName: 'Newcastle United' },
  { id: 40, slug: 'aston-villa', displayName: 'Aston Villa' },
  { id: 30, slug: 'brighton-and-hove-albion', displayName: 'Brighton' },
  { id: 37, slug: 'west-ham-united', displayName: 'West Ham United' },
  { id: 2672, slug: 'bayern-munchen', displayName: 'Bayern Munich' },
  { id: 2673, slug: 'borussia-dortmund', displayName: 'Borussia Dortmund' },
  { id: 2681, slug: 'bayer-04-leverkusen', displayName: 'Bayer Leverkusen' },
  { id: 36360, slug: 'rb-leipzig', displayName: 'RB Leipzig' },
  { id: 2697, slug: 'inter', displayName: 'Inter' },
  { id: 2687, slug: 'juventus', displayName: 'Juventus' },
  { id: 2692, slug: 'milan', displayName: 'AC Milan' },
  { id: 2714, slug: 'napoli', displayName: 'Napoli' },
  { id: 2702, slug: 'roma', displayName: 'AS Roma' },
  { id: 2699, slug: 'lazio', displayName: 'Lazio' },
  { id: 2686, slug: 'atalanta', displayName: 'Atalanta' },
  { id: 1644, slug: 'paris-saint-germain', displayName: 'Paris Saint-Germain' },
  { id: 1641, slug: 'olympique-de-marseille', displayName: 'Marseille' },
  { id: 1653, slug: 'as-monaco', displayName: 'AS Monaco' },
  { id: 3006, slug: 'benfica', displayName: 'Benfica' },
  { id: 3002, slug: 'fc-porto', displayName: 'FC Porto' },
  { id: 3001, slug: 'sporting', displayName: 'Sporting CP' },
  { id: 2953, slug: 'ajax', displayName: 'Ajax' },
  { id: 23400, slug: 'al-nassr', displayName: 'Al-Nassr' },
  { id: 21895, slug: 'al-hilal', displayName: 'Al-Hilal' },
  { id: 337602, slug: 'inter-miami-cf', displayName: 'Inter Miami' },
  { id: 4819, slug: 'argentina', displayName: 'Argentina' },
  { id: 4748, slug: 'brazil', displayName: 'Brazil' },
  { id: 4481, slug: 'france', displayName: 'France' },
  { id: 4713, slug: 'england', displayName: 'England' },
  { id: 4698, slug: 'spain', displayName: 'Spain' },
  { id: 4711, slug: 'germany', displayName: 'Germany' },
  { id: 4704, slug: 'portugal', displayName: 'Portugal' },
  { id: 4707, slug: 'italy', displayName: 'Italy' },
  { id: 4705, slug: 'netherlands', displayName: 'Netherlands' },
  { id: 4715, slug: 'croatia', displayName: 'Croatia' },
  { id: 4745, slug: 'bangladesh', displayName: 'Bangladesh' },
  { id: 4765, slug: 'india', displayName: 'India' },
];

const SOFASCORE_TEAM_BY_ID = new Map<number, SofascoreTeamMeta>(
  SOFASCORE_KNOWN_TEAMS_LIST.map((t) => [t.id, t])
);

function formatTeamSlugPart(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .trim()
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

export function extractTeamsFromFootballUrl(inputUrl: string): { team1: string; team2: string; fromUrl?: boolean } {
  try {
    const withoutHash = inputUrl.split('#')[0].split('?')[0].trim();
    const cleanScheme = withoutHash.replace(/^[a-z0-9]+:\/\//i, '');
    const parts = cleanScheme.split('/').filter(Boolean);

    const lastSeg = parts[parts.length - 1] || '';
    if (!lastSeg.includes('-') && /^[A-Za-z]{2,14}$/.test(lastSeg) && lastSeg.includes('s')) {
      const sIdx = lastSeg.indexOf('s');
      const leftCode = lastSeg.slice(0, sIdx);
      const rightCode = lastSeg.slice(sIdx + 1);
      if (leftCode && rightCode && !rightCode.includes('s')) {
        const idA = decodeSofascoreTeamId(leftCode);
        const idB = decodeSofascoreTeamId(rightCode);
        const teamA = SOFASCORE_TEAM_BY_ID.get(idA);
        const teamB = SOFASCORE_TEAM_BY_ID.get(idB);
        if (teamA && teamB) {
          const prevSeg = (parts[parts.length - 2] || '').toLowerCase();
          if (prevSeg.startsWith(teamB.slug)) {
            return { team1: teamB.displayName, team2: teamA.displayName, fromUrl: true };
          }
          return { team1: teamA.displayName, team2: teamB.displayName, fromUrl: true };
        }
      }
    }

    const ignoreSegments = new Set([
      'www.sofascore.com', 'sofascore.com', 'www.fotmob.com', 'fotmob.com', 'www.flashscore.com',
      'flashscore.com', 'www.livescore.com', 'livescore.com', 'www.goal.com', 'goal.com',
      'onefootball.com', 'www.onefootball.com', 'flashscore.mobi', 'www.flashscore.in',
      'flashscore.in', 'www.365scores.com', '365scores.com', 'www.espn.com', 'espn.com',
      'm.espn.com', 'www.aiscore.com', 'aiscore.com', 'www.besoccer.com', 'besoccer.com',
      'www.soccerway.com', 'soccerway.com', 'en', 'en-us', 'en-gb', 'bn', 'es', 'pt', 'de',
      'fr', 'it', 'football', 'soccer', 'match', 'matches', 'game', 'games', 'scores', 'live',
      'fixtures', 'results', 'h2h', 'summary', 'lineups', 'stats', 'tracker', 'tournament',
      'tournaments', 'event', 'events', 'spain', 'england', 'italy', 'germany', 'france',
      'europe', 'world', 'south-america', 'asia', 'international', 'laliga', 'la-liga',
      'premier-league', 'english-premier-league', 'champions-league', 'uefa-champions-league',
      'serie-a', 'bundesliga', 'ligue-1', 'copa-america', 'saudi-pro-league', 'mls',
      'club-friendly-games', 'world-cup', 'euro', 'uefa-nations-league', 'nations-league',
    ]);

    const hyphenCandidates = parts.filter((seg) => {
      const lower = seg.toLowerCase();
      if (ignoreSegments.has(lower)) return false;
      if (/^\d+$/.test(seg)) return false;
      if (!seg.includes('-')) return false;
      return true;
    });

    const vsSegment = hyphenCandidates.find((s) => /-vs-|-v-/i.test(s));
    const chosenSlug = (vsSegment || hyphenCandidates[hyphenCandidates.length - 1] || '')
      .replace(/-(?:live|scores?|match|updates?|preview|highlights?|stream|today|upcoming|not-started)$/gi, '')
      .toLowerCase();

    if (!chosenSlug) {
      return { team1: 'Team 1', team2: 'Team 2', fromUrl: false };
    }

    if (/-vs-|-v-/i.test(chosenSlug)) {
      const [raw1, raw2] = chosenSlug.split(/-vs-|-v-/i);
      const t1 = formatTeamSlugPart(raw1 || '');
      const t2 = formatTeamSlugPart(raw2 || '');
      if (t1 && t2) {
        return { team1: t1, team2: t2, fromUrl: true };
      }
    }

    for (const known of KNOWN_MULTIWORD_FOOTBALL_TEAMS) {
      if (chosenSlug.startsWith(known + '-')) {
        const rest = chosenSlug.slice(known.length + 1);
        if (rest) {
          return {
            team1: formatTeamSlugPart(known),
            team2: formatTeamSlugPart(rest),
            fromUrl: true,
          };
        }
      }
      if (chosenSlug.endsWith('-' + known)) {
        const first = chosenSlug.slice(0, chosenSlug.length - known.length - 1);
        if (first) {
          return {
            team1: formatTeamSlugPart(first),
            team2: formatTeamSlugPart(known),
            fromUrl: true,
          };
        }
      }
    }

    const rawWords = chosenSlug.split('-').filter(Boolean);
    const mergedWords: string[] = [];
    const prefixSet = new Set([
      'fc', 'ac', 'as', 'cf', 'sc', 'fk', 'sk', 'cd', 'ud', 'sd', 'ca', 'nk', 'hnk', 'afc',
      'real', 'inter', 'dinamo', 'dynamo', 'spartak', 'lokomotiv', 'athletic', 'atletico', 'sporting', 'royal',
    ]);
    const suffixRegex =
      /^(?:spor|belediyespor|fsk|fk|sk|fc|cf|sc|fa|as|club|united|city|town|rovers|wanderers|albion|hotspur|athletic|u17|u19|u20|u21|u23|women)$/i;
    let pendingPrefix = '';
    for (let i = 0; i < rawWords.length; i++) {
      const w = rawWords[i];
      if (/^\d+$/.test(w) && mergedWords.length > 0) {
        mergedWords[mergedWords.length - 1] = `${mergedWords[mergedWords.length - 1]}-${w}`;
      } else if (suffixRegex.test(w) && mergedWords.length > 0 && !pendingPrefix) {
        if (
          /^(?:fc|ac|as|cf|sc|fk|sk)$/i.test(w) &&
          i < rawWords.length - 1 &&
          !suffixRegex.test(rawWords[i + 1]) &&
          mergedWords.length === 1 &&
          i >= 2
        ) {
          pendingPrefix = w;
        } else {
          mergedWords[mergedWords.length - 1] = `${mergedWords[mergedWords.length - 1]}-${w}`;
        }
      } else if (prefixSet.has(w) && i < rawWords.length - 1 && !pendingPrefix) {
        pendingPrefix = w;
      } else if (pendingPrefix) {
        mergedWords.push(`${pendingPrefix}-${w}`);
        pendingPrefix = '';
      } else {
        mergedWords.push(w);
      }
    }
    if (pendingPrefix) mergedWords.push(pendingPrefix);

    if (mergedWords.length >= 2) {
      const mid = Math.ceil(mergedWords.length / 2);
      return {
        team1: formatTeamSlugPart(mergedWords.slice(0, mid).join('-')),
        team2: formatTeamSlugPart(mergedWords.slice(mid).join('-')),
        fromUrl: true,
      };
    }
  } catch {}

  return { team1: 'Team 1', team2: 'Team 2', fromUrl: false };
}

export function formatEspnDateParam(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

export function formatGoalMinuteStr(rawMin?: string): string {
  if (!rawMin) return "45'";
  return String(rawMin).trim().replace(/['’]\s*\+\s*(\d+)\s*['’]?/, "+$1'");
}

export type LiveDramaEventKind = 'review' | 'catch_drop' | 'appeal';

export function detectLiveDramaEvent(
  ...inputs: Array<string | undefined | null>
): LiveDramaEventKind | undefined {
  const combined = inputs
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' | ');
  if (!combined) return undefined;

  // Catch Drop
  if (
    /\b(?:catch\s*drop(?:ped)?|drop(?:ped)?\s*catch|dropped\b|put\s*down|missed\s*(?:a\s*)?catch|chance\s*missed)\b/i.test(combined) ||
    /^drop!?$/i.test(combined) ||
    /ক্যাচ\s*(?:ড্রপ|মিস)/i.test(combined)
  ) {
    return 'catch_drop';
  }

  // Review (DRS / 3rd Umpire / Boundary Check / VAR)
  const sanitizedForReview = combined.replace(
    /\b(?:no\s+reviews?|reviews?\s*(?:left|remaining)|match\s+(?:review|preview))\b/gi,
    ''
  );
  if (
    /\b(?:3rd\s*umpire|third\s*umpire|umpire\s*review|player\s*review|batting\s*review|bowling\s*review|drs(?:\s*review|\s*check)?|boundary\s*check|run\s*out\s*check|stumping\s*check|catch\s*check|var(?:\s*(?:check|review|decision))?|referral|review)\b/i.test(
      sanitizedForReview
    ) ||
    /রিভিউ|থার্ড\s*আম্পায়ার/i.test(combined)
  ) {
    return 'review';
  }

  // Appeal (Howzat / Loud appeal)
  if (
    /\b(?:loud\s*appeal|appeal(?:ing|ed)?|howzat)\b/i.test(combined) ||
    /আবেদন|আপিল/i.test(combined)
  ) {
    return 'appeal';
  }

  return undefined;
}

