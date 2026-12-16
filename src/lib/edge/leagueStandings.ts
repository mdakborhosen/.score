import {
  POPULAR_LEAGUES_META,
  discoverLatestCricketSeriesByLeague,
} from './leagueSchedules.ts';

export interface LeagueStandingRow {
  rank: number;
  team: string;
  shortName?: string;
  logo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  nrrOrGd: string;
  points: number;
}

export interface LeagueStandingsGroup {
  groupName: string;
  rows: LeagueStandingRow[];
}

export interface LeagueStandingsResponse {
  success: boolean;
  leagueId: string;
  leagueName: string;
  sport: 'cricket' | 'football';
  seasonLabel?: string;
  groups: LeagueStandingsGroup[];
  updatedAt: number;
  error?: string;
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractBalancedArrayAt(str: string, bracketStartIdx: number): any[] | null {
  if (bracketStartIdx < 0 || str[bracketStartIdx] !== '[') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = bracketStartIdx; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(str.slice(bracketStartIdx, i + 1));
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function parseCricbuzzStandingsHtml(html: string): LeagueStandingsGroup[] {
  if (!html) return [];
  const normalized = html.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const groups: LeagueStandingsGroup[] = [];
  const seenTeams = new Set<string>();

  let searchIdx = 0;
  const marker = '"pointsTableInfo":[';
  while (true) {
    const pos = normalized.indexOf(marker, searchIdx);
    if (pos === -1) break;
    searchIdx = pos + marker.length;

    const arrStart = pos + '"pointsTableInfo":'.length;
    const arr = extractBalancedArrayAt(normalized, arrStart);
    if (!arr || arr.length === 0) continue;

    // Look slightly backward for groupName
    const preSlice = normalized.slice(Math.max(0, pos - 260), pos);
    const grpMatch = preSlice.match(/"groupName"\s*:\s*"([^"]+)"/);
    const groupName = grpMatch?.[1] || (groups.length === 0 ? 'Standings' : `Group ${groups.length + 1}`);

    const rows: LeagueStandingRow[] = [];
    arr.forEach((item: any, idx: number) => {
      const teamName = String(item?.teamFullName || item?.teamName || '').trim();
      if (!teamName) return;
      const dedupeKey = `${groupName}|${teamName}`;
      if (seenTeams.has(dedupeKey)) return;
      seenTeams.add(dedupeKey);

      const nrr = String(item?.nrr ?? '0.000').trim() || '0.000';
      rows.push({
        rank: idx + 1,
        team: teamName,
        shortName: String(item?.teamName || '').trim() || undefined,
        played: Number(item?.matchesPlayed ?? 0),
        won: Number(item?.matchesWon ?? 0),
        drawn: Number(item?.matchesTied ?? 0) + Number(item?.noRes ?? 0) + Number(item?.matchesDrawn ?? 0),
        lost: Number(item?.matchesLost ?? 0),
        nrrOrGd: nrr,
        points: Number(item?.points ?? 0),
      });
    });

    if (rows.length > 0) {
      groups.push({ groupName, rows });
    }
  }

  return groups;
}

function computeFlashscoreStandings(html: string): LeagueStandingsGroup[] {
  if (!html) return [];
  const chunks = html.split('~AA÷').slice(1);
  const table = new Map<
    string,
    { team: string; logo?: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; points: number }
  >();

  const ensureTeam = (name: string, logo?: string) => {
    const key = name.toLowerCase();
    let row = table.get(key);
    if (!row) {
      row = { team: name, logo, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
      table.set(key, row);
    } else if (!row.logo && logo) {
      row.logo = logo;
    }
    return row;
  };

  for (const chunk of chunks) {
    const endIdx = chunk.indexOf('~');
    const rec = endIdx !== -1 ? chunk.slice(0, endIdx) : chunk;
    const parts = rec.split('¬');
    const fields: Record<string, string> = {};
    for (let i = 1; i < parts.length; i++) {
      const sep = parts[i].indexOf('÷');
      if (sep !== -1) fields[parts[i].slice(0, sep)] = parts[i].slice(sep + 1);
    }

    const t1 = String(fields.AE || fields.FH || '').trim();
    const t2 = String(fields.AF || fields.FK || '').trim();
    if (!t1 || !t2) continue;

    const oa = String(fields.OA || '').trim();
    const ob = String(fields.OB || '').trim();
    const r1 = ensureTeam(t1, oa ? `https://static.flashscore.com/res/image/data/${oa}` : undefined);
    const r2 = ensureTeam(t2, ob ? `https://static.flashscore.com/res/image/data/${ob}` : undefined);

    if (String(fields.AB || '') !== '3') continue;
    const g1 = Number(fields.AG);
    const g2 = Number(fields.AH);
    if (!Number.isFinite(g1) || !Number.isFinite(g2)) continue;

    r1.played++;
    r2.played++;
    r1.gf += g1;
    r1.ga += g2;
    r2.gf += g2;
    r2.ga += g1;

    if (g1 > g2) {
      r1.won++;
      r1.points += 3;
      r2.lost++;
    } else if (g2 > g1) {
      r2.won++;
      r2.points += 3;
      r1.lost++;
    } else {
      r1.drawn++;
      r2.drawn++;
      r1.points += 1;
      r2.points += 1;
    }
  }

  const sorted = Array.from(table.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    return b.gf - a.gf;
  });

  if (sorted.length === 0) return [];
  return [
    {
      groupName: 'League Table',
      rows: sorted.map((r, i) => {
        const gd = r.gf - r.ga;
        return {
          rank: i + 1,
          team: r.team,
          logo: r.logo,
          played: r.played,
          won: r.won,
          drawn: r.drawn,
          lost: r.lost,
          nrrOrGd: gd > 0 ? `+${gd}` : String(gd),
          points: r.points,
        };
      }),
    },
  ];
}

function parseEspnStandings(data: any): { seasonLabel?: string; groups: LeagueStandingsGroup[] } {
  const children = Array.isArray(data?.children) ? data.children : [];
  const groups: LeagueStandingsGroup[] = [];
  let seasonLabel: string | undefined;

  for (const child of children) {
    const groupName = String(child?.name || child?.abbreviation || 'Standings').trim();
    const entries = Array.isArray(child?.standings?.entries) ? child.standings.entries : [];
    if (!seasonLabel && child?.standings?.seasonDisplayName) {
      seasonLabel = String(child.standings.seasonDisplayName).trim();
    }

    const rows: LeagueStandingRow[] = entries.map((entry: any, idx: number) => {
      const statsArr = Array.isArray(entry?.stats) ? entry.stats : [];
      const statVal = (names: string[]): number | string | undefined => {
        for (const n of names) {
          const found = statsArr.find((s: any) => s?.name === n || s?.abbreviation === n);
          if (found !== undefined) return found?.value ?? found?.displayValue;
        }
        return undefined;
      };

      const rankRaw = Number(statVal(['rank', 'RK']));
      const played = Number(statVal(['gamesPlayed', 'GP']) ?? 0);
      const won = Number(statVal(['wins', 'W']) ?? 0);
      const drawn = Number(statVal(['ties', 'draws', 'D', 'T']) ?? 0);
      const lost = Number(statVal(['losses', 'L']) ?? 0);
      const gdNum = Number(statVal(['pointDifferential', 'GD']) ?? 0);
      const points = Number(statVal(['points', 'P', 'PTS']) ?? 0);

      return {
        rank: Number.isFinite(rankRaw) && rankRaw > 0 ? rankRaw : idx + 1,
        team: String(entry?.team?.shortDisplayName || entry?.team?.displayName || 'Team').trim(),
        shortName: String(entry?.team?.abbreviation || '').trim() || undefined,
        logo: String(entry?.team?.logos?.[0]?.href || '').trim() || undefined,
        played: Number.isFinite(played) ? played : 0,
        won: Number.isFinite(won) ? won : 0,
        drawn: Number.isFinite(drawn) ? drawn : 0,
        lost: Number.isFinite(lost) ? lost : 0,
        nrrOrGd: Number.isFinite(gdNum) ? (gdNum > 0 ? `+${gdNum}` : String(gdNum)) : '0',
        points: Number.isFinite(points) ? points : 0,
      };
    });

    if (rows.length > 0) {
      groups.push({ groupName, rows });
    }
  }

  return { seasonLabel, groups };
}

export async function fetchLeagueStandings(params: {
  leagueId: string;
  sport?: 'cricket' | 'football';
  sourceUrl?: string;
}): Promise<LeagueStandingsResponse> {
  const leagueId = String(params.leagueId || '').trim();
  const meta = POPULAR_LEAGUES_META.find((m) => m.id === leagueId);
  const sport = meta?.sport || params.sport || 'football';
  const leagueName = meta?.nameBn || leagueId;

  try {
    if (sport === 'cricket') {
      let series: { id: string; slug: string } | undefined;
      if (params.sourceUrl) {
        const m = params.sourceUrl.match(/cricket-series\/(\d+)\/([a-z0-9-]+)/i);
        if (m) series = { id: m[1], slug: m[2] };
      }
      if (!series && meta) {
        const discovered = await discoverLatestCricketSeriesByLeague();
        series = discovered.get(meta.id) || meta.fallbackSeries;
      }

      if (!series) {
        return {
          success: true,
          leagueId,
          leagueName,
          sport: 'cricket',
          groups: [],
          updatedAt: Date.now(),
        };
      }

      const res = await fetchWithTimeout(
        `https://www.cricbuzz.com/cricket-series/${series.id}/${series.slug}/points-table`,
        6500
      );
      const html = res && res.ok ? await res.text() : '';
      const groups = parseCricbuzzStandingsHtml(html);

      return {
        success: true,
        leagueId,
        leagueName,
        sport: 'cricket',
        seasonLabel: meta?.fallbackSeries?.seasonLabel || series.slug.replace(/-/g, ' '),
        groups,
        updatedAt: Date.now(),
      };
    }

    // Football standings
    const fsUrl =
      meta?.flashscoreUrl ||
      (params.sourceUrl && /flashscore\.com/i.test(params.sourceUrl)
        ? params.sourceUrl.includes('/fixtures')
          ? params.sourceUrl
          : `${params.sourceUrl.replace(/\/+$/, '')}/fixtures/`
        : undefined);

    if (fsUrl) {
      const res = await fetchWithTimeout(fsUrl, 6500);
      const html = res && res.ok ? await res.text() : '';
      return {
        success: true,
        leagueId,
        leagueName,
        sport: 'football',
        seasonLabel: `${meta?.code || 'BFL'} 2026-27`,
        groups: computeFlashscoreStandings(html),
        updatedAt: Date.now(),
      };
    }

    let espnSlug = meta?.espnLeagueSlug;
    if (!espnSlug && params.sourceUrl) {
      const espnMatch = params.sourceUrl.match(/espn\.com\/soccer\/(?:scoreboard\/_\/)?league\/([a-z0-9.]+)/i);
      if (espnMatch) espnSlug = espnMatch[1].toLowerCase();
      else if (/^[a-z]{2,6}\.\d+$|^uefa\.[a-z]+$|^fifa\.[a-z]+$/i.test(params.sourceUrl)) {
        espnSlug = params.sourceUrl.toLowerCase();
      }
    }

    if (!espnSlug) {
      return {
        success: true,
        leagueId,
        leagueName,
        sport: 'football',
        groups: [],
        updatedAt: Date.now(),
      };
    }

    const res = await fetchWithTimeout(
      `https://site.api.espn.com/apis/v2/sports/soccer/${espnSlug}/standings`,
      6500
    );
    if (!res || !res.ok) {
      return {
        success: true,
        leagueId,
        leagueName,
        sport: 'football',
        groups: [],
        updatedAt: Date.now(),
      };
    }

    const data = await res.json();
    const parsed = parseEspnStandings(data);
    return {
      success: true,
      leagueId,
      leagueName,
      sport: 'football',
      seasonLabel: parsed.seasonLabel,
      groups: parsed.groups,
      updatedAt: Date.now(),
    };
  } catch (err: any) {
    return {
      success: false,
      leagueId,
      leagueName,
      sport,
      groups: [],
      updatedAt: Date.now(),
      error: err?.message || 'Failed to fetch standings',
    };
  }
}
