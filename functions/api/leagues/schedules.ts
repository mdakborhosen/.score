import { fetchAllPopularLeagueSchedules } from '../../../src/lib/edge/leagueSchedules';

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function onRequestGet(context: any): Promise<Response> {
  const url = new URL(context.request.url);
  const sport = url.searchParams.get('sport') || 'all';
  const leagueId = url.searchParams.get('league') || '';
  const data = await fetchAllPopularLeagueSchedules({ sport, leagueId });
  return new Response(JSON.stringify(data), { status: 200, headers: corsHeaders });
}
