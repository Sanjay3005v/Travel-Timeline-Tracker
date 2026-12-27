/**
 * Zero-dependency, client-side Google Timeline JSON parser.
 * Supports:
 * 1. Modern on-device Timeline.json (semanticSegments, rawSignals)
 * 2. Classic Google Takeout Semantic Location History (timelineObjects)
 * 3. Classic Google Takeout Records.json (locations with latitudeE7/longitudeE7)
 * 4. Generic GeoJSON / JSON arrays of coordinates
 */

const EARTH_RADIUS_KM = 6371;

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Parses coordinate strings like:
 * "37.7749° N, 122.4194° W"
 * "12.9716°, 77.5946°"
 * "geo:12.9716,77.5946"
 * or objects { latitudeE7, longitudeE7 } / { lat, lng } / { latitude, longitude }
 */
export function parseCoordinate(input) {
  if (!input) return null;

  if (typeof input === 'object') {
    if (typeof input.latitudeE7 === 'number' && typeof input.longitudeE7 === 'number') {
      return { lat: input.latitudeE7 / 1e7, lng: input.longitudeE7 / 1e7 };
    }
    if (typeof input.lat === 'number' && typeof input.lng === 'number') {
      return { lat: input.lat, lng: input.lng };
    }
    if (typeof input.latitude === 'number' && typeof input.longitude === 'number') {
      return { lat: input.latitude, lng: input.longitude };
    }
    if (input.latLng) {
      return parseCoordinate(input.latLng);
    }
    if (input.LatLng) {
      return parseCoordinate(input.LatLng);
    }
    return null;
  }

  if (typeof input === 'string') {
    const cleaned = input.replace(/^geo:/i, '').trim();
    const parts = cleaned.split(',').map((s) => s.trim());
    if (parts.length !== 2) return null;

    const parsePart = (str) => {
      const match = str.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?/i);
      if (!match) return NaN;
      let val = parseFloat(match[1]);
      const dir = match[2] ? match[2].toUpperCase() : null;
      if (dir === 'S' || dir === 'W') {
        val = -Math.abs(val);
      } else if (dir === 'N' || dir === 'E') {
        val = Math.abs(val);
      }
      return val;
    };

    const lat = parsePart(parts[0]);
    const lng = parsePart(parts[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  return null;
}

export function normalizeMode(rawType) {
  if (!rawType) return 'OTHER';
  const t = String(rawType).toUpperCase();
  if (t.includes('FLY') || t.includes('FLIGHT') || t.includes('AIRPLANE')) return 'FLIGHT';
  if (t.includes('TRAIN') || t.includes('SUBWAY') || t.includes('RAIL') || t.includes('TRAM') || t.includes('BUS') || t.includes('TRANSIT') || t.includes('FERRY')) return 'TRANSIT';
  if (t.includes('DRIVE') || t.includes('VEHICLE') || t.includes('CAR') || t.includes('TAXI') || t.includes('MOTORCYCLE')) return 'DRIVE';
  if (t.includes('CYCL') || t.includes('BIKE') || t.includes('BICYCLE')) return 'CYCLE';
  if (t.includes('WALK') || t.includes('RUN') || t.includes('HIK') || t.includes('FOOT')) return 'WALK';
  return 'OTHER';
}

export const MODE_META = {
  FLIGHT: { label: 'Flight', color: '#38BDF8', icon: '✈' },
  TRANSIT: { label: 'Transit / Rail', color: '#FB7185', icon: '🚆' },
  DRIVE: { label: 'Driving', color: '#E05A36', icon: '🚗' },
  CYCLE: { label: 'Cycling', color: '#A78BFA', icon: '🚲' },
  WALK: { label: 'Walking', color: '#34D399', icon: '🚶' },
  OTHER: { label: 'Travel', color: '#94A3B8', icon: '📍' },
};

function toTimestamp(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    return val > 1e12 ? val : val * 1000;
  }
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : null;
}

function formatSemanticName(semanticType, index) {
  if (!semanticType || semanticType === 'UNKNOWN') {
    return `Stop #${index + 1}`;
  }
  const map = {
    HOME: 'Home',
    WORK: 'Work',
    INFERRED_HOME: 'Home',
    INFERRED_WORK: 'Work',
    SEARCHED_ADDRESS: 'Pinned Place',
    ALIASED_LOCATION: 'Saved Place',
  };
  if (map[semanticType]) return map[semanticType];
  return semanticType
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Main entry point: parses any supported JSON object into normalized timeline events.
 * Returns { events, format, rawCount }
 * Each event is either:
 * - { type: 'visit', id, name, address, semanticType, lat, lng, startTime, endTime }
 * - { type: 'move', id, mode, rawMode, startLat, startLng, endLat, endLng, waypoints: [{lat, lng, time}], distanceKm, startTime, endTime }
 */
export function parseTimelineData(json) {
  if (!json || typeof json !== 'object') {
    throw new Error('Invalid JSON file. Expected an object or array.');
  }

  let events = [];
  let format = 'Unknown';

  // 1. Modern on-device Timeline.json (semanticSegments)
  if (Array.isArray(json.semanticSegments)) {
    format = 'Google Timeline (On-Device)';
    events = parseSemanticSegments(json.semanticSegments);
    if (events.length === 0 && Array.isArray(json.rawSignals)) {
      events = parseRawSignals(json.rawSignals);
    }
  }
  // 2. Classic Google Takeout Semantic Location History (timelineObjects)
  else if (Array.isArray(json.timelineObjects)) {
    format = 'Google Takeout (Semantic History)';
    events = parseTimelineObjects(json.timelineObjects);
  }
  // 3. Classic Google Takeout Records.json (locations)
  else if (Array.isArray(json.locations)) {
    format = 'Google Takeout (Records.json)';
    events = parseRawLocations(json.locations);
  }
  // 4. GeoJSON FeatureCollection
  else if (json.type === 'FeatureCollection' && Array.isArray(json.features)) {
    format = 'GeoJSON';
    events = parseGeoJSON(json.features);
  }
  // 5. Generic array of points/visits
  else if (Array.isArray(json)) {
    format = 'Generic JSON Array';
    events = parseGenericArray(json);
  } else {
    throw new Error(
      'Unrecognized timeline format. Please upload a Google Timeline.json, Records.json, or Semantic Location History JSON file.'
    );
  }

  // Sort chronologically
  events.sort((a, b) => (a.startTime || 0) - (b.startTime || 0));

  // Filter out invalid coordinates
  events = events.filter((ev) => {
    if (ev.type === 'visit') {
      return Number.isFinite(ev.lat) && Number.isFinite(ev.lng);
    }
    return (
      Number.isFinite(ev.startLat) &&
      Number.isFinite(ev.startLng) &&
      Number.isFinite(ev.endLat) &&
      Number.isFinite(ev.endLng)
    );
  });

  if (events.length === 0) {
    throw new Error('No valid location coordinates found in this file.');
  }

  // Synthesize connecting moves between consecutive visits if there are gaps > 0.2km
  events = fillConnectingLegs(events);

  return { events, format };
}

function parseSemanticSegments(segments) {
  const events = [];
  let visitIdx = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const startTime = toTimestamp(seg.startTime);
    const endTime = toTimestamp(seg.endTime) || startTime;

    if (seg.visit) {
      const top = seg.visit.topCandidate || {};
      const coord = parseCoordinate(top.placeLocation || seg.visit.placeLocation);
      if (coord) {
        const name =
          top.placeName ||
          top.name ||
          seg.visit.placeName ||
          formatSemanticName(top.semanticType, visitIdx);
        events.push({
          type: 'visit',
          id: `visit-${i}`,
          name,
          address: top.placeAddress || top.address || '',
          semanticType: top.semanticType || 'PLACE',
          placeId: top.placeId || null,
          lat: coord.lat,
          lng: coord.lng,
          startTime,
          endTime,
        });
        visitIdx++;
      }
    } else if (seg.activity) {
      const act = seg.activity;
      const startCoord = parseCoordinate(act.start);
      const endCoord = parseCoordinate(act.end);
      if (startCoord && endCoord) {
        const rawMode = act.topCandidate?.type || 'OTHER';
        let mode = normalizeMode(rawMode);
        const haversine = haversineKm(startCoord.lat, startCoord.lng, endCoord.lat, endCoord.lng);
        const distanceKm =
          typeof act.distanceMeters === 'number' && act.distanceMeters > 0
            ? act.distanceMeters / 1000
            : haversine;

        // Heuristic: if mode is OTHER/UNKNOWN and distance > 250km, likely a flight
        if (mode === 'OTHER' && distanceKm > 250) {
          mode = 'FLIGHT';
        }

        events.push({
          type: 'move',
          id: `move-${i}`,
          mode,
          rawMode,
          startLat: startCoord.lat,
          startLng: startCoord.lng,
          endLat: endCoord.lat,
          endLng: endCoord.lng,
          waypoints: [
            { lat: startCoord.lat, lng: startCoord.lng, time: startTime },
            { lat: endCoord.lat, lng: endCoord.lng, time: endTime },
          ],
          distanceKm,
          startTime,
          endTime,
        });
      }
    } else if (Array.isArray(seg.timelinePath) && seg.timelinePath.length >= 2) {
      const pts = [];
      for (const p of seg.timelinePath) {
        const c = parseCoordinate(p.point);
        if (c) {
          pts.push({ lat: c.lat, lng: c.lng, time: toTimestamp(p.time) || startTime });
        }
      }
      if (pts.length >= 2) {
        let dist = 0;
        for (let k = 1; k < pts.length; k++) {
          dist += haversineKm(pts[k - 1].lat, pts[k - 1].lng, pts[k].lat, pts[k].lng);
        }
        if (dist > 0.05) {
          events.push({
            type: 'move',
            id: `path-${i}`,
            mode: dist > 300 ? 'FLIGHT' : 'DRIVE',
            rawMode: 'TIMELINE_PATH',
            startLat: pts[0].lat,
            startLng: pts[0].lng,
            endLat: pts[pts.length - 1].lat,
            endLng: pts[pts.length - 1].lng,
            waypoints: pts,
            distanceKm: dist,
            startTime: pts[0].time || startTime,
            endTime: pts[pts.length - 1].time || endTime,
          });
        }
      }
    }
  }
  return events;
}

function parseRawSignals(signals) {
  const pts = [];
  for (const sig of signals) {
    if (sig.position) {
      const c = parseCoordinate(sig.position);
      const t = toTimestamp(sig.position.timestamp);
      if (c && t) pts.push({ ...c, time: t });
    }
  }
  return clusterPointsIntoEvents(pts);
}

function parseTimelineObjects(objects) {
  const events = [];
  let visitIdx = 0;

  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i];
    if (obj.placeVisit) {
      const pv = obj.placeVisit;
      const loc = pv.location || {};
      const coord = parseCoordinate(loc);
      const startTime = toTimestamp(pv.duration?.startTimestamp || pv.duration?.startTimestampMs);
      const endTime = toTimestamp(pv.duration?.endTimestamp || pv.duration?.endTimestampMs) || startTime;

      if (coord) {
        events.push({
          type: 'visit',
          id: `pv-${i}`,
          name: loc.name || formatSemanticName(loc.semanticType, visitIdx),
          address: loc.address || '',
          semanticType: loc.semanticType || 'PLACE',
          placeId: loc.placeId || null,
          lat: coord.lat,
          lng: coord.lng,
          startTime,
          endTime,
        });
        visitIdx++;
      }
    } else if (obj.activitySegment) {
      const as = obj.activitySegment;
      const startCoord = parseCoordinate(as.startLocation);
      const endCoord = parseCoordinate(as.endLocation);
      const startTime = toTimestamp(as.duration?.startTimestamp || as.duration?.startTimestampMs);
      const endTime = toTimestamp(as.duration?.endTimestamp || as.duration?.endTimestampMs) || startTime;

      if (startCoord && endCoord) {
        const waypoints = [{ lat: startCoord.lat, lng: startCoord.lng, time: startTime }];
        if (Array.isArray(as.waypointPath?.waypoints)) {
          for (const wp of as.waypointPath.waypoints) {
            const wc = parseCoordinate(wp);
            if (wc) waypoints.push({ lat: wc.lat, lng: wc.lng, time: startTime });
          }
        }
        waypoints.push({ lat: endCoord.lat, lng: endCoord.lng, time: endTime });

        const rawMode = as.activityType || 'OTHER';
        let mode = normalizeMode(rawMode);
        const haversine = haversineKm(startCoord.lat, startCoord.lng, endCoord.lat, endCoord.lng);
        const distanceKm = typeof as.distance === 'number' && as.distance > 0 ? as.distance / 1000 : haversine;
        if (mode === 'OTHER' && distanceKm > 250) mode = 'FLIGHT';

        events.push({
          type: 'move',
          id: `as-${i}`,
          mode,
          rawMode,
          startLat: startCoord.lat,
          startLng: startCoord.lng,
          endLat: endCoord.lat,
          endLng: endCoord.lng,
          waypoints,
          distanceKm,
          startTime,
          endTime,
        });
      }
    }
  }
  return events;
}

function parseRawLocations(locations) {
  const pts = [];
  // Downsample if huge (>50,000 raw pings) to keep browser snappy
  const step = locations.length > 50000 ? Math.ceil(locations.length / 25000) : 1;
  for (let i = 0; i < locations.length; i += step) {
    const loc = locations[i];
    const coord = parseCoordinate(loc);
    const time = toTimestamp(loc.timestamp || loc.timestampMs);
    if (coord && time) {
      pts.push({ ...coord, time });
    }
  }
  return clusterPointsIntoEvents(pts);
}

function clusterPointsIntoEvents(pts) {
  if (pts.length === 0) return [];
  pts.sort((a, b) => a.time - b.time);

  const events = [];
  let cluster = [pts[0]];
  let stopIdx = 0;

  const flushCluster = (c) => {
    const avgLat = c.reduce((s, p) => s + p.lat, 0) / c.length;
    const avgLng = c.reduce((s, p) => s + p.lng, 0) / c.length;
    events.push({
      type: 'visit',
      id: `stop-${stopIdx}`,
      name: `Location #${stopIdx + 1}`,
      address: `${avgLat.toFixed(3)}, ${avgLng.toFixed(3)}`,
      semanticType: 'PLACE',
      lat: avgLat,
      lng: avgLng,
      startTime: c[0].time,
      endTime: c[c.length - 1].time,
    });
    stopIdx++;
  };

  for (let i = 1; i < pts.length; i++) {
    const prev = cluster[0];
    const curr = pts[i];
    const dist = haversineKm(prev.lat, prev.lng, curr.lat, curr.lng);
    if (dist < 0.35) {
      cluster.push(curr);
    } else {
      flushCluster(cluster);
      cluster = [curr];
    }
  }
  flushCluster(cluster);
  return events;
}

function parseGeoJSON(features) {
  const events = [];
  features.forEach((f, i) => {
    const geom = f.geometry;
    if (!geom) return;
    const props = f.properties || {};
    const startTime = toTimestamp(props.time || props.timestamp || props.startTime) || Date.now() + i * 3600000;

    if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
      const [lng, lat] = geom.coordinates;
      events.push({
        type: 'visit',
        id: `gj-${i}`,
        name: props.name || props.title || `Waypoint #${i + 1}`,
        address: props.address || '',
        semanticType: 'PLACE',
        lat,
        lng,
        startTime,
        endTime: toTimestamp(props.endTime) || startTime,
      });
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      const waypoints = geom.coordinates.map(([lng, lat]) => ({ lat, lng, time: startTime }));
      let dist = 0;
      for (let k = 1; k < waypoints.length; k++) {
        dist += haversineKm(waypoints[k - 1].lat, waypoints[k - 1].lng, waypoints[k].lat, waypoints[k].lng);
      }
      events.push({
        type: 'move',
        id: `gj-line-${i}`,
        mode: normalizeMode(props.mode || (dist > 300 ? 'FLIGHT' : 'DRIVE')),
        rawMode: props.mode || 'LineString',
        startLat: waypoints[0].lat,
        startLng: waypoints[0].lng,
        endLat: waypoints[waypoints.length - 1].lat,
        endLng: waypoints[waypoints.length - 1].lng,
        waypoints,
        distanceKm: dist,
        startTime,
        endTime: toTimestamp(props.endTime) || startTime,
      });
    }
  });
  return events;
}

function parseGenericArray(arr) {
  const events = [];
  arr.forEach((item, i) => {
    const coord = parseCoordinate(item);
    if (coord) {
      const startTime = toTimestamp(item.timestamp || item.time || item.date || item.startTime) || Date.now() + i * 3600000;
      events.push({
        type: 'visit',
        id: `gen-${i}`,
        name: item.name || item.place || item.city || `Stop #${i + 1}`,
        address: item.address || item.country || '',
        semanticType: 'PLACE',
        lat: coord.lat,
        lng: coord.lng,
        startTime,
        endTime: toTimestamp(item.endTime) || startTime,
      });
    }
  });
  return events;
}

/**
 * Ensures there is a connecting 'move' leg between consecutive visits if none exists
 * and they are > 0.2km apart, so the montage always animates smoothly from stop to stop.
 */
function fillConnectingLegs(events) {
  const result = [];
  let lastCoord = null;
  let lastTime = null;

  for (const ev of events) {
    if (ev.type === 'visit') {
      if (lastCoord) {
        const dist = haversineKm(lastCoord.lat, lastCoord.lng, ev.lat, ev.lng);
        const prevEvent = result[result.length - 1];
        const alreadyHasMove =
          prevEvent &&
          prevEvent.type === 'move' &&
          haversineKm(prevEvent.endLat, prevEvent.endLng, ev.lat, ev.lng) < 1.5;

        if (dist > 0.25 && !alreadyHasMove) {
          const mode = dist > 300 ? 'FLIGHT' : dist > 15 ? 'DRIVE' : 'WALK';
          result.push({
            type: 'move',
            id: `synth-${result.length}`,
            mode,
            rawMode: 'INFERRED',
            startLat: lastCoord.lat,
            startLng: lastCoord.lng,
            endLat: ev.lat,
            endLng: ev.lng,
            waypoints: [
              { lat: lastCoord.lat, lng: lastCoord.lng, time: lastTime },
              { lat: ev.lat, lng: ev.lng, time: ev.startTime },
            ],
            distanceKm: dist,
            startTime: lastTime || ev.startTime,
            endTime: ev.startTime,
          });
        }
      }
      result.push(ev);
      lastCoord = { lat: ev.lat, lng: ev.lng };
      lastTime = ev.endTime || ev.startTime;
    } else {
      result.push(ev);
      lastCoord = { lat: ev.endLat, lng: ev.endLng };
      lastTime = ev.endTime || ev.startTime;
    }
  }
  return result;
}

/**
 * Computes rich travel analytics from a list of normalized events.
 */
export function computeTravelStats(events) {
  let totalDistanceKm = 0;
  const modeDistances = {
    FLIGHT: 0,
    TRANSIT: 0,
    DRIVE: 0,
    CYCLE: 0,
    WALK: 0,
    OTHER: 0,
  };
  let longestLeg = null;
  const visits = [];
  const uniqueDays = new Set();
  const placeCounts = new Map();
  const monthlyDistances = new Map();

  let minTime = Infinity;
  let maxTime = -Infinity;

  for (const ev of events) {
    if (ev.startTime) {
      minTime = Math.min(minTime, ev.startTime);
      maxTime = Math.max(maxTime, ev.endTime || ev.startTime);
      const d = new Date(ev.startTime);
      uniqueDays.add(d.toISOString().slice(0, 10));
    }

    if (ev.type === 'move') {
      const dist = ev.distanceKm || 0;
      totalDistanceKm += dist;
      modeDistances[ev.mode] = (modeDistances[ev.mode] || 0) + dist;

      if (!longestLeg || dist > longestLeg.distanceKm) {
        longestLeg = ev;
      }

      if (ev.startTime) {
        const ym = new Date(ev.startTime).toISOString().slice(0, 7);
        monthlyDistances.set(ym, (monthlyDistances.get(ym) || 0) + dist);
      }
    } else if (ev.type === 'visit') {
      visits.push(ev);
      const key = ev.name || `${ev.lat.toFixed(2)},${ev.lng.toFixed(2)}`;
      const existing = placeCounts.get(key) || { name: key, count: 0, lat: ev.lat, lng: ev.lng, address: ev.address };
      existing.count += 1;
      placeCounts.set(key, existing);
    }
  }

  const topPlaces = Array.from(placeCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const monthlySeries = Array.from(monthlyDistances.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, km]) => ({ month, km }));

  return {
    totalDistanceKm,
    modeDistances,
    longestLeg,
    visitCount: visits.length,
    uniquePlaceCount: placeCounts.size,
    activeDays: uniqueDays.size,
    minTime: Number.isFinite(minTime) ? minTime : null,
    maxTime: Number.isFinite(maxTime) ? maxTime : null,
    topPlaces,
    monthlySeries,
  };
}
