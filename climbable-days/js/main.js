/* =========================================================
 * main.js: load data, build the visualizations, and define the story.
 * ========================================================= */

let mapVis, cragPanel, cragsById;

/* ---------- The story ----------
 * One entry per <div class="step"> in index.html, in the same order.
 *   map:  passed to mapVis.setState()  (showCrags, zoom, colorByRock, explore)
 *   card: null = close the card, or { crag, rule, animate, highlight }
 * To change the story, edit this list and the matching text in index.html.
 */
const STEPS = [
  // 0: hook
  { map: {}, card: null },

  // 1: ten crags appear
  { map: { showCrags: true }, card: null },

  // 2: zoom to Smith Rock, open its card with the default rule, outline January 2020
  { map: { showCrags: true, zoom: "smith_rock" },
    card: { crag: "smith_rock", highlight: { year: 2020, month: 0 } } },

  // 3: same card, slide the rain limit down to 0.01 in
  { map: { showCrags: true, zoom: "smith_rock" },
    card: { crag: "smith_rock", rule: { rain: 0.01 }, animate: true, highlight: { year: 2020, month: 0 } } },

  // 4: desert crag
  { map: { showCrags: true }, card: { crag: "joshua_tree" } },

  // 5: northern crag
  { map: { showCrags: true }, card: { crag: "rumney" } },

  // 6: rock type matters, sandstone needs dry days
  { map: { showCrags: true, colorByRock: true },
    card: { crag: "red_river_gorge", rule: { dryDays: 2 }, animate: true } },

  // 7: your turn
  { map: { showCrags: true, colorByRock: true, explore: true }, card: null }
];

function goToStep(i) {
  const step = STEPS[i];
  if (!step) return;

  const cardCrag = step.card ? cragsById.get(step.card.crag) : null;
  mapVis.setState({ ...step.map, selected: cardCrag ? cardCrag.id : null });

  if (cardCrag) {
    cragPanel.show(cardCrag, { ...step.card, side: sideFor(cardCrag) });
  } else {
    cragPanel.hide();
  }
}

// Put the card on the opposite side of the map from the crag
function sideFor(crag) {
  return crag.x > mapVis.width / 2 ? "left" : "right";
}

Promise.all([
  d3.json("data/us-states.json"),
  d3.json("data/crags.json")
]).then(([geoData, crags]) => {
  cragsById = new Map(crags.map(c => [c.id, c]));
  cragPanel = new CragPanel("crag-panel");

  // In the explore step, clicking a crag opens its card with the default rule
  mapVis = new MapVis("map-vis", geoData, crags, crag =>
    cragPanel.show(crag, { side: sideFor(crag) }));

  setupScroll(goToStep);
}).catch(err => {
  console.error(err);
  document.getElementById("map-vis").innerHTML =
    "<p>Could not load data. Open this page through a local server (for example VS Code Live Server), not by double-clicking the file.</p>";
});
