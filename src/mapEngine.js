import { WORLD_POLYGONS } from './worldData.js';
import { INDIA_STATES } from './indiaData.js';
import { INDIA_CITIES } from './indiaCities.js';
import { MODE_META } from './parser.js';

const TILE_SIZE = 256;
const MIN_ZOOM = 1.6;
const MAX_ZOOM = 18;

export const MAP_STYLES = {
  dark: {
    id: 'dark',
    label: 'Midnight',
    url: 'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    maxTileZoom: 18,
    tileFilter: 'invert(1) hue-rotate(180deg) brightness(0.86) contrast(1.06) saturate(0.65)',
    ocean: '#0c0d0f',
    land: '#141619',
    landStroke: '#22262c',
    grid: 'rgba(242, 239, 233, 0.05)',
    text: '#f2efe9',
  },
  voyager: {
    id: 'voyager',
    label: 'Voyager',
    url: 'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    maxTileZoom: 18,
    tileFilter: null,
    ocean: '#d4e6f1',
    land: '#f4f1ea',
    landStroke: '#d6cfc2',
    grid: 'rgba(15, 23, 42, 0.06)',
    text: '#0f172a',
  },
  positron: {
    id: 'positron',
    label: 'Atlas Light',
    url: 'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    maxTileZoom: 18,
    tileFilter: 'grayscale(0.7) brightness(1.03) contrast(0.95)',
    ocean: '#e6ecf2',
    land: '#f8fafc',
    landStroke: '#cbd5e1',
    grid: 'rgba(15, 23, 42, 0.05)',
    text: '#0f172a',
  },
  vector: {
    id: 'vector',
    label: 'Vector',
    url: null,
    ocean: '#0b1120',
    land: '#162033',
    landStroke: '#2a3958',
    grid: 'rgba(148, 163, 184, 0.08)',
    text: '#f8fafc',
  },
};

function clampLat(lat) {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

export function latLngToNorm(lat, lng) {
  const clamped = clampLat(lat);
  const x = (lng + 180) / 360;
  const sin = Math.sin((clamped * Math.PI) / 180);
  const y = 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  return { x, y };
}

export function normToLatLng(x, y) {
  const lng = x * 360 - 180;
  const n = Math.PI - 2 * Math.PI * y;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export class InteractiveMap {
  constructor(canvas, { onSelectVisit, onHoverVisit, onViewChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectVisit = onSelectVisit;
    this.onHoverVisit = onHoverVisit;
    this.onViewChange = onViewChange;

    this.centerLat = 13.0;
    this.centerLng = 77.8;
    this.zoom = 5.4;
    this.styleKey = 'dark';

    this.tileCache = new Map();
    this.failedTiles = new Set();

    // Scene state
    this.events = [];
    this.visibleEventIndex = -1; // -1 means show all
    this.activeProgress = 1; // 0..1 within visibleEventIndex if it's a move
    this.selectedVisitId = null;
    this.hoveredVisitId = null;
    this.renderedPins = []; // for hit testing

    // Camera animation
    this.flyAnim = null;

    // Pointer interaction
    this.isDragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };

    this.resize();
    this.bindEvents();
    this.startLoop();
  }

  setStyle(styleKey) {
    if (MAP_STYLES[styleKey]) {
      this.styleKey = styleKey;
      this.render();
    }
  }

  setEvents(events) {
    this.events = events || [];
    this.visibleEventIndex = this.events.length - 1;
    this.activeProgress = 1;
    this.selectedVisitId = null;
    this.render();
  }

  setMontageState(eventIndex, progress = 1) {
    this.visibleEventIndex = eventIndex;
    this.activeProgress = progress;
    this.render();
  }

  setSelectedVisit(id) {
    this.selectedVisitId = id;
    this.render();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = dpr;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.render();
  }

  project(lat, lng) {
    const worldSize = TILE_SIZE * Math.pow(2, this.zoom);
    const centerNorm = latLngToNorm(this.centerLat, this.centerLng);
    const ptNorm = latLngToNorm(lat, lng);

    // Shortest horizontal wrap
    let dx = ptNorm.x - centerNorm.x;
    if (dx > 0.5) dx -= 1;
    if (dx < -0.5) dx += 1;

    const px = this.width / 2 + dx * worldSize;
    const py = this.height / 2 + (ptNorm.y - centerNorm.y) * worldSize;
    return { x: px, y: py };
  }

  unproject(px, py) {
    const worldSize = TILE_SIZE * Math.pow(2, this.zoom);
    const centerNorm = latLngToNorm(this.centerLat, this.centerLng);
    let nx = centerNorm.x + (px - this.width / 2) / worldSize;
    const ny = centerNorm.y + (py - this.height / 2) / worldSize;
    nx = ((nx % 1) + 1) % 1;
    return normToLatLng(nx, Math.max(0.01, Math.min(0.99, ny)));
  }

  flyTo(lat, lng, targetZoom = this.zoom, duration = 850) {
    const startLat = this.centerLat;
    const startLng = this.centerLng;
    const startZoom = this.zoom;

    // Shortest longitude delta
    let dLng = lng - startLng;
    if (dLng > 180) dLng -= 360;
    if (dLng < -180) dLng += 360;

    this.flyAnim = {
      startTime: performance.now(),
      duration,
      startLat,
      startLng,
      dLat: lat - startLat,
      dLng,
      startZoom,
      dZoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom)) - startZoom,
    };
  }

  fitBounds(events = this.events, duration = 800) {
    const coords = [];
    for (const ev of events) {
      if (ev.type === 'visit') {
        coords.push({ lat: ev.lat, lng: ev.lng });
      } else {
        coords.push({ lat: ev.startLat, lng: ev.startLng });
        coords.push({ lat: ev.endLat, lng: ev.endLng });
      }
    }
    if (coords.length === 0) return;

    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    for (const c of coords) {
      minLat = Math.min(minLat, c.lat);
      maxLat = Math.max(maxLat, c.lat);
      minLng = Math.min(minLng, c.lng);
      maxLng = Math.max(maxLng, c.lng);
    }

    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;

    const n1 = latLngToNorm(maxLat, minLng);
    const n2 = latLngToNorm(minLat, maxLng);
    const dx = Math.max(0.00004, Math.abs(n2.x - n1.x));
    const dy = Math.max(0.00004, Math.abs(n2.y - n1.y));

    const padW = this.width * 0.68;
    const padH = this.height * 0.62;
    const zoomX = Math.log2(padW / (dx * TILE_SIZE));
    const zoomY = Math.log2(padH / (dy * TILE_SIZE));
    const targetZoom = Math.max(MIN_ZOOM, Math.min(16.5, Math.min(zoomX, zoomY)));

    this.flyTo(centerLat, centerLng, targetZoom, duration);
  }

  zoomBy(delta, anchorX = this.width / 2, anchorY = this.height / 2) {
    this.flyAnim = null;
    const before = this.unproject(anchorX, anchorY);
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom + delta));
    const after = this.unproject(anchorX, anchorY);
    this.centerLat = clampLat(this.centerLat + (before.lat - after.lat));
    this.centerLng = ((this.centerLng + (before.lng - after.lng) + 540) % 360) - 180;
    if (this.onViewChange) this.onViewChange(this.zoom);
    this.render();
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    this.canvas.addEventListener('mousedown', (e) => {
      this.flyAnim = null;
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.dragMoved = true;

        const worldSize = TILE_SIZE * Math.pow(2, this.zoom);
        const centerNorm = latLngToNorm(this.centerLat, this.centerLng);
        let nx = centerNorm.x - dx / worldSize;
        const ny = Math.max(0.05, Math.min(0.95, centerNorm.y - dy / worldSize));
        nx = ((nx % 1) + 1) % 1;

        const next = normToLatLng(nx, ny);
        this.centerLat = next.lat;
        this.centerLng = next.lng;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.render();
        return;
      }

      // Hover hit test
      if (mx >= 0 && my >= 0 && mx <= this.width && my <= this.height) {
        const hit = this.hitTestPin(mx, my);
        const nextHover = hit ? hit.id : null;
        if (nextHover !== this.hoveredVisitId) {
          this.hoveredVisitId = nextHover;
          this.canvas.style.cursor = hit ? 'pointer' : 'grab';
          if (this.onHoverVisit) this.onHoverVisit(hit, mx, my);
          this.render();
        } else if (hit && this.onHoverVisit) {
          this.onHoverVisit(hit, mx, my);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.style.cursor = this.hoveredVisitId ? 'pointer' : 'grab';

      if (!this.dragMoved) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const hit = this.hitTestPin(mx, my);
        this.selectedVisitId = hit ? hit.id : null;
        if (this.onSelectVisit) this.onSelectVisit(hit || null);
        this.render();
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const delta = -e.deltaY * 0.0018;
        this.zoomBy(delta, mx, my);
      },
      { passive: false }
    );

    // Touch drag support
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          this.flyAnim = null;
          this.isDragging = true;
          this.dragMoved = false;
          this.lastPointer = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.isDragging && e.touches.length === 1) {
          const dx = e.touches[0].clientX - this.lastPointer.x;
          const dy = e.touches[0].clientY - this.lastPointer.y;
          const worldSize = TILE_SIZE * Math.pow(2, this.zoom);
          const centerNorm = latLngToNorm(this.centerLat, this.centerLng);
          let nx = centerNorm.x - dx / worldSize;
          const ny = Math.max(0.05, Math.min(0.95, centerNorm.y - dy / worldSize));
          nx = ((nx % 1) + 1) % 1;
          const next = normToLatLng(nx, ny);
          this.centerLat = next.lat;
          this.centerLng = next.lng;
          this.lastPointer = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          this.render();
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener('touchend', () => {
      this.isDragging = false;
    });
  }

  hitTestPin(mx, my) {
    for (let i = this.renderedPins.length - 1; i >= 0; i--) {
      const p = this.renderedPins[i];
      const dx = p.x - mx;
      const dy = p.y - my;
      if (dx * dx + dy * dy <= (p.r + 6) * (p.r + 6)) {
        return p.visit;
      }
    }
    return null;
  }

  startLoop() {
    const tick = (now) => {
      if (this.flyAnim) {
        const t = Math.min(1, (now - this.flyAnim.startTime) / this.flyAnim.duration);
        // Smooth cubic ease-in-out
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.centerLat = clampLat(this.flyAnim.startLat + this.flyAnim.dLat * ease);
        this.centerLng = ((this.flyAnim.startLng + this.flyAnim.dLng * ease + 540) % 360) - 180;
        this.zoom = this.flyAnim.startZoom + this.flyAnim.dZoom * ease;
        if (t >= 1) {
          this.flyAnim = null;
        }
        this.render();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  getTile(z, x, y, urlTemplate) {
    const key = `${this.styleKey}:${z}:${x}:${y}`;
    if (this.tileCache.has(key)) return this.tileCache.get(key);
    if (this.failedTiles.has(key) || !urlTemplate) return null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const url = urlTemplate.replace('{z}', z).replace('{x}', x).replace('{y}', y);

    const record = { img, loaded: false };
    this.tileCache.set(key, record);

    // Keep cache bounded
    if (this.tileCache.size > 350) {
      const firstKey = this.tileCache.keys().next().value;
      this.tileCache.delete(firstKey);
    }

    img.onload = () => {
      record.loaded = true;
      this.render();
    };
    img.onerror = () => {
      this.tileCache.delete(key);
      this.failedTiles.add(key);
    };
    img.src = url;
    return record;
  }

  render() {
    const ctx = this.ctx;
    if (!ctx || !this.width || !this.height) return;

    const style = MAP_STYLES[this.styleKey] || MAP_STYLES.dark;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Ocean background
    ctx.fillStyle = style.ocean;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Vector landmass & graticule fallback (always drawn underneath tiles)
    this.drawGraticule(ctx, style);
    this.drawVectorLand(ctx, style);

    // 3. Slippy map tiles (when online & style has URL)
    if (style.url) {
      this.drawTiles(ctx, style);
    }

    // 4. Route & montage overlay
    this.drawJourney(ctx);

    ctx.restore();
  }

  drawGraticule(ctx, style) {
    ctx.strokeStyle = style.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lng = -150; lng <= 180; lng += 30) {
      const p1 = this.project(80, lng);
      const p2 = this.project(-80, lng);
      if (Math.abs(p1.x - p2.x) < this.width * 0.8) {
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const p1 = this.project(lat, -180);
      const p2 = this.project(lat, 180);
      ctx.moveTo(0, p1.y);
      ctx.lineTo(this.width, p2.y);
    }
    ctx.stroke();
  }

  drawVectorLand(ctx, style) {
    ctx.fillStyle = style.land;
    ctx.strokeStyle = style.landStroke;
    ctx.lineWidth = 1;

    for (const poly of WORLD_POLYGONS) {
      ctx.beginPath();
      let prevX = null;
      for (let i = 0; i < poly.length; i++) {
        const [lng, lat] = poly[i];
        const pt = this.project(lat, lng);
        if (i === 0 || (prevX !== null && Math.abs(pt.x - prevX) > this.width * 0.5)) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
        prevX = pt.x;
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Draw high-detail Indian States & Union Territories
    for (const st of INDIA_STATES) {
      ctx.fillStyle = style.land;
      ctx.strokeStyle = st.south
        ? this.styleKey === 'dark' || this.styleKey === 'vector'
          ? 'rgba(148, 163, 184, 0.34)'
          : 'rgba(15, 23, 42, 0.28)'
        : style.landStroke;
      ctx.lineWidth = st.south ? 1.25 : 0.9;

      for (const ring of st.rings) {
        ctx.beginPath();
        for (let i = 0; i < ring.length; i++) {
          const [lng, lat] = ring[i];
          const pt = this.project(lat, lng);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // State labels when zoomed into India
    if (this.zoom >= 4.7 && this.zoom <= 8.5) {
      ctx.save();
      ctx.font = '600 10px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle =
        this.styleKey === 'dark' || this.styleKey === 'vector'
          ? 'rgba(148, 163, 184, 0.45)'
          : 'rgba(15, 23, 42, 0.4)';

      for (const st of INDIA_STATES) {
        if (!st.south && this.zoom < 5.2) continue;
        const pt = this.project(st.center[1], st.center[0]);
        if (pt.x < -50 || pt.x > this.width + 50 || pt.y < -50 || pt.y > this.height + 50) continue;
        ctx.fillText(st.name.toUpperCase(), pt.x, pt.y);
      }
      ctx.restore();
    }

    // Major Indian & South Indian city labels
    if (this.zoom >= 4.6) {
      ctx.save();
      ctx.font = '500 11px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const isDark = this.styleKey === 'dark' || this.styleKey === 'vector';

      for (const city of INDIA_CITIES) {
        if (city.tier === 2 && this.zoom < 5.4) continue;
        if (city.tier === 3 && this.zoom < 6.4) continue;
        const pt = this.project(city.lat, city.lng);
        if (pt.x < -40 || pt.x > this.width + 40 || pt.y < -40 || pt.y > this.height + 40) continue;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, city.tier === 1 ? 2.5 : 2, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.65)' : 'rgba(30, 41, 59, 0.65)';
        ctx.fill();

        ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.72)' : 'rgba(30, 41, 59, 0.75)';
        ctx.fillText(city.name, pt.x + 6, pt.y);
      }
      ctx.restore();
    }
  }

  drawTiles(ctx, style) {
    const z = Math.max(1, Math.min(style.maxTileZoom || MAX_ZOOM, Math.floor(this.zoom)));
    const scale = Math.pow(2, this.zoom - z);
    const tileScreenSize = TILE_SIZE * scale;
    const numTiles = Math.pow(2, z);

    const centerNorm = latLngToNorm(this.centerLat, this.centerLng);
    const worldPx = numTiles * tileScreenSize;
    const centerWorldX = centerNorm.x * worldPx;
    const centerWorldY = centerNorm.y * worldPx;

    const startCol = Math.floor((centerWorldX - this.width / 2) / tileScreenSize);
    const endCol = Math.floor((centerWorldX + this.width / 2) / tileScreenSize);
    const startRow = Math.max(0, Math.floor((centerWorldY - this.height / 2) / tileScreenSize));
    const endRow = Math.min(numTiles - 1, Math.floor((centerWorldY + this.height / 2) / tileScreenSize));

    ctx.save();
    if (style.tileFilter) {
      ctx.filter = style.tileFilter;
    }

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        const wrappedCol = ((col % numTiles) + numTiles) % numTiles;
        const tile = this.getTile(z, wrappedCol, row, style.url);
        if (tile && tile.loaded) {
          const sx = this.width / 2 + col * tileScreenSize - centerWorldX;
          const sy = this.height / 2 + row * tileScreenSize - centerWorldY;
          ctx.drawImage(tile.img, sx, sy, tileScreenSize + 0.6, tileScreenSize + 0.6);
        }
      }
    }

    ctx.restore();
  }

  /**
   * Computes curved points for a flight arc in screen space
   */
  getArcPoints(p1, p2, segments = 32) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(140, dist * 0.24);
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2 - lift;

    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const omt = 1 - t;
      pts.push({
        x: omt * omt * p1.x + 2 * omt * t * mx + t * t * p2.x,
        y: omt * omt * p1.y + 2 * omt * t * my + t * t * p2.y,
      });
    }
    return pts;
  }

  drawJourney(ctx) {
    this.renderedPins = [];
    if (!this.events || this.events.length === 0) return;

    const maxIdx = this.visibleEventIndex >= 0 ? this.visibleEventIndex : this.events.length - 1;

    // 1. Faint upcoming route ghost so the user can see the full journey context
    ctx.save();
    ctx.strokeStyle = this.styleKey === 'dark' || this.styleKey === 'vector'
      ? 'rgba(148, 163, 184, 0.16)'
      : 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    for (let i = 0; i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.type === 'move') {
        this.strokeMove(ctx, ev, 1, false);
      }
    }
    ctx.restore();

    // 2. Completed & active legs
    let beaconPos = null;
    let beaconColor = '#E05A36';

    for (let i = 0; i <= maxIdx && i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.type === 'move') {
        const isCurrent = i === maxIdx;
        const prog = isCurrent ? this.activeProgress : 1;
        const meta = MODE_META[ev.mode] || MODE_META.OTHER;

        // Glow under route
        ctx.save();
        ctx.strokeStyle = meta.color;
        ctx.globalAlpha = isCurrent ? 0.35 : 0.22;
        ctx.lineWidth = isCurrent ? 7 : 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        this.strokeMove(ctx, ev, prog, ev.mode === 'FLIGHT');
        ctx.restore();

        // Crisp core line
        ctx.save();
        ctx.strokeStyle = meta.color;
        ctx.globalAlpha = isCurrent ? 1 : 0.85;
        ctx.lineWidth = isCurrent ? 3 : 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (ev.mode === 'FLIGHT') ctx.setLineDash([7, 5]);
        const endPt = this.strokeMove(ctx, ev, prog, ev.mode === 'FLIGHT');
        ctx.restore();

        if (isCurrent && endPt) {
          beaconPos = endPt;
          beaconColor = meta.color;
        }
      }
    }

    // 3. Visited place pins
    for (let i = 0; i <= maxIdx && i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.type !== 'visit') continue;

      const pt = this.project(ev.lat, ev.lng);
      if (pt.x < -40 || pt.x > this.width + 40 || pt.y < -40 || pt.y > this.height + 40) continue;

      const isSelected = ev.id === this.selectedVisitId;
      const isHovered = ev.id === this.hoveredVisitId;
      const isCurrent = i === maxIdx;
      const r = isSelected || isCurrent ? 7 : isHovered ? 6.5 : 5;

      // Halo
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 5, 0, Math.PI * 2);
      ctx.fillStyle = isCurrent
        ? 'rgba(245, 158, 11, 0.28)'
        : isSelected
        ? 'rgba(56, 189, 248, 0.3)'
        : 'rgba(245, 158, 11, 0.14)';
      ctx.fill();

      // Core pin
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#38BDF8' : '#E05A36';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = this.styleKey === 'dark' || this.styleKey === 'vector' ? '#090e1a' : '#ffffff';
      ctx.stroke();

      // Label for current, selected, hovered, or zoomed in
      if (isCurrent || isSelected || isHovered || this.zoom >= 6.5) {
        const label = ev.name || 'Stop';
        ctx.font = '600 11.5px "IBM Plex Sans", sans-serif';
        const metrics = ctx.measureText(label);
        const padX = 7;
        const boxW = metrics.width + padX * 2;
        const boxH = 22;
        const bx = pt.x - boxW / 2;
        const by = pt.y - r - 28;

        ctx.fillStyle = 'rgba(11, 16, 27, 0.86)';
        this.roundRect(ctx, bx, by, boxW, boxH, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pt.x, by + boxH / 2);
      }

      if (isCurrent) {
        beaconPos = pt;
        beaconColor = '#E05A36';
      }

      this.renderedPins.push({ id: ev.id, x: pt.x, y: pt.y, r, visit: ev });
    }

    // 4. Pulsing traveler beacon at current montage position
    if (beaconPos) {
      const pulse = (Math.sin(performance.now() * 0.006) + 1) / 2;
      ctx.beginPath();
      ctx.arc(beaconPos.x, beaconPos.y, 10 + pulse * 10, 0, Math.PI * 2);
      ctx.fillStyle = beaconColor;
      ctx.globalAlpha = 0.28 * (1 - pulse * 0.6);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(beaconPos.x, beaconPos.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = beaconColor;
      ctx.stroke();
    }
  }

  strokeMove(ctx, ev, progress, curved) {
    const wps = ev.waypoints && ev.waypoints.length >= 2
      ? ev.waypoints
      : [
          { lat: ev.startLat, lng: ev.startLng },
          { lat: ev.endLat, lng: ev.endLng },
        ];

    let screenPts = [];
    if (curved && wps.length === 2) {
      const p1 = this.project(wps[0].lat, wps[0].lng);
      const p2 = this.project(wps[1].lat, wps[1].lng);
      screenPts = this.getArcPoints(p1, p2, 36);
    } else {
      screenPts = wps.map((w) => this.project(w.lat, w.lng));
    }

    if (screenPts.length < 2) return null;

    // Interpolate up to progress
    const totalSegs = screenPts.length - 1;
    const exact = Math.max(0, Math.min(1, progress)) * totalSegs;
    const fullCount = Math.floor(exact);
    const rem = exact - fullCount;

    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    let endPt = screenPts[0];

    for (let i = 1; i <= fullCount; i++) {
      // Avoid anti-meridian wrap lines across screen
      if (Math.abs(screenPts[i].x - screenPts[i - 1].x) > this.width * 0.6) {
        ctx.moveTo(screenPts[i].x, screenPts[i].y);
      } else {
        ctx.lineTo(screenPts[i].x, screenPts[i].y);
      }
      endPt = screenPts[i];
    }

    if (fullCount < totalSegs && rem > 0) {
      const a = screenPts[fullCount];
      const b = screenPts[fullCount + 1];
      if (Math.abs(b.x - a.x) <= this.width * 0.6) {
        endPt = {
          x: a.x + (b.x - a.x) * rem,
          y: a.y + (b.y - a.y) * rem,
        };
        ctx.lineTo(endPt.x, endPt.y);
      }
    }

    ctx.stroke();
    return endPt;
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
