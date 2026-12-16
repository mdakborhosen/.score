import { fetchCustomLeagueSchedule } from '../../../src/lib/edge/leagueSchedules';

export async function onRequestPost(context: { request: Request }) {
  try {
    const body = (await context.request.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
      code?: string;
      sport?: 'cricket' | 'football';
      sourceUrlOrSlug?: string;
    };

    const name = String(body.name || '').trim();
    const sport = body.sport === 'football' ? 'football' : 'cricket';
    const sourceUrlOrSlug = String(body.sourceUrlOrSlug || '').trim();
    const id = String(body.id || `custom-${Date.now()}`).trim();

    if (!name) {
      return new Response(
        JSON.stringify({ success: false, error: 'League name is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const group = await fetchCustomLeagueSchedule({
      id,
      name,
      code: body.code,
      sport,
      sourceUrlOrSlug,
    });

    return new Response(JSON.stringify({ success: true, league: group }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'Failed to load custom league' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
