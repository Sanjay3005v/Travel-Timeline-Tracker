import { MODE_META } from './parser.js';
import { WORLD_POLYGONS } from './worldData.js';

/**
 * Renders a 1200x630 Travel Montage Recap Card to an offscreen canvas and triggers PNG download.
 */
export function downloadRecapCard({ events, stats, unit, title = 'My Travel Montage' }) {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#090e1a');
  grad.addColorStop(1, '#111a2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vector world map on right half
  ctx.save();
  const mapX = 480;
  const mapY = 40;
  const mapW = 680;
  const mapH = 440;

  const proj = (lat, lng) => {
    const x = mapX + ((lng + 180) / 360) * mapW;
    const y = mapY + ((90 - lat) / 180) * mapH;
    return { x, y };
  };

  ctx.fillStyle = '#18243c';
  ctx.strokeStyle = '#253554';
  ctx.lineWidth = 1;
  for (const poly of WORLD_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([lng, lat], i) => {
      const p = proj(lat, lng);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Draw route on mini map
  for (const ev of events) {
    if (ev.type === 'move') {
      const p1 = proj(ev.startLat, ev.startLng);
      const p2 = proj(ev.endLat, ev.endLng);
      const meta = MODE_META[ev.mode] || MODE_META.OTHER;
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  for (const ev of events) {
    if (ev.type === 'visit') {
      const p = proj(ev.lat, ev.lng);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.strokeStyle = '#090e1a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Left editorial column
  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 14px Inter, -apple-system, sans-serif';
  ctx.fillText('TRAVEL TIMELINE TRACKER', 56, 72);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 42px Inter, -apple-system, sans-serif';
  ctx.fillText(title, 56, 124);

  if (stats.minTime && stats.maxTime) {
    const fmt = (ms) =>
      new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 18px Inter, -apple-system, sans-serif';
    ctx.fillText(`${fmt(stats.minTime)} — ${fmt(stats.maxTime)}`, 56, 160);
  }

  // Hero distance stat
  const distVal = unit === 'mi' ? stats.totalDistanceKm * 0.621371 : stats.totalDistanceKm;
  const distFormatted = Math.round(distVal).toLocaleString();
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 68px Inter, -apple-system, sans-serif';
  ctx.fillText(distFormatted, 56, 275);

  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 22px Inter, -apple-system, sans-serif';
  ctx.fillText(unit === 'mi' ? 'TOTAL MILES TRAVELED' : 'TOTAL KILOMETERS TRAVELED', 56, 308);

  // Secondary stats row
  const statItems = [
    { label: 'PLACES VISITED', value: String(stats.visitCount) },
    { label: 'UNIQUE STOPS', value: String(stats.uniquePlaceCount) },
    { label: 'ACTIVE DAYS', value: String(stats.activeDays) },
  ];
  statItems.forEach((item, idx) => {
    const sx = 56 + idx * 145;
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 32px Inter, -apple-system, sans-serif';
    ctx.fillText(item.value, sx, 385);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 12px Inter, -apple-system, sans-serif';
    ctx.fillText(item.label, sx, 408);
  });

  // Mode breakdown bar at bottom
  const barX = 56;
  const barY = 500;
  const barW = 1088;
  const barH = 14;
  const totalKm = Math.max(1, stats.totalDistanceKm);

  let curX = barX;
  const modes = ['FLIGHT', 'TRANSIT', 'DRIVE', 'CYCLE', 'WALK', 'OTHER'];
  for (const m of modes) {
    const km = stats.modeDistances[m] || 0;
    if (km <= 0) continue;
    const segW = (km / totalKm) * barW;
    ctx.fillStyle = MODE_META[m].color;
    ctx.fillRect(curX, barY, segW, barH);
    curX += segW;
  }

  // Legend
  let legX = 56;
  for (const m of modes) {
    const km = stats.modeDistances[m] || 0;
    if (km <= 0) continue;
    const val = unit === 'mi' ? km * 0.621371 : km;
    ctx.fillStyle = MODE_META[m].color;
    ctx.beginPath();
    ctx.arc(legX + 6, 545, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 14px Inter, -apple-system, sans-serif';
    const text = `${MODE_META[m].label}: ${Math.round(val).toLocaleString()} ${unit}`;
    ctx.fillText(text, legX + 18, 550);
    legX += ctx.measureText(text).width + 44;
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px Inter, -apple-system, sans-serif';
  ctx.fillText('Generated 100% locally in browser • Travel Timeline Tracker', 56, 594);

  const link = document.createElement('a');
  link.download = 'travel-montage-recap.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}
