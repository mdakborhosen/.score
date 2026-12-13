/**
 * Cloudflare Pages Function: /api/cricket/fetch-live-url
 * Runs serverlessly on Cloudflare Edge for https://md-akbor-hosen.pages.dev/api/cricket/fetch-live-url
 * Pure Web APIs — full parity with local server.ts live cricket & football parsers.
 */

import { isExplicitCricketUrl, isFootballMatch, unwrapRedirectUrl } from '../../../src/lib/edge/edgeShared';
import { parseFootballMatchEdge } from '../../../src/lib/edge/edgeFootball';
import { parseCricketMatchEdge } from '../../../src/lib/edge/edgeCricket';

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function onRequestPost(context: any): Promise<Response> {
  try {
    const body = await context.request.json().catch(() => ({}));
    const { url, team1, team2, sport } = body || {};

    if (!url || typeof url !== 'string') {
      return new Response(JSON.stringify({ error: 'Match URL is required' }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }

    const data = await parseLiveCricketUrlEdge(url.trim(), team1, team2, sport);

    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Failed to fetch live score' }), {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
}

export async function onRequestGet(context: any): Promise<Response> {
  try {
    const requestUrl = new URL(context.request.url);
    const targetUrl = requestUrl.searchParams.get('url');
    const team1 = requestUrl.searchParams.get('team1') || undefined;
    const team2 = requestUrl.searchParams.get('team2') || undefined;
    const sport = requestUrl.searchParams.get('sport') || undefined;

    if (!targetUrl) {
      return new Response(JSON.stringify({ error: 'url parameter is required' }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }

    const data = await parseLiveCricketUrlEdge(targetUrl.trim(), team1, team2, sport);

    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Failed to fetch live score' }), {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

/**
 * Universal Edge parser running on Cloudflare Workers without Node dependencies
 */
export async function parseLiveCricketUrlEdge(
  url: string,
  hintTeam1?: string,
  hintTeam2?: string,
  hintSport?: string
): Promise<any> {
  const cleanUrl = unwrapRedirectUrl(url.trim());
  const lowerUrl = cleanUrl.toLowerCase();

  // Simulated/Demo match check
  if (lowerUrl.startsWith('demo://') || lowerUrl.startsWith('test://')) {
    if (hintSport === 'football' || lowerUrl.includes('football')) {
      const t1 = hintTeam1 || 'Argentina';
      const t2 = hintTeam2 || 'Brazil';
      return {
        success: true,
        sport: 'football',
        team1: t1,
        team2: t2,
        footballScore1: 2,
        footballScore2: 1,
        footballMinute: "74'",
        footballPeriod: '2H',
        footballGoals: [
          { id: 'sim-g-1', minute: "23'", player: 'Lionel Messi', team: 'team1', isPenalty: false },
          { id: 'sim-g-2', minute: "51'", player: 'Vinícius Júnior', team: 'team2', isPenalty: false },
          { id: 'sim-g-3', minute: "68'", player: 'Lautaro Martínez', team: 'team1', isPenalty: false },
        ],
        footballCards: [
          { id: 'sim-c-1', minute: "61'", player: 'Casemiro', team: 'team2', type: 'yellow' },
        ],
        statusText: `${t1} 2 - 1 ${t2} • 74' (2H)`,
        lastUpdated: new Date().toLocaleTimeString(),
      };
    }

    const t1 = hintTeam1 || 'BAN';
    const t2 = hintTeam2 || 'IND';
    return {
      success: true,
      sport: 'cricket',
      team1: t1,
      team2: t2,
      battingTeam: t1,
      bowlingTeam: t2,
      score: 154,
      wickets: 3,
      overs: 16,
      ballsInOver: 2,
      totalBalls: 98,
      target: 182,
      format: '20',
      maxOvers: 20,
      firstInningsScore: '181/6',
      statusText: `${t1} need 28 runs in 22 balls`,
      recentBalls: ['1', '4', '0', '2', '1', '6'],
      batsmen: [
        { name: 'Batsman 1', runs: 45, balls: 29, fours: 4, sixes: 1 },
        { name: 'Batsman 2', runs: 32, balls: 21, fours: 3, sixes: 1 },
      ],
      bowler: 'Bowler 1',
      liveBowlerStats: { name: 'Bowler 1', overs: '3.2', runs: 26, wickets: 2, maidens: 0, economy: '7.80' },
      lastUpdated: new Date().toLocaleTimeString(),
    };
  }

  if (lowerUrl.startsWith('sofascore://') || lowerUrl.startsWith('football://')) {
    const t1 = hintTeam1 || 'Arsenal';
    const t2 = hintTeam2 || 'Man City';
    return {
      success: true,
      sport: 'football',
      team1: t1,
      team2: t2,
      footballScore1: 1,
      footballScore2: 1,
      footballMinute: "62'",
      footballPeriod: '2H',
      footballGoals: [],
      footballCards: [],
      statusText: `${t1} 1 - 1 ${t2} • 62' (2H)`,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  }

  const explicitCricket = isExplicitCricketUrl(cleanUrl);
  const treatAsFootball = !explicitCricket && (hintSport === 'football' || isFootballMatch(cleanUrl));

  if (treatAsFootball) {
    return await parseFootballMatchEdge(cleanUrl, hintTeam1, hintTeam2);
  }

  return await parseCricketMatchEdge(cleanUrl, hintTeam1, hintTeam2);
}
