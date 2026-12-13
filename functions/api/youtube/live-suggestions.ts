/**
 * Cloudflare Pages Function: /api/youtube/live-suggestions
 * Searches YouTube for live streams matching the selected teams.
 */

import { searchYouTubeLiveMatches } from '../../../src/lib/edge/youtubeLiveSearch';

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function onRequestGet(context: any): Promise<Response> {
  const url = new URL(context.request.url);
  const team1 = url.searchParams.get('team1') || '';
  const team2 = url.searchParams.get('team2') || '';
  const sport = url.searchParams.get('sport') || 'cricket';
  const query = url.searchParams.get('query') || '';

  const result = await searchYouTubeLiveMatches({ team1, team2, sport, query });
  return new Response(JSON.stringify(result), { status: 200, headers: corsHeaders });
}

export async function onRequestPost(context: any): Promise<Response> {
  const body = await context.request.json().catch(() => ({}));
  const result = await searchYouTubeLiveMatches({
    team1: body?.team1 || '',
    team2: body?.team2 || '',
    sport: body?.sport || 'cricket',
    query: body?.query || '',
  });
  return new Response(JSON.stringify(result), { status: 200, headers: corsHeaders });
}
