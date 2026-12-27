# Travel Timeline Tracker

A zero-dependency, client-side web application for visualizing Google Timeline and location history JSON exports on an interactive map with animated montage playback, a live distance odometer, travel analytics, and PNG recap card export.

Live deployment: [travel-timeline-tracker.vercel.app](https://travel-timeline-tracker.vercel.app)

## Features

- **100% Local & Private Processing**: Parses and renders timeline data directly in the browser using `FileReader` and HTML5 Canvas without sending location data to a backend.
- **Multi-Format JSON Parser** (`src/parser.js`):
  - Modern on-device Google `Timeline.json` (`semanticSegments` / `rawSignals`)
  - Classic Google Takeout Semantic Location History (`timelineObjects`)
  - Classic Google Takeout `Records.json` (`locations` with `latitudeE7` / `longitudeE7`)
  - GeoJSON `FeatureCollection` (`Point` and `LineString` features)
  - Generic JSON arrays of coordinate objects
- **Flexible Input & Built-in Sample**:
  - Drag-and-drop, file picker, or direct JSON paste (`Paste JSON` button or `Ctrl+V` / `Cmd+V` on the upload screen)
  - Built-in **Watch Sample Journey** mode (`src/sampleData.js`) featuring a 12-day South India Grand Tour
  - On-screen export instructions for Android and iPhone Google Maps Timeline
- **Interactive Canvas Map** (`src/mapEngine.js`):
  - Four map styles: **Midnight** (`dark`), **Voyager** (`voyager`), **Light** (`positron`) powered by OpenStreetMap HOT tiles, plus an offline-ready **Vector** (`vector`) layer using built-in world polygons, Indian state boundaries, and city labels
  - Pan, zoom (`+`, `−`, fit-all), hover tooltips, and clickable place pins with a detail popover
- **Animated Journey Montage & Live HUD** (`src/app.js`):
  - Play/pause, previous/next stop, restart, timeline scrubber, camera follow toggle, and `1×` / `2×` / `5×` / `10×` playback speeds
  - Live odometer HUD tracking cumulative distance (`km` / `mi`), stops, active days, travel legs, and transport mode breakdown (`Flight`, `Transit / Rail`, `Driving`, `Cycling`, `Walking`, `Travel`)
  - Date range filtering (`From` / `To` / `All`)
- **Log & Stats Drawer**:
  - **Itinerary** tab to browse chronological stops and travel legs and jump to any event on the map
  - **Analytics** tab summarizing total distance, total stops, unique places, longest single leg, distance by transport mode, and most visited places
- **PNG Travel Recap Export** (`src/exportCard.js`):
  - Renders a `1200×630` summary card with a vector world map route preview, headline stats, and mode breakdown, downloaded as `travel-montage-recap.png`

## Tech Stack

- **HTML5 & CSS3**: Static entry page (`index.html`), custom styling (`styles.css`), and Google Fonts (`IBM Plex Mono`, `IBM Plex Sans`, `Space Grotesk`)
- **Vanilla JavaScript (ES Modules)**: Modular client-side architecture (`<script type="module" src="./src/app.js">`) with zero external runtime packages or build step
- **HTML5 Canvas API**: Interactive map renderer (`travel-map-canvas`) and offscreen `1200×630` PNG recap card generator
- **Hosting Config**: Static deployment configuration in `vercel.json` (`cleanUrls: true` and security response headers)

## Project Structure

```text
Travel-Timeline-Tracker/
├── index.html           # Application shell, upload overlay, HUD, playback bar, and drawer
├── styles.css           # Layout, theme, map overlay, and responsive styles
├── vercel.json          # Vercel static hosting and security header configuration
└── src/
    ├── app.js           # Application state, UI handlers, montage loop, and itinerary/analytics views
    ├── parser.js        # Multi-format timeline parser, haversine distance, and travel stats calculation
    ├── mapEngine.js     # HTML5 Canvas Mercator map, tile loader, vector fallback, and camera controls
    ├── exportCard.js    # Offscreen 1200x630 PNG travel recap generator
    ├── sampleData.js    # Built-in 12-day South India sample Timeline.json dataset
    ├── worldData.js     # Vector world coastline polygons for Vector mode and PNG recap map
    ├── indiaData.js     # Vector state boundaries for India
    └── indiaCities.js   # City coordinates and tiers for vector cartographic labeling
```

## Running Locally & Deployment

### Entry Point

Because `index.html` loads `./src/app.js` with `<script type="module">`, serve the repository root over HTTP/HTTPS using any static web server (rather than opening `index.html` directly via `file://`), then open `index.html` in a modern browser.

### Vercel Deployment

The repository includes `vercel.json` configured for static hosting with `cleanUrls: true` and `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers.
