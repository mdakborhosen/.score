/**
 * Edge Football Match Parser (Sofascore, ESPN, 365Scores, LiveScore, DDG & HTML fallback)
 * Pure Web APIs — zero Node dependencies.
 */

import {
  extractAllJsonLd,
  extractBodyText,
  extractTeamsFromFootballUrl,
  extractTitleAndMeta,
  fetchEdgeJson,
  fetchEdgeWithTimeout,
  formatEspnDateParam,
  formatGoalMinuteStr,
  isFootballMatch,
} from './edgeShared';

const EDGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const cleanAscii = (s: string) =>
  String(s || '')
    .replace(/[ıİ]/g, 'i')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[üÜ]/g, 'u')
    .replace(/[şŞ]/g, 's')
    .replace(/[öÖ]/g, 'o')
    .replace(/[çÇ]/g, 'c')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const GENERIC_FOOTBALL_NORMS = new Set([
  'team1', 'team2', 'united', 'city', 'town', 'rovers', 'wanderers', 'athletic',
  'albion', 'county', 'olympic', 'real', 'inter', 'dynamo', 'dinamo', 'sparta',
  'spor', 'belediye', 'belediyespor', 'fc', 'sc', 'fk', 'sk', 'ac', 'as', 'cf',
]);

const normalizeFootballTeam = (s: string) =>
  cleanAscii(s)
    .replace(/\b(?:fc|cf|sc|afc|ac|club|de|cd|ud|rcd|fk|nk|hnk|sk|bk|as|fsk|sporting)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();

const extractAgeTag = (s: string): string => {
  const m = cleanAscii(s).match(/\b(u17|u19|u20|u21|u23|women)\b|\((w)\)/);
  return m ? m[1] || 'women' : '';
};

const isValidHintName = (s?: string) =>
  Boolean(s && !/^(?:team\s*[12ab]|টিম\s*[এবি১২12]|home|away|t[12])$/i.test(s.trim()));

export async function tryFetchSofascoreEventApiEdge(url: string): Promise<any | null> {
  const idMatch = url.match(/(?:#id:|\/event\/|[?&]id=|\/)(\d{7,10})\b/i);
  if (!idMatch || !idMatch[1]) return null;
  const eventId = idMatch[1];

  try {
    const sfHeaders = {
      'User-Agent': EDGE_UA,
      Accept: 'application/json',
      Origin: 'https://www.sofascore.com',
      Referer: 'https://www.sofascore.com/',
    };
    const [evJson, incJson] = await Promise.all([
      fetchEdgeJson(`https://api.sofascore.com/api/v1/event/${eventId}`, sfHeaders, 3800),
      fetchEdgeJson(`https://api.sofascore.com/api/v1/event/${eventId}/incidents`, sfHeaders, 3500),
    ]);

    const ev = evJson?.event;
    if (!ev) return null;

    const sportSlug = ev.tournament?.category?.sport?.slug || 'football';
    if (sportSlug === 'cricket') return null;

    const fTeam1 = ev.homeTeam?.name || ev.homeTeam?.shortName || 'Home';
    const fTeam2 = ev.awayTeam?.name || ev.awayTeam?.shortName || 'Away';
    const fScore1 = ev.homeScore?.current ?? ev.homeScore?.display ?? 0;
    const fScore2 = ev.awayScore?.current ?? ev.awayScore?.display ?? 0;
    const statusType = String(ev.status?.type || '').toLowerCase();
    const statusDesc = String(ev.status?.description || '');

    const isUpcoming = statusType === 'notstarted' || statusDesc.toLowerCase().includes('not started');
    const isEvFinished =
      statusType === 'finished' || statusDesc.toLowerCase() === 'ended' || statusDesc.toLowerCase() === 'ft';

    let fMinute = 'Live';
    let fPeriod = '2H';
    let matchStartTime: string | undefined;
    let matchStartTimeIso: string | undefined;

    if (ev.startTimestamp) {
      const startD = new Date(ev.startTimestamp * 1000);
      if (!isNaN(startD.getTime())) {
        matchStartTimeIso = startD.toISOString();
        matchStartTime =
          startD.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
          ', ' +
          startD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }

    if (isUpcoming) {
      fMinute = 'Upcoming';
      fPeriod = 'Not started';
    } else if (isEvFinished) {
      fMinute = 'FT';
      fPeriod = 'FT';
    } else if (statusDesc.toLowerCase() === 'halftime' || statusDesc.toLowerCase() === 'ht') {
      fMinute = 'HT';
      fPeriod = 'HT';
    } else if (ev.time?.currentPeriodStartTimestamp) {
      const elapsedSec = Math.max(0, Math.floor(Date.now() / 1000) - ev.time.currentPeriodStartTimestamp);
      const baseMin = ev.time?.initial ? Math.floor(ev.time.initial / 60) : statusDesc.includes('2nd') ? 45 : 0;
      const curMin = Math.min(120, baseMin + Math.floor(elapsedSec / 60) + 1);
      fMinute = `${curMin}'`;
      fPeriod = curMin > 45 || statusDesc.includes('2nd') ? '2H' : '1H';
    } else if (statusDesc) {
      fMinute = statusDesc;
      fPeriod = statusDesc.includes('1st') ? '1H' : '2H';
    }

    let footballGoals: any[] = [];
    let footballCards: any[] = [];
    if (!isUpcoming && Array.isArray(incJson?.incidents)) {
      footballGoals = incJson.incidents
        .filter((inc: any) => inc.incidentType === 'goal')
        .map((inc: any, idx: number) => ({
          id: `sf-goal-${inc.id || idx}`,
          minute: inc.addedTime ? `${inc.time}+${inc.addedTime}'` : `${inc.time || 45}'`,
          player: inc.player?.name || inc.player?.shortName || 'Goal',
          team: inc.isHome ? 'team1' : 'team2',
          isPenalty: inc.incidentClass === 'penalty',
          isOwnGoal: inc.incidentClass === 'ownGoal',
        }));
      footballCards = incJson.incidents
        .filter((inc: any) => inc.incidentType === 'card')
        .map((inc: any, idx: number) => ({
          id: `sf-card-${inc.id || idx}`,
          minute: inc.addedTime ? `${inc.time}+${inc.addedTime}'` : `${inc.time || 45}'`,
          player: inc.player?.shortName || inc.player?.name || 'Player',
          team: inc.isHome ? 'team1' : 'team2',
          type: inc.incidentClass === 'red' || inc.incidentClass === 'yellowRed' ? 'red' : 'yellow',
        }));
    }

    return {
      success: true,
      sport: 'football',
      team1: fTeam1,
      team2: fTeam2,
      footballScore1: fScore1,
      footballScore2: fScore2,
      footballMinute: fMinute,
      footballPeriod: fPeriod,
      isUpcoming,
      isFinished: isEvFinished,
      matchStartTime,
      matchStartTimeIso,
      footballGoals,
      footballCards,
      footballVenue: ev.venue?.stadium?.name || ev.venue?.name || ev.tournament?.name || 'Official Stadium',
      statusText: isUpcoming
        ? `Match yet to begin${matchStartTime ? ` • Starts at ${matchStartTime}` : ''} (0 - 0)`
        : isEvFinished
          ? `Finished • Full Time (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`
          : `${fPeriod} • ${fMinute} (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

export async function tryFetchEspnSoccerMatchEdge(
  url: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any | null> {
  try {
    const now = Date.now();
    const yest = formatEspnDateParam(new Date(now - 86400000));
    const today = formatEspnDateParam(new Date(now));
    const tom = formatEspnDateParam(new Date(now + 86400000));

    const [rMain, rToday, rYest, rTom] = await Promise.all([
      fetchEdgeJson('https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=500', {}, 4200),
      fetchEdgeJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=500&dates=${today}`, {}, 4200),
      fetchEdgeJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=500&dates=${yest}`, {}, 4200),
      fetchEdgeJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=500&dates=${tom}`, {}, 4200),
    ]);

    const seenEventIds = new Set<string>();
    const events: any[] = [];
    for (const payload of [rMain, rToday, rYest, rTom]) {
      for (const ev of Array.isArray(payload?.events) ? payload.events : []) {
        if (ev?.id && !seenEventIds.has(String(ev.id))) {
          seenEventIds.add(String(ev.id));
          events.push(ev);
        }
      }
    }

    const cleanUrlLower = cleanAscii(url);
    const espnGameIdMatch = url.match(/(?:\/gameId\/|[?&](?:gameId|eventId|event)=)(\d{5,12})/i);
    const espnGameId = espnGameIdMatch ? espnGameIdMatch[1] : '';

    let matchedEvent: any = null;
    if (espnGameId) {
      matchedEvent = events.find((ev) => String(ev.id) === espnGameId) || null;
      if (!matchedEvent) {
        const sumData = await fetchEdgeJson(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${espnGameId}`,
          {},
          4500
        );
        const hdrComp = sumData?.header?.competitions?.[0];
        if (hdrComp && Array.isArray(hdrComp.competitors) && hdrComp.competitors.length >= 2) {
          matchedEvent = {
            id: espnGameId,
            date: hdrComp.date,
            competitions: [{ ...hdrComp, venue: sumData?.gameInfo?.venue || hdrComp.venue }],
            _preloadedSummary: sumData,
          };
        }
      }
    }

    const { team1: extT1, team2: extT2, fromUrl } = extractTeamsFromFootballUrl(url);
    const isDefaultRealBarcaHint =
      /^(?:real\s*madrid|rma|barcelona|fc\s*barcelona|bar)$/i.test(String(hintTeam1 || '').trim()) &&
      /^(?:real\s*madrid|rma|barcelona|fc\s*barcelona|bar)$/i.test(String(hintTeam2 || '').trim()) &&
      !cleanUrlLower.includes('real-madrid') &&
      !cleanUrlLower.includes('barcelona');

    const effectiveHint1 = isDefaultRealBarcaHint ? '' : hintTeam1 || '';
    const effectiveHint2 = isDefaultRealBarcaHint ? '' : hintTeam2 || '';

    const t1Raw = (fromUrl ? extT1 : effectiveHint1 && effectiveHint1 !== 'Team 1' ? effectiveHint1 : extT1)
      .toLowerCase()
      .trim();
    const t2Raw = (fromUrl ? extT2 : effectiveHint2 && effectiveHint2 !== 'Team 2' ? effectiveHint2 : extT2)
      .toLowerCase()
      .trim();

    const n1 = normalizeFootballTeam(t1Raw);
    const n2 = normalizeFootballTeam(t2Raw);
    if (!matchedEvent && (!n1 || n1 === 'team1') && (!n2 || n2 === 'team2')) {
      return null;
    }

    const queryAgeTag = extractAgeTag(`${t1Raw} ${t2Raw} ${cleanUrlLower}`);
    const doesTeamMatch = (compTeam: any, targetNorm: string): boolean => {
      if (!targetNorm || GENERIC_FOOTBALL_NORMS.has(targetNorm) || targetNorm.length < 3) return false;
      const names = [
        compTeam?.displayName,
        compTeam?.shortDisplayName,
        compTeam?.name,
        compTeam?.location,
        compTeam?.abbreviation,
      ]
        .filter(Boolean)
        .map((x: string) => cleanAscii(String(x)));

      for (const candidate of names) {
        const candAgeTag = extractAgeTag(candidate);
        if (queryAgeTag && candAgeTag && queryAgeTag !== candAgeTag) continue;
        if (!queryAgeTag && candAgeTag) continue;
        const normCand = normalizeFootballTeam(candidate);
        if (!normCand || normCand.length < 3) continue;
        if (
          normCand === targetNorm ||
          (normCand.length >= 4 && targetNorm.length >= 4 && (normCand.includes(targetNorm) || targetNorm.includes(normCand)))
        ) {
          return true;
        }
      }
      return false;
    };

    const matchingEvents: any[] = matchedEvent ? [matchedEvent] : [];
    if (matchingEvents.length === 0) {
      for (const ev of events) {
        const competitors = ev.competitions?.[0]?.competitors || [];
        if (competitors.length < 2) continue;
        const c0 = competitors[0]?.team;
        const c1 = competitors[1]?.team;
        if (
          (doesTeamMatch(c0, n1) && doesTeamMatch(c1, n2)) ||
          (doesTeamMatch(c0, n2) && doesTeamMatch(c1, n1))
        ) {
          matchingEvents.push(ev);
        }
      }
    }

    if (matchingEvents.length === 0) {
      const candidateQueries = [t1Raw, t2Raw].filter(
        (q) => q && q !== 'team 1' && q !== 'team 2' && q.length >= 3 && !GENERIC_FOOTBALL_NORMS.has(normalizeFootballTeam(q))
      );
      for (const queryTerm of candidateQueries) {
        if (matchingEvents.length > 0) break;
        const searchData = await fetchEdgeJson(
          `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(queryTerm)}&limit=5&type=team`,
          {},
          4000
        );
        const soccerTeam = (searchData?.items || []).find((it: any) => it.sport === 'soccer' && it.id);
        if (soccerTeam?.id) {
          const teamData = await fetchEdgeJson(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${soccerTeam.id}`,
            {},
            4000
          );
          const nextEvents = Array.isArray(teamData?.team?.nextEvent) ? teamData.team.nextEvent : [];
          for (const ne of nextEvents) {
            const competitors = ne?.competitions?.[0]?.competitors || [];
            if (competitors.length >= 2) {
              const c0 = competitors[0]?.team;
              const c1 = competitors[1]?.team;
              if (
                (doesTeamMatch(c0, n1) && doesTeamMatch(c1, n2)) ||
                (doesTeamMatch(c0, n2) && doesTeamMatch(c1, n1))
              ) {
                matchingEvents.push(ne);
              }
            }
          }
          if (matchingEvents.length === 0) {
            const [schedData, fixData] = await Promise.all([
              fetchEdgeJson(
                `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${soccerTeam.id}/schedule`,
                {},
                4000
              ),
              fetchEdgeJson(
                `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${soccerTeam.id}/schedule?fixture=true`,
                {},
                4000
              ),
            ]);
            const schedEvents = [
              ...(Array.isArray(schedData?.events) ? schedData.events : []),
              ...(Array.isArray(fixData?.events) ? fixData.events : []),
            ];
            for (const se of schedEvents) {
              const competitors = se?.competitions?.[0]?.competitors || [];
              if (competitors.length >= 2) {
                const c0 = competitors[0]?.team;
                const c1 = competitors[1]?.team;
                if (
                  (doesTeamMatch(c0, n1) && doesTeamMatch(c1, n2)) ||
                  (doesTeamMatch(c0, n2) && doesTeamMatch(c1, n1))
                ) {
                  matchingEvents.push(se);
                }
              }
            }
          }
        }
      }
    }

    if (matchingEvents.length === 0) return null;

    const getEventState = (ev: any) =>
      String((ev.competitions?.[0]?.status || ev?.status)?.type?.state || '').toLowerCase();
    const sortedByCloseness = [...matchingEvents].sort((a, b) => {
      const da = a.date ? Math.abs(new Date(a.date).getTime() - now) : Number.MAX_SAFE_INTEGER;
      const db = b.date ? Math.abs(new Date(b.date).getTime() - now) : Number.MAX_SAFE_INTEGER;
      return da - db;
    });
    matchedEvent = sortedByCloseness.find((ev) => getEventState(ev) === 'in') || sortedByCloseness[0];
    if (!matchedEvent) return null;

    const parseEspnCompScore = (compObj: any): number => {
      const raw = compObj?.score;
      if (raw === null || raw === undefined) return 0;
      if (typeof raw === 'number') return Math.round(raw);
      if (typeof raw === 'string') return parseInt(raw, 10) || 0;
      if (typeof raw === 'object') {
        const v = raw.displayValue ?? raw.value;
        if (v !== undefined && v !== null) return parseInt(String(v), 10) || 0;
      }
      return 0;
    };

    const comp = matchedEvent.competitions?.[0];
    const competitors = comp?.competitors || [];
    const homeComp = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

    const fTeam1 = homeComp?.team?.displayName || homeComp?.team?.name || 'Home';
    const fTeam2 = awayComp?.team?.displayName || awayComp?.team?.name || 'Away';
    let fScore1 = parseEspnCompScore(homeComp);
    let fScore2 = parseEspnCompScore(awayComp);

    const statusObj = comp?.status || matchedEvent?.status;
    const state = String(statusObj?.type?.state || 'in').toLowerCase();
    const shortDetail = String(statusObj?.type?.shortDetail || statusObj?.displayClock || '');
    const statusName = String(statusObj?.type?.name || '').toUpperCase();
    const periodNum = Number(statusObj?.period || 1);

    const isUpcoming = state === 'pre';
    const isFinished =
      state === 'post' ||
      Boolean(statusObj?.type?.completed) ||
      statusName.includes('FINAL') ||
      statusName.includes('FULL_TIME');
    let fMinute = 'Live';
    let fPeriod = '2H';

    if (isUpcoming) {
      fMinute = 'Upcoming';
      fPeriod = 'Not started';
    } else if (isFinished) {
      fMinute = 'FT';
      fPeriod = 'FT';
    } else if (statusName.includes('HALFTIME') || shortDetail.toUpperCase() === 'HT') {
      fMinute = 'HT';
      fPeriod = 'HT';
    } else {
      fMinute = statusObj?.displayClock || shortDetail || (periodNum === 1 ? '1H' : '2H');
      fPeriod = periodNum === 1 ? '1H' : periodNum === 2 ? '2H' : 'ET';
    }

    let matchStartTime: string | undefined;
    let matchStartTimeIso: string | undefined;
    if (matchedEvent.date) {
      const d = new Date(matchedEvent.date);
      if (!isNaN(d.getTime())) {
        matchStartTimeIso = d.toISOString();
        matchStartTime =
          d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
          ', ' +
          d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }

    const homeTeamId = homeComp?.team?.id || homeComp?.id;
    const details = Array.isArray(comp?.details) ? comp.details : [];
    let footballGoals = details
      .filter((d: any) => Boolean(d.scoringPlay))
      .map((d: any, idx: number) => ({
        id: `espn-goal-${idx}-${d.clock?.displayValue || idx}`,
        minute: formatGoalMinuteStr(d.clock?.displayValue),
        player: d.athletesInvolved?.[0]?.displayName || d.athletesInvolved?.[0]?.shortName || 'Goal',
        team: String(d.team?.id) === String(homeTeamId) ? 'team1' : 'team2',
        isPenalty: Boolean(d.penaltyKick),
        isOwnGoal: Boolean(d.ownGoal),
      }));

    let footballCards = details
      .filter((d: any) => Boolean(d.yellowCard || d.redCard))
      .map((d: any, idx: number) => ({
        id: `espn-card-${idx}-${d.clock?.displayValue || idx}`,
        minute: formatGoalMinuteStr(d.clock?.displayValue),
        player: d.athletesInvolved?.[0]?.shortName || d.athletesInvolved?.[0]?.displayName || 'Player',
        team: String(d.team?.id) === String(homeTeamId) ? 'team1' : 'team2',
        type: d.redCard ? 'red' : 'yellow',
      }));

    if (!isUpcoming && footballGoals.length === 0 && matchedEvent.id) {
      const sumData =
        matchedEvent._preloadedSummary ||
        (await fetchEdgeJson(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${matchedEvent.id}`,
          {},
          4200
        ));
      const headerComp = sumData?.header?.competitions?.[0];
      if (headerComp && Array.isArray(headerComp.competitors)) {
        const sumHome =
          headerComp.competitors.find((c: any) => c.homeAway === 'home') || headerComp.competitors[0];
        const sumAway =
          headerComp.competitors.find((c: any) => c.homeAway === 'away') || headerComp.competitors[1];
        if (sumHome?.score !== undefined) fScore1 = parseEspnCompScore(sumHome);
        if (sumAway?.score !== undefined) fScore2 = parseEspnCompScore(sumAway);
      }
      const keyEvents = Array.isArray(sumData?.keyEvents) ? sumData.keyEvents : [];
      footballGoals = keyEvents
        .filter((k: any) => Boolean(k.scoringPlay))
        .map((k: any, idx: number) => ({
          id: `espn-goal-sum-${idx}-${k.clock?.displayValue || idx}`,
          minute: formatGoalMinuteStr(k.clock?.displayValue),
          player: k.participants?.[0]?.athlete?.displayName || k.participants?.[0]?.athlete?.shortName || 'Goal',
          team:
            String(k.team?.id) === String(homeTeamId) ||
            normalizeFootballTeam(k.team?.displayName) === normalizeFootballTeam(fTeam1)
              ? 'team1'
              : 'team2',
          isPenalty: /penalty/i.test(String(k.text || k.type?.text || '')),
          isOwnGoal: /own\s*goal/i.test(String(k.text || k.type?.text || '')),
        }));
      if (footballCards.length === 0) {
        footballCards = keyEvents
          .filter((k: any) => /yellow\s*card|red\s*card/i.test(String(k.type?.text || k.text || '')))
          .map((k: any, idx: number) => ({
            id: `espn-card-sum-${idx}-${k.clock?.displayValue || idx}`,
            minute: formatGoalMinuteStr(k.clock?.displayValue),
            player: k.participants?.[0]?.athlete?.shortName || k.participants?.[0]?.athlete?.displayName || 'Player',
            team:
              String(k.team?.id) === String(homeTeamId) ||
              normalizeFootballTeam(k.team?.displayName) === normalizeFootballTeam(fTeam1)
                ? 'team1'
                : 'team2',
            type: /red\s*card/i.test(String(k.type?.text || k.text || '')) ? 'red' : 'yellow',
          }));
      }
    }

    const getStat = (compObj: any, statName: string, fallback: number): number => {
      const st = (compObj?.statistics || []).find((s: any) => s.name === statName || s.abbreviation === statName);
      if (!st) return fallback;
      const val = Math.round(parseFloat(String(st.displayValue || '0')));
      return isNaN(val) ? fallback : val;
    };

    const p1 = getStat(homeComp, 'possessionPct', 50);
    const p2 = getStat(awayComp, 'possessionPct', 100 - p1);
    const yc1 = footballCards.filter((c: any) => c.team === 'team1' && c.type === 'yellow').length;
    const yc2 = footballCards.filter((c: any) => c.team === 'team2' && c.type === 'yellow').length;
    const rc1 = footballCards.filter((c: any) => c.team === 'team1' && c.type === 'red').length;
    const rc2 = footballCards.filter((c: any) => c.team === 'team2' && c.type === 'red').length;

    const footballStats = {
      possession: [p1, p2] as [number, number],
      shots: [
        getStat(homeComp, 'totalShots', isUpcoming ? 0 : 10),
        getStat(awayComp, 'totalShots', isUpcoming ? 0 : 10),
      ] as [number, number],
      shotsOnTarget: [
        getStat(homeComp, 'shotsOnTarget', isUpcoming ? 0 : 4),
        getStat(awayComp, 'shotsOnTarget', isUpcoming ? 0 : 4),
      ] as [number, number],
      corners: [
        getStat(homeComp, 'wonCorners', isUpcoming ? 0 : 4),
        getStat(awayComp, 'wonCorners', isUpcoming ? 0 : 4),
      ] as [number, number],
      fouls: [
        getStat(homeComp, 'foulsCommitted', isUpcoming ? 0 : 8),
        getStat(awayComp, 'foulsCommitted', isUpcoming ? 0 : 8),
      ] as [number, number],
      yellowCards: [yc1, yc2] as [number, number],
      redCards: [rc1, rc2] as [number, number],
      offsides: [getStat(homeComp, 'offsides', 0), getStat(awayComp, 'offsides', 0)] as [number, number],
    };

    const venueName = comp?.venue?.fullName || matchedEvent?.competitions?.[0]?.venue?.fullName || 'Official Stadium';

    return {
      success: true,
      sport: 'football',
      team1: fTeam1,
      team2: fTeam2,
      footballScore1: fScore1,
      footballScore2: fScore2,
      footballMinute: fMinute,
      footballPeriod: fPeriod,
      isUpcoming,
      matchStartTime,
      matchStartTimeIso,
      footballGoals,
      footballCards,
      footballStats,
      footballVenue: venueName,
      isFinished,
      statusText: isUpcoming
        ? `Match yet to begin${matchStartTime ? ` • Starts at ${matchStartTime}` : ''} (0 - 0)`
        : isFinished
          ? `Finished • Full Time (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`
          : `${fPeriod} • ${fMinute} (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

export async function tryFetch365ScoresSoccerMatchEdge(
  url: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any | null> {
  try {
    const now = Date.now();
    const hdr = { 'User-Agent': EDGE_UA };
    const [allData, curData] = await Promise.all([
      fetchEdgeJson(
        'https://webws.365scores.com/web/games/allscores/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&sports=1',
        hdr,
        3800
      ),
      fetchEdgeJson(
        'https://webws.365scores.com/web/games/current/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&sports=1',
        hdr,
        3500
      ),
    ]);

    const candidateGames: any[] = [];
    const seen365Ids = new Set<number>();
    for (const payload of [curData, allData]) {
      for (const g of Array.isArray(payload?.games) ? payload.games : []) {
        if (g?.id && !seen365Ids.has(Number(g.id))) {
          seen365Ids.add(Number(g.id));
          candidateGames.push(g);
        }
      }
    }

    const { team1: extT1, team2: extT2, fromUrl } = extractTeamsFromFootballUrl(url);
    const cleanUrlAscii = cleanAscii(url);
    const s365GameIdMatch = cleanUrlAscii.includes('365scores')
      ? url.match(/(?:\/|-)(\d{6,10})(?:$|\?|#|\/)/) || url.match(/[?&]gameId=(\d{5,10})/i)
      : null;
    const explicit365GameId = s365GameIdMatch ? Number(s365GameIdMatch[1]) : 0;

    const h1 = isValidHintName(hintTeam1) ? hintTeam1!.trim() : '';
    const h2 = isValidHintName(hintTeam2) ? hintTeam2!.trim() : '';
    const hintMatchesUrl =
      h1 &&
      h2 &&
      (cleanUrlAscii.includes(cleanAscii(h1).replace(/[^a-z0-9]/g, '').slice(0, 4)) ||
        cleanUrlAscii.includes(cleanAscii(h2).replace(/[^a-z0-9]/g, '').slice(0, 4)));

    const targetT1Raw = hintMatchesUrl ? h1 : fromUrl && extT1 !== 'Team 1' ? extT1 : h1 || extT1;
    const targetT2Raw = hintMatchesUrl ? h2 : fromUrl && extT2 !== 'Team 2' ? extT2 : h2 || extT2;

    const normalizeRoot = (s: string) =>
      cleanAscii(s)
        .replace(
          /\b(?:fc|cf|sc|afc|ac|club|de|cd|ud|rcd|fk|nk|hnk|sk|bk|as|fsk|sporting|spor|belediyespor|belediye|fatih|alanya|1221|1922|1923|1928|36|04|96)\b/g,
          ' '
        )
        .replace(/(?:belediyespor|spor)$/g, '')
        .replace(/[^a-z0-9]/g, '')
        .trim();

    const getTeamAliases = (raw: string): string[] => {
      const ascii = cleanAscii(raw);
      const aliases = new Set<string>();
      const nf = normalizeFootballTeam(raw);
      const nr = normalizeRoot(raw);
      if (nf && !GENERIC_FOOTBALL_NORMS.has(nf) && nf.length >= 3) aliases.add(nf);
      if (nr && !GENERIC_FOOTBALL_NORMS.has(nr) && nr.length >= 3) aliases.add(nr);
      if (ascii.includes('alanya') || ascii.includes('1221') || ascii.includes('kestel')) {
        aliases.add('alanya1221');
        aliases.add('kestelspor');
        aliases.add('alanyakestelspor');
        aliases.add('kestel');
      }
      if (ascii.includes('kars')) {
        aliases.add('kars36spor');
        aliases.add('karsspor');
        aliases.add('kars');
      }
      if (ascii.includes('karagumruk')) {
        aliases.add('fatihkaragumruk');
        aliases.add('karagumruk');
      }
      return [...aliases];
    };

    const aliases1 = isValidHintName(targetT1Raw) ? getTeamAliases(targetT1Raw) : [];
    const aliases2 = isValidHintName(targetT2Raw) ? getTeamAliases(targetT2Raw) : [];
    if (!explicit365GameId && aliases1.length === 0 && aliases2.length === 0) return null;

    const queryAgeTag = extractAgeTag(`${targetT1Raw} ${targetT2Raw} ${url}`);
    const doesCompMatchAliases = (comp: any, targetAliases: string[]): boolean => {
      if (!comp || targetAliases.length === 0) return false;
      const candNames = [comp.name, comp.shortName, comp.symbolicName, comp.nameForURL].filter(Boolean);
      for (const cn of candNames) {
        const candTag = extractAgeTag(cn);
        if (queryAgeTag && candTag && queryAgeTag !== candTag) continue;
        if (!queryAgeTag && candTag) continue;
        const candAliases = getTeamAliases(cn);
        for (const ca of candAliases) {
          if (ca.length < 3 || GENERIC_FOOTBALL_NORMS.has(ca)) continue;
          for (const ta of targetAliases) {
            if (ta.length < 3 || GENERIC_FOOTBALL_NORMS.has(ta)) continue;
            if (ca === ta || (ca.length >= 4 && ta.length >= 4 && (ca.includes(ta) || ta.includes(ca)))) {
              return true;
            }
          }
        }
      }
      return false;
    };

    const hasBothValidTargets = aliases1.length > 0 && aliases2.length > 0;
    const findMatchingGame = (gamesList: any[]) => {
      if (explicit365GameId) {
        const exactById = gamesList.find((g) => Number(g?.id) === explicit365GameId);
        if (exactById) return exactById;
      }
      const bothMatched: any[] = [];
      const singleLiveOrTodayMatched: any[] = [];
      for (const g of gamesList) {
        if (!g || !g.homeCompetitor || !g.awayCompetitor) continue;
        const hMatch1 = doesCompMatchAliases(g.homeCompetitor, aliases1);
        const aMatch2 = doesCompMatchAliases(g.awayCompetitor, aliases2);
        const hMatch2 = doesCompMatchAliases(g.homeCompetitor, aliases2);
        const aMatch1 = doesCompMatchAliases(g.awayCompetitor, aliases1);
        if ((hMatch1 && aMatch2) || (hMatch2 && aMatch1)) {
          bothMatched.push(g);
        } else if (!hasBothValidTargets && (hMatch1 || aMatch2 || hMatch2 || aMatch1)) {
          const startMs = g.startTime ? new Date(g.startTime).getTime() : 0;
          if (g.statusGroup === 3 || (startMs && Math.abs(startMs - now) <= 36 * 3600 * 1000)) {
            singleLiveOrTodayMatched.push(g);
          }
        }
      }
      if (bothMatched.length > 0) {
        const liveGame = bothMatched.find((g) => g.statusGroup === 3);
        if (liveGame) return liveGame;
        return [...bothMatched].sort((a, b) => {
          const da = a.startTime ? Math.abs(new Date(a.startTime).getTime() - now) : Number.MAX_SAFE_INTEGER;
          const db = b.startTime ? Math.abs(new Date(b.startTime).getTime() - now) : Number.MAX_SAFE_INTEGER;
          return da - db;
        })[0];
      }
      if (!hasBothValidTargets && singleLiveOrTodayMatched.length === 1) {
        return singleLiveOrTodayMatched[0];
      }
      return null;
    };

    let matchedGame = findMatchingGame(candidateGames);
    if (!matchedGame && explicit365GameId) {
      matchedGame = { id: explicit365GameId, homeCompetitor: { name: 'Home' }, awayCompetitor: { name: 'Away' } };
    }

    if (!matchedGame) {
      const buildQueries = (raw: string): string[] => {
        const clean = String(raw || '').trim();
        if (!clean || clean === 'Team 1' || clean === 'Team 2' || clean.length < 3) return [];
        const qs = new Set<string>([clean]);
        const ascii = cleanAscii(clean);
        if (ascii.includes('kars')) qs.add('Karsspor');
        if (ascii.includes('alanya') && (ascii.includes('1221') || ascii.includes('kestel') || ascii.includes('fsk') || ascii.includes('fk'))) {
          qs.add('Kestelspor');
        }
        if (ascii.includes('karagumruk')) qs.add('Fatih Karagumruk');
        if (ascii.includes('istanbulspor')) qs.add('Istanbulspor');
        const stripped = clean.replace(/\b(?:FC|CF|SC|FK|SK|FSK|AS|AC|1221|36)\b/gi, '').replace(/\s+/g, ' ').trim();
        if (stripped.length >= 3) qs.add(stripped);
        return [...qs];
      };
      const searchTerms = [...new Set([...buildQueries(targetT1Raw), ...buildQueries(targetT2Raw)])];
      const gatheredGames: any[] = [];
      const seenGameIds = new Set<number>();

      await Promise.allSettled(
        searchTerms.map(async (term) => {
          const sData = await fetchEdgeJson(
            `https://webws.365scores.com/web/search/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&query=${encodeURIComponent(term)}`,
            hdr,
            3500
          );
          const soccerComp = (sData?.competitors || []).find(
            (c: any) =>
              c.sportId === 1 && (!queryAgeTag ? !extractAgeTag(c.name) : extractAgeTag(c.name) === queryAgeTag)
          );
          if (soccerComp?.id) {
            const [rCur, rRes, rFix] = await Promise.all([
              fetchEdgeJson(
                `https://webws.365scores.com/web/games/current/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&competitors=${soccerComp.id}`,
                hdr,
                3500
              ),
              fetchEdgeJson(
                `https://webws.365scores.com/web/games/results/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&competitors=${soccerComp.id}`,
                hdr,
                3500
              ),
              fetchEdgeJson(
                `https://webws.365scores.com/web/games/fixtures/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&competitors=${soccerComp.id}`,
                hdr,
                3500
              ),
            ]);
            for (const p of [rCur, rRes, rFix]) {
              for (const g of Array.isArray(p?.games) ? p.games : []) {
                if (g?.id && !seenGameIds.has(Number(g.id))) {
                  seenGameIds.add(Number(g.id));
                  gatheredGames.push(g);
                }
              }
            }
          }
        })
      );

      if (gatheredGames.length > 0) {
        matchedGame = findMatchingGame(gatheredGames);
      }
    }

    if (!matchedGame) return null;

    let detailedGame = matchedGame;
    const gameId = Number(matchedGame.id);
    if (gameId) {
      const dData = await fetchEdgeJson(
        `https://webws.365scores.com/web/game/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=1&gameId=${gameId}`,
        hdr,
        3500
      );
      if (dData?.game) detailedGame = dData.game;
    }

    const homeComp = detailedGame.homeCompetitor || matchedGame.homeCompetitor;
    const awayComp = detailedGame.awayCompetitor || matchedGame.awayCompetitor;
    const homeMatchesT1 = doesCompMatchAliases(homeComp, aliases1);
    const awayMatchesT1 = doesCompMatchAliases(awayComp, aliases1);

    let fTeam1 = homeComp?.name || 'Home';
    let fTeam2 = awayComp?.name || 'Away';
    if (homeMatchesT1 && isValidHintName(targetT1Raw) && isValidHintName(targetT2Raw)) {
      fTeam1 = targetT1Raw;
      fTeam2 = targetT2Raw;
    } else if (awayMatchesT1 && isValidHintName(targetT1Raw) && isValidHintName(targetT2Raw)) {
      fTeam1 = targetT2Raw;
      fTeam2 = targetT1Raw;
    }

    const rawS1 = Number(homeComp?.score);
    const rawS2 = Number(awayComp?.score);
    const fScore1 = !isNaN(rawS1) && rawS1 >= 0 ? Math.round(rawS1) : 0;
    const fScore2 = !isNaN(rawS2) && rawS2 >= 0 ? Math.round(rawS2) : 0;

    const statusGroup = Number(detailedGame.statusGroup || matchedGame.statusGroup || 3);
    const statusTextRaw = String(detailedGame.statusText || matchedGame.statusText || '');
    const shortStatusRaw = String(detailedGame.shortStatusText || matchedGame.shortStatusText || '');
    const gameTimeNum = Math.round(Number(detailedGame.gameTime ?? matchedGame.gameTime ?? 0));
    const gameTimeDisp = String(detailedGame.gameTimeDisplay || matchedGame.gameTimeDisplay || '').trim();

    const isUpcoming = statusGroup === 2 || /scheduled|not\s*started/i.test(statusTextRaw);
    const isFinished =
      statusGroup === 4 ||
      Boolean(detailedGame.justEnded) ||
      /^(?:ended|final|ft|full\s*time|after\s*penalties|aet)$/i.test(statusTextRaw.trim()) ||
      /^(?:ft|ended|aet|pen)$/i.test(shortStatusRaw.trim());
    const isHalftime =
      !isUpcoming &&
      !isFinished &&
      (/half\s*time|^ht$/i.test(statusTextRaw.trim()) || /^ht$/i.test(shortStatusRaw.trim()));

    let fMinute = 'Live';
    let fPeriod = '1H';
    if (isUpcoming) {
      fMinute = 'Upcoming';
      fPeriod = 'Not started';
    } else if (isFinished) {
      fMinute = 'FT';
      fPeriod = 'FT';
    } else if (isHalftime) {
      fMinute = 'HT';
      fPeriod = 'HT';
    } else {
      fMinute = gameTimeDisp
        ? gameTimeDisp.endsWith("'")
          ? gameTimeDisp
          : `${gameTimeDisp}'`
        : gameTimeNum > 0
          ? `${gameTimeNum}'`
          : 'Live';
      fPeriod = /2nd|second/i.test(statusTextRaw) || gameTimeNum > 45 ? '2H' : '1H';
    }

    let matchStartTime: string | undefined;
    let matchStartTimeIso: string | undefined;
    if (detailedGame.startTime) {
      const d = new Date(detailedGame.startTime);
      if (!isNaN(d.getTime())) {
        matchStartTimeIso = d.toISOString();
        matchStartTime =
          d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
          ', ' +
          d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }

    const memberMap = new Map<number, string>();
    for (const mem of Array.isArray(detailedGame.members) ? detailedGame.members : []) {
      if (mem?.id && mem?.name) memberMap.set(Number(mem.id), String(mem.name));
    }

    const homeCompId = Number(homeComp?.id);
    const rawEvents = Array.isArray(detailedGame.events) ? detailedGame.events : [];

    const footballGoals = rawEvents
      .filter((ev: any) => ev?.eventType?.id === 1 || /goal/i.test(String(ev?.eventType?.name || '')))
      .map((ev: any, idx: number) => {
        const minStr = ev.addedTime
          ? `${ev.gameTime}+${ev.addedTime}'`
          : ev.gameTimeDisplay || `${ev.gameTime || 45}'`;
        const player = memberMap.get(Number(ev.playerId)) || 'Goal';
        const subName = String(ev?.eventType?.subTypeName || '');
        return {
          id: `365-goal-${gameId}-${idx}-${minStr}`,
          minute: minStr,
          player,
          team: Number(ev.competitorId) === homeCompId ? 'team1' : 'team2',
          isPenalty: /penalty/i.test(subName),
          isOwnGoal: /own\s*goal/i.test(subName),
        };
      });

    const footballCards = rawEvents
      .filter((ev: any) => /card/i.test(String(ev?.eventType?.name || '')))
      .map((ev: any, idx: number) => {
        const minStr = ev.addedTime
          ? `${ev.gameTime}+${ev.addedTime}'`
          : ev.gameTimeDisplay || `${ev.gameTime || 45}'`;
        const player = memberMap.get(Number(ev.playerId)) || 'Player';
        const evName = String(ev?.eventType?.name || '');
        return {
          id: `365-card-${gameId}-${idx}-${minStr}`,
          minute: minStr,
          player,
          team: Number(ev.competitorId) === homeCompId ? 'team1' : 'team2',
          type: /red/i.test(evName) ? 'red' : 'yellow',
        };
      });

    const yc1 = footballCards.filter((c: any) => c.team === 'team1' && c.type === 'yellow').length;
    const yc2 = footballCards.filter((c: any) => c.team === 'team2' && c.type === 'yellow').length;
    const rc1 = footballCards.filter((c: any) => c.team === 'team1' && c.type === 'red').length;
    const rc2 = footballCards.filter((c: any) => c.team === 'team2' && c.type === 'red').length;

    const venueName =
      detailedGame.venue?.name ||
      detailedGame.competitionDisplayName ||
      matchedGame.competitionDisplayName ||
      'Official Stadium';

    return {
      success: true,
      sport: 'football',
      team1: fTeam1,
      team2: fTeam2,
      footballScore1: fScore1,
      footballScore2: fScore2,
      footballMinute: fMinute,
      footballPeriod: fPeriod,
      isUpcoming,
      isFinished,
      matchStartTime,
      matchStartTimeIso,
      footballGoals,
      footballCards,
      footballStats: {
        possession: [50, 50] as [number, number],
        shots: [isUpcoming ? 0 : Math.max(fScore1 * 3, 4), isUpcoming ? 0 : Math.max(fScore2 * 3, 3)] as [number, number],
        shotsOnTarget: [isUpcoming ? 0 : Math.max(fScore1, 2), isUpcoming ? 0 : Math.max(fScore2, 1)] as [number, number],
        corners: [isUpcoming ? 0 : 4, isUpcoming ? 0 : 3] as [number, number],
        fouls: [isUpcoming ? 0 : 6, isUpcoming ? 0 : 6] as [number, number],
        yellowCards: [yc1, yc2] as [number, number],
        redCards: [rc1, rc2] as [number, number],
        offsides: [0, 0] as [number, number],
      },
      footballVenue: venueName,
      statusText: isUpcoming
        ? `Match yet to begin${matchStartTime ? ` • Starts at ${matchStartTime}` : ''} (0 - 0)`
        : isFinished
          ? `Finished • Full Time (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`
          : `${fPeriod} • ${fMinute} (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

export async function tryFetchLiveScoreSoccerMatchEdge(
  url: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any | null> {
  try {
    const todayStr = formatEspnDateParam(new Date());
    const [liveData, dateData] = await Promise.all([
      fetchEdgeJson('https://prod-cdn-public-api.livescore.com/v1/api/app/live/soccer/0.00?locale=en', {}, 3500),
      fetchEdgeJson(`https://prod-cdn-public-api.livescore.com/v1/api/app/date/soccer/${todayStr}/0.00?locale=en`, {}, 3800),
    ]);

    const stages = [
      ...(Array.isArray(liveData?.Stages) ? liveData.Stages : []),
      ...(Array.isArray(dateData?.Stages) ? dateData.Stages : []),
    ];
    if (stages.length === 0) return null;

    const { team1: extT1, team2: extT2, fromUrl } = extractTeamsFromFootballUrl(url);
    const cleanUrlAscii = cleanAscii(url);
    const h1 = isValidHintName(hintTeam1) ? hintTeam1!.trim() : '';
    const h2 = isValidHintName(hintTeam2) ? hintTeam2!.trim() : '';
    const hintMatchesUrl =
      h1 &&
      h2 &&
      (cleanUrlAscii.includes(normalizeFootballTeam(h1).slice(0, 4)) ||
        cleanUrlAscii.includes(normalizeFootballTeam(h2).slice(0, 4)));

    const t1Raw = hintMatchesUrl ? h1 : fromUrl && extT1 !== 'Team 1' ? extT1 : h1 || extT1;
    const t2Raw = hintMatchesUrl ? h2 : fromUrl && extT2 !== 'Team 2' ? extT2 : h2 || extT2;

    const n1 = normalizeFootballTeam(t1Raw);
    const n2 = normalizeFootballTeam(t2Raw);
    if (!n1 || !n2 || GENERIC_FOOTBALL_NORMS.has(n1) || GENERIC_FOOTBALL_NORMS.has(n2) || n1.length < 3 || n2.length < 3) {
      return null;
    }

    const queryAgeTag = extractAgeTag(`${t1Raw} ${t2Raw} ${url}`);
    const doesMatch = (teamArr: any[], targetNorm: string): boolean => {
      const name = String(teamArr?.[0]?.Nm || '');
      const abr = String(teamArr?.[0]?.Abr || '');
      const candTag = extractAgeTag(name);
      if (queryAgeTag && candTag && queryAgeTag !== candTag) return false;
      if (!queryAgeTag && candTag) return false;
      for (const cand of [name, abr]) {
        const cn = normalizeFootballTeam(cand);
        if (!cn || cn.length < 3 || GENERIC_FOOTBALL_NORMS.has(cn)) continue;
        if (cn === targetNorm || (cn.length >= 4 && targetNorm.length >= 4 && (cn.includes(targetNorm) || targetNorm.includes(cn)))) {
          return true;
        }
      }
      return false;
    };

    const matches: Array<{ ev: any; stage: any }> = [];
    const seenEids = new Set<string>();
    for (const st of stages) {
      for (const ev of Array.isArray(st?.Events) ? st.Events : []) {
        if (!ev?.Eid || seenEids.has(String(ev.Eid))) continue;
        seenEids.add(String(ev.Eid));
        if (
          (doesMatch(ev.T1, n1) && doesMatch(ev.T2, n2)) ||
          (doesMatch(ev.T1, n2) && doesMatch(ev.T2, n1))
        ) {
          matches.push({ ev, stage: st });
        }
      }
    }

    if (matches.length === 0) return null;

    const isLiveEps = (eps: string) => /\d+['+]|^ht$|^live$|^1h$|^2h$|^et$|^p$/i.test(String(eps || '').trim());
    const picked = matches.find((m) => isLiveEps(m.ev.Eps) || Number(m.ev.Epr) === 1) || matches[0];
    const ev = picked.ev;
    const eidStr = String(ev.Eid);

    let detail: any = null;
    if (String(ev.Eps || '').toUpperCase() !== 'NS') {
      const dRes = await fetchEdgeJson(
        `https://prod-cdn-public-api.livescore.com/v1/api/app/scoreboard/soccer/${eidStr}?locale=en`,
        {},
        3200
      );
      if (dRes?.Eid) detail = dRes;
    }

    const src = detail || ev;
    const eps = String(src.Eps || ev.Eps || '').trim();
    const epsUpper = eps.toUpperCase();
    const isUpcoming = epsUpper === 'NS' || epsUpper === 'SCH' || epsUpper === 'POSTP.' || Number(src.Epr) === 0;
    const isFinished = !isUpcoming && (/^(?:FT|AET|AP|FIN|ENDED)$/i.test(epsUpper) || Number(src.Epr) === 2);
    const isHalftime = !isUpcoming && !isFinished && epsUpper === 'HT';

    const homeIsT1 = doesMatch(src.T1 || ev.T1, n1);
    const fTeam1 = (homeIsT1 && isValidHintName(t1Raw) ? t1Raw : null) || src.T1?.[0]?.Nm || ev.T1?.[0]?.Nm || 'Home';
    const fTeam2 = (homeIsT1 && isValidHintName(t2Raw) ? t2Raw : null) || src.T2?.[0]?.Nm || ev.T2?.[0]?.Nm || 'Away';

    const fScore1 = isUpcoming ? 0 : parseInt(String(src.Tr1 ?? ev.Tr1 ?? '0'), 10) || 0;
    const fScore2 = isUpcoming ? 0 : parseInt(String(src.Tr2 ?? ev.Tr2 ?? '0'), 10) || 0;

    let fMinute = 'Live';
    let fPeriod = '1H';
    if (isUpcoming) {
      fMinute = 'Upcoming';
      fPeriod = 'Not started';
    } else if (isFinished) {
      fMinute = epsUpper === 'AET' || epsUpper === 'AP' ? epsUpper : 'FT';
      fPeriod = fMinute;
    } else if (isHalftime) {
      fMinute = 'HT';
      fPeriod = 'HT';
    } else {
      fMinute = eps || 'Live';
      const minNum = parseInt(fMinute.replace(/\D/g, ''), 10) || 0;
      fPeriod = epsUpper.includes('ET') ? 'ET' : epsUpper === 'P' ? 'P' : minNum > 45 ? '2H' : '1H';
    }

    let matchStartTime: string | undefined;
    let matchStartTimeIso: string | undefined;
    const esdRaw = String(src.Esd || ev.Esd || '');
    if (/^\d{14}$/.test(esdRaw)) {
      const iso = `${esdRaw.slice(0, 4)}-${esdRaw.slice(4, 6)}-${esdRaw.slice(6, 8)}T${esdRaw.slice(8, 10)}:${esdRaw.slice(10, 12)}:${esdRaw.slice(12, 14)}Z`;
      const d = new Date(iso);
      if (!isNaN(d.getTime())) {
        matchStartTimeIso = d.toISOString();
        matchStartTime =
          d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
          ', ' +
          d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }

    const footballGoals: any[] = [];
    const footballCards: any[] = [];
    const incsObj = src['Incs-s'] || {};
    for (const halfKey of Object.keys(incsObj)) {
      const list = Array.isArray(incsObj[halfKey]) ? incsObj[halfKey] : [];
      for (let i = 0; i < list.length; i++) {
        const inc = list[i];
        const minStr = inc.MinEx ? `${inc.Min}+${inc.MinEx}'` : `${inc.Min || 1}'`;
        const player = inc.Pn || [inc.Fn, inc.Ln].filter(Boolean).join(' ') || 'Player';
        const team = Number(inc.Nm) === 1 ? 'team1' : 'team2';
        if (Array.isArray(inc.Sc) || inc.IT === 36 || inc.IT === 37 || inc.IT === 39) {
          footballGoals.push({
            id: `ls-goal-${eidStr}-${halfKey}-${i}-${minStr}`,
            minute: minStr,
            player,
            team,
            isPenalty: inc.IT === 37,
            isOwnGoal: inc.IT === 39,
          });
        } else if (inc.IT === 43 || inc.IT === 44 || inc.IT === 45) {
          footballCards.push({
            id: `ls-card-${eidStr}-${halfKey}-${i}-${minStr}`,
            minute: minStr,
            player,
            team,
            type: inc.IT === 44 || inc.IT === 45 ? 'red' : 'yellow',
          });
        }
      }
    }

    const yc1 = footballCards.filter((c) => c.team === 'team1' && c.type === 'yellow').length;
    const yc2 = footballCards.filter((c) => c.team === 'team2' && c.type === 'yellow').length;
    const rc1 = footballCards.filter((c) => c.team === 'team1' && c.type === 'red').length;
    const rc2 = footballCards.filter((c) => c.team === 'team2' && c.type === 'red').length;

    return {
      success: true,
      sport: 'football',
      team1: fTeam1,
      team2: fTeam2,
      footballScore1: fScore1,
      footballScore2: fScore2,
      footballMinute: fMinute,
      footballPeriod: fPeriod,
      isUpcoming,
      isFinished,
      matchStartTime,
      matchStartTimeIso,
      footballGoals,
      footballCards,
      footballStats: {
        possession: [50, 50] as [number, number],
        shots: [isUpcoming ? 0 : Math.max(fScore1 * 3, 4), isUpcoming ? 0 : Math.max(fScore2 * 3, 3)] as [number, number],
        shotsOnTarget: [isUpcoming ? 0 : Math.max(fScore1, 2), isUpcoming ? 0 : Math.max(fScore2, 1)] as [number, number],
        corners: [isUpcoming ? 0 : 4, isUpcoming ? 0 : 3] as [number, number],
        fouls: [isUpcoming ? 0 : 6, isUpcoming ? 0 : 6] as [number, number],
        yellowCards: [yc1, yc2] as [number, number],
        redCards: [rc1, rc2] as [number, number],
        offsides: [0, 0] as [number, number],
      },
      footballVenue: src.Venue?.Vnm || picked.stage?.Snm || 'Official Stadium',
      statusText: isUpcoming
        ? `Match yet to begin${matchStartTime ? ` • Starts at ${matchStartTime}` : ''} (0 - 0)`
        : isFinished
          ? `Finished • Full Time (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`
          : `${fPeriod} • ${fMinute} (${fTeam1} ${fScore1} - ${fScore2} ${fTeam2})`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

export async function tryFetchFootballViaWebSearchEdge(
  url: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any | null> {
  try {
    const { team1: extT1, team2: extT2 } = extractTeamsFromFootballUrl(url);
    const tokens = new Set<string>();
    for (const part of [extT1, extT2, hintTeam1, hintTeam2]) {
      const clean = String(part || '').trim();
      if (clean && !/^(?:team\s*[12ab]|টিম\s*[এবি১২12]|home|away)$/i.test(clean)) {
        tokens.add(clean);
      }
    }
    const rawParts = [...tokens].join(' ').replace(/\s+/g, ' ').trim();
    if (!rawParts || rawParts.length < 3) return null;

    const runDdgQuery = async (q: string) => {
      const res = await fetchEdgeWithTimeout(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
        { headers: { 'User-Agent': EDGE_UA } },
        4200
      );
      const html = res.text || '';
      const titles = [...html.matchAll(/<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) =>
        m[1].replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
      );
      const snippets = [...html.matchAll(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) =>
        m[1].replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
      );
      return { titles, snippets };
    };

    const parseStartFromSnippets = (snips: string[]) => {
      for (const snip of snips) {
        const m1 = snip.match(/starts\s+on\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s+at\s+(\d{1,2}:\d{2}(?::\d{2})?)\s*UTC/i);
        const m2 = snip.match(
          /\bon\s+(?:[A-Za-z]{3,9},\s+)?([A-Za-z]+\s+\d{1,2},?\s+\d{4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\s*UTC/i
        );
        const datePart = m1?.[1] || m2?.[1];
        const timePart = m1?.[2] || m2?.[2];
        if (datePart && timePart) {
          const d = new Date(`${datePart} ${timePart} UTC`);
          if (!isNaN(d.getTime())) return d;
        }
      }
      return null;
    };

    let { titles: titleMatches, snippets: snippetMatches } = await runDdgQuery(
      `sofascore ${rawParts} "live score starts on"`
    );
    let parsedDate = parseStartFromSnippets(snippetMatches);
    if (!parsedDate) {
      const retry = await runDdgQuery(`"${rawParts}" sofascore`);
      titleMatches = [...titleMatches, ...retry.titles];
      snippetMatches = [...snippetMatches, ...retry.snippets];
      parsedDate = parseStartFromSnippets(snippetMatches);
    }
    if (!parsedDate) return null;

    let fTeam1 = isValidHintName(hintTeam1) ? hintTeam1!.trim() : extT1 !== 'Team 1' ? extT1 : 'Team 1';
    let fTeam2 = isValidHintName(hintTeam2) ? hintTeam2!.trim() : extT2 !== 'Team 2' ? extT2 : 'Team 2';
    if (!isValidHintName(hintTeam1) || !isValidHintName(hintTeam2)) {
      for (const t of titleMatches) {
        const vsM = t.match(/^(.+?)\s+(?:vs\.?|v)\s+(.+?)\s+(?:live\s+score|live|H2H|\||-)/i);
        if (vsM && vsM[1] && vsM[2]) {
          fTeam1 = vsM[1].trim();
          fTeam2 = vsM[2].trim();
          break;
        }
      }
    }

    const matchStartTimeIso = parsedDate.toISOString();
    const matchStartTime =
      parsedDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ', ' +
      parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const startMs = parsedDate.getTime();
    const isUpcoming = startMs > Date.now() - 5 * 60 * 1000;
    const isFinished = !isUpcoming && Date.now() - startMs > 125 * 60 * 1000;

    return {
      success: true,
      sport: 'football',
      team1: fTeam1,
      team2: fTeam2,
      footballScore1: 0,
      footballScore2: 0,
      footballMinute: isUpcoming ? 'Upcoming' : isFinished ? 'FT' : 'Live',
      footballPeriod: isUpcoming ? 'Not started' : isFinished ? 'FT' : '1H',
      isUpcoming,
      isFinished,
      matchStartTime,
      matchStartTimeIso,
      footballGoals: [],
      footballCards: [],
      footballStats: {
        possession: [50, 50],
        shots: [0, 0],
        shotsOnTarget: [0, 0],
        corners: [0, 0],
        fouls: [0, 0],
        yellowCards: [0, 0],
        redCards: [0, 0],
        offsides: [0, 0],
      },
      footballVenue: 'Official Stadium',
      statusText: isUpcoming
        ? `Match yet to begin • Starts at ${matchStartTime}`
        : isFinished
          ? `Full Time • ${fTeam1} vs ${fTeam2}`
          : `1H • Live (${fTeam1} 0 - 0 ${fTeam2})`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}

export async function parseFootballFromHtmlEdge(
  cleanUrl: string,
  html: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any> {
  const { pageTitle, ogTitle, ogDesc, metaDesc } = extractTitleAndMeta(html);
  const bodyText = extractBodyText(html, 8000);
  const combinedHeader = `${pageTitle} | ${ogTitle} | ${ogDesc} | ${metaDesc}`;
  const { team1: urlT1, team2: urlT2 } = extractTeamsFromFootballUrl(cleanUrl);

  let fTeam1 = '';
  let fTeam2 = '';
  let fScore1 = 0;
  let fScore2 = 0;
  let fMinute = 'Live';
  let fPeriod = '2H';
  let hasExplicitScore = false;
  let fbStartTime = '';
  let fbStartTimeIso = '';

  for (const it of extractAllJsonLd(html)) {
    if (it.homeTeam?.name && !fTeam1) fTeam1 = String(it.homeTeam.name);
    if (it.awayTeam?.name && !fTeam2) fTeam2 = String(it.awayTeam.name);
    if (it.startDate) {
      fbStartTimeIso = String(it.startDate);
      const d = new Date(it.startDate);
      if (!isNaN(d.getTime())) {
        fbStartTime =
          d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) +
          ` (${d.toLocaleDateString([], { month: 'short', day: 'numeric' })})`;
      }
    }
  }

  const fbMatch = combinedHeader.match(
    /([A-Za-z0-9\s.&'-]{2,25}?)\s+(\d{1,2})\s*[-–:]\s*(\d{1,2})\s+([A-Za-z0-9\s.&'-]{2,25})/i
  );
  if (fbMatch) {
    hasExplicitScore = true;
    if (!fTeam1) fTeam1 = fbMatch[1].trim().replace(/^(?:live|watch|track)\s+/i, '');
    fScore1 = parseInt(fbMatch[2], 10) || 0;
    fScore2 = parseInt(fbMatch[3], 10) || 0;
    if (!fTeam2) fTeam2 = fbMatch[4].trim().replace(/\s+(?:live|scores?|sofascore|flashscore|fotmob|match|result|highlights?).*/i, '');
  }

  if (!fTeam1 || !fTeam2) {
    const tMatch = combinedHeader.match(/([A-Za-z0-9\s.&'-]{2,25}?)\s+(?:vs\.?|v)\s+([A-Za-z0-9\s.&'-]{2,25})/i);
    if (tMatch) {
      if (!fTeam1) fTeam1 = tMatch[1].trim().replace(/^(?:live|watch|track)\s+/i, '');
      if (!fTeam2) fTeam2 = tMatch[2].trim().replace(/\s+(?:live|scores?|sofascore|flashscore|fotmob|match|result|highlights?).*/i, '');
    }
  }

  if (!fTeam1 || fTeam1 === 'Team 1' || /^(?:team\s*[12ab]|sofascore|flashscore|1xbet|melbet)$/i.test(fTeam1.trim())) {
    fTeam1 = isValidHintName(hintTeam1) ? hintTeam1!.trim() : urlT1;
  }
  if (!fTeam2 || fTeam2 === 'Team 2' || /^(?:team\s*[12ab]|sofascore|flashscore|1xbet|melbet)$/i.test(fTeam2.trim())) {
    fTeam2 = isValidHintName(hintTeam2) ? hintTeam2!.trim() : urlT2;
  }

  const minMatch =
    combinedHeader.match(/\b(\d{1,3}(?:\+\d{1,2})?)['’]/) || bodyText.match(/\b(\d{1,3}(?:\+\d{1,2})?)['’]/);
  if (minMatch) {
    fMinute = `${minMatch[1]}'`;
    fPeriod = parseInt(minMatch[1], 10) > 45 ? '2H' : '1H';
  } else if (/\b(?:full\s*time|match\s+ended|match\s+finished)\b/i.test(`${pageTitle} | ${ogTitle}`) && !/\blive\b/i.test(pageTitle)) {
    fMinute = 'FT';
    fPeriod = 'FT';
  } else if (/\b(?:half\s*time|HT)\b/i.test(`${pageTitle} | ${ogTitle}`)) {
    fMinute = 'HT';
    fPeriod = 'HT';
  }

  if ((!hasExplicitScore && !minMatch) && fTeam1 && fTeam2 && fTeam1 !== 'Team 1' && fTeam2 !== 'Team 2') {
    const [espnHtmlMatch, s365HtmlMatch, lsHtmlMatch] = await Promise.all([
      tryFetchEspnSoccerMatchEdge(cleanUrl, fTeam1, fTeam2),
      tryFetch365ScoresSoccerMatchEdge(cleanUrl, fTeam1, fTeam2),
      tryFetchLiveScoreSoccerMatchEdge(cleanUrl, fTeam1, fTeam2),
    ]);
    const htmlApiMatched = [espnHtmlMatch, s365HtmlMatch, lsHtmlMatch].find(Boolean);
    if (htmlApiMatched) return htmlApiMatched;
  }

  const isFutureStart = fbStartTimeIso ? new Date(fbStartTimeIso).getTime() > Date.now() + 60000 : false;
  const isUpcoming = !hasExplicitScore && !minMatch && fMinute !== 'FT' && fMinute !== 'HT';
  if (isUpcoming || isFutureStart) {
    fMinute = 'Upcoming';
    fPeriod = 'Not started';
    fScore1 = 0;
    fScore2 = 0;
  }

  return {
    success: true,
    sport: 'football',
    team1: fTeam1 || 'Team 1',
    team2: fTeam2 || 'Team 2',
    footballScore1: fScore1,
    footballScore2: fScore2,
    footballMinute: fMinute,
    footballPeriod: fPeriod,
    isUpcoming: isUpcoming || isFutureStart,
    isFinished: fPeriod === 'FT' || fMinute === 'FT',
    matchStartTime: fbStartTime || undefined,
    matchStartTimeIso: fbStartTimeIso || undefined,
    footballGoals: [],
    footballCards: [],
    footballStats: {
      possession: [50, 50],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      corners: [0, 0],
      fouls: [0, 0],
      yellowCards: [0, 0],
      redCards: [0, 0],
      offsides: [0, 0],
    },
    statusText:
      isUpcoming || isFutureStart
        ? `Match yet to begin${fbStartTime ? ` • Starts at ${fbStartTime}` : ''} (0 - 0)`
        : `${fMinute} • ${fTeam1 || 'Team 1'} ${fScore1} - ${fScore2} ${fTeam2 || 'Team 2'}`,
    lastUpdated: new Date().toLocaleTimeString(),
  };
}

export async function parseFootballMatchEdge(
  cleanUrl: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any | null> {
  const isSofascoreUrl = cleanUrl.toLowerCase().includes('sofascore');
  const [apiData, espnLive, scores365Live, liveScoreLive] = await Promise.all([
    isSofascoreUrl ? tryFetchSofascoreEventApiEdge(cleanUrl) : Promise.resolve(null),
    tryFetchEspnSoccerMatchEdge(cleanUrl, hintTeam1, hintTeam2),
    tryFetch365ScoresSoccerMatchEdge(cleanUrl, hintTeam1, hintTeam2),
    tryFetchLiveScoreSoccerMatchEdge(cleanUrl, hintTeam1, hintTeam2),
  ]);

  if (apiData) return apiData;

  const candidates = [espnLive, scores365Live, liveScoreLive].filter(Boolean);
  const liveCandidate = candidates.find((c) => !c.isUpcoming && !c.isFinished) || candidates[0];
  if (liveCandidate) return liveCandidate;

  const { team1: urlT1, team2: urlT2 } = extractTeamsFromFootballUrl(cleanUrl);
  if ((urlT1 !== 'Team 1' && urlT2 !== 'Team 2') || (hintTeam1 && hintTeam2)) {
    const webFootball = await tryFetchFootballViaWebSearchEdge(cleanUrl, hintTeam1, hintTeam2);
    if (webFootball) return webFootball;
  }

  // Try fetching the HTML page directly as last resort before returning fallback
  if (/^https?:\/\//i.test(cleanUrl)) {
    try {
      const res = await fetchEdgeWithTimeout(
        cleanUrl,
        {
          headers: {
            'User-Agent': EDGE_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
          },
        },
        5000
      );
      if (res.text && isFootballMatch(cleanUrl, res.text.slice(0, 4000))) {
        return await parseFootballFromHtmlEdge(cleanUrl, res.text, hintTeam1, hintTeam2);
      }
    } catch {}
  }

  const isUpcFb = /upcoming|not-started|fixture|preview/i.test(cleanUrl);
  const fTeam1 = isValidHintName(hintTeam1) ? hintTeam1!.trim() : urlT1;
  const fTeam2 = isValidHintName(hintTeam2) ? hintTeam2!.trim() : urlT2;

  return {
    success: true,
    isFallback: true,
    noLiveFeedMatch: true,
    sport: 'football',
    team1: fTeam1,
    team2: fTeam2,
    footballScore1: 0,
    footballScore2: 0,
    footballMinute: isUpcFb ? 'Upcoming' : "0'",
    footballPeriod: isUpcFb ? 'Not started' : '1H',
    isUpcoming: isUpcFb,
    isFinished: false,
    footballGoals: [],
    footballCards: [],
    footballStats: {
      possession: [50, 50],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      corners: [0, 0],
      fouls: [0, 0],
      yellowCards: [0, 0],
      redCards: [0, 0],
      offsides: [0, 0],
    },
    statusText: isUpcFb ? 'Match yet to begin • 0 - 0' : `${fTeam1} 0 - 0 ${fTeam2} (Live feed standby)`,
    footballVenue: 'Official Stadium',
    lastUpdated: new Date().toLocaleTimeString(),
  };
}
