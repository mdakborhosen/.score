import { toast } from 'sonner';
import { MatchState, getShortTeamName, getFootballDisplayTeamName } from '../types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function exportMatchScorecardPng(match: MatchState, lang: 'bn' | 'en' = 'bn'): boolean {
  if (typeof document === 'undefined') return false;

  try {
    const W = 1080;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const isFootball = match.sport === 'football';
    const bpo = match.format === '100' ? 5 : 6;

    // Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isFootball) {
      bgGrad.addColorStop(0, '#040b1c');
      bgGrad.addColorStop(0.5, '#07142b');
      bgGrad.addColorStop(1, '#030816');
    } else {
      bgGrad.addColorStop(0, '#041219');
      bgGrad.addColorStop(0.5, '#071c24');
      bgGrad.addColorStop(1, '#030c14');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative ambient glows
    const glow1 = ctx.createRadialGradient(200, 200, 20, 200, 200, 420);
    glow1.addColorStop(0, isFootball ? 'rgba(59,130,246,0.22)' : 'rgba(16,185,129,0.22)');
    glow1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(880, 820, 20, 880, 820, 420);
    glow2.addColorStop(0, 'rgba(6,182,212,0.18)');
    glow2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // Outer Broadcast Card Frame
    drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 36);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isFootball ? 'rgba(59,130,246,0.45)' : 'rgba(16,185,129,0.45)';
    ctx.stroke();

    // Top Broadcast Header Strip
    drawRoundedRect(ctx, 76, 76, W - 152, 74, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();

    // LIVE / FINAL badge
    drawRoundedRect(ctx, 98, 95, 138, 36, 10);
    ctx.fillStyle = match.isFinished ? '#10b981' : match.isUpcoming ? '#f59e0b' : '#ef4444';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const statusBadgeText = match.isFinished
      ? 'FINAL'
      : match.isUpcoming
        ? 'UPCOMING'
        : '● LIVE HD';
    ctx.fillText(statusBadgeText, 167, 114);

    // Match Title / Format
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    const formatLabel = isFootball
      ? (match.footballVenue || 'FOOTBALL MATCHDAY')
      : `${match.format === 'test' ? 'TEST' : match.format === '50' ? 'ODI 50 OV' : match.format === '100' ? '100 BALL' : `T${match.format || '20'}`} • ${match.maxOvers || 20} OVERS`;
    ctx.fillText(formatLabel.slice(0, 40), W - 102, 114);

    // Teams & Big Score Panel
    const t1Name = isFootball
      ? getFootballDisplayTeamName(match.team1, 'Home')
      : (match.team1 || 'Team 1');
    const t2Name = isFootball
      ? getFootballDisplayTeamName(match.team2, 'Away')
      : (match.team2 || 'Team 2');
    const s1Code = getShortTeamName(t1Name, 'T1');
    const s2Code = getShortTeamName(t2Name, 'T2');

    drawRoundedRect(ctx, 76, 178, W - 152, 290, 28);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    // Left Team Circle
    ctx.beginPath();
    ctx.arc(215, 295, 58, 0, Math.PI * 2);
    ctx.fillStyle = isFootball ? 'rgba(37,99,235,0.28)' : 'rgba(16,185,129,0.28)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isFootball ? '#60a5fa' : '#34d399';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 30px monospace';
    ctx.fillText(s1Code.slice(0, 5), 215, 297);

    // Team 1 Name
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(t1Name.slice(0, 20), 215, 392);

    // Right Team Circle
    ctx.beginPath();
    ctx.arc(W - 215, 295, 58, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6,182,212,0.25)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#22d3ee';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px monospace';
    ctx.fillText(s2Code.slice(0, 5), W - 215, 297);

    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(t2Name.slice(0, 20), W - 215, 392);

    // Center Score vs Score
    if (isFootball) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 92px monospace';
      ctx.fillText(`${match.footballScore1 ?? 0}  -  ${match.footballScore2 ?? 0}`, W / 2, 292);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(
        String(match.footballPeriod || match.footballMinute || 'LIVE').toUpperCase(),
        W / 2,
        368
      );
    } else {
      const ovText = `${Math.floor((match.balls || 0) / bpo)}.${(match.balls || 0) % bpo}`;
      const batIsT2 =
        Boolean(match.battingTeam) &&
        match.battingTeam.toLowerCase() === (match.team2 || '').toLowerCase();

      const t1Disp = match.team1Score
        ? String(match.team1Score)
        : !batIsT2
          ? `${match.score}/${match.wickets} (${ovText})`
          : match.firstInningsScore !== undefined
            ? `${match.firstInningsScore}`
            : 'Yet to bat';
      const t2Disp = match.team2Score
        ? String(match.team2Score)
        : batIsT2
          ? `${match.score}/${match.wickets} (${ovText})`
          : 'Yet to bat';

      ctx.fillStyle = '#64748b';
      ctx.font = '900 28px system-ui, -apple-system, sans-serif';
      ctx.fillText('VS', W / 2, 265);

      ctx.fillStyle = '#34d399';
      ctx.font = '900 38px monospace';
      ctx.fillText(t1Disp.slice(0, 18), 215, 434);

      ctx.fillStyle = '#22d3ee';
      ctx.font = '900 38px monospace';
      ctx.fillText(t2Disp.slice(0, 18), W - 215, 434);

      if (match.target && match.target > 0) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(`TARGET: ${match.target}`, W / 2, 326);
      }
    }

    // Status Banner Strip
    drawRoundedRect(ctx, 76, 492, W - 152, 68, 18);
    ctx.fillStyle = isFootball ? 'rgba(37,99,235,0.22)' : 'rgba(16,185,129,0.18)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isFootball ? 'rgba(96,165,250,0.4)' : 'rgba(52,211,153,0.4)';
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const bannerSummary =
      match.liveStatusText ||
      (isFootball
        ? `${t1Name} ${match.footballScore1 ?? 0} - ${match.footballScore2 ?? 0} ${t2Name}`
        : `${match.battingTeam || t1Name}: ${match.score}/${match.wickets} (${Math.floor((match.balls || 0) / bpo)}.${(match.balls || 0) % bpo} ov)`);
    ctx.fillText(bannerSummary.slice(0, 56), W / 2, 527);

    // Detail Stats Panel
    drawRoundedRect(ctx, 76, 586, W - 152, 336, 26);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();

    ctx.textAlign = 'left';
    if (isFootball) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(lang === 'bn' ? 'গোল ও ম্যাচ পরিসংখ্যান' : 'GOALS & MATCH STATS', 110, 632);

      const goals = (match.footballGoals || []).slice(0, 5);
      if (goals.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '22px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          lang === 'bn' ? 'এখনও কোনো গোল রেকর্ড হয়নি' : 'No goals recorded yet',
          110,
          690
        );
      } else {
        goals.forEach((g, idx) => {
          const yPos = 682 + idx * 42;
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
          const tmLabel = g.team === 'team1' ? s1Code : s2Code;
          ctx.fillText(`⚽  ${g.minute}  ${g.player} (${tmLabel})`, 110, yPos);
        });
      }

      const poss = match.footballStats?.possession || [50, 50];
      const shots = match.footballStats?.shots || [0, 0];
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(`Possession: ${poss[0]}% - ${poss[1]}%`, W - 110, 690);
      ctx.fillText(`Shots: ${shots[0]} - ${shots[1]}`, W - 110, 738);
      const corners = match.footballStats?.corners || [0, 0];
      ctx.fillText(`Corners: ${corners[0]} - ${corners[1]}`, W - 110, 786);
    } else {
      const batters = [
        ...(match.battingStats || []),
        ...(match.team1BattingStats || []),
        ...(match.team2BattingStats || []),
      ]
        .filter((p) => p && p.name && (p.runs > 0 || p.balls > 0 || p.isOut))
        .slice(0, 4);
      const bowlers = [
        ...(match.team2BowlingStats || []),
        ...(match.team1BowlingStats || []),
      ]
        .filter((bw) => bw && bw.name)
        .slice(0, 3);

      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(lang === 'bn' ? 'শীর্ষ ব্যাটার' : 'TOP BATTERS', 110, 632);

      ctx.fillStyle = '#22d3ee';
      ctx.fillText(lang === 'bn' ? 'শীর্ষ বোলার' : 'TOP BOWLERS', 600, 632);

      if (batters.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '20px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          `${t1Name} vs ${t2Name}`,
          110,
          685
        );
      } else {
        batters.forEach((b, idx) => {
          const yPos = 682 + idx * 52;
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
          ctx.fillText(`${b.name.slice(0, 18)}${b.isOut ? '' : '*'}`, 110, yPos);
          ctx.fillStyle = '#34d399';
          ctx.font = '900 22px monospace';
          ctx.fillText(`${b.runs} (${b.balls})`, 390, yPos);
        });
      }

      if (bowlers.length === 0 && match.liveBowler) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
        ctx.fillText(match.liveBowler.slice(0, 18), 600, 682);
        if (match.liveBowlerStats) {
          ctx.fillStyle = '#22d3ee';
          ctx.font = '900 22px monospace';
          ctx.fillText(
            `${match.liveBowlerStats.wickets}-${match.liveBowlerStats.runs} (${match.liveBowlerStats.overs})`,
            820,
            682
          );
        }
      } else {
        bowlers.forEach((bw, idx) => {
          const yPos = 682 + idx * 52;
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
          ctx.fillText(bw.name.slice(0, 18), 600, yPos);
          ctx.fillStyle = '#22d3ee';
          ctx.font = '900 22px monospace';
          ctx.fillText(`${bw.wickets}-${bw.runs} (${bw.overs})`, 825, yPos);
        });
      }
    }

    // Bottom Brand Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `CRICFY TV LIVE BROADCAST GRAPHICS  •  ${new Date().toLocaleDateString()}`,
      W / 2,
      978
    );

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const fileSlug = `${s1Code}-vs-${s2Code}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    link.download = `${fileSlug}-scorecard.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success(
      lang === 'bn'
        ? '🖼️ স্কোরকার্ড PNG ইমেজ ডাউনলোড হয়েছে!'
        : '🖼️ Scorecard PNG image downloaded!'
    );
    return true;
  } catch (err) {
    console.warn('PNG export error:', err);
    toast.error(lang === 'bn' ? 'PNG এক্সপোর্ট ব্যর্থ হয়েছে' : 'Failed to export PNG');
    return false;
  }
}
