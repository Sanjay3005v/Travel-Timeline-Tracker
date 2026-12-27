import { parseTimelineData, computeTravelStats, MODE_META } from './parser.js';
import { InteractiveMap } from './mapEngine.js';
import { SAMPLE_TIMELINE_JSON } from './sampleData.js';
import { downloadRecapCard } from './exportCard.js';

const KM_TO_MI = 0.621371;

const state = {
  allEvents: [],
  events: [],
  stats: null,
  fileName: '',
  unit: 'km',
  isPlaying: false,
  speed: 1,
  followCamera: true,
  // Montage cursor: eventIndex (0..events.length-1) + progress (0..1)
  eventIndex: 0,
  progress: 1,
  lastFrameTime: null,
};

// DOM Elements
const canvas = document.getElementById('travel-map-canvas');
const tooltip = document.getElementById('map-tooltip');
const popover = document.getElementById('place-popover');
const closePopoverBtn = document.getElementById('close-popover-btn');

const uploadOverlay = document.getElementById('upload-overlay');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const uploadError = document.getElementById('upload-error');
const loadDemoBtn = document.getElementById('load-demo-btn');
const togglePasteBtn = document.getElementById('toggle-paste-btn');
const pastePanel = document.getElementById('paste-panel');
const jsonPasteInput = document.getElementById('json-paste-input');
const loadPastedBtn = document.getElementById('load-pasted-btn');
const cancelPasteBtn = document.getElementById('cancel-paste-btn');

const topBar = document.getElementById('top-bar');
const fileBadge = document.getElementById('file-badge');
const dateFromInput = document.getElementById('date-from');
const dateToInput = document.getElementById('date-to');
const resetDatesBtn = document.getElementById('reset-dates-btn');

const unitToggleBtn = document.getElementById('unit-toggle-btn');
const exportCardBtn = document.getElementById('export-card-btn');
const toggleDrawerBtn = document.getElementById('toggle-drawer-btn');
const newFileBtn = document.getElementById('new-file-btn');

const hudPanel = document.getElementById('hud-panel');
const hudDistance = document.getElementById('hud-distance');
const hudUnit = document.getElementById('hud-unit');
const hudPlaces = document.getElementById('hud-places');
const hudDays = document.getElementById('hud-days');
const hudLegs = document.getElementById('hud-legs');
const hudModeBar = document.getElementById('hud-mode-bar');
const hudModeLegend = document.getElementById('hud-mode-legend');

const zoomControls = document.getElementById('zoom-controls');
const zoomInBtn = document.getElementById('zoom-in-btn');
const zoomOutBtn = document.getElementById('zoom-out-btn');
const fitBoundsBtn = document.getElementById('fit-bounds-btn');

const montageBar = document.getElementById('montage-bar');
const playPauseBtn = document.getElementById('play-pause-btn');
const prevStepBtn = document.getElementById('prev-step-btn');
const nextStepBtn = document.getElementById('next-step-btn');
const restartBtn = document.getElementById('restart-btn');
const scrubber = document.getElementById('timeline-scrubber');
const followCameraChk = document.getElementById('follow-camera-chk');
const statusBadge = document.getElementById('montage-status-badge');
const currentTitle = document.getElementById('montage-current-title');
const currentDate = document.getElementById('montage-current-date');

const sideDrawer = document.getElementById('side-drawer');
const closeDrawerBtn = document.getElementById('close-drawer-btn');
const tabItinerary = document.getElementById('tab-itinerary');
const tabAnalytics = document.getElementById('tab-analytics');
const panelItinerary = document.getElementById('panel-itinerary');
const panelAnalytics = document.getElementById('panel-analytics');
const itineraryList = document.getElementById('itinerary-list');
const analyticsContent = document.getElementById('analytics-content');

// Initialize Map
const map = new InteractiveMap(canvas, {
  onHoverVisit: (visit, mx, my) => {
    if (!visit) {
      tooltip.classList.add('hidden');
      return;
    }
    tooltip.textContent = visit.name || 'Visited Place';
    tooltip.style.left = `${mx}px`;
    tooltip.style.top = `${my}px`;
    tooltip.classList.remove('hidden');
  },
  onSelectVisit: (visit) => {
    if (!visit) {
      popover.classList.add('hidden');
      return;
    }
    showPlacePopover(visit);
  },
});

function formatDist(km) {
  const val = state.unit === 'mi' ? km * KM_TO_MI : km;
  return val >= 100 ? Math.round(val).toLocaleString() : val.toFixed(1);
}

function formatDateTime(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function showPlacePopover(visit) {
  document.getElementById('popover-type').textContent = visit.semanticType || 'PLACE VISIT';
  document.getElementById('popover-title').textContent = visit.name || 'Visited Place';
  document.getElementById('popover-address').textContent =
    visit.address || 'Coordinates recorded in timeline';
  document.getElementById('popover-time').textContent = visit.startTime
    ? `${formatDateTime(visit.startTime)}`
    : '';
  document.getElementById('popover-coords').textContent = `${visit.lat.toFixed(4)}, ${visit.lng.toFixed(4)}`;
  popover.classList.remove('hidden');
}

closePopoverBtn.addEventListener('click', () => {
  popover.classList.add('hidden');
  map.setSelectedVisit(null);
});

// Load & Parse Data
function loadJsonObject(json, label, autoPlay = false) {
  try {
    uploadError.classList.add('hidden');
    const { events, format } = parseTimelineData(json);
    state.allEvents = events;
    state.fileName = `${label} (${format})`;
    fileBadge.textContent = label;

    // Populate date filter bounds
    const fullStats = computeTravelStats(events);
    if (fullStats.minTime && fullStats.maxTime) {
      const minStr = new Date(fullStats.minTime).toISOString().slice(0, 10);
      const maxStr = new Date(fullStats.maxTime).toISOString().slice(0, 10);
      dateFromInput.value = minStr;
      dateToInput.value = maxStr;
      dateFromInput.min = minStr;
      dateFromInput.max = maxStr;
      dateToInput.min = minStr;
      dateToInput.max = maxStr;
    }

    applyFilteredEvents(events, autoPlay);

    // Reveal workspace UI
    uploadOverlay.classList.add('hidden');
    topBar.classList.remove('hidden');
    hudPanel.classList.remove('hidden');
    zoomControls.classList.remove('hidden');
    montageBar.classList.remove('hidden');
    requestAnimationFrame(syncTopBarOffset);
  } catch (err) {
    uploadError.textContent = err.message || 'Could not parse this JSON file.';
    uploadError.classList.remove('hidden');
  }
}

function applyFilteredEvents(events, autoPlay = false) {
  state.isPlaying = false;
  state.events = events;
  state.stats = computeTravelStats(events);
  map.setEvents(events);
  renderItinerary();
  renderAnalytics();

  if (autoPlay && events.length > 0) {
    startMontageFromBeginning();
  } else {
    state.eventIndex = Math.max(0, events.length - 1);
    state.progress = 1;
    map.setMontageState(state.eventIndex, 1);
    updateMontageUI();
    map.fitBounds(events, 700);
  }
}

// Date Filter
function handleDateFilterChange() {
  const fromMs = dateFromInput.value ? Date.parse(dateFromInput.value + 'T00:00:00') : -Infinity;
  const toMs = dateToInput.value ? Date.parse(dateToInput.value + 'T23:59:59') : Infinity;

  const filtered = state.allEvents.filter((ev) => {
    const t = ev.startTime || 0;
    return t >= fromMs && t <= toMs;
  });

  if (filtered.length > 0) {
    applyFilteredEvents(filtered, false);
  }
}

dateFromInput.addEventListener('change', handleDateFilterChange);
dateToInput.addEventListener('change', handleDateFilterChange);
resetDatesBtn.addEventListener('click', () => {
  if (state.allEvents.length === 0) return;
  const fullStats = computeTravelStats(state.allEvents);
  if (fullStats.minTime && fullStats.maxTime) {
    dateFromInput.value = new Date(fullStats.minTime).toISOString().slice(0, 10);
    dateToInput.value = new Date(fullStats.maxTime).toISOString().slice(0, 10);
  }
  applyFilteredEvents(state.allEvents, false);
});

// File Upload Handlers
function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const json = JSON.parse(e.target.result);
      loadJsonObject(json, file.name, true);
    } catch {
      uploadError.textContent = 'Invalid JSON syntax. Please make sure this is a valid .json file.';
      uploadError.classList.remove('hidden');
    }
  };
  reader.readAsText(file);
}

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener('change', (e) => {
  if (e.target.files?.[0]) handleFile(e.target.files[0]);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
});

loadDemoBtn.addEventListener('click', () => {
  loadJsonObject(SAMPLE_TIMELINE_JSON, 'South India Grand Tour', true);
});

function parseAndLoadText(rawText, label = 'Pasted Timeline JSON') {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    uploadError.textContent = 'Please paste some JSON content first.';
    uploadError.classList.remove('hidden');
    return;
  }
  try {
    const json = JSON.parse(trimmed);
    loadJsonObject(json, label, true);
  } catch {
    uploadError.textContent = 'Invalid JSON syntax. Please check your pasted text and try again.';
    uploadError.classList.remove('hidden');
  }
}

togglePasteBtn.addEventListener('click', () => {
  const isHidden = pastePanel.classList.contains('hidden');
  pastePanel.classList.toggle('hidden', !isHidden);
  uploadError.classList.add('hidden');
  if (isHidden) jsonPasteInput.focus();
});

cancelPasteBtn.addEventListener('click', () => {
  pastePanel.classList.add('hidden');
  uploadError.classList.add('hidden');
});

loadPastedBtn.addEventListener('click', () => {
  parseAndLoadText(jsonPasteInput.value, 'Pasted Timeline JSON');
});

// Allow direct Ctrl+V / Cmd+V anywhere on the upload screen
document.addEventListener('paste', (e) => {
  if (uploadOverlay.classList.contains('hidden')) return;
  if (document.activeElement === jsonPasteInput) return;
  const text = e.clipboardData?.getData('text/plain');
  if (text && (text.trim().startsWith('{') || text.trim().startsWith('['))) {
    e.preventDefault();
    pastePanel.classList.remove('hidden');
    jsonPasteInput.value = text;
    parseAndLoadText(text, 'Pasted Timeline JSON');
  }
});

newFileBtn.addEventListener('click', () => {
  state.isPlaying = false;
  updatePlayButton();
  uploadOverlay.classList.remove('hidden');
});

// Map Style Switcher
document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    map.setStyle(btn.dataset.style);
  });
});

// Unit Toggle
unitToggleBtn.addEventListener('click', () => {
  state.unit = state.unit === 'km' ? 'mi' : 'km';
  unitToggleBtn.textContent = state.unit;
  hudUnit.textContent = state.unit;
  updateMontageUI();
  renderAnalytics();
});

// Export PNG Recap
exportCardBtn.addEventListener('click', () => {
  if (!state.stats) return;
  downloadRecapCard({
    events: state.events,
    stats: state.stats,
    unit: state.unit,
    title: fileBadge.textContent || 'My Travel Montage',
  });
});

// Zoom Controls
zoomInBtn.addEventListener('click', () => map.zoomBy(0.9));
zoomOutBtn.addEventListener('click', () => map.zoomBy(-0.9));
fitBoundsBtn.addEventListener('click', () => map.fitBounds(state.events));

// Drawer Controls
function setDrawerOpen(open) {
  sideDrawer.classList.toggle('open', open);
  toggleDrawerBtn.setAttribute('aria-expanded', String(open));
}

toggleDrawerBtn.addEventListener('click', () => {
  setDrawerOpen(!sideDrawer.classList.contains('open'));
});
closeDrawerBtn.addEventListener('click', () => setDrawerOpen(false));

tabItinerary.addEventListener('click', () => {
  tabItinerary.classList.add('active');
  tabAnalytics.classList.remove('active');
  tabItinerary.setAttribute('aria-selected', 'true');
  tabAnalytics.setAttribute('aria-selected', 'false');
  panelItinerary.classList.remove('hidden');
  panelAnalytics.classList.add('hidden');
});

tabAnalytics.addEventListener('click', () => {
  tabAnalytics.classList.add('active');
  tabItinerary.classList.remove('active');
  tabAnalytics.setAttribute('aria-selected', 'true');
  tabItinerary.setAttribute('aria-selected', 'false');
  panelAnalytics.classList.remove('hidden');
  panelItinerary.classList.add('hidden');
});

// Keep HUD and Side Drawer cleanly below topBar at any viewport width
const syncTopBarOffset = () => {
  if (topBar.classList.contains('hidden')) return;
  const rect = topBar.getBoundingClientRect();
  if (rect.height > 0) {
    document.documentElement.style.setProperty('--top-bar-bottom', `${Math.ceil(rect.bottom + 12)}px`);
  }
};
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(syncTopBarOffset).observe(topBar);
}
window.addEventListener('resize', syncTopBarOffset);

// Montage Playback Engine
function startMontageFromBeginning() {
  if (state.events.length === 0) return;
  state.eventIndex = 0;
  state.progress = 0;
  state.isPlaying = true;
  state.lastFrameTime = performance.now();
  updatePlayButton();
  focusCameraOnEvent(state.events[0], 0);
  updateMontageUI();
  requestAnimationFrame(montageLoop);
}

function togglePlayPause() {
  if (state.events.length === 0) return;
  if (!state.isPlaying) {
    // If at end, restart from beginning
    if (state.eventIndex >= state.events.length - 1 && state.progress >= 1) {
      startMontageFromBeginning();
      return;
    }
    state.isPlaying = true;
    state.lastFrameTime = performance.now();
    requestAnimationFrame(montageLoop);
  } else {
    state.isPlaying = false;
  }
  updatePlayButton();
  updateMontageUI();
}

function updatePlayButton() {
  playPauseBtn.textContent = state.isPlaying ? '⏸' : '▶';
  playPauseBtn.setAttribute('aria-label', state.isPlaying ? 'Pause montage' : 'Play montage');
}

function focusCameraOnEvent(ev, prog = 1) {
  if (!ev || !state.followCamera) return;
  if (ev.type === 'visit') {
    const targetZoom = Math.max(map.zoom, 6.2);
    map.flyTo(ev.lat, ev.lng, Math.min(targetZoom, 11), 650);
  } else {
    const lat = ev.startLat + (ev.endLat - ev.startLat) * prog;
    const lng = ev.startLng + (ev.endLng - ev.startLng) * prog;
    // Choose comfortable zoom based on leg distance
    const dist = ev.distanceKm || 10;
    const idealZoom = dist > 2000 ? 3.5 : dist > 400 ? 5.2 : dist > 50 ? 7.8 : 10.5;
    map.flyTo(lat, lng, idealZoom, 500);
  }
}

function montageLoop(now) {
  if (!state.isPlaying) return;

  const dt = Math.min(0.1, (now - (state.lastFrameTime || now)) / 1000);
  state.lastFrameTime = now;

  const ev = state.events[state.eventIndex];
  if (!ev) {
    state.isPlaying = false;
    updatePlayButton();
    return;
  }

  // Duration per event in seconds at 1x speed
  let durationSec = 1.1;
  if (ev.type === 'move') {
    const dist = ev.distanceKm || 10;
    durationSec = dist > 1000 ? 2.2 : dist > 100 ? 1.6 : 1.1;
  }

  state.progress += (dt * state.speed) / durationSec;

  if (state.progress >= 1) {
    if (state.eventIndex < state.events.length - 1) {
      state.eventIndex += 1;
      state.progress = 0;
      const nextEv = state.events[state.eventIndex];
      focusCameraOnEvent(nextEv, 0.5);
    } else {
      state.progress = 1;
      state.isPlaying = false;
      updatePlayButton();
      map.setMontageState(state.eventIndex, 1);
      updateMontageUI();
      if (state.followCamera) {
        map.fitBounds(state.events, 900);
      }
      return;
    }
  }

  map.setMontageState(state.eventIndex, state.progress);
  updateMontageUI();

  requestAnimationFrame(montageLoop);
}

function updateMontageUI() {
  const events = state.events;
  if (events.length === 0) return;

  // Compute cumulative stats up to current montage cursor
  let cumDistKm = 0;
  let stopsCount = 0;
  let legsCount = 0;
  const daysSet = new Set();
  const modeDist = { FLIGHT: 0, TRANSIT: 0, DRIVE: 0, CYCLE: 0, WALK: 0, OTHER: 0 };

  for (let i = 0; i <= state.eventIndex && i < events.length; i++) {
    const ev = events[i];
    const isCurr = i === state.eventIndex;
    const p = isCurr ? state.progress : 1;

    if (ev.startTime) {
      daysSet.add(new Date(ev.startTime).toISOString().slice(0, 10));
    }
    if (ev.type === 'visit') {
      stopsCount += 1;
    } else if (ev.type === 'move') {
      const d = (ev.distanceKm || 0) * p;
      cumDistKm += d;
      modeDist[ev.mode] = (modeDist[ev.mode] || 0) + d;
      if (p > 0.05) legsCount += 1;
    }
  }

  hudDistance.textContent = formatDist(cumDistKm);
  hudUnit.textContent = state.unit;
  hudPlaces.textContent = String(stopsCount);
  hudDays.textContent = String(daysSet.size);
  hudLegs.textContent = String(legsCount);

  // Update mode bar
  const totalBar = Math.max(0.01, cumDistKm);
  const modes = ['FLIGHT', 'TRANSIT', 'DRIVE', 'CYCLE', 'WALK', 'OTHER'];
  hudModeBar.innerHTML = modes
    .filter((m) => modeDist[m] > 0)
    .map(
      (m) =>
        `<div class="mode-bar-seg" style="width:${(modeDist[m] / totalBar) * 100}%;background:${
          MODE_META[m].color
        }"></div>`
    )
    .join('');

  hudModeLegend.innerHTML = modes
    .filter((m) => modeDist[m] > 0)
    .map(
      (m) =>
        `<span class="mode-legend-item"><span class="mode-dot" style="background:${
          MODE_META[m].color
        }"></span>${MODE_META[m].label} ${formatDist(modeDist[m])} ${state.unit}</span>`
    )
    .join('');

  // Scrubber & Now Playing text
  const totalSteps = Math.max(1, events.length);
  const pct = ((state.eventIndex + state.progress) / totalSteps) * 100;
  scrubber.value = String(Math.min(100, Math.max(0, pct)));

  const curr = events[state.eventIndex];
  if (curr) {
    if (curr.type === 'visit') {
      statusBadge.textContent = state.isPlaying ? 'VISITING' : 'STOP';
      currentTitle.textContent = curr.name || 'Visited Place';
    } else {
      const meta = MODE_META[curr.mode] || MODE_META.OTHER;
      statusBadge.textContent = meta.label.toUpperCase();
      currentTitle.textContent = `${meta.icon} Traveling ${formatDist(curr.distanceKm)} ${state.unit}`;
    }
    currentDate.textContent = formatShortDate(curr.startTime);
  }
}

playPauseBtn.addEventListener('click', togglePlayPause);
restartBtn.addEventListener('click', startMontageFromBeginning);

prevStepBtn.addEventListener('click', () => {
  if (state.events.length === 0) return;
  state.isPlaying = false;
  updatePlayButton();
  state.eventIndex = Math.max(0, state.eventIndex - 1);
  state.progress = 1;
  map.setMontageState(state.eventIndex, 1);
  focusCameraOnEvent(state.events[state.eventIndex], 1);
  updateMontageUI();
});

nextStepBtn.addEventListener('click', () => {
  if (state.events.length === 0) return;
  state.isPlaying = false;
  updatePlayButton();
  state.eventIndex = Math.min(state.events.length - 1, state.eventIndex + 1);
  state.progress = 1;
  map.setMontageState(state.eventIndex, 1);
  focusCameraOnEvent(state.events[state.eventIndex], 1);
  updateMontageUI();
});

scrubber.addEventListener('input', (e) => {
  if (state.events.length === 0) return;
  state.isPlaying = false;
  updatePlayButton();
  const pct = parseFloat(e.target.value) / 100;
  const exact = pct * state.events.length;
  state.eventIndex = Math.min(state.events.length - 1, Math.floor(exact));
  state.progress = Math.min(1, exact - state.eventIndex);
  if (pct >= 0.999) {
    state.eventIndex = state.events.length - 1;
    state.progress = 1;
  }
  map.setMontageState(state.eventIndex, state.progress);
  updateMontageUI();
});

followCameraChk.addEventListener('change', (e) => {
  state.followCamera = e.target.checked;
});

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.speed = parseFloat(btn.dataset.speed) || 1;
  });
});

// Render Itinerary & Analytics
function renderItinerary() {
  itineraryList.innerHTML = '';
  state.events.forEach((ev, idx) => {
    const btn = document.createElement('button');
    btn.className = 'itinerary-item';

    if (ev.type === 'visit') {
      btn.innerHTML = `
        <span class="itin-badge" style="background:rgba(245,158,11,0.18);color:#F59E0B">📍</span>
        <div>
          <div class="itin-title">${escapeHtml(ev.name || 'Visited Place')}</div>
          <div class="itin-sub">${formatDateTime(ev.startTime)}</div>
        </div>
      `;
    } else {
      const meta = MODE_META[ev.mode] || MODE_META.OTHER;
      btn.innerHTML = `
        <span class="itin-badge" style="background:rgba(56,189,248,0.14);color:${meta.color}">${meta.icon}</span>
        <div>
          <div class="itin-title">${meta.label} • ${formatDist(ev.distanceKm)} ${state.unit}</div>
          <div class="itin-sub">${formatShortDate(ev.startTime)}</div>
        </div>
      `;
    }

    btn.addEventListener('click', () => {
      state.isPlaying = false;
      updatePlayButton();
      state.eventIndex = idx;
      state.progress = 1;
      map.setMontageState(idx, 1);
      if (ev.type === 'visit') {
        map.setSelectedVisit(ev.id);
        map.flyTo(ev.lat, ev.lng, 10, 700);
        showPlacePopover(ev);
      } else {
        map.flyTo((ev.startLat + ev.endLat) / 2, (ev.startLng + ev.endLng) / 2, 7, 700);
      }
      updateMontageUI();
    });

    itineraryList.appendChild(btn);
  });
}

function renderAnalytics() {
  const s = state.stats;
  if (!s) return;

  const modes = ['FLIGHT', 'TRANSIT', 'DRIVE', 'CYCLE', 'WALK', 'OTHER'].filter(
    (m) => (s.modeDistances[m] || 0) > 0
  );
  const maxModeKm = Math.max(1, ...modes.map((m) => s.modeDistances[m] || 0));

  const modeBarsHtml = modes
    .map((m) => {
      const km = s.modeDistances[m] || 0;
      const pct = Math.round((km / maxModeKm) * 100);
      return `
        <div class="bar-row">
          <div class="bar-row-head">
            <span>${MODE_META[m].icon} ${MODE_META[m].label}</span>
            <span class="mono">${formatDist(km)} ${state.unit}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%;background:${MODE_META[m].color}"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const topPlacesHtml = s.topPlaces
    .map(
      (p) => `
        <div class="stat-row">
          <span>${escapeHtml(p.name)}</span>
          <span class="mono" style="color:var(--accent)">${p.count}×</span>
        </div>
      `
    )
    .join('');

  const longestText = s.longestLeg
    ? `${MODE_META[s.longestLeg.mode]?.label || 'Trip'} — ${formatDist(s.longestLeg.distanceKm)} ${state.unit}`
    : 'N/A';

  analyticsContent.innerHTML = `
    <div class="analytics-section">
      <h4>Journey Highlights</h4>
      <div class="analytics-card">
        <div class="stat-row">
          <span>Total Distance</span>
          <strong class="mono">${formatDist(s.totalDistanceKm)} ${state.unit}</strong>
        </div>
        <div class="stat-row">
          <span>Total Stops</span>
          <strong class="mono">${s.visitCount}</strong>
        </div>
        <div class="stat-row">
          <span>Unique Places</span>
          <strong class="mono">${s.uniquePlaceCount}</strong>
        </div>
        <div class="stat-row">
          <span>Longest Single Leg</span>
          <strong class="mono">${longestText}</strong>
        </div>
      </div>
    </div>

    <div class="analytics-section">
      <h4>Distance by Mode</h4>
      <div class="analytics-card">${modeBarsHtml || '<div class="itin-sub">No movement legs recorded</div>'}</div>
    </div>

    <div class="analytics-section">
      <h4>Most Visited Places</h4>
      <div class="analytics-card">${topPlacesHtml || '<div class="itin-sub">No place visits recorded</div>'}</div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
