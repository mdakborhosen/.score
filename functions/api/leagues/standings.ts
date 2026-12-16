import { fetchLeagueStandings } from '../../../src/lib/edge/leagueStandings';

export async function onRequestGet(context: { request: Request }) {
  const url = new URL(context.request.url);
  const leagueId = (url.searchParams.get('leagueId') || '').trim();
  const sportParam = url.searchParams.get('sport');
  const sport = sportParam === 'cricket' || sportParam === 'football' ? sportParam : undefined;
  const sourceUrl = (url.searchParams.get('sourceUrl') || '').trim() || undefined;

  if (!leagueId) {
    return new Response(
      JSON.stringify({ success: false, leagueId: '', leagueName: '', sport: 'football', groups: [], updatedAt: Date.now(), error: 'leagueId required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const data = await fetchLeagueStandings({ leagueId, sport, sourceUrl });
  return new Response(JSON.stringify(data), {
    status: data.success ? 200 : 500,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
