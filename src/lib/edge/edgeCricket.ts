/**
 * Edge Cricket Match Parser (CREX SSR live + scorecard, Next.js, Cricbuzz/DOM fallback)
 * Pure Web APIs — zero Node dependencies.
 */

import {
  extractAllJsonLd,
  extractBodyText,
  extractCrexAppRootState,
  extractCrexInningsDom,
  extractCrexResultBoxText,
  extractDomBowlingTables,
  extractNextData,
  extractScoreboardContainersDom,
  extractTeamsFromCricketUrl,
  extractTimeDatetime,
  extractTitleAndMeta,
  fetchEdgeWithTimeout,
  isFootballMatch,
  isPlaceholderCricketTeam,
  matchCricketTeamToken,
  formatCricketTeamSlug,
  detectLiveDramaEvent,
  type LiveDramaEventKind,
} from './edgeShared';
import { parseFootballFromHtmlEdge, parseFootballMatchEdge } from './edgeFootball';

const EDGE_REQ_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
};

function getCrexLiveAndScorecardUrls(rawUrl: string) {
  const clean = String(rawUrl || '').split('?')[0].replace(/\/+$/, '');
  const isScoreboard = /\/scoreboard\//i.test(clean);
  if (isScoreboard) {
    const tabMatch = clean.match(
      /^(.*\/scoreboard\/[^/]+\/[^/]+)\/(?:live|match-scorecard|scorecard|match-info|info|commentary|squads|match-squads|stats|overs|highlights)(\/.*)?$/i
    );
    if (tabMatch) {
      const prefix = tabMatch[1];
      const suffix = tabMatch[2] || '';
      return {
        liveViewUrl: `${prefix}/live${suffix}`,
        scUrl: `${prefix}/scorecard${suffix}`,
        isScorecardInput: /\/(?:scorecard|match-scorecard)(?:\/|$)/i.test(clean),
      };
    }
    const base = clean.replace(
      /\/(?:live|match-scorecard|scorecard|match-info|info|commentary|squads|match-squads)\/?$/i,
      ''
    );
    return {
      liveViewUrl: `${base}/live`,
      scUrl: `${base}/scorecard`,
      isScorecardInput: /\/(?:scorecard|match-scorecard)\/?$/i.test(clean),
    };
  }
  const base = clean.replace(
    /\/(?:live|match-scorecard|scorecard|match-info|info|commentary|squads|match-squads)\/?$/i,
    ''
  );
  return {
    liveViewUrl: base,
    scUrl: `${base}/match-scorecard`,
    isScorecardInput: /\/(?:match-scorecard|scorecard)\/?$/i.test(clean),
  };
}

export async function parseCricketMatchEdge(
  cleanUrl: string,
  hintTeam1?: string,
  hintTeam2?: string
): Promise<any> {
  let html = '';
  let resolvedResponseUrl = cleanUrl;
  let crexScorecardHtml = '';

  const isKnownCrexStructured =
    /crex\.(?:com|live)/i.test(cleanUrl) &&
    (/\/scoreboard\//i.test(cleanUrl) || /\/cricket-live-score\//i.test(cleanUrl));

  try {
    if (isKnownCrexStructured) {
      const { liveViewUrl, scUrl } = getCrexLiveAndScorecardUrls(cleanUrl);
      const [lvSettled, scSettled] = await Promise.allSettled([
        fetchEdgeWithTimeout(liveViewUrl, { headers: EDGE_REQ_HEADERS }, 6000),
        fetchEdgeWithTimeout(scUrl, { headers: EDGE_REQ_HEADERS }, 6000),
      ]);
      if (scSettled.status === 'fulfilled' && scSettled.value.text.includes('app-root-state')) {
        crexScorecardHtml = scSettled.value.text;
      }
      if (lvSettled.status === 'fulfilled' && lvSettled.value.text) {
        html = lvSettled.value.text;
        resolvedResponseUrl = lvSettled.value.url || liveViewUrl;
      } else if (crexScorecardHtml) {
        html = crexScorecardHtml;
      } else if (lvSettled.status === 'rejected') {
        throw lvSettled.reason;
      }
    } else {
      const res = await fetchEdgeWithTimeout(cleanUrl, { headers: EDGE_REQ_HEADERS }, 6500);
      html = res.text || '';
      resolvedResponseUrl = res.url || cleanUrl;

      if (/crex\.(?:com|live)/i.test(resolvedResponseUrl)) {
        const { liveViewUrl, scUrl, isScorecardInput } = getCrexLiveAndScorecardUrls(resolvedResponseUrl);
        if (isScorecardInput) {
          crexScorecardHtml = html;
          try {
            const lvRes = await fetchEdgeWithTimeout(liveViewUrl, { headers: EDGE_REQ_HEADERS }, 5000);
            if (lvRes.text && lvRes.text.includes('app-root-state')) {
              html = lvRes.text;
            }
          } catch {}
        } else if (/\/cricket-live-score\//i.test(resolvedResponseUrl) || /\/scoreboard\//i.test(resolvedResponseUrl)) {
          try {
            const scRes = await fetchEdgeWithTimeout(scUrl, { headers: EDGE_REQ_HEADERS }, 5000);
            if (scRes.text && scRes.text.includes('app-root-state')) {
              crexScorecardHtml = scRes.text;
            }
          } catch {}
        }
      }
    }
  } catch {
    const { team1: urlT1, team2: urlT2 } = extractTeamsFromCricketUrl(cleanUrl);
    const team1Name = (!isPlaceholderCricketTeam(hintTeam1) ? hintTeam1! : urlT1) || 'BAN';
    const team2Name = (!isPlaceholderCricketTeam(hintTeam2) ? hintTeam2! : urlT2) || 'IND';
    const isUpcUrl = /upcoming|not-started|\/fixtures?\/|\/preview/i.test(cleanUrl);
    return {
      success: true,
      isFallback: true,
      sport: 'cricket',
      team1: team1Name,
      team2: team2Name,
      battingTeam: team1Name,
      bowlingTeam: team2Name,
      score: 0,
      wickets: 0,
      overs: 0,
      ballsInOver: 0,
      totalBalls: 0,
      format: '20',
      maxOvers: 20,
      statusText: isUpcUrl ? `Match scheduled • ${team1Name} vs ${team2Name}` : `${team1Name} vs ${team2Name}`,
      recentBalls: [],
      batsmen: [],
      isUpcoming: isUpcUrl,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  }

  const { pageTitle, ogTitle, ogDesc, metaDesc } = extractTitleAndMeta(html);
  const bodyText = extractBodyText(html, 10000);
  const combinedHeader = `${pageTitle} | ${ogTitle} | ${ogDesc} | ${metaDesc}`;

  if (isFootballMatch(cleanUrl, combinedHeader)) {
    const fbRes = await parseFootballMatchEdge(cleanUrl, hintTeam1, hintTeam2);
    if (fbRes && !fbRes.isFallback) return fbRes;
    return await parseFootballFromHtmlEdge(cleanUrl, html, hintTeam1, hintTeam2);
  }

  let team1 = '';
  let team2 = '';
  let battingTeam = '';
  let bowlingTeam = '';
  let score = 0;
  let wickets = 0;
  let overs = 0;
  let ballsInOver = 0;
  let target = 0;
  let statusText = '';
  let isUpcoming = false;
  let matchStartTime = '';
  let matchStartTimeIso = '';
  let firstInningsScore: string | number | undefined;
  const recentBalls: string[] = [];
  const recentOversListStructured: Array<{ overNumber?: number; balls: string[] }> = [];
  const batsmen: any[] = [];
  let bowler: any = null;

  // 1. Next.js __NEXT_DATA__
  const nextData = extractNextData(html);
  if (nextData) {
    const pageProps = nextData?.props?.pageProps;
    const matchData = pageProps?.matchData || pageProps?.matchDetail || pageProps?.liveScoreData || pageProps?.data;
    if (matchData) {
      if (matchData.team1Name || matchData.team1) team1 = String(matchData.team1Name || matchData.team1);
      if (matchData.team2Name || matchData.team2) team2 = String(matchData.team2Name || matchData.team2);
      if (matchData.currentScore) {
        const sMatch = String(matchData.currentScore).match(/(\d+)\/(\d+)/);
        if (sMatch) {
          score = parseInt(sMatch[1], 10);
          wickets = parseInt(sMatch[2], 10);
        }
      }
      if (matchData.overs) {
        const ovParts = String(matchData.overs).split('.');
        overs = parseInt(ovParts[0], 10) || 0;
        ballsInOver = parseInt(ovParts[1], 10) || 0;
      }
      if (matchData.status) statusText = String(matchData.status);
      if (matchData.target && parseInt(matchData.target, 10) > 35) {
        target = parseInt(matchData.target, 10);
      }
      const raw1 = matchData.team1Score || matchData.innings1 || matchData.innings1Score || matchData.firstInningsScore;
      if (raw1) firstInningsScore = String(raw1).trim();
    }
  }

  // 2. JSON-LD startDate & eventStatus
  for (const it of extractAllJsonLd(html)) {
    if (it.startDate) {
      let rawStart = String(it.startDate).trim();
      if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(rawStart)) {
        rawStart = rawStart.replace(/\s+/, 'T') + 'Z';
      }
      matchStartTimeIso = rawStart;
      try {
        const d = new Date(rawStart);
        if (!isNaN(d.getTime())) {
          matchStartTime =
            d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
            ', ' +
            d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
      } catch {}
      if (!matchStartTime) matchStartTime = String(it.startDate).trim();
    }
    if (it.eventStatus && /scheduled|upcoming|notstarted/i.test(String(it.eventStatus))) {
      isUpcoming = true;
    }
  }

  if (!matchStartTimeIso) {
    const timeAttr = extractTimeDatetime(html);
    if (timeAttr) {
      const d = new Date(timeAttr);
      if (!isNaN(d.getTime())) {
        matchStartTimeIso = d.toISOString();
        matchStartTime =
          d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
          ', ' +
          d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
    }
  }
  if (!matchStartTime) {
    const dateTimeRegex =
      /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}(?:,?\s+\d{1,2}:\d{2}\s*(?:AM|PM)?)?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}(?:,?\s+\d{1,2}:\d{2}\s*(?:AM|PM)?)?|\d{1,2}:\d{2}\s*(?:AM|PM))\b/i;
    const dtMatch = (combinedHeader + ' ' + bodyText.slice(0, 2000)).match(dateTimeRegex);
    if (dtMatch && dtMatch[1]) matchStartTime = dtMatch[1].trim();
  }

  const domStatusText = extractCrexResultBoxText(html);
  const hasLiveBreakOrPlayClue =
    /\b(?:innings?\s*break|drinks?\s*break|drinks?\b|strategic\s*time\s*out|time\s*out|lunch\s*break|lunch\b|tea\s*break|tea\b|dinner\s*break|stumps\b|rain\s*delay|rain\s*break|rain\s*stopped|bad\s*light|wet\s*outfield|delayed|interrupted|in\s+progress|need[s]?\s+\d+\s+runs?|opt(?:ed)?\s+to\s+(?:bat|bowl|field)|elected\s+to\s+(?:bat|bowl|field)|chose\s+to\s+(?:bat|bowl|field)|end\s+of\s+(?:1st|first)\s+innings|trail\s+by|lead\s+by)\b/i.test(
      `${combinedHeader} | ${domStatusText}`
    );
  const hasExplicitUpcomingText =
    !hasLiveBreakOrPlayClue &&
    /\b(?:match\s+starts\s+in|starts\s+in|yet\s+to\s+begin|yet\s+to\s+start|match\s+scheduled|toss\s+at)\b/i.test(
      `${combinedHeader} | ${domStatusText}`
    );
  if (hasExplicitUpcomingText) isUpcoming = true;

  const bogusZeroOverPattern = /\b(\d{1,4})[\/-](\d{1,3})\s*\(?\s*0\.0\s*(?:ov(?:ers?)?)?\s*\)?/i;
  const bogusMatch = combinedHeader.match(bogusZeroOverPattern) || bodyText.match(bogusZeroOverPattern);
  let hasBogusPreMatchScore = false;
  if (bogusMatch) {
    const bRuns = parseInt(bogusMatch[1], 10) || 0;
    const bWkts = parseInt(bogusMatch[2], 10) || 0;
    if (bRuns > 0 || bWkts > 0) {
      hasBogusPreMatchScore = true;
      isUpcoming = true;
      score = 0;
      wickets = 0;
      overs = 0;
      ballsInOver = 0;
    }
  }

  // 3. Teams from URL & title
  const { team1: urlCricketT1, team2: urlCricketT2, fromUrl: hasUrlCricketTeams } = extractTeamsFromCricketUrl(cleanUrl);
  const isGenericSiteTitle = (s?: string) => isPlaceholderCricketTeam(s);

  if (!team1 || !team2) {
    const teamsWithScoreRegex =
      /([A-Za-z\s]{2,26}?|[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)\s+(?:\d{1,3}[\/-]\d{1,2}\s*(?:\([^)]*\)|\d{1,2}(?:\.\d)?\s*(?:ov(?:ers?)?)?)?\s+)?(?:vs\.?|v|against)\s+([A-Za-z\s]{2,26}?|[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?=\s+(?:Live|Score|Commentary|Match|\d+(?:st|nd|rd|th)|T20|ODI|Test|Highlights|CREX|Cricbuzz|ESPNcricinfo)|[|•,:-]|$)/i;
    const teamsMatch = combinedHeader.match(teamsWithScoreRegex);
    if (teamsMatch) {
      const cand1 = teamsMatch[1].trim().replace(/^(?:track|watch|live|stream|summary)\s+/i, '');
      const cand2 = teamsMatch[2]
        .trim()
        .replace(/^(?:track|watch|live|stream|summary)\s+/i, '')
        .replace(/\s+(?:Live|Score|Commentary|Match|T20|ODI|Test|Highlights|CREX|Cricbuzz|ESPNcricinfo).*/i, '');
      if (!isGenericSiteTitle(cand1) && !isGenericSiteTitle(cand2)) {
        team1 = cand1;
        team2 = cand2;
      }
    }
  }

  if (isGenericSiteTitle(team1)) {
    team1 = (!isGenericSiteTitle(hintTeam1) ? hintTeam1! : urlCricketT1) || 'BAN';
  }
  if (isGenericSiteTitle(team2)) {
    team2 = (!isGenericSiteTitle(hintTeam2) ? hintTeam2! : urlCricketT2) || 'IND';
  }

  if (hasUrlCricketTeams && urlCricketT1 && urlCricketT2) {
    if (matchCricketTeamToken(team1, urlCricketT1, urlCricketT2) === urlCricketT1) team1 = urlCricketT1;
    if (matchCricketTeamToken(team2, urlCricketT1, urlCricketT2) === urlCricketT2) team2 = urlCricketT2;
  }

  // 4. Parse DOM scoreboard containers & scores
  const resolveTeamNearScore = (srcText: string, matchIdx: number, matchLen: number): string | undefined => {
    const prefix = srcText.slice(Math.max(0, matchIdx - 48), matchIdx);
    const prefixClean = prefix.replace(/^.*[|•;,\n]/, '').trim();
    const prefixTokens = prefixClean.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    if (prefixTokens.length > 0) {
      for (const count of [3, 2, 1]) {
        if (prefixTokens.length >= count) {
          const candidate = prefixTokens.slice(-count).join('-');
          const matched = matchCricketTeamToken(candidate, team1 || '', team2 || '');
          if (matched) return matched;
        }
      }
    }
    const suffix = srcText.slice(matchIdx + matchLen, matchIdx + matchLen + 32);
    const suffixClean = (suffix.split(/[|•;,\n]/)[0] || '').trim();
    const suffixTokens = suffixClean.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    if (
      suffixTokens.length > 0 &&
      !/^(?:vs|v|need|needs|won|opt|opted|target|crr|rrr|ov|overs)$/i.test(suffixTokens[0] || '')
    ) {
      for (const count of [3, 2, 1]) {
        if (suffixTokens.length >= count) {
          const candidate = suffixTokens.slice(0, count).join('-');
          const matched = matchCricketTeamToken(candidate, team1 || '', team2 || '');
          if (matched) return matched;
        }
      }
    }
    return undefined;
  };

  const foundScores: Array<{
    matchedTeam?: string;
    runs: number;
    wkts: number;
    ov: number;
    ballsInOv: number;
    rawScoreStr: string;
    formattedWithOvers: string;
    hasOvers: boolean;
    fromCrexInningIdx?: number;
  }> = [];

  const parseInningScoreText = (txt: string) => {
    if (!txt || /yet\s+to\s+bat/i.test(txt)) return null;
    let ovWhole = 0;
    let ovBalls = 0;
    let hasOvers = false;
    let rest = txt;
    const parenOv = rest.match(/\(\s*(\d{1,3})(?:\.([0-5]))?\s*(?:ov(?:ers?)?)?\s*\)/i);
    if (parenOv) {
      ovWhole = parseInt(parenOv[1], 10) || 0;
      ovBalls = parseInt(parenOv[2] || '0', 10) || 0;
      hasOvers = true;
      rest = rest.replace(parenOv[0], ' ');
    } else {
      const decOv = rest.match(/\b(\d{1,3})\.([0-5])\s*(?:ov(?:ers?)?)?\b/i);
      if (decOv) {
        ovWhole = parseInt(decOv[1], 10) || 0;
        ovBalls = parseInt(decOv[2] || '0', 10) || 0;
        hasOvers = true;
        rest = rest.replace(decOv[0], ' ');
      }
    }
    const rwMatch = rest.match(/\b(\d{1,4})\s*[\/-]\s*(\d{1,2})\b/);
    let runs = 0;
    let wkts = 0;
    if (rwMatch) {
      runs = parseInt(rwMatch[1], 10);
      wkts = parseInt(rwMatch[2], 10);
    } else if (hasOvers) {
      const runsOnlyMatch = rest.match(/\b(\d{2,4})\b/);
      if (runsOnlyMatch) {
        runs = parseInt(runsOnlyMatch[1], 10);
        wkts = 10;
      } else {
        return null;
      }
    } else {
      return null;
    }
    if (wkts > 10 || runs >= 950 || ovWhole > 250 || ovBalls > 5) return null;
    if (ovWhole === 0 && ovBalls === 0 && (runs > 0 || wkts > 0)) return null;
    const ov = parseFloat(`${ovWhole}.${ovBalls}`) || 0;
    const ovStr = hasOvers ? ` (${ovWhole}.${ovBalls})` : '';
    return {
      runs,
      wkts,
      ov,
      ballsInOv: Math.min(5, ovBalls),
      hasOvers,
      rawScoreStr: `${runs}/${wkts}`,
      formattedWithOvers: `${runs}/${wkts}${ovStr}`,
    };
  };

  const crexInningsDom = extractCrexInningsDom(html);
  let crexInningsWithScoreCount = 0;
  if (crexInningsDom.length > 0) {
    if (crexInningsDom.length >= 2 && (isGenericSiteTitle(team1) || isGenericSiteTitle(team2))) {
      const n0 = crexInningsDom[0].teamNameRaw;
      const n1 = crexInningsDom[1].teamNameRaw;
      if (n0 && isGenericSiteTitle(team1)) team1 = formatCricketTeamSlug(n0.toLowerCase().replace(/\s+/g, '-')) || n0;
      if (n1 && isGenericSiteTitle(team2)) team2 = formatCricketTeamSlug(n1.toLowerCase().replace(/\s+/g, '-')) || n1;
    }

    crexInningsDom.forEach((innDom, inningIdx) => {
      const scoreBlockRaw = innDom.explicitScoreDom || innDom.fullText;
      const parsedScore = parseInningScoreText(scoreBlockRaw);
      if (!parsedScore) return;
      crexInningsWithScoreCount++;
      const matchedT =
        matchCricketTeamToken(innDom.teamNameRaw, team1, team2) ||
        formatCricketTeamSlug(innDom.teamNameRaw.toLowerCase().replace(/\s+/g, '-')) ||
        innDom.teamNameRaw ||
        undefined;
      foundScores.push({
        matchedTeam: matchedT,
        runs: parsedScore.runs,
        wkts: parsedScore.wkts,
        ov: parsedScore.ov,
        ballsInOv: parsedScore.ballsInOv,
        rawScoreStr: parsedScore.rawScoreStr,
        formattedWithOvers: parsedScore.formattedWithOvers,
        hasOvers: parsedScore.hasOvers,
        fromCrexInningIdx: inningIdx,
      });
    });
  }

  for (const blockText of extractScoreboardContainersDom(html)) {
    const parsedScore = parseInningScoreText(blockText);
    if (parsedScore) {
      const mTeam = resolveTeamNearScore(blockText, 0, blockText.length);
      if (mTeam && !foundScores.some((ex) => ex.matchedTeam === mTeam)) {
        foundScores.push({
          matchedTeam: mTeam,
          runs: parsedScore.runs,
          wkts: parsedScore.wkts,
          ov: parsedScore.ov,
          ballsInOv: parsedScore.ballsInOv,
          rawScoreStr: parsedScore.rawScoreStr,
          formattedWithOvers: parsedScore.formattedWithOvers,
          hasOvers: parsedScore.hasOvers,
        });
      }
    }
  }

  const isBogusH2HScore = (r: number, w: number, oW: number, oB: number) =>
    oB === 0 && (oW === 20 || oW === 10 || oW === 50) && r <= 18 && (r + w === 10 || r + w === 5 || r <= 12);

  const scoreSearchText = `${combinedHeader} | ${bodyText.slice(0, 3500)}`;
  const isCrexWithoutInningsDom = cleanUrl.toLowerCase().includes('crex') && crexInningsWithScoreCount === 0;
  const effectiveScoreSearchText =
    isCrexWithoutInningsDom || hasExplicitUpcomingText || isUpcoming ? combinedHeader : scoreSearchText;

  if (foundScores.length < 2 && !hasExplicitUpcomingText && !isCrexWithoutInningsDom) {
    const allScoresRegex =
      /(\d{1,3})[\/-](\d{1,2})\s*(?:\(\s*(\d{1,3})(?:\.(\d))?\s*(?:ov(?:ers?)?)?\s*\)|(\d{1,3})\.([0-5])\s*(?:ov(?:ers?)?)?\b|(\d{1,3})\s*ov(?:ers?)?\b)/gi;
    let sm: RegExpExecArray | null;
    while ((sm = allScoresRegex.exec(effectiveScoreSearchText)) !== null) {
      const trailingAfter = effectiveScoreSearchText.slice(sm.index + sm[0].length, sm.index + sm[0].length + 24);
      if (/^\s*\)?\s*(?:Econ|M:|R:|W:)/i.test(trailingAfter)) continue;
      const runsVal = parseInt(sm[1], 10);
      const wktsVal = parseInt(sm[2], 10);
      const ovWhole = parseInt(sm[3] ?? sm[5] ?? sm[7] ?? '0', 10) || 0;
      const ovBalls = parseInt(sm[4] ?? sm[6] ?? '0', 10) || 0;
      const ovVal = parseFloat(`${ovWhole}.${ovBalls}`) || 0;
      if (wktsVal > 10 || runsVal >= 950 || ovWhole > 250 || ovBalls > 5) continue;
      if (isBogusH2HScore(runsVal, wktsVal, ovWhole, ovBalls)) {
        hasBogusPreMatchScore = true;
        continue;
      }
      if (ovWhole === 0 && ovBalls === 0 && (runsVal > 0 || wktsVal > 0)) {
        hasBogusPreMatchScore = true;
        continue;
      }
      const matchedTeam = resolveTeamNearScore(effectiveScoreSearchText, sm.index, sm[0].length);
      const isDup = foundScores.some(
        (ex) =>
          (ex.runs === runsVal && ex.wkts === wktsVal && ex.ov === ovVal && (!matchedTeam || ex.matchedTeam === matchedTeam)) ||
          (matchedTeam && ex.matchedTeam === matchedTeam)
      );
      if (!isDup) {
        foundScores.push({
          matchedTeam,
          runs: runsVal,
          wkts: wktsVal,
          ov: ovVal,
          ballsInOv: Math.min(5, ovBalls),
          rawScoreStr: `${runsVal}/${wktsVal}`,
          formattedWithOvers: `${runsVal}/${wktsVal} (${ovWhole}.${Math.min(5, ovBalls)})`,
          hasOvers: true,
        });
      }
    }

    const reversedScoresRegex = /\(\s*(\d{1,3})(?:\.([0-5]))?\s*(?:ov(?:ers?)?)?\s*\)\s*(\d{1,3})[\/-](\d{1,2})\b/gi;
    let rsm: RegExpExecArray | null;
    while ((rsm = reversedScoresRegex.exec(effectiveScoreSearchText)) !== null) {
      const ovWhole = parseInt(rsm[1] || '0', 10) || 0;
      const ovBalls = parseInt(rsm[2] || '0', 10) || 0;
      const runsVal = parseInt(rsm[3], 10);
      const wktsVal = parseInt(rsm[4], 10);
      const ovVal = parseFloat(`${ovWhole}.${ovBalls}`) || 0;
      if (wktsVal > 10 || runsVal >= 950 || ovWhole > 250 || ovBalls > 5) continue;
      if (isBogusH2HScore(runsVal, wktsVal, ovWhole, ovBalls)) continue;
      if (ovWhole === 0 && ovBalls === 0 && (runsVal > 0 || wktsVal > 0)) continue;
      const matchedTeam = resolveTeamNearScore(effectiveScoreSearchText, rsm.index, rsm[0].length);
      const isDup = foundScores.some(
        (ex) =>
          (ex.runs === runsVal && ex.wkts === wktsVal && ex.ov === ovVal) ||
          (matchedTeam && ex.matchedTeam === matchedTeam)
      );
      if (!isDup) {
        foundScores.push({
          matchedTeam,
          runs: runsVal,
          wkts: wktsVal,
          ov: ovVal,
          ballsInOv: Math.min(5, ovBalls),
          rawScoreStr: `${runsVal}/${wktsVal}`,
          formattedWithOvers: `${runsVal}/${wktsVal} (${ovWhole}.${Math.min(5, ovBalls)})`,
          hasOvers: true,
        });
      }
    }
  }

  if ((foundScores.length > 0 && !hasExplicitUpcomingText && !isCrexWithoutInningsDom) || hasLiveBreakOrPlayClue) {
    isUpcoming = false;
  } else if (foundScores.length === 0 && (hasBogusPreMatchScore || isCrexWithoutInningsDom)) {
    isUpcoming = true;
  }

  if (domStatusText && domStatusText.length > 3 && !/^(?:over|ov|\d+|w|wd|nb)$/i.test(domStatusText)) {
    statusText = domStatusText;
  }
  if (!statusText && !isCrexWithoutInningsDom && !isUpcoming) {
    const statusBannerMatch = effectiveScoreSearchText.match(
      /\b([A-Za-z][A-Za-z0-9]*(?:[\s-][A-Za-z][A-Za-z0-9]*){0,2}\s+(?:won\s+by\s+\d+\s+(?:runs?|wickets?|wkts?)|need[s]?\s+\d+\s+runs?(?:\s+in\s+\d+\s+(?:balls?|overs?))?|opt(?:ed)?\s+to\s+(?:bat|bowl|field)|chose\s+to\s+(?:bat|bowl|field)|elected\s+to\s+(?:bat|bowl|field))|innings?\s*break|drinks?\s*break|strategic\s*time\s*out|lunch\s*break|tea\s*break|rain\s*delay)/i
    );
    if (statusBannerMatch && statusBannerMatch[0]) {
      statusText = statusBannerMatch[0].replace(/,\s*.*$/, '').trim();
    }
  } else if (statusText) {
    statusText = statusText.replace(/,\s*[A-Za-z0-9-]+\s+vs\s+[A-Za-z0-9-]+.*$/i, '').trim();
  }

  const isBreakStatus =
    /\b(?:innings?\s*break|drinks?\s*break|drinks?\b|strategic\s*time\s*out|time\s*out|lunch\s*break|lunch\b|tea\s*break|tea\b|dinner\s*break|stumps\b|rain\s*delay|rain\s*break|rain\s*stopped|bad\s*light|wet\s*outfield|interrupted|end\s+of\s+(?:1st|first)\s+innings)\b/i.test(
      `${statusText} | ${domStatusText}`
    );
  if (isBreakStatus) isUpcoming = false;

  let team1ScoreStr: string | undefined;
  let team2ScoreStr: string | undefined;
  let isFinishedMatch =
    !isBreakStatus &&
    (/\b(?:won\s+by|match\s+tied|match\s+drawn|no\s+result|abandoned|match\s+ended|match\s+completed)\b/i.test(
      `${combinedHeader} | ${statusText}`
    ) ||
      statusText.includes('🏆'));

  // Detect format & maxOvers from header
  let detectedFormat: '10' | '20' | '50' | '100' | 'test' = '20';
  let detectedMaxOvers = 20;
  if (/\b(?:t10|10\s*overs?|super\s*60)\b/i.test(combinedHeader + ' ' + bodyText.slice(0, 800))) {
    detectedFormat = '10';
    detectedMaxOvers = 10;
  } else if (/\b(?:odi|50\s*overs?|one\s*day|vijay\s*hazare|world\s*cup\s*odi)\b/i.test(combinedHeader)) {
    detectedFormat = '50';
    detectedMaxOvers = 50;
  } else if (/\b(?:100-ball|the\s*hundred)\b/i.test(combinedHeader)) {
    detectedFormat = '100';
    detectedMaxOvers = 20;
  } else if (
    /\b(?:\d+(?:st|nd|rd|th)\s+test|test\s+match|test\s+series|sheffield\s+shield|ranji\s+trophy|county\s+championship)\b/i.test(
      `${combinedHeader} ${cleanUrl}`
    )
  ) {
    detectedFormat = 'test';
    detectedMaxOvers = 90;
  }

  let clueBattingTeam: string | null = null;
  const fullClueSource = `${combinedHeader} | ${statusText} | ${bodyText.slice(0, 2000)}`;
  const resolveMultiWordTeamBeforeClue = (phrase: string): string | null => {
    const tokens = (phrase || '').trim().match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    for (const count of [3, 2, 1]) {
      if (tokens.length >= count) {
        const cand = tokens.slice(-count).join('-');
        const matched = matchCricketTeamToken(cand, team1, team2);
        if (matched) return matched;
      }
    }
    return null;
  };
  const chaseClueMatch = fullClueSource.match(
    /\b([A-Za-z0-9]+(?:[\s-][A-Za-z0-9]+){0,3})\s+(?:need|needs|require|requires|trail)\s+\d+/i
  );
  const tossBatClueMatch = fullClueSource.match(
    /\b([A-Za-z0-9]+(?:[\s-][A-Za-z0-9]+){0,3})\s+(?:won\s+the\s+toss\s+and\s+)?(?:opt(?:ed)?|ch[oo]se|elect(?:ed)?)\s+to\s+bat\b/i
  );
  const tossBowlClueMatch = fullClueSource.match(
    /\b([A-Za-z0-9]+(?:[\s-][A-Za-z0-9]+){0,3})\s+(?:won\s+the\s+toss\s+and\s+)?(?:opt(?:ed)?|ch[oo]se|elect(?:ed)?)\s+to\s+(?:bowl|field)\b/i
  );

  if (chaseClueMatch && chaseClueMatch[1]) {
    clueBattingTeam = resolveMultiWordTeamBeforeClue(chaseClueMatch[1]);
  } else if (foundScores.length <= 1) {
    if (tossBatClueMatch && tossBatClueMatch[1]) {
      clueBattingTeam = resolveMultiWordTeamBeforeClue(tossBatClueMatch[1]);
    } else if (tossBowlClueMatch && tossBowlClueMatch[1]) {
      const bowlT = resolveMultiWordTeamBeforeClue(tossBowlClueMatch[1]);
      if (bowlT) clueBattingTeam = bowlT.toLowerCase() === team1.toLowerCase() ? team2 : team1;
    }
  }

  if (!isUpcoming && foundScores.length > 0) {
    for (const fs of foundScores) {
      if (fs.matchedTeam && fs.matchedTeam.toLowerCase() === team1.toLowerCase() && !team1ScoreStr) {
        team1ScoreStr = fs.formattedWithOvers || fs.rawScoreStr;
      } else if (fs.matchedTeam && fs.matchedTeam.toLowerCase() === team2.toLowerCase() && !team2ScoreStr) {
        team2ScoreStr = fs.formattedWithOvers || fs.rawScoreStr;
      }
    }
    let activeScoreEntry = foundScores[0];
    let firstInningsEntry: (typeof foundScores)[0] | undefined;
    if (foundScores.length >= 2) {
      const firstEntry = foundScores[0];
      const secondEntry = foundScores[1];
      if (firstEntry.fromCrexInningIdx === 0 && secondEntry.fromCrexInningIdx === 1) {
        activeScoreEntry = firstEntry;
        firstInningsEntry = secondEntry;
      } else if (clueBattingTeam && secondEntry.matchedTeam === clueBattingTeam) {
        activeScoreEntry = secondEntry;
        firstInningsEntry = firstEntry;
      } else if (clueBattingTeam && firstEntry.matchedTeam === clueBattingTeam) {
        activeScoreEntry = firstEntry;
        firstInningsEntry = secondEntry;
      } else if (!firstEntry.hasOvers && secondEntry.hasOvers) {
        activeScoreEntry = secondEntry;
        firstInningsEntry = firstEntry;
      } else if (firstEntry.ov === detectedMaxOvers || firstEntry.wkts === 10 || (secondEntry.ov > 0 && secondEntry.ov < firstEntry.ov)) {
        activeScoreEntry = secondEntry;
        firstInningsEntry = firstEntry;
      } else {
        activeScoreEntry = firstEntry;
        firstInningsEntry = secondEntry;
      }
      if (firstInningsEntry) {
        firstInningsScore = firstInningsEntry.formattedWithOvers || `${firstInningsEntry.runs}/${firstInningsEntry.wkts}`;
        if (!target || target <= 25) target = firstInningsEntry.runs + 1;
      }
    }
    score = activeScoreEntry.runs;
    wickets = activeScoreEntry.wkts;
    overs = Math.floor(activeScoreEntry.ov);
    ballsInOver = activeScoreEntry.ballsInOv;
    if (activeScoreEntry.matchedTeam) battingTeam = activeScoreEntry.matchedTeam;
    else if (clueBattingTeam) battingTeam = clueBattingTeam;
  }

  if (clueBattingTeam && (!battingTeam || isGenericSiteTitle(battingTeam))) {
    battingTeam = clueBattingTeam;
  }
  if (!battingTeam || isGenericSiteTitle(battingTeam)) {
    battingTeam = team1;
  } else {
    const normalizedBat = matchCricketTeamToken(battingTeam, team1, team2);
    if (normalizedBat) battingTeam = normalizedBat;
  }
  bowlingTeam = battingTeam.toLowerCase() === team1.toLowerCase() ? team2 : team1;

  const needMatch = scoreSearchText.match(/\b(?:need|needs|require|requires)\s+(\d{1,3})\s+(?:runs|more)\b/i);
  if (needMatch && needMatch[1] && !isUpcoming) {
    const needRuns = parseInt(needMatch[1], 10);
    if (score >= 0) {
      target = score + needRuns;
      if (!firstInningsScore && target > 1) firstInningsScore = target - 1;
    }
  }
  if ((!target || target <= 25) && !isUpcoming) {
    const targetMatch = scoreSearchText.match(/\b(?:target|target\s*is|tgt)\s*[:=]?\s*(\d{2,4})\b/i);
    if (targetMatch && targetMatch[1]) {
      const parsedT = parseInt(targetMatch[1], 10);
      if (parsedT > 25) {
        target = parsedT;
        if (!firstInningsScore) firstInningsScore = target - 1;
      }
    }
  }
  if (!firstInningsScore && target && target > 25 && !isUpcoming) {
    firstInningsScore = target - 1;
  }

  if (!isUpcoming) {
    const isTeam2BattingNow = battingTeam.toLowerCase() === team2.toLowerCase();
    const activeWithOvStr =
      overs > 0 || ballsInOver > 0 ? `${score}/${wickets} (${overs}.${ballsInOver})` : `${score}/${wickets}`;
    if (isTeam2BattingNow) {
      if (!team2ScoreStr) team2ScoreStr = activeWithOvStr;
      if (firstInningsScore !== undefined && !team1ScoreStr) team1ScoreStr = String(firstInningsScore);
      else if (team1ScoreStr && firstInningsScore === undefined) firstInningsScore = team1ScoreStr;
    } else {
      if (!team1ScoreStr) team1ScoreStr = activeWithOvStr;
      if (firstInningsScore !== undefined && !team2ScoreStr) team2ScoreStr = String(firstInningsScore);
      else if (team2ScoreStr && firstInningsScore === undefined) firstInningsScore = team2ScoreStr;
    }
  }

  // 5. Full CREX Angular SSR (#app-root-state: getSC4 + getHomeMapData + getSV3)
  let team1BattingStats: any[] = [];
  let team2BattingStats: any[] = [];
  let team1BowlingStats: any[] = [];
  let team2BowlingStats: any[] = [];
  let playerList1: string[] = [];
  let playerList2: string[] = [];
  let activeBattingStats: any[] = [];
  let activeBatsman1Idx: number | undefined;
  let activeBatsman2Idx: number | undefined;
  let onStrikeIdx: number | undefined;
  let liveBowlerStats: any;
  let liveBallEvent: string | undefined;
  let liveDramaEvent: LiveDramaEventKind | undefined;
  let liveDramaText: string | undefined;
  let lastWicketBatter: string | undefined;
  let lastWicketMethod: string | undefined;
  let hasCrexSc4Started = false;

  const liveRootState = extractCrexAppRootState(html);
  const scRootState =
    crexScorecardHtml && crexScorecardHtml !== html ? extractCrexAppRootState(crexScorecardHtml) : liveRootState;
  const allCrexStateSources = [liveRootState, scRootState].filter(
    (s): s is Record<string, any> => Boolean(s && typeof s === 'object')
  );

  const pickSv3Progress = (sv: any): number => {
    if (!sv || typeof sv !== 'object') return -1;
    let totalScore = 0;
    let totalBalls = 0;
    if (typeof sv.score1 === 'string' && sv.score1.includes('-')) {
      totalScore = parseInt(sv.score1.split('-')[0], 10) || 0;
    }
    if (typeof sv.over1 === 'string' && sv.over1.trim()) {
      const [ow, ob] = sv.over1.trim().split('.');
      totalBalls = (parseInt(ow || '0', 10) || 0) * 6 + (parseInt(ob || '0', 10) || 0);
    }
    const r1 = parseInt(String(sv.run1 ?? '').replace(/\D/g, ''), 10) || 0;
    const r2 = parseInt(String(sv.run2 ?? '').replace(/\D/g, ''), 10) || 0;
    const b1 = parseInt(String(sv.ball1 ?? '').replace(/\D/g, ''), 10) || 0;
    const b2 = parseInt(String(sv.ball2 ?? '').replace(/\D/g, ''), 10) || 0;
    const innNum = Number(sv.inning) || (sv.secondHalf === true ? 2 : 1);
    const innFlag = innNum >= 2 ? 1000000 * innNum : 0;
    const loLen = Array.isArray(sv.lastovers) ? sv.lastovers.length : 0;
    return innFlag + totalBalls * 1000 + totalScore * 10 + (r1 + r2 + b1 + b2) + loLen;
  };

  const isRawCrexPlayerCode = (s?: string): boolean => {
    const clean = String(s || '').replace(/\*+$/, '').trim();
    if (!clean || clean === '[object Object]') return true;
    return /^[A-Z0-9]{1,4}$/.test(clean) || (clean.length <= 4 && /\d/.test(clean) && /^[A-Za-z0-9]{1,4}$/.test(clean));
  };

  if (allCrexStateSources.length > 0) {
    const playerMap: Record<string, string> = {};
    const teamMap: Record<string, { name: string; short: string }> = {};
    let crexTeam1Fkey = '';
    let crexTeam2Fkey = '';
    let crexMatchStatusCode: number | undefined;
    let crexFormatCode: number | undefined;

    for (const srcState of allCrexStateSources) {
      for (const k of Object.keys(srcState)) {
        if ((k.startsWith('match-') || k.includes('getMatchMetaData')) && srcState[k] && typeof srcState[k] === 'object') {
          const mObj = Array.isArray(srcState[k]) ? srcState[k][0] : srcState[k];
          if (!mObj || typeof mObj !== 'object') continue;
          if (!crexTeam1Fkey && mObj.team1?.fkey) crexTeam1Fkey = String(mObj.team1.fkey).replace(/^t_/, '');
          if (!crexTeam2Fkey && mObj.team2?.fkey) crexTeam2Fkey = String(mObj.team2.fkey).replace(/^t_/, '');
          if (mObj.s !== undefined && mObj.s !== null && !isNaN(Number(mObj.s)) && crexMatchStatusCode === undefined) {
            crexMatchStatusCode = Number(mObj.s);
          }
          if (mObj.ft !== undefined && mObj.ft !== null && !isNaN(Number(mObj.ft)) && crexFormatCode === undefined) {
            crexFormatCode = Number(mObj.ft);
          }
          const rawSt = mObj.t ?? mObj.start_time ?? mObj.dateTimeGMT ?? mObj.startTime ?? mObj.st;
          if (rawSt) {
            const stNum = Number(rawSt);
            const isNumericEpoch = !isNaN(stNum) && stNum > 1000000000;
            if (isNumericEpoch || !matchStartTimeIso) {
              const d = isNumericEpoch
                ? new Date(stNum < 10000000000 ? stNum * 1000 : stNum)
                : new Date(String(rawSt));
              if (!isNaN(d.getTime())) {
                matchStartTimeIso = d.toISOString();
                if (!matchStartTime) {
                  matchStartTime =
                    d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
                    ', ' +
                    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                }
              }
            }
          }
        }

        const cleanCrexPlayerName = (raw: string): string =>
          String(raw || '')
            .replace(/\*+$/, '')
            .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
            .replace(/\s+/g, ' ')
            .trim();

        const ingestPlayerEntry = (p: any) => {
          if (!p || typeof p !== 'object') return;
          const rawKey = p.f_key ?? p.fkey ?? p.playerId ?? p.id;
          const rawName = p.n ?? p.name ?? p.fullName ?? p.fn ?? p.playerName;
          if (rawKey && rawName && typeof rawName === 'string') {
            const kNorm = String(rawKey).replace(/^p_/, '').trim();
            const nNorm = cleanCrexPlayerName(rawName);
            if (kNorm && nNorm && (!playerMap[kNorm] || nNorm.length >= playerMap[kNorm].length)) {
              playerMap[kNorm] = nNorm;
            }
          }
        };

        const stateVal = srcState[k];
        if (stateVal && typeof stateVal === 'object') {
          if (Array.isArray(stateVal.p)) stateVal.p.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.players)) stateVal.players.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.squad1)) stateVal.squad1.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.squad2)) stateVal.squad2.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.team1Players)) stateVal.team1Players.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.team2Players)) stateVal.team2Players.forEach(ingestPlayerEntry);
          if (Array.isArray(stateVal.t)) {
            for (const t of stateVal.t) {
              if (t && t.f_key) {
                const tKey = String(t.f_key).replace(/^t_/, '');
                if (!teamMap[tKey]) {
                  teamMap[tKey] = {
                    name: String(t.n || t.sn || tKey).trim(),
                    short: String(t.sn || t.n || tKey).trim(),
                  };
                }
              }
            }
          }
        }
      }
    }

    const liveSv3Key = liveRootState ? Object.keys(liveRootState).find((k) => k.includes('getSV3')) : undefined;
    const scSv3Key = scRootState ? Object.keys(scRootState).find((k) => k.includes('getSV3')) : undefined;
    const liveSv3Cand = liveSv3Key && liveRootState ? liveRootState[liveSv3Key] : null;
    const scSv3Cand = scSv3Key && scRootState ? scRootState[scSv3Key] : null;
    const sv3 = pickSv3Progress(scSv3Cand) > pickSv3Progress(liveSv3Cand) ? scSv3Cand : liveSv3Cand || scSv3Cand;

    const scSc4Key = scRootState ? Object.keys(scRootState).find((k) => k.includes('getSC4')) : undefined;
    const liveSc4Key = liveRootState ? Object.keys(liveRootState).find((k) => k.includes('getSC4')) : undefined;
    const scSc4Cand = scSc4Key && scRootState && Array.isArray(scRootState[scSc4Key]) ? scRootState[scSc4Key] : [];
    const liveSc4Cand = liveSc4Key && liveRootState && Array.isArray(liveRootState[liveSc4Key]) ? liveRootState[liveSc4Key] : [];
    const sc4 = scSc4Cand.length >= liveSc4Cand.length ? scSc4Cand : liveSc4Cand;

    if (crexFormatCode === 3) {
      detectedFormat = 'test';
      detectedMaxOvers = 90;
    } else if (crexFormatCode === 2) {
      detectedFormat = '50';
      detectedMaxOvers = 50;
    } else if (crexFormatCode === 4) {
      detectedFormat = '10';
      detectedMaxOvers = 10;
    } else if (crexFormatCode === 5) {
      detectedFormat = '100';
      detectedMaxOvers = 20;
    }

    const effectiveCrexStatus = crexMatchStatusCode ?? (typeof sv3?.status === 'number' ? sv3.status : undefined);
    const hasSv3LiveScore = Boolean(sv3 && typeof sv3.score1 === 'string' && sv3.score1.includes('-'));
    if (effectiveCrexStatus === 0 && sc4.length === 0 && !hasSv3LiveScore) {
      isUpcoming = true;
      isFinishedMatch = false;
      hasCrexSc4Started = false;
      foundScores.length = 0;
      score = 0;
      wickets = 0;
      overs = 0;
      ballsInOver = 0;
      target = 0;
      firstInningsScore = undefined;
      team1ScoreStr = undefined;
      team2ScoreStr = undefined;
      batsmen.length = 0;
      recentBalls.length = 0;
      recentOversListStructured.length = 0;
      if (statusText && /\b(?:won\s+by|need[s]?\s+\d+\s+runs?)\b/i.test(statusText)) statusText = '';
    }

    if (sv3 && typeof sv3 === 'object' && !matchStartTimeIso) {
      const svSt = sv3.st ?? sv3.start_time ?? sv3.startTime;
      if (svSt) {
        const stNum = Number(svSt);
        const d =
          !isNaN(stNum) && stNum > 1000000000
            ? new Date(stNum < 10000000000 ? stNum * 1000 : stNum)
            : new Date(String(svSt));
        if (!isNaN(d.getTime())) {
          matchStartTimeIso = d.toISOString();
          if (!matchStartTime) {
            matchStartTime =
              d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
              ', ' +
              d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          }
        }
      }
    }

    let matchedT1Fkey = '';
    let matchedT2Fkey = '';
    for (const [tKey, tInfo] of Object.entries(teamMap)) {
      const matched = matchCricketTeamToken(tInfo.short, team1, team2) || matchCricketTeamToken(tInfo.name, team1, team2);
      if (matched) {
        if (matched.toLowerCase() === team1.toLowerCase() && !matchedT1Fkey) matchedT1Fkey = tKey;
        else if (matched.toLowerCase() === team2.toLowerCase() && !matchedT2Fkey) matchedT2Fkey = tKey;
      }
    }
    if (matchedT1Fkey) crexTeam1Fkey = matchedT1Fkey;
    if (matchedT2Fkey) crexTeam2Fkey = matchedT2Fkey;

    if ((!crexTeam1Fkey || !crexTeam2Fkey) && sv3 && typeof sv3.a === 'string' && sv3.a.includes('.')) {
      const aParts = sv3.a
        .split('.')
        .map((x: string) => x.replace(/^t_/, '').trim())
        .filter(Boolean);
      if (aParts.length >= 2) {
        if (crexTeam1Fkey && !crexTeam2Fkey) crexTeam2Fkey = aParts.find((k: string) => k !== crexTeam1Fkey) || aParts[1];
        else if (crexTeam2Fkey && !crexTeam1Fkey) crexTeam1Fkey = aParts.find((k: string) => k !== crexTeam2Fkey) || aParts[0];
        else {
          crexTeam1Fkey = aParts[0];
          crexTeam2Fkey = aParts[1];
        }
      }
    }

    if (crexTeam1Fkey && teamMap[crexTeam1Fkey]?.short && isGenericSiteTitle(team1)) team1 = teamMap[crexTeam1Fkey].short;
    if (crexTeam2Fkey && teamMap[crexTeam2Fkey]?.short && isGenericSiteTitle(team2)) team2 = teamMap[crexTeam2Fkey].short;

    const lookupPlayerName = (rawId: string): string => {
      const k = String(rawId || '').replace(/^p_/, '').trim();
      if (!k) return '';
      return playerMap[k] || playerMap[k.toUpperCase()] || playerMap[k.toLowerCase()] || '';
    };

    const onCreaseIds: string[] = [];
    let strikeBatterId = '';
    let crexBowlerId = '';
    let crexBowlerRaw = '';
    let sv3LastBallToken = '';
    let sv3LastWicketMethod = '';

    const normalizeCricketBallToken = (rawTok: string, wicketMethodHint = ''): string => {
      const t = (rawTok || '').replace(/<[^>]*>?/g, '').trim();
      if (!t || /^(?:\||over|ov)$/i.test(t)) return '';
      if (/^(?:ball|ball\s*start|ball\s*in\s*air|bowling|bowler\s*running|in\s*air)$/i.test(t)) return 'Ball';
      if (/^(?:0|•|\.|dot|dot\s*ball|0\s*runs?|no\s*run)$/i.test(t)) return '0';
      const runM = t.match(/^([1-6])(?:\s*runs?)?$/i);
      if (runM) return runM[1];
      if (/^four$/i.test(t)) return '4';
      if (/^six$/i.test(t)) return '6';

      if (/^(?:wd|wide)(?:\s*\+\s*|\s*)(?:w|wkt|wicket|out)$/i.test(t) || /^(?:w|wkt)(?:\s*\+\s*|\s*)(?:wd|wide)$/i.test(t)) {
        return 'WD+W';
      }
      if (/^(?:nb|no\s*ball)(?:\s*\+\s*|\s*)(?:w|wkt|wicket|out)$/i.test(t) || /^(?:w|wkt)(?:\s*\+\s*|\s*)(?:nb|no\s*ball)$/i.test(t)) {
        return 'NB+W';
      }
      if (/^(?:nb|no\s*ball|0\s*nb|nb\s*\+?\s*0)$/i.test(t)) return 'NB';
      const nbM = t.match(/^(?:(\d+)\s*(?:nb|no\s*ball)|(?:nb|no\s*ball)\s*\+?\s*(\d+))$/i);
      if (nbM) {
        const extraRuns = parseInt(nbM[1] || nbM[2] || '0', 10);
        if (extraRuns === 7) return 'NB+6';
        if (extraRuns > 0) return `NB+${extraRuns}`;
        return 'NB';
      }
      if (/^(?:wd|wide|wides|0\s*wd|wd\s*\+?\s*0)$/i.test(t)) return 'WD';
      const wdM = t.match(/^(?:(\d+)\s*(?:wd|wide|wides)|(?:wd|wide|wides)\s*\+?\s*(\d+))$/i);
      if (wdM) {
        const extraRuns = parseInt(wdM[1] || wdM[2] || '0', 10);
        if (extraRuns === 5) return 'WD+4';
        if (extraRuns > 0) return `WD+${extraRuns}`;
        return 'WD';
      }
      if (/^(?:lb|leg\s*bye|leg\s*byes|1\s*lb|lb\s*\+?\s*1|leg\s*bye\s*1)$/i.test(t)) return 'Leg Bye';
      const lbM = t.match(/^(?:(\d+)\s*(?:lb|leg\s*bye|leg\s*byes)|(?:lb|leg\s*bye|leg\s*byes)\s*\+?\s*(\d+))$/i);
      if (lbM) {
        const r = parseInt(lbM[1] || lbM[2] || '1', 10);
        return r > 1 ? `Leg Bye ${r}` : 'Leg Bye';
      }
      if (/^(?:by|bye|byes|1\s*b|1\s*by|b\s*1|by\s*\+?\s*1|b\s*\+?\s*1|bye\s*1)$/i.test(t)) return 'Bye';
      const byeM = t.match(/^(?:(\d+)\s*(?:b|by|bye|byes)|(?:by|bye|byes)\s*\+?\s*(\d+)|b\s*\+\s*(\d+)|b([1-9]\d*))$/i);
      if (byeM) {
        const r = parseInt(byeM[1] || byeM[2] || byeM[3] || byeM[4] || '1', 10);
        return r > 1 ? `Bye ${r}` : 'Bye';
      }
      const specWktM = t.match(
        /^(caught(?:\s*&\s*bowled)?|c\s*&\s*b|c|bowled|b|lbw|run\s*out|ro|stumped|st|hit\s*wicket|hw|retired\s*(?:out|hurt))(?:\s*(?:\+|,|\s)\s*(\d+))?$/i
      );
      if (specWktM) {
        const rawKind = specWktM[1].toLowerCase().replace(/\s+/g, ' ').trim();
        const extraR = parseInt(specWktM[2] || '0', 10) || 0;
        let label = 'Wickets';
        if (rawKind === 'c' || rawKind.startsWith('caught') || rawKind === 'c & b') label = 'Caught';
        else if (rawKind === 'b' || rawKind === 'bowled') label = 'Bowled';
        else if (rawKind === 'lbw') label = 'LBW';
        else if (rawKind === 'ro' || rawKind === 'run out') label = 'Run Out';
        else if (rawKind === 'st' || rawKind === 'stumped') label = 'Stumped';
        else if (rawKind === 'hw' || rawKind === 'hit wicket') label = 'Hit Wicket';
        else if (rawKind.startsWith('retired')) label = 'Retired Out';
        return extraR > 0 ? `${label}+${extraR}` : label;
      }
      if (/^caught\b/i.test(t)) return 'Caught';
      if (/^bowled\b/i.test(t)) return 'Bowled';
      if (/^lbw\b/i.test(t)) return 'LBW';
      if (/^run\s*out\b/i.test(t)) return 'Run Out';
      if (/^stumped\b/i.test(t)) return 'Stumped';
      if (/^hit\s*wicket\b/i.test(t)) return 'Hit Wicket';
      const wktRunM = t.match(/^(?:(?:w|wkt|wicket|wickets|out)(?:\s*(?:\+|-|,)?\s*(\d+))?|(\d+)\s*(?:w|wkt|wicket))$/i);
      if (wktRunM) {
        const r = parseInt(wktRunM[1] || wktRunM[2] || '0', 10) || 0;
        const base = wicketMethodHint || 'W';
        return r > 0 ? `${base}+${r}` : base;
      }
      return t;
    };

    if (sv3 && typeof sv3 === 'object') {
      const normSv3Name = (v: any) =>
        String(v || '')
          .replace(/\*+$/, '')
          .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
          .replace(/\s+/g, ' ')
          .trim();

      if (typeof sv3.p1f === 'string' && sv3.p1f.trim() && (sv3.player_full_name1 || sv3.pname1)) {
        const k1 = sv3.p1f.replace(/^p_/, '').trim();
        const full1 = normSv3Name(sv3.player_full_name1 || sv3.pname1);
        if (full1 && (!playerMap[k1] || full1.length >= playerMap[k1].length)) playerMap[k1] = full1;
      }
      if (typeof sv3.p2f === 'string' && sv3.p2f.trim() && (sv3.player_full_name2 || sv3.pname2)) {
        const k2 = sv3.p2f.replace(/^p_/, '').trim();
        const full2 = normSv3Name(sv3.player_full_name2 || sv3.pname2);
        if (full2 && (!playerMap[k2] || full2.length >= playerMap[k2].length)) playerMap[k2] = full2;
      }
      if (typeof sv3.b === 'string' && sv3.b.trim() && (sv3.bowler_full_name || sv3.bname)) {
        const kb = sv3.b.split('.')[0].replace(/^p_/, '').trim();
        const fullB = normSv3Name(sv3.bowler_full_name || sv3.bname);
        if (fullB && (!playerMap[kb] || fullB.length >= playerMap[kb].length)) playerMap[kb] = fullB;
      }
      if (typeof sv3.lwfkey === 'string' && sv3.lwfkey.trim() && sv3.lwname1) {
        const klw = sv3.lwfkey.replace(/^p_/, '').trim();
        const fullLw = normSv3Name(sv3.lwname1);
        if (fullLw && (!playerMap[klw] || fullLw.length >= playerMap[klw].length)) playerMap[klw] = fullLw;
        lastWicketBatter = fullLw;
      } else if (typeof sv3.lwname1 === 'string' && sv3.lwname1.trim()) {
        lastWicketBatter = normSv3Name(sv3.lwname1);
      } else if (typeof sv3.lwfkey === 'string' && sv3.lwfkey.trim()) {
        const resolvedLw = lookupPlayerName(sv3.lwfkey);
        if (resolvedLw) lastWicketBatter = resolvedLw;
      }

      if (typeof sv3.x === 'string' && sv3.x.includes('.')) {
        const outCode = (sv3.x.split('.')[6] || '').trim();
        if (outCode === '1') sv3LastWicketMethod = 'Bowled';
        else if (outCode === '2' || outCode === '7') sv3LastWicketMethod = 'Caught';
        else if (outCode === '3') sv3LastWicketMethod = 'Caught & Bowled';
        else if (outCode === '4' || outCode === '9') sv3LastWicketMethod = 'Run Out';
        else if (outCode === '5') sv3LastWicketMethod = 'LBW';
        else if (outCode === '6') sv3LastWicketMethod = 'Hit Wicket';
        else if (outCode === '8') sv3LastWicketMethod = 'Stumped';
        else if (outCode === '10') sv3LastWicketMethod = 'Obstructing';
        else if (outCode === '12') sv3LastWicketMethod = 'Retired Out';
        else if (outCode === '14') sv3LastWicketMethod = 'Timed Out';
      }
      if (sv3LastWicketMethod) lastWicketMethod = sv3LastWicketMethod;

      if (sv3.target && Number(sv3.target) > 0) {
        const svTgt = parseInt(String(sv3.target), 10);
        if (!isNaN(svTgt) && svTgt > 0) target = svTgt;
      }

      if (Array.isArray(sv3.lastovers) && sv3.lastovers.length > 0) {
        const parsedOversRaw = sv3.lastovers
          .map((overObj: any) => {
            if (!overObj || !Array.isArray(overObj.overinfo) || overObj.overinfo.length === 0) return null;
            const rawNumCand = overObj.overnum ?? overObj.over ?? overObj.ov ?? overObj.o;
            const parsedNum =
              typeof rawNumCand === 'number'
                ? rawNumCand
                : parseInt(String(rawNumCand ?? '').replace(/\D/g, ''), 10);
            const rawNum = !isNaN(parsedNum) && parsedNum > 0 ? parsedNum : undefined;
            const rawBalls = overObj.overinfo
              .map((x: any) => {
                if (x === null || x === undefined) return '';
                if (typeof x === 'object') {
                  const cand = x.u ?? x.b ?? x.val ?? x.runs ?? x.symbol ?? x.text ?? x.v;
                  return cand !== undefined && cand !== null ? String(cand).trim() : '';
                }
                return String(x).trim();
              })
              .filter((x: string) => x && x !== '[object Object]' && !/^(?:\||over|ov)$/i.test(x));
            if (rawBalls.length === 0) return null;
            return { overNumber: rawNum, rawBalls };
          })
          .filter(Boolean) as Array<{ overNumber?: number; rawBalls: string[] }>;

        if (parsedOversRaw.length >= 2 && parsedOversRaw.every((o) => typeof o.overNumber === 'number')) {
          parsedOversRaw.sort((a, b) => (a.overNumber || 0) - (b.overNumber || 0));
        }

        const recentOversList = parsedOversRaw.slice(-2);
        const isFreshInningsZero =
          typeof sv3.over1 === 'string' &&
          /^0\.0$/.test(sv3.over1.trim()) &&
          recentOversList.some((o) => typeof o.overNumber === 'number' && o.overNumber > 2);

        if (!isFreshInningsZero) {
          const collectedBalls: string[] = [];
          for (let i = 0; i < recentOversList.length; i++) {
            const overEntry = recentOversList[i];
            const isNewestOver = i === recentOversList.length - 1;
            const thisOverBalls: string[] = [];
            for (let rbIdx = 0; rbIdx < overEntry.rawBalls.length; rbIdx++) {
              const rbTok = overEntry.rawBalls[rbIdx];
              const isFinalBall = isNewestOver && rbIdx === overEntry.rawBalls.length - 1;
              const norm = normalizeCricketBallToken(rbTok, isFinalBall ? sv3LastWicketMethod : '');
              if (norm) {
                thisOverBalls.push(norm);
                collectedBalls.push(norm);
              }
            }
            if (thisOverBalls.length > 0) {
              recentOversListStructured.push({ overNumber: overEntry.overNumber, balls: thisOverBalls });
            }
          }
          if (collectedBalls.length > 0) {
            sv3LastBallToken = collectedBalls[collectedBalls.length - 1];
            recentBalls.length = 0;
            recentBalls.push(...collectedBalls);
          }
        }
      }

      if (typeof sv3.comment1 === 'string' && sv3.comment1.trim()) {
        if (!statusText || /\b(?:need[s]?\s+\d+|won\s+by|innings\s+break|trail\s+by|lead\s+by)\b/i.test(sv3.comment1)) {
          statusText = sv3.comment1.trim();
        }
      }

      if (typeof sv3.B === 'string' && sv3.B.trim()) {
        const candB = sv3.B.trim();
        if (
          /\b(?:won\s+by|innings\s+break|match\s+tied|match\s+drawn|no\s+result|abandoned|completed|stumps|lunch|tea|delayed|need[s]?\s+\d+|opt(?:ed)?\s+to|elected\s+to|trail\s+by|lead\s+by)\b/i.test(
            candB
          ) ||
          candB.includes('🏆')
        ) {
          statusText = candB;
        }
        if (/\b(?:won\s+by|match\s+tied|match\s+drawn|no\s+result|abandoned|completed)\b/i.test(candB) || candB.includes('🏆')) {
          isFinishedMatch = true;
        }
        const dramaFromSv3 = detectLiveDramaEvent(candB, sv3.comment1);
        if (dramaFromSv3) {
          liveDramaEvent = dramaFromSv3;
          liveDramaText = candB;
        }
        if (/^(?:run|runs|boundary\s*check|over|ov)$/i.test(candB) && sv3LastBallToken) {
          liveBallEvent = normalizeCricketBallToken(sv3LastBallToken, sv3LastWicketMethod);
        } else {
          liveBallEvent = normalizeCricketBallToken(candB, sv3LastWicketMethod);
        }
      } else {
        const dramaFromComment = detectLiveDramaEvent(typeof sv3.comment1 === 'string' ? sv3.comment1 : '');
        if (dramaFromComment) {
          liveDramaEvent = dramaFromComment;
          liveDramaText = String(sv3.comment1 || '').trim();
        }
        if (sv3LastBallToken) {
          liveBallEvent = normalizeCricketBallToken(sv3LastBallToken, sv3LastWicketMethod);
        }
      }

      if (typeof sv3.mt === 'string') {
        const mtUpper = sv3.mt.toUpperCase();
        if (mtUpper.includes('T10') || mtUpper === '10') {
          detectedFormat = '10';
          detectedMaxOvers = 10;
        } else if (mtUpper.includes('ODI') || mtUpper === '50') {
          detectedFormat = '50';
          detectedMaxOvers = 50;
        } else if (mtUpper.includes('100')) {
          detectedFormat = '100';
          detectedMaxOvers = 20;
        } else if (mtUpper.includes('T20') || mtUpper === '20') {
          detectedFormat = '20';
          detectedMaxOvers = 20;
        } else if (mtUpper.includes('TEST') || mtUpper === 'FC') {
          detectedFormat = 'test';
          detectedMaxOvers = 90;
        }
      }

      if (typeof sv3.over1 === 'string' && sv3.over1.trim() && liveBallEvent) {
        const bpoSv3 = detectedFormat === '100' ? 5 : 6;
        const [ovWholeStr, ovBallStr] = sv3.over1.trim().split('.');
        const owSv3 = parseInt(ovWholeStr || '0', 10) || 0;
        const obSv3 = parseInt(ovBallStr || '0', 10) || 0;
        const expectedOverNumSv3 = obSv3 > 0 ? owSv3 + 1 : owSv3;
        const expectedLegalSv3 = obSv3 > 0 ? obSv3 : owSv3 > 0 ? bpoSv3 : 0;
        const isRebowledSv3 = (tok: string) => /^(?:WD(?:\+\d+|\+W)?|NB(?:\+\d+|\+W)?(?:\s*🔥)?)$/i.test(String(tok || '').trim());
        const isConcreteLegalSv3 = (tok: string) => {
          const t = String(tok || '').trim();
          if (!t || isRebowledSv3(t)) return false;
          if (/^(?:ball|over|ov|boundary\s*check|third\s*umpire|drinks|timeout|innings\s*break)$/i.test(t)) return false;
          return /^(?:\.|0|[1-6]|(?:W|C|B|LBW|RO|R|ST|HW|RET|Wkt|Wickets|Caught|Bowled|Run\s*Out|Stumped|Hit\s*Wicket|Retired\s*Out)(?:\+\d+)?|\d+(?:lb|b)|(?:Leg\s*Bye|Bye)(?:\s+\d+)?)$/i.test(
            t
          );
        };

        if (expectedOverNumSv3 > 0 && expectedLegalSv3 > 0 && isConcreteLegalSv3(liveBallEvent)) {
          const lastOvSv3 = recentOversListStructured[recentOversListStructured.length - 1];
          if (
            lastOvSv3 &&
            (lastOvSv3.overNumber === expectedOverNumSv3 || (lastOvSv3.overNumber === undefined && expectedLegalSv3 > 1))
          ) {
            const curLegalSv3 = lastOvSv3.balls.filter((b) => !isRebowledSv3(b)).length;
            if (curLegalSv3 === expectedLegalSv3 - 1) {
              lastOvSv3.overNumber = expectedOverNumSv3;
              lastOvSv3.balls.push(liveBallEvent);
              recentBalls.push(liveBallEvent);
              sv3LastBallToken = liveBallEvent;
            }
          } else if (expectedLegalSv3 === 1 && lastOvSv3 && lastOvSv3.overNumber === expectedOverNumSv3 - 1) {
            recentOversListStructured.push({ overNumber: expectedOverNumSv3, balls: [liveBallEvent] });
            if (recentOversListStructured.length > 2) {
              recentOversListStructured.splice(0, recentOversListStructured.length - 2);
            }
            recentBalls.push(liveBallEvent);
            sv3LastBallToken = liveBallEvent;
          } else if (
            recentOversListStructured.length === 0 &&
            expectedOverNumSv3 === 1 &&
            expectedLegalSv3 === 1 &&
            !hasExplicitUpcomingText
          ) {
            recentOversListStructured.push({ overNumber: 1, balls: [liveBallEvent] });
            recentBalls.push(liveBallEvent);
            sv3LastBallToken = liveBallEvent;
          }
        }
      }

      const p1IdFromSv3 = sv3.p1f ? String(sv3.p1f).replace(/^p_/, '').replace(/\*/g, '').trim() : '';
      const p2IdFromSv3 = sv3.p2f ? String(sv3.p2f).replace(/^p_/, '').replace(/\*/g, '').trim() : '';
      if (p1IdFromSv3) onCreaseIds.push(p1IdFromSv3);
      if (p2IdFromSv3 && p2IdFromSv3 !== p1IdFromSv3) onCreaseIds.push(p2IdFromSv3);

      if (typeof sv3.p === 'string' && sv3.p.trim()) {
        const rawTokens = sv3.p.split('.').map((s: string) => s.trim()).filter(Boolean);
        const alphaTokens = rawTokens.filter((tok: string) => /[A-Za-z]/.test(tok));
        for (const tok of alphaTokens) {
          const cleanId = tok.replace(/^p_/, '').replace(/\*/g, '').trim();
          if (tok.includes('*')) strikeBatterId = cleanId;
          if (cleanId && !onCreaseIds.includes(cleanId)) onCreaseIds.push(cleanId);
        }
      }

      if (!strikeBatterId) {
        const p1Id = p1IdFromSv3 || onCreaseIds[0] || '';
        const p2Id = p2IdFromSv3 || onCreaseIds[1] || '';
        if (Number(sv3.os1) === 1 || sv3.os1 === true) strikeBatterId = p1Id;
        else if (Number(sv3.os2) === 1 || sv3.os2 === true) strikeBatterId = p2Id;
        else if (typeof sv3.s === 'string' && sv3.s.includes('*')) {
          const parts = sv3.s.includes('/') ? sv3.s.split('/') : sv3.s.split('.');
          if (parts[0]?.includes('*')) strikeBatterId = p1Id;
          else if (parts[1]?.includes('*')) strikeBatterId = p2Id;
        } else if (String(sv3.ball1 || '').includes('*') || String(sv3.run1 || '').includes('*')) {
          strikeBatterId = p1Id;
        } else if (String(sv3.ball2 || '').includes('*') || String(sv3.run2 || '').includes('*')) {
          strikeBatterId = p2Id;
        } else if (typeof sv3.os1 === 'string' && sv3.os1.trim() && sv3.os1 !== '0') {
          strikeBatterId = sv3.os1.replace(/^p_/, '').replace(/\*/g, '').trim();
        }
      }

      if (typeof sv3.b === 'string' && sv3.b.trim()) {
        crexBowlerRaw = sv3.b.trim();
        crexBowlerId = crexBowlerRaw.split('.')[0].replace(/^p_/, '').replace(/\*/g, '').trim();
      } else if (typeof sv3.q === 'string' && sv3.q.trim()) {
        crexBowlerRaw = sv3.q.trim();
        crexBowlerId = crexBowlerRaw.split('.')[0].replace(/^p_/, '').replace(/\*/g, '').trim();
      }
    }

    const cleanCrexName = (val?: string) =>
      String(val || '')
        .replace(/\*+$/, '')
        .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

    const decodeCrexBowler = (raw: string, bpo: number) => {
      const beforeSlash = String(raw || '').split('/')[0] || '';
      const parts = beforeSlash.split('.');
      const pId = (parts[0] || '').replace(/^p_/, '').replace(/\*/g, '').trim();
      const mappedName = cleanCrexName(lookupPlayerName(pId));
      const name = mappedName || cleanCrexName(pId) || 'Bowler';
      const isRawUnmappedCode = !mappedName && isRawCrexPlayerCode(pId);
      const runsVal = parseInt(parts[1] || '0', 10) || 0;
      const ballsVal = parseInt(parts[2] || '0', 10) || 0;
      const maidensVal = parseInt(parts[3] || '0', 10) || 0;
      const wicketsVal = parseInt(parts[4] || '0', 10) || 0;
      const ovWhole = Math.floor(ballsVal / bpo);
      const ovRem = ballsVal % bpo;
      const oversStr = `${ovWhole}.${ovRem}`;
      const oversDec = ballsVal / bpo;
      const econStr = oversDec > 0 ? (runsVal / oversDec).toFixed(2) : '0.00';
      return {
        pId,
        name,
        isRawUnmappedCode,
        wickets: wicketsVal,
        runs: runsVal,
        balls: ballsVal,
        overs: oversStr,
        maidens: maidensVal,
        economy: econStr,
      };
    };

    const decodeCrexBatter = (raw: string) => {
      const beforeSlash = String(raw || '').split('/')[0] || '';
      const parts = beforeSlash.split('.');
      const pId = (parts[0] || '').replace(/^p_/, '').replace(/\*/g, '').trim();
      const mappedName = cleanCrexName(lookupPlayerName(pId));
      const name = mappedName || cleanCrexName(pId) || 'Player';
      const isRawUnmappedCode = !mappedName && isRawCrexPlayerCode(pId);
      if (parts.length <= 1) {
        return { pId, name, isRawUnmappedCode, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, yetToBat: true };
      }
      const runsVal = parseInt(parts[1], 10) || 0;
      const ballsVal = parseInt(parts[2], 10) || 0;
      const foursVal = parseInt(parts[3], 10) || 0;
      const sixesVal = parseInt(parts[4], 10) || 0;
      const outCode = (parts[7] || '').trim();
      if (parts.length <= 5 || !outCode || outCode === '0') {
        return {
          pId,
          name,
          isRawUnmappedCode,
          runs: runsVal,
          balls: ballsVal,
          fours: foursVal,
          sixes: sixesVal,
          isOut: false,
          yetToBat: false,
          wicketType: 'not out',
        };
      }
      const resolveSubName = (rawField?: string) => {
        const cleaned = cleanCrexName(String(rawField || '').split(/[\/^]/)[0]);
        if (!cleaned) return '';
        if (/^sub$/i.test(cleaned)) return '(sub)';
        const looked = cleanCrexName(lookupPlayerName(cleaned));
        return looked || (isRawCrexPlayerCode(cleaned) ? '' : cleaned);
      };
      const p8Name = parts[8] ? resolveSubName(parts[8]) : '';
      const p9Name = parts[9] ? resolveSubName(parts[9]) : '';
      let wicketType = 'out';
      let isOutFlag = true;
      if (outCode === '1') wicketType = p8Name ? `b ${p8Name}` : 'bowled';
      else if (outCode === '2') {
        if (p9Name && p8Name && p9Name.toLowerCase() === p8Name.toLowerCase()) wicketType = `c & b ${p8Name}`;
        else if (p9Name && p8Name) wicketType = `c ${p9Name} b ${p8Name}`;
        else if (p8Name) wicketType = `caught b ${p8Name}`;
        else if (p9Name) wicketType = `c ${p9Name}`;
        else wicketType = 'caught';
      } else if (outCode === '3') wicketType = p8Name ? `c & b ${p8Name}` : 'c & b';
      else if (outCode === '4') {
        if (p8Name && p9Name && p8Name.toLowerCase() !== p9Name.toLowerCase()) wicketType = `run out (${p8Name} / ${p9Name})`;
        else {
          const singleFld = p9Name || p8Name;
          wicketType = singleFld ? `run out (${singleFld})` : 'run out';
        }
      } else if (outCode === '5') wicketType = p8Name ? `lbw b ${p8Name}` : 'lbw';
      else if (outCode === '6') wicketType = p8Name ? `hit wicket b ${p8Name}` : 'hit wicket';
      else if (outCode === '7') {
        if (p9Name && p8Name) wicketType = `c ${p9Name} b ${p8Name}`;
        else if (p8Name) wicketType = `c (wk) b ${p8Name}`;
        else if (p9Name) wicketType = `c ${p9Name}`;
        else wicketType = 'caught';
      } else if (outCode === '8') {
        if (p9Name && p8Name) wicketType = `st ${p9Name} b ${p8Name}`;
        else if (p8Name) wicketType = `st (wk) b ${p8Name}`;
        else if (p9Name) wicketType = `st ${p9Name}`;
        else wicketType = 'stumped';
      } else if (outCode === '9') wicketType = p8Name ? `run out (mankad b ${p8Name})` : 'run out (mankad)';
      else if (outCode === '10') wicketType = 'obstructing the field';
      else if (outCode === '11') {
        wicketType = 'retired hurt';
        isOutFlag = false;
      } else if (outCode === '12') wicketType = 'retired out';
      else if (outCode === '13') {
        wicketType = 'absent hurt';
        isOutFlag = false;
      } else if (outCode === '14') wicketType = 'timed out';

      return {
        pId,
        name,
        isRawUnmappedCode,
        runs: runsVal,
        balls: ballsVal,
        fours: foursVal,
        sixes: sixesVal,
        isOut: isOutFlag,
        yetToBat: false,
        wicketType,
      };
    };

    if (sc4.length > 0) {
      const bpo = detectedFormat === '100' ? 5 : 6;
      const parsedInningsList: Array<{
        idx: number;
        tId: string;
        isTeam1Innings: boolean;
        cleanStats: any[];
        decodedBatters: any[];
        decodedBowlers: any[];
        innRuns: number;
        innWkts: number;
        innOvWhole: number;
        innOvBalls: number;
        innTotalBalls: number;
        innFormattedScore?: string;
        hasStarted: boolean;
      }> = [];

      let firstAssignedTeam1: boolean | null = null;
      let firstAssignedTid = '';

      for (let idx = 0; idx < sc4.length; idx++) {
        const inn = sc4[idx];
        if (!inn || typeof inn !== 'object') continue;
        const tId = String(inn.c || '').replace(/^t_/, '');
        const tInfo = teamMap[tId] || { name: tId, short: tId };
        const rawBatters = Array.isArray(inn.b) ? inn.b : [];
        const decodedBatters = rawBatters
          .map((bStr: string) => decodeCrexBatter(bStr))
          .filter((bObj: any) => bObj && bObj.name && !/^\d+$/.test(bObj.name) && !(bObj.yetToBat && bObj.isRawUnmappedCode));
        const rawBowlers = Array.isArray(inn.a) ? inn.a : [];
        const decodedBowlers = rawBowlers
          .map((bwStr: string) => decodeCrexBowler(bwStr, bpo))
          .filter((bwObj: any) => bwObj && bwObj.name && !bwObj.isRawUnmappedCode);

        if (Array.isArray(inn.f)) {
          for (const yIdRaw of inn.f) {
            const yId = String(yIdRaw || '').replace(/^p_/, '').trim();
            const yName = yId ? lookupPlayerName(yId) : '';
            if (!yId || !yName) continue;
            if (!decodedBatters.some((x: any) => x.pId === yId || x.name === yName)) {
              decodedBatters.push({
                pId: yId,
                name: yName,
                runs: 0,
                balls: 0,
                fours: 0,
                sixes: 0,
                isOut: false,
                yetToBat: true,
              });
            }
          }
        }

        let innFormattedScore: string | undefined;
        let innRuns = 0;
        let innWkts = 0;
        let innOvWhole = 0;
        let innOvBalls = 0;
        let innTotalBalls = 0;
        if (typeof inn.d === 'string' && inn.d.trim()) {
          const dm = inn.d.trim().match(/^(\d{1,3})\/(\d{1,2})(?:\((\d+(?:\.\d+)?))?/);
          if (dm) {
            innRuns = parseInt(dm[1], 10) || 0;
            innWkts = parseInt(dm[2], 10) || 0;
            const ballOrOvStr = dm[3] || '';
            if (ballOrOvStr) {
              if (ballOrOvStr.includes('.')) {
                const [ow, ob] = ballOrOvStr.split('.');
                innOvWhole = parseInt(ow || '0', 10) || 0;
                innOvBalls = parseInt(ob || '0', 10) || 0;
                innTotalBalls = innOvWhole * bpo + innOvBalls;
              } else {
                innTotalBalls = parseInt(ballOrOvStr, 10) || 0;
                innOvWhole = Math.floor(innTotalBalls / bpo);
                innOvBalls = innTotalBalls % bpo;
              }
              innFormattedScore = `${innRuns}/${innWkts} (${innOvWhole}.${innOvBalls})`;
            } else {
              innFormattedScore = `${innRuns}/${innWkts}`;
            }
          }
        }

        const hasStarted =
          innRuns > 0 ||
          innWkts > 0 ||
          innTotalBalls > 0 ||
          decodedBatters.some((b: any) => !b.yetToBat && (b.runs > 0 || b.balls > 0 || b.isOut));

        let isTeam1Innings: boolean;
        if (crexTeam1Fkey && tId === crexTeam1Fkey) isTeam1Innings = true;
        else if (crexTeam2Fkey && tId === crexTeam2Fkey) isTeam1Innings = false;
        else {
          const matchedToTeam = matchCricketTeamToken(tInfo.short, team1, team2) || matchCricketTeamToken(tInfo.name, team1, team2);
          if (matchedToTeam) isTeam1Innings = matchedToTeam.toLowerCase() === team1.toLowerCase();
          else if (firstAssignedTeam1 !== null && tId !== firstAssignedTid) isTeam1Innings = !firstAssignedTeam1;
          else isTeam1Innings = idx === 0;
        }
        if (idx === 1 && firstAssignedTeam1 !== null && tId !== firstAssignedTid && isTeam1Innings === firstAssignedTeam1) {
          isTeam1Innings = !firstAssignedTeam1;
        }
        if (idx === 0) {
          firstAssignedTeam1 = isTeam1Innings;
          firstAssignedTid = tId;
        }

        const cleanStats = decodedBatters.map(({ pId: _pId, isRawUnmappedCode: _raw, ...rest }: any) => rest);
        parsedInningsList.push({
          idx,
          tId,
          isTeam1Innings,
          cleanStats,
          decodedBatters,
          decodedBowlers,
          innRuns,
          innWkts,
          innOvWhole,
          innOvBalls,
          innTotalBalls,
          innFormattedScore,
          hasStarted,
        });
      }

      if (parsedInningsList.some((i) => i.hasStarted)) {
        hasCrexSc4Started = true;
        isUpcoming = false;
        team1ScoreStr = undefined;
        team2ScoreStr = undefined;
        firstInningsScore = undefined;
      }

      const isSecondInningsStarted =
        (parsedInningsList.length >= 2 && parsedInningsList[parsedInningsList.length - 1].hasStarted) ||
        Boolean(sv3 && (Number(sv3.inning) >= 2 || sv3.secondHalf === true));

      if (isSecondInningsStarted && parsedInningsList.length === 1 && parsedInningsList[0].hasStarted) {
        const firstInn = parsedInningsList[0];
        const secondTid = firstInn.isTeam1Innings ? crexTeam2Fkey || 't2' : crexTeam1Fkey || 't1';
        parsedInningsList.push({
          idx: 1,
          tId: secondTid,
          isTeam1Innings: !firstInn.isTeam1Innings,
          cleanStats: [],
          decodedBatters: [],
          decodedBowlers: [],
          innRuns: 0,
          innWkts: 0,
          innOvWhole: 0,
          innOvBalls: 0,
          innTotalBalls: 0,
          innFormattedScore: undefined,
          hasStarted: true,
        });
      }

      const activeInn =
        isSecondInningsStarted && parsedInningsList.length >= 2
          ? parsedInningsList[parsedInningsList.length - 1]
          : parsedInningsList[0];

      if (activeInn && sv3 && typeof sv3 === 'object' && !isFinishedMatch) {
        if (typeof sv3.score1 === 'string' && sv3.score1.includes('-')) {
          const [sRunsStr, sWktsStr] = sv3.score1.split('-');
          const sRuns = parseInt(sRunsStr, 10);
          const sWkts = parseInt(sWktsStr, 10);
          const sOverStr = typeof sv3.over1 === 'string' ? sv3.over1.trim() : '';
          const [sOwStr, sObStr] = sOverStr.split('.');
          const sOw = parseInt(sOwStr || '0', 10) || 0;
          const sOb = parseInt(sObStr || '0', 10) || 0;
          const sTotalBalls = sOw * bpo + sOb;
          if (!isNaN(sRuns) && !isNaN(sWkts) && (sTotalBalls >= activeInn.innTotalBalls || sRuns >= activeInn.innRuns)) {
            activeInn.innRuns = sRuns;
            activeInn.innWkts = sWkts;
            activeInn.innOvWhole = sOw;
            activeInn.innOvBalls = sOb;
            activeInn.innTotalBalls = sTotalBalls;
            activeInn.innFormattedScore = `${sRuns}/${sWkts} (${sOw}.${sOb})`;
            activeInn.hasStarted = activeInn.hasStarted || sRuns > 0 || sWkts > 0 || sTotalBalls > 0;
          }
        }

        const parseCompactSv3BatterPair = (sVal: any) => {
          if (typeof sVal !== 'string' || !sVal.trim()) return { isExplicitPair: false };
          const parseNums = (half: string) => {
            const nums = half
              .replace(/\*/g, '')
              .trim()
              .split('.')
              .map((tok) => {
                const digits = tok.replace(/\D/g, '');
                return digits !== '' ? parseInt(digits, 10) : NaN;
              });
            if (nums.length >= 2 && !isNaN(nums[0]) && !isNaN(nums[1])) {
              return {
                runs: nums[0],
                balls: nums[1],
                fours: !isNaN(nums[2]) ? nums[2] : 0,
                sixes: !isNaN(nums[3]) ? nums[3] : 0,
              };
            }
            return undefined;
          };
          if (sVal.includes('/')) {
            const halves = sVal.split('/');
            return { half1: parseNums(halves[0] || ''), half2: parseNums(halves[1] || ''), isExplicitPair: true };
          }
          const singleStats = parseNums(sVal);
          if (!singleStats) return { isExplicitPair: false };
          const p1Strike = Number(sv3.os1) === 1 || sv3.os1 === true;
          const p2Strike = Number(sv3.os2) === 1 || sv3.os2 === true;
          if (p2Strike && !p1Strike) return { half2: singleStats, isExplicitPair: false };
          return { half1: singleStats, isExplicitPair: false };
        };
        const compactPair = parseCompactSv3BatterPair(sv3.s);

        const domCrexBatters: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number }> = [];
        try {
          const domBatRegex = /([A-Z][A-Za-z.'\s-]{1,28}?)\*?\s+(\d{1,3})\s*\(\s*(\d{1,3})\s*\)\s*(?:4s:\s*(\d{1,2})\s*6s:\s*(\d{1,2}))?/g;
          let dmB: RegExpExecArray | null;
          while ((dmB = domBatRegex.exec(bodyText)) !== null && domCrexBatters.length < 4) {
            const cName = cleanCrexName(dmB[1].replace(/^\+\s*/, ''));
            if (cName && !isRawCrexPlayerCode(cName) && !/^(?:last|recent|over|overs|run|runs|target|crr|rrr|par)$/i.test(cName)) {
              domCrexBatters.push({
                name: cName,
                runs: parseInt(dmB[2], 10) || 0,
                balls: parseInt(dmB[3], 10) || 0,
                fours: parseInt(dmB[4] || '0', 10) || 0,
                sixes: parseInt(dmB[5] || '0', 10) || 0,
              });
            }
          }
        } catch {}

        const syncSv3Batter = (
          pIdRaw: any,
          nameFallback: any,
          rRaw: any,
          bRaw: any,
          f4Raw: any,
          s6Raw: any,
          compactFallback?: { runs?: number; balls?: number; fours?: number; sixes?: number }
        ) => {
          const pId = String(pIdRaw || '').replace(/^p_/, '').trim();
          if (!pId && !nameFallback) return;
          const bName = cleanCrexName(lookupPlayerName(pId) || String(nameFallback || pId));
          const rawRVal = parseInt(String(rRaw ?? '').replace(/\D/g, ''), 10);
          const rawBVal = parseInt(String(bRaw ?? '').replace(/\D/g, ''), 10);
          const rawF4Val = parseInt(String(f4Raw ?? '').replace(/\D/g, ''), 10);
          const rawS6Val = parseInt(String(s6Raw ?? '').replace(/\D/g, ''), 10);
          const hasExplicitRaw = !isNaN(rawRVal) || !isNaN(rawBVal);
          const usableCompact = !hasExplicitRaw || compactPair.isExplicitPair ? compactFallback : undefined;
          const hasCompact = typeof usableCompact?.runs === 'number' && typeof usableCompact?.balls === 'number';

          const bNameLower = bName.toLowerCase();
          const domMatch = domCrexBatters.find((db) => db.name.toLowerCase() === bNameLower);

          const rVal = Math.max(
            hasExplicitRaw || hasCompact ? (!isNaN(rawRVal) ? rawRVal : usableCompact?.runs ?? 0) : 0,
            domMatch?.runs ?? 0
          );
          const bVal = Math.max(
            hasExplicitRaw || hasCompact ? (!isNaN(rawBVal) ? rawBVal : usableCompact?.balls ?? 0) : 0,
            domMatch?.balls ?? 0
          );
          const f4Val = Math.max(
            hasExplicitRaw || hasCompact ? (!isNaN(rawF4Val) ? rawF4Val : usableCompact?.fours ?? 0) : 0,
            domMatch?.fours ?? 0
          );
          const s6Val = Math.max(
            hasExplicitRaw || hasCompact ? (!isNaN(rawS6Val) ? rawS6Val : usableCompact?.sixes ?? 0) : 0,
            domMatch?.sixes ?? 0
          );

          const existingIdx = activeInn.decodedBatters.findIndex(
            (x: any) => (pId && x.pId === pId) || cleanCrexName(x.name).toLowerCase() === bNameLower
          );
          if (existingIdx !== -1) {
            const cur = activeInn.decodedBatters[existingIdx];
            const bestRuns = Math.max(cur.runs || 0, rVal);
            const bestBalls = Math.max(cur.balls || 0, bVal);
            const bestFours = Math.max(cur.fours || 0, f4Val);
            const bestSixes = Math.max(cur.sixes || 0, s6Val);
            if (!cur.isOut && (bestBalls > (cur.balls || 0) || bestRuns > (cur.runs || 0) || cur.yetToBat || cur.wicketType !== 'not out')) {
              activeInn.decodedBatters[existingIdx] = {
                ...cur,
                name: bName,
                runs: bestRuns,
                balls: bestBalls,
                fours: bestFours,
                sixes: bestSixes,
                isOut: false,
                yetToBat: false,
                wicketType: 'not out',
              };
            }
          } else if (bName && !isRawCrexPlayerCode(bName)) {
            activeInn.decodedBatters.push({
              pId: pId || bName,
              name: bName,
              runs: rVal,
              balls: bVal,
              fours: f4Val,
              sixes: s6Val,
              isOut: false,
              yetToBat: false,
              wicketType: 'not out',
            });
          }
        };

        if (sv3.p1f || sv3.player_full_name1 || sv3.pname1) {
          syncSv3Batter(
            sv3.p1f,
            sv3.player_full_name1 || sv3.pname1,
            sv3.run1 ?? sv3.r1,
            sv3.ball1 ?? sv3.b1,
            sv3.four1 ?? sv3.f1,
            sv3.six1 ?? sv3.s1,
            compactPair.half1
          );
        }
        if (sv3.p2f || sv3.player_full_name2 || sv3.pname2) {
          syncSv3Batter(
            sv3.p2f,
            sv3.player_full_name2 || sv3.pname2,
            sv3.run2 ?? sv3.r2,
            sv3.ball2 ?? sv3.b2,
            sv3.four2 ?? sv3.f2,
            sv3.six2 ?? sv3.s2,
            compactPair.half2
          );
        }

        const sv3BowlerFallback = cleanCrexName(
          sv3.bowler_full_name || sv3.bname || (sv3.b ? lookupPlayerName(String(sv3.b).split('.')[0]) : '')
        );
        const buildSv3FallbackWicket = (methodStr?: string) => {
          const mLow = String(methodStr || '').trim().toLowerCase();
          if (!mLow) return 'out';
          if (sv3BowlerFallback) {
            if (mLow === 'bowled') return `b ${sv3BowlerFallback}`;
            if (mLow === 'lbw') return `lbw b ${sv3BowlerFallback}`;
            if (mLow === 'caught & bowled') return `c & b ${sv3BowlerFallback}`;
            if (mLow === 'caught') return `caught b ${sv3BowlerFallback}`;
            if (mLow === 'stumped') return `st (wk) b ${sv3BowlerFallback}`;
            if (mLow === 'hit wicket') return `hit wicket b ${sv3BowlerFallback}`;
          }
          return mLow;
        };

        const sv3OnCreaseNameSet = new Set(
          [
            cleanCrexName(lookupPlayerName(sv3.p1f || '') || String(sv3.player_full_name1 || sv3.pname1 || '')),
            cleanCrexName(lookupPlayerName(sv3.p2f || '') || String(sv3.player_full_name2 || sv3.pname2 || '')),
          ]
            .map((n) => n.toLowerCase())
            .filter(Boolean)
        );
        const isBatterCurrentlyOnCrease = (bObj: any) =>
          Boolean((bObj.pId && onCreaseIds.includes(bObj.pId)) || (bObj.name && sv3OnCreaseNameSet.has(cleanCrexName(bObj.name).toLowerCase())));

        const lwId = typeof sv3.lwfkey === 'string' ? sv3.lwfkey.replace(/^p_/, '').trim() : '';
        const lwNameNorm = cleanCrexName(lastWicketBatter).toLowerCase();
        if (lwId || lwNameNorm) {
          for (let bi = 0; bi < activeInn.decodedBatters.length; bi++) {
            const bObj = activeInn.decodedBatters[bi];
            const matchesLw = (lwId && bObj.pId === lwId) || (lwNameNorm && cleanCrexName(bObj.name).toLowerCase() === lwNameNorm);
            if (matchesLw && !bObj.isOut && !isBatterCurrentlyOnCrease(bObj)) {
              activeInn.decodedBatters[bi] = {
                ...bObj,
                isOut: true,
                yetToBat: false,
                wicketType:
                  bObj.wicketType && bObj.wicketType !== 'not out' && bObj.wicketType !== 'out'
                    ? bObj.wicketType
                    : buildSv3FallbackWicket(sv3LastWicketMethod),
              };
            }
          }
        }

        let currentOutCount = activeInn.decodedBatters.filter((bObj: any) => bObj.isOut).length;
        if (activeInn.innWkts > currentOutCount && (onCreaseIds.length > 0 || sv3OnCreaseNameSet.size > 0)) {
          for (let bi = 0; bi < activeInn.decodedBatters.length && currentOutCount < activeInn.innWkts; bi++) {
            const bObj = activeInn.decodedBatters[bi];
            if (!bObj.yetToBat && !bObj.isOut && !isBatterCurrentlyOnCrease(bObj)) {
              activeInn.decodedBatters[bi] = {
                ...bObj,
                isOut: true,
                yetToBat: false,
                wicketType:
                  bObj.wicketType && bObj.wicketType !== 'not out' && bObj.wicketType !== 'out'
                    ? bObj.wicketType
                    : buildSv3FallbackWicket(sv3LastWicketMethod),
              };
              currentOutCount++;
            }
          }
        }

        activeInn.cleanStats = activeInn.decodedBatters.map(({ pId: _pId, isRawUnmappedCode: _raw, ...rest }: any) => rest);

        const upsertSv3BowlerEntry = (bwNameRaw: any, bwrRaw: any, ovRaw: any, ecoRaw: any, bwIdRaw?: any) => {
          const bwName = cleanCrexName(String(bwNameRaw || ''));
          const bwrStr = String(bwrRaw || '').trim();
          if (!bwName || isRawCrexPlayerCode(bwName) || !bwrStr.includes('-')) return;
          const bwId = String(bwIdRaw || '').split('.')[0].replace(/^p_/, '').trim();
          const [wStr, rStr] = bwrStr.split('-');
          const wVal = parseInt(wStr, 10) || 0;
          const rVal = parseInt(rStr, 10) || 0;
          const ovStr = String(ovRaw || '0.0').replace(/[()]/g, '').trim();
          const [bwOw, bwOb] = ovStr.split('.');
          const bwBalls = (parseInt(bwOw || '0', 10) || 0) * bpo + (parseInt(bwOb || '0', 10) || 0);
          const econStr = bwBalls > 0 ? (rVal / (bwBalls / bpo)).toFixed(2) : String(ecoRaw || '0.00');
          const existingBwIdx = activeInn.decodedBowlers.findIndex(
            (x: any) => (bwId && x.pId === bwId) || cleanCrexName(x.name).toLowerCase() === bwName.toLowerCase()
          );
          if (existingBwIdx !== -1) {
            const curBw = activeInn.decodedBowlers[existingBwIdx];
            if (bwBalls >= (curBw.balls || 0)) {
              activeInn.decodedBowlers[existingBwIdx] = {
                ...curBw,
                name: bwName,
                wickets: Math.max(curBw.wickets || 0, wVal),
                runs: Math.max(curBw.runs || 0, rVal),
                balls: bwBalls,
                overs: ovStr,
                economy: econStr,
              };
            }
          } else {
            activeInn.decodedBowlers.push({
              pId: bwId || bwName,
              name: bwName,
              isRawUnmappedCode: false,
              wickets: wVal,
              runs: rVal,
              balls: bwBalls,
              overs: ovStr,
              maidens: 0,
              economy: econStr,
            });
          }
        };

        if (sv3.q && typeof sv3.q === 'string' && sv3.q.includes('.')) {
          const decodedQ = decodeCrexBowler(sv3.q, bpo);
          if (!decodedQ.isRawUnmappedCode) {
            upsertSv3BowlerEntry(decodedQ.name, `${decodedQ.wickets}-${decodedQ.runs}`, decodedQ.overs, decodedQ.economy, decodedQ.pId);
          }
        }
        if (sv3.lbname && typeof sv3.lbwicket === 'string' && sv3.lbwicket.includes('-')) {
          upsertSv3BowlerEntry(sv3.lbname, sv3.lbwicket, sv3.lbover, undefined);
        }
        if (sv3.lbname2 && typeof sv3.lbwicket2 === 'string' && sv3.lbwicket2.includes('-')) {
          upsertSv3BowlerEntry(sv3.lbname2, sv3.lbwicket2, sv3.lbover2, undefined);
        }
        if ((sv3.bowler_full_name || sv3.bname) && typeof sv3.bwr === 'string' && sv3.bwr.includes('-')) {
          upsertSv3BowlerEntry(sv3.bowler_full_name || sv3.bname, sv3.bwr, sv3.bover, sv3.beco, sv3.b);
        }
      }

      for (const pInn of parsedInningsList) {
        const cleanBowlers = pInn.decodedBowlers.map(({ pId: _pId, isRawUnmappedCode: _raw, balls: _balls, ...rest }: any) => rest);
        if (pInn.isTeam1Innings) {
          if (pInn.cleanStats.length > 0) {
            team1BattingStats = pInn.cleanStats;
            playerList1 = pInn.cleanStats.map((p: any) => p.name);
          }
          if (cleanBowlers.length > 0) team1BowlingStats = cleanBowlers;
          if (pInn.innFormattedScore && pInn.hasStarted) team1ScoreStr = pInn.innFormattedScore;
        } else {
          if (pInn.cleanStats.length > 0) {
            team2BattingStats = pInn.cleanStats;
            playerList2 = pInn.cleanStats.map((p: any) => p.name);
          }
          if (cleanBowlers.length > 0) team2BowlingStats = cleanBowlers;
          if (pInn.innFormattedScore && pInn.hasStarted) team2ScoreStr = pInn.innFormattedScore;
        }
      }

      const isFirstInningsCompleted =
        isSecondInningsStarted ||
        Boolean(
          parsedInningsList[0]?.hasStarted &&
            (parsedInningsList[0].innWkts >= 10 ||
              parsedInningsList[0].innTotalBalls >= detectedMaxOvers * bpo ||
              /\binnings\s+break\b/i.test(statusText))
        );

      if (isFirstInningsCompleted && parsedInningsList[0]?.hasStarted) {
        if (parsedInningsList.length >= 2) {
          const prevOpponentInn = [...parsedInningsList]
            .slice(0, -1)
            .reverse()
            .find((pi) => pi.hasStarted && activeInn && pi.isTeam1Innings !== activeInn.isTeam1Innings);
          firstInningsScore = (prevOpponentInn || parsedInningsList[0]).innFormattedScore;
        } else {
          firstInningsScore = parsedInningsList[0].innFormattedScore;
        }

        const explicitSv3Target = sv3?.target && Number(sv3.target) > 0 ? parseInt(String(sv3.target), 10) : 0;
        if (explicitSv3Target > 0) {
          target = explicitSv3Target;
        } else if ((!target || target <= 0) && parsedInningsList.length <= 2 && parsedInningsList[0].innRuns > 0) {
          target = parsedInningsList[0].innRuns + 1;
        }

        if (!isSecondInningsStarted && !isFinishedMatch) {
          isUpcoming = false;
          if (!statusText || !/\b(?:break|target|need|won)\b/i.test(statusText)) {
            statusText = target > 0 ? `Innings Break • Target: ${target}` : 'Innings Break';
          }
        }
      } else {
        firstInningsScore = undefined;
        target = 0;
        if (activeInn) {
          if (activeInn.isTeam1Innings) team2ScoreStr = undefined;
          else team1ScoreStr = undefined;
        }
      }

      if (activeInn) {
        battingTeam = activeInn.isTeam1Innings ? team1 : team2;
        bowlingTeam = activeInn.isTeam1Innings ? team2 : team1;
        if (activeInn.hasStarted) {
          score = activeInn.innRuns;
          wickets = activeInn.innWkts;
          overs = activeInn.innOvWhole;
          ballsInOver = activeInn.innOvBalls;
          isUpcoming = false;
        }
        if (activeInn !== parsedInningsList[0] && target && target > 0) {
          if (score >= target) {
            isFinishedMatch = true;
            if (!statusText || /^(?:over|ov)$/i.test(statusText)) {
              statusText = `${battingTeam} won by ${Math.max(1, 10 - wickets)} wickets 🏆`;
            }
          } else if (!isFinishedMatch && (!statusText || /^(?:over|ov|innings\s*break)$/i.test(statusText))) {
            const ballsRem = Math.max(0, detectedMaxOvers * bpo - activeInn.innTotalBalls);
            if (ballsRem > 0) statusText = `${battingTeam} need ${target - score} runs in ${ballsRem} balls`;
          }
        }
        activeBattingStats = activeInn.cleanStats;
        const notOutBatters = activeInn.decodedBatters
          .map((bObj: any, bIdx: number) => ({ ...bObj, bIdx }))
          .filter((bObj: any) => !bObj.isOut && !bObj.yetToBat);

        const b1IdCand = onCreaseIds[0] || '';
        const b2IdCand = onCreaseIds[1] || '';
        const b1NameFallback = String(sv3?.player_full_name1 || sv3?.pname1 || lookupPlayerName(b1IdCand) || '').trim().toLowerCase();
        const b2NameFallback = String(sv3?.player_full_name2 || sv3?.pname2 || lookupPlayerName(b2IdCand) || '').trim().toLowerCase();

        if (b1IdCand || b1NameFallback) {
          const idx1 = activeInn.decodedBatters.findIndex(
            (bObj: any) => !bObj.isOut && ((b1IdCand && bObj.pId === b1IdCand) || (b1NameFallback && bObj.name.toLowerCase() === b1NameFallback))
          );
          if (idx1 !== -1) activeBatsman1Idx = idx1;
        }
        if (b2IdCand || b2NameFallback) {
          const idx2 = activeInn.decodedBatters.findIndex(
            (bObj: any, i: number) =>
              i !== activeBatsman1Idx && !bObj.isOut && ((b2IdCand && bObj.pId === b2IdCand) || (b2NameFallback && bObj.name.toLowerCase() === b2NameFallback))
          );
          if (idx2 !== -1) activeBatsman2Idx = idx2;
        }
        if (activeBatsman1Idx === undefined && notOutBatters[0]) activeBatsman1Idx = notOutBatters[0].bIdx;
        if (activeBatsman2Idx === undefined) {
          const fallback2 = notOutBatters.find((nb: any) => nb.bIdx !== activeBatsman1Idx);
          if (fallback2) activeBatsman2Idx = fallback2.bIdx;
        }

        if (strikeBatterId) {
          const b1Obj = activeBatsman1Idx !== undefined ? activeInn.decodedBatters[activeBatsman1Idx] : undefined;
          const b2Obj = activeBatsman2Idx !== undefined ? activeInn.decodedBatters[activeBatsman2Idx] : undefined;
          const strikeName = lookupPlayerName(strikeBatterId).toLowerCase();
          if (b2Obj && (strikeBatterId === b2Obj.pId || (strikeName && b2Obj.name.toLowerCase() === strikeName))) onStrikeIdx = 1;
          else if (b1Obj && (strikeBatterId === b1Obj.pId || (strikeName && b1Obj.name.toLowerCase() === strikeName))) onStrikeIdx = 0;
        }

        let chosenBowlerObj: any = null;
        if (crexBowlerId && activeInn.decodedBowlers.length > 0) {
          chosenBowlerObj = activeInn.decodedBowlers.find((bw: any) => bw.pId === crexBowlerId);
        }
        if (!chosenBowlerObj && crexBowlerRaw && crexBowlerRaw.includes('.')) {
          const parsedFromSv3 = decodeCrexBowler(crexBowlerRaw, bpo);
          if (!parsedFromSv3.isRawUnmappedCode) chosenBowlerObj = parsedFromSv3;
        }
        if (!chosenBowlerObj && activeInn.decodedBowlers.length > 0) {
          const midOverBowler = [...activeInn.decodedBowlers].reverse().find((bw: any) => bw.balls > 0 && bw.balls % bpo !== 0);
          chosenBowlerObj = midOverBowler || activeInn.decodedBowlers[activeInn.decodedBowlers.length - 1];
        }
        if (chosenBowlerObj) {
          bowler = chosenBowlerObj.name;
          liveBowlerStats = {
            name: chosenBowlerObj.name,
            wickets: chosenBowlerObj.wickets,
            runs: chosenBowlerObj.runs,
            overs: chosenBowlerObj.overs,
            maidens: chosenBowlerObj.maidens,
            economy: chosenBowlerObj.economy,
          };
        }

        batsmen.length = 0;
        const activeCreasePair = [activeBatsman1Idx, activeBatsman2Idx]
          .filter((idx): idx is number => typeof idx === 'number' && idx >= 0 && Boolean(activeInn.decodedBatters[idx]) && !activeInn.decodedBatters[idx].isOut)
          .map((idx) => activeInn.decodedBatters[idx]);
        const batsmenToPublish = activeCreasePair.length > 0 ? activeCreasePair : notOutBatters.slice(0, 2);
        for (const nob of batsmenToPublish) {
          batsmen.push({ name: nob.name, runs: nob.runs, balls: nob.balls, fours: nob.fours, sixes: nob.sixes, isOut: false });
        }
      }
    } else if (sv3 && typeof sv3 === 'object' && !hasExplicitUpcomingText) {
      const bpo = detectedFormat === '100' ? 5 : 6;
      if (typeof sv3.score1 === 'string' && sv3.score1.includes('-')) {
        const [sRunsStr, sWktsStr] = sv3.score1.split('-');
        const sRuns = parseInt(sRunsStr, 10);
        const sWkts = parseInt(sWktsStr, 10);
        const sOverStr = typeof sv3.over1 === 'string' ? sv3.over1.trim() : '';
        const [sOwStr, sObStr] = sOverStr.split('.');
        const sOw = parseInt(sOwStr || '0', 10) || 0;
        const sOb = parseInt(sObStr || '0', 10) || 0;
        const sTotalBalls = sOw * bpo + sOb;
        if (!isNaN(sRuns) && !isNaN(sWkts) && (sRuns > 0 || sWkts > 0 || sTotalBalls > 0 || hasLiveBreakOrPlayClue)) {
          hasCrexSc4Started = true;
          isUpcoming = false;
          score = sRuns;
          wickets = sWkts;
          overs = sOw;
          ballsInOver = sOb;
          if (typeof sv3.a === 'string' && sv3.a.includes('.')) {
            const batKey = sv3.a.split('.')[0].replace(/^t_/, '').trim();
            if (batKey && crexTeam2Fkey && batKey === crexTeam2Fkey) {
              battingTeam = team2;
              bowlingTeam = team1;
            } else if (batKey && crexTeam1Fkey && batKey === crexTeam1Fkey) {
              battingTeam = team1;
              bowlingTeam = team2;
            }
          }
          const isT2BatSv3 = battingTeam.toLowerCase() === team2.toLowerCase();
          const curFmtSv3 = `${sRuns}/${sWkts} (${sOw}.${sOb})`;
          if (isT2BatSv3) team2ScoreStr = curFmtSv3;
          else team1ScoreStr = curFmtSv3;

          if ((Number(sv3.inning) >= 2 || sv3.secondHalf === true) && typeof sv3.score2 === 'string' && sv3.score2.includes('-')) {
            const [r2Str, w2Str] = sv3.score2.split('-');
            const r2 = parseInt(r2Str, 10) || 0;
            const w2 = parseInt(w2Str, 10) || 0;
            const ov2Str = typeof sv3.over2 === 'string' && sv3.over2.trim() ? ` (${sv3.over2.trim()})` : '';
            const fmt1st = `${r2}/${w2}${ov2Str}`;
            firstInningsScore = fmt1st;
            if (!target || target <= 0) target = sv3.target && Number(sv3.target) > 0 ? Number(sv3.target) : r2 + 1;
            if (isT2BatSv3) team1ScoreStr = fmt1st;
            else team2ScoreStr = fmt1st;
          }
        }
      }

      const compactHalvesFallback =
        typeof sv3.s === 'string' && sv3.s.trim()
          ? (sv3.s.includes('/') ? sv3.s.split('/') : [sv3.s]).map((half: string) => {
              const nums = half.replace(/\*/g, '').trim().split('.').map((t) => parseInt(t.replace(/\D/g, ''), 10));
              return nums.length >= 2 && !isNaN(nums[0]) && !isNaN(nums[1])
                ? { runs: nums[0], balls: nums[1], fours: !isNaN(nums[2]) ? nums[2] : 0, sixes: !isNaN(nums[3]) ? nums[3] : 0 }
                : {};
            })
          : [];
      const addSv3ActiveBatter = (
        pIdRaw: any,
        nameFallback: any,
        rRaw: any,
        bRaw: any,
        f4Raw: any,
        s6Raw: any,
        compactFallback?: { runs?: number; balls?: number; fours?: number; sixes?: number }
      ) => {
        const pId = String(pIdRaw || '').replace(/^p_/, '').trim();
        const bName = (playerMap[pId] || String(nameFallback || pId)).replace(/\*+$/, '').trim();
        if (!bName || isRawCrexPlayerCode(bName)) return;
        const parsedR = parseInt(String(rRaw ?? '').replace(/\D/g, ''), 10);
        const parsedB = parseInt(String(bRaw ?? '').replace(/\D/g, ''), 10);
        const parsed4 = parseInt(String(f4Raw ?? '').replace(/\D/g, ''), 10);
        const parsed6 = parseInt(String(s6Raw ?? '').replace(/\D/g, ''), 10);
        batsmen.push({
          name: bName,
          runs: !isNaN(parsedR) ? parsedR : compactFallback?.runs ?? 0,
          balls: !isNaN(parsedB) ? parsedB : compactFallback?.balls ?? 0,
          fours: !isNaN(parsed4) ? parsed4 : compactFallback?.fours ?? 0,
          sixes: !isNaN(parsed6) ? parsed6 : compactFallback?.sixes ?? 0,
          isOut: false,
        });
      };
      if (sv3.p1f || sv3.player_full_name1 || sv3.pname1) {
        addSv3ActiveBatter(sv3.p1f, sv3.player_full_name1 || sv3.pname1, sv3.run1 ?? sv3.r1, sv3.ball1 ?? sv3.b1, sv3.four1 ?? sv3.f1, sv3.six1 ?? sv3.s1, compactHalvesFallback[0]);
      }
      if (sv3.p2f || sv3.player_full_name2 || sv3.pname2) {
        addSv3ActiveBatter(sv3.p2f, sv3.player_full_name2 || sv3.pname2, sv3.run2 ?? sv3.r2, sv3.ball2 ?? sv3.b2, sv3.four2 ?? sv3.f2, sv3.six2 ?? sv3.s2, sv3.s?.includes('/') ? compactHalvesFallback[1] : undefined);
      }

      const earlyBowlersList: any[] = [];
      const addEarlyBowler = (bwNameRaw: any, bwrRaw: any, ovRaw: any, ecoRaw: any) => {
        const bwName = String(bwNameRaw || '').replace(/\*+$/, '').trim();
        const bwrStr = String(bwrRaw || '').trim();
        if (!bwName || isRawCrexPlayerCode(bwName) || !bwrStr.includes('-')) return;
        const [wStr, rStr] = bwrStr.split('-');
        const wVal = parseInt(wStr, 10) || 0;
        const rVal = parseInt(rStr, 10) || 0;
        const ovStr = String(ovRaw || '0.0').replace(/[()]/g, '').trim();
        const [bwOw, bwOb] = ovStr.split('.');
        const bwBalls = (parseInt(bwOw || '0', 10) || 0) * bpo + (parseInt(bwOb || '0', 10) || 0);
        const econStr = bwBalls > 0 ? (rVal / (bwBalls / bpo)).toFixed(2) : String(ecoRaw || '0.00');
        if (!earlyBowlersList.some((b) => b.name.toLowerCase() === bwName.toLowerCase())) {
          earlyBowlersList.push({ name: bwName, wickets: wVal, runs: rVal, overs: ovStr, maidens: 0, economy: econStr });
        }
      };
      if (sv3.lbname && typeof sv3.lbwicket === 'string') addEarlyBowler(sv3.lbname, sv3.lbwicket, sv3.lbover, undefined);
      if (sv3.lbname2 && typeof sv3.lbwicket2 === 'string') addEarlyBowler(sv3.lbname2, sv3.lbwicket2, sv3.lbover2, undefined);
      if ((sv3.bowler_full_name || sv3.bname) && typeof sv3.bwr === 'string' && sv3.bwr.includes('-')) {
        addEarlyBowler(sv3.bowler_full_name || sv3.bname, sv3.bwr, sv3.bover, sv3.beco);
        bowler = String(sv3.bowler_full_name || sv3.bname).trim();
        liveBowlerStats = earlyBowlersList[earlyBowlersList.length - 1];
      }
      if (earlyBowlersList.length > 0) {
        if (battingTeam.toLowerCase() === team2.toLowerCase()) team2BowlingStats = earlyBowlersList;
        else team1BowlingStats = earlyBowlersList;
      }
    }
  }

  // 6. DOM bowling table fallback
  if (!isUpcoming) {
    const htmlForTables = crexScorecardHtml || html;
    if (htmlForTables) {
      const domBowlingTables = extractDomBowlingTables(htmlForTables, isRawCrexPlayerCode);
      if (domBowlingTables.length > 0) {
        const isT2BatNow = Boolean(battingTeam && team2 && battingTeam.toLowerCase() === team2.toLowerCase());
        const hasSecondInningsStartedDom = Boolean(firstInningsScore || (team1ScoreStr && team2ScoreStr));
        const normBwKey = (n: string) =>
          String(n || '')
            .replace(/\*+$/, '')
            .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        const mergeDomInto = (targetList: any[], domRows: any[]) => {
          const merged = targetList.map((item: any) => ({
            ...item,
            name: String(item?.name || '')
              .replace(/\*+$/, '')
              .replace(/\s*\((?:C|VC|WK|SUB)\)\s*$/gi, '')
              .replace(/\s+/g, ' ')
              .trim(),
          }));
          for (const row of domRows) {
            const rKey = normBwKey(row.name);
            const idx = merged.findIndex((x) => normBwKey(x?.name) === rKey);
            if (idx === -1) merged.push(row);
            else merged[idx] = { ...merged[idx], ...row };
          }
          return merged;
        };

        if (domBowlingTables.length >= 2) {
          if (!hasSecondInningsStartedDom || isT2BatNow) {
            team1BowlingStats = mergeDomInto(team1BowlingStats, domBowlingTables[0]);
            team2BowlingStats = mergeDomInto(team2BowlingStats, domBowlingTables[1]);
          } else {
            team2BowlingStats = mergeDomInto(team2BowlingStats, domBowlingTables[0]);
            team1BowlingStats = mergeDomInto(team1BowlingStats, domBowlingTables[1]);
          }
        } else {
          if (isT2BatNow) team2BowlingStats = mergeDomInto(team2BowlingStats, domBowlingTables[0]);
          else team1BowlingStats = mergeDomInto(team1BowlingStats, domBowlingTables[0]);
        }
      }
    }
  }

  // 7. Body text active batsmen fallback
  if (team1BattingStats.length === 0 && team2BattingStats.length === 0) {
    const crexBatsmenRegex = /([A-Z][A-Za-z.'\s-]{2,26}?)\s+(\d{1,3})\s*\(\s*(\d{1,3})\s*\)\s*4s:\s*(\d{1,2})\s*6s:\s*(\d{1,2})/g;
    let bm: RegExpExecArray | null;
    while ((bm = crexBatsmenRegex.exec(bodyText)) !== null && batsmen.length < 6) {
      const bName = bm[1].replace(/^\+\s*/, '').trim();
      if (bName && !batsmen.some((x) => x.name === bName)) {
        batsmen.push({
          name: bName,
          runs: parseInt(bm[2], 10) || 0,
          balls: parseInt(bm[3], 10) || 0,
          fours: parseInt(bm[4], 10) || 0,
          sixes: parseInt(bm[5], 10) || 0,
        });
      }
    }
  }

  const bpoFinal = detectedFormat === '100' ? 5 : 6;
  let totalBalls = overs * bpoFinal + ballsInOver;
  if (
    wickets > 10 ||
    (totalBalls === 0 && (score > 0 || wickets > 0)) ||
    isBogusH2HScore(score, wickets, overs, ballsInOver) ||
    (isCrexWithoutInningsDom && foundScores.length === 0 && !hasCrexSc4Started)
  ) {
    isUpcoming = true;
    score = 0;
    wickets = 0;
    overs = 0;
    ballsInOver = 0;
    totalBalls = 0;
    firstInningsScore = undefined;
    team1ScoreStr = undefined;
    team2ScoreStr = undefined;
    target = 0;
  }

  const upcomingDetected =
    !isBreakStatus &&
    !hasLiveBreakOrPlayClue &&
    (isUpcoming || (foundScores.length === 0 && !hasCrexSc4Started && score === 0 && overs === 0 && totalBalls === 0));

  // 8. Enrich generic 'W' tokens with specific dismissal types (Bowled / Caught / LBW / Run Out / Stumped / Hit Wicket)
  if (!upcomingDetected) {
    const classifyDismissal = (rawWt?: string): string | null => {
      const s = String(rawWt || '').trim();
      if (!s || /^(?:out|not\s*out|yet\s*to\s*bat|wicket|wickets|w)$/i.test(s)) return null;
      if (/\bstump(?:ed)?\b|^st(?:\+\d+)?(?:\s|$)|স্টাম্প/i.test(s)) return 'Stumped';
      if (/\bhit[\s_-]*wicket\b|^hw(?:\+\d+)?(?:\s|$)|হিট[\s_-]*উইকেট/i.test(s)) return 'Hit Wicket';
      if (/\bretired/i.test(s) || /^ret\b|রিটায়ার্ড/i.test(s)) return 'Retired Out';
      if (/\blbw\b|leg\s*bye\s*wicket|এলবিডব্লিউ/i.test(s)) return 'LBW';
      if (/\brun[\s_-]*out\b|^ro(?:\+\d+)?(?:\s|$)|^r(?:\+\d+)?(?:\s|$)|রান[\s_-]*আউট/i.test(s)) return 'Run Out';
      if (/\bcaught\b|\bc\s*&\s*b\b|^c(?:\+\d+)?(?:\s|$)|ক্যাচ|কট/i.test(s)) return 'Caught';
      if (/\bbowled\b|^b(?:\+\d+)?(?:\s|$)|বোল্ড/i.test(s)) return 'Bowled';
      return null;
    };
    const isGenericWktTok = (tok: string) => /^(?:W|Wkt|Wicket|Wickets|Out)(?:\+\d+)?$/i.test(String(tok || '').trim());
    const applyMethod = (tok: string, methodLabel: string) => {
      const m = String(tok || '').trim().match(/\+(\d+)$/);
      return m ? `${methodLabel}+${m[1]}` : methodLabel;
    };

    const outBattersWithMethods = (Array.isArray(activeBattingStats) ? activeBattingStats : [])
      .filter((p: any) => p && p.isOut)
      .map((p: any) => ({
        name: String(p.name || '').trim(),
        wicketType: String(p.wicketType || '').trim(),
        method: classifyDismissal(p.wicketType),
      }))
      .filter((x) => Boolean(x.method)) as Array<{ name: string; wicketType: string; method: string }>;

    const lwNorm = String(lastWicketBatter || '').trim().toLowerCase();
    const newestMethodFromSv3 = classifyDismissal(lastWicketMethod);
    const activeBowlerSurname = String(bowler || '').trim().toLowerCase().split(/\s+/).filter(Boolean).pop() || '';
    const remainingOutPool = [...outBattersWithMethods];
    let lwEntry: { name: string; wicketType: string; method: string } | undefined;
    if (lwNorm) {
      const lwIdx = remainingOutPool.findIndex(
        (x) => x.name.toLowerCase() === lwNorm || x.name.toLowerCase().includes(lwNorm) || lwNorm.includes(x.name.toLowerCase())
      );
      if (lwIdx !== -1) lwEntry = remainingOutPool.splice(lwIdx, 1)[0];
    }
    const newestMethod = newestMethodFromSv3 || lwEntry?.method || null;
    const matchingBowlerOuts =
      activeBowlerSurname.length >= 3 ? remainingOutPool.filter((x) => x.wicketType.toLowerCase().includes(activeBowlerSurname)) : [];
    const otherOuts =
      activeBowlerSurname.length >= 3 ? remainingOutPool.filter((x) => !x.wicketType.toLowerCase().includes(activeBowlerSurname)) : remainingOutPool;
    const orderedEarlierPool = [...otherOuts, ...matchingBowlerOuts];

    const genericPositions: Array<{ ovIdx: number; ballIdx: number }> = [];
    for (let oi = 0; oi < recentOversListStructured.length; oi++) {
      const balls = recentOversListStructured[oi]?.balls || [];
      for (let bi = 0; bi < balls.length; bi++) {
        if (isGenericWktTok(balls[bi])) genericPositions.push({ ovIdx: oi, ballIdx: bi });
      }
    }

    if (genericPositions.length > 0) {
      const assignedLabels: Array<string | null> = new Array(genericPositions.length).fill(null);
      if (newestMethod) assignedLabels[genericPositions.length - 1] = newestMethod;
      const needEarlierCount = newestMethod ? genericPositions.length - 1 : genericPositions.length;
      if (needEarlierCount > 0 && orderedEarlierPool.length > 0) {
        const tailSlice = orderedEarlierPool.slice(-needEarlierCount);
        const startOffset = Math.max(0, needEarlierCount - tailSlice.length);
        for (let i = 0; i < tailSlice.length; i++) assignedLabels[startOffset + i] = tailSlice[i].method;
      }
      for (let i = 0; i < genericPositions.length; i++) {
        const method = assignedLabels[i];
        if (!method) continue;
        const { ovIdx, ballIdx } = genericPositions[i];
        recentOversListStructured[ovIdx].balls[ballIdx] = applyMethod(recentOversListStructured[ovIdx].balls[ballIdx], method);
      }
      const flattenedOversBalls = recentOversListStructured.flatMap((o) => o.balls || []);
      if (flattenedOversBalls.length > 0 && recentBalls.length <= flattenedOversBalls.length) {
        recentBalls.length = 0;
        recentBalls.push(...flattenedOversBalls);
      }
    } else if (recentBalls.length > 0 && (newestMethod || orderedEarlierPool.length > 0)) {
      const rbGenericPositions: number[] = [];
      for (let rbi = 0; rbi < recentBalls.length; rbi++) {
        if (isGenericWktTok(recentBalls[rbi])) rbGenericPositions.push(rbi);
      }
      if (rbGenericPositions.length > 0) {
        if (newestMethod) {
          const lastIdx = rbGenericPositions[rbGenericPositions.length - 1];
          recentBalls[lastIdx] = applyMethod(recentBalls[lastIdx], newestMethod);
        }
        const earlierRbCount = newestMethod ? rbGenericPositions.length - 1 : rbGenericPositions.length;
        const tailSlice = orderedEarlierPool.slice(-earlierRbCount);
        for (let i = 0; i < tailSlice.length; i++) {
          const targetIdx = rbGenericPositions[Math.max(0, earlierRbCount - tailSlice.length) + i];
          recentBalls[targetIdx] = applyMethod(recentBalls[targetIdx], tailSlice[i].method);
        }
      }
    }

    if (liveBallEvent && isGenericWktTok(liveBallEvent)) {
      const resolvedEventMethod = newestMethod || orderedEarlierPool[orderedEarlierPool.length - 1]?.method;
      if (resolvedEventMethod) liveBallEvent = applyMethod(liveBallEvent, resolvedEventMethod);
    }
  }

  return {
    success: true,
    sport: 'cricket',
    team1: team1 || 'Team 1',
    team2: team2 || 'Team 2',
    battingTeam: battingTeam || team1 || 'Team 1',
    bowlingTeam: bowlingTeam || team2 || 'Team 2',
    score,
    wickets,
    overs,
    ballsInOver,
    totalBalls,
    target: target || undefined,
    format: detectedFormat,
    maxOvers: detectedMaxOvers,
    firstInningsScore,
    team1Score: team1ScoreStr,
    team2Score: team2ScoreStr,
    isFinished: isFinishedMatch,
    isUpcoming: upcomingDetected,
    matchStartTime: matchStartTime || undefined,
    matchStartTimeIso: matchStartTimeIso || undefined,
    statusText:
      statusText ||
      (upcomingDetected
        ? `Upcoming • ${team1 || 'Team 1'} vs ${team2 || 'Team 2'}`
        : `${battingTeam || 'Team'} ${score}/${wickets} (${overs}.${ballsInOver} ov)`),
    recentBalls: upcomingDetected ? [] : recentBalls,
    recentOvers: upcomingDetected ? undefined : recentOversListStructured.length > 0 ? recentOversListStructured : undefined,
    lastBallSymbol: upcomingDetected ? undefined : recentBalls.length > 0 ? recentBalls[recentBalls.length - 1] : undefined,
    batsmen,
    battingStats: activeBattingStats.length > 0 ? activeBattingStats : undefined,
    team1BattingStats: team1BattingStats.length > 0 ? team1BattingStats : undefined,
    team2BattingStats: team2BattingStats.length > 0 ? team2BattingStats : undefined,
    team1BowlingStats: team1BowlingStats.length > 0 ? team1BowlingStats : undefined,
    team2BowlingStats: team2BowlingStats.length > 0 ? team2BowlingStats : undefined,
    playerList1: playerList1.length > 0 ? playerList1 : undefined,
    playerList2: playerList2.length > 0 ? playerList2 : undefined,
    activeBatsman1Idx,
    activeBatsman2Idx,
    onStrikeIdx,
    bowler,
    liveBowlerStats,
    lastWicketBatter,
    lastWicketMethod,
    liveBallEvent: upcomingDetected ? undefined : liveBallEvent,
    liveDramaEvent: upcomingDetected ? undefined : (liveDramaEvent || detectLiveDramaEvent(liveBallEvent, statusText)),
    liveDramaText: upcomingDetected ? undefined : liveDramaText,
    lastUpdated: new Date().toLocaleTimeString(),
  };
}
