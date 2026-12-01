# Climbable Days

How many good climbing days do America's classic crags get, and has that changed?
A D3 scrollytelling data story. CIS 3755 final project.

## Run it locally

D3 loads data files with `fetch`, which doesn't work when you double-click
`index.html`. Use a local server instead:

- **VS Code:** install the Live Server extension, right-click `index.html`, then choose "Open with Live Server".
- **Terminal:** run `python -m http.server 8000` in this folder and open http://localhost:8000.

## Get the weather data (one time)

```
pip install requests
python scripts/fetch_weather.py
```

This creates one CSV per crag in `data/weather/`. Commit those files so the
GitHub Pages site can load them.

## Files

| File | What it does |
|---|---|
| `index.html` | The page: hero, scrollytelling steps, sticky map, info panel |
| `css/style.css` | Layout, sticky map, panel and tooltip styles, light/dark colors |
| `js/rule.js` | The good-day rule and monthly averages |
| `js/mapVis.js` | US map with crag markers. `setState()` applies one step's map view |
| `js/panel.js` | The crag card: sliders, summary numbers, month × decade heatmap |
| `js/scroll.js` | Scrollama setup: tells the map which step is on screen |
| `js/main.js` | Loads the data and defines the story (`STEPS`) |
| `data/crags.json` | Crag names, approximate coordinates, rock type and elevation |
| `data/us-states.json` | US states TopoJSON (us-atlas) |
| `lib/` | D3 v7, topojson-client, Scrollama (copied locally) |

## How the story works

Each `<div class="step">` in `index.html` has a matching entry in the `STEPS`
list at the top of `js/main.js`. That entry says what the map shows (zoom,
colors) and what the card shows (which crag, which rule, whether the sliders
animate, which cell to outline). Clicking crags only works in the last step,
"Your turn".

To add or reorder steps, change the `STEPS` list and the step text together,
and keep `data-step` numbers in order (0, 1, 2, …).

## Data sources

- Weather: Open-Meteo historical archive API (ERA5 reanalysis). This is modeled data, not station readings.
- Crag locations: OpenBeta. The coordinates in `crags.json` are approximate, so replace them with OpenBeta values.
- Map: us-atlas / U.S. Census Bureau cartographic boundaries.
