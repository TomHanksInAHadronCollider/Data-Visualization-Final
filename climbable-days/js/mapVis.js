/* =========================================================
 * MapVis: US map with clickable crag markers
 * Same constructor / initVis / wrangleData / updateVis pattern as the labs.
 * ========================================================= */

const ROCK_GROUPS = ["Sandstone", "Granite / igneous", "Volcanic / other"];
const ROCK_COLORS = {                    // CSS variables, so dark mode just works
  "Sandstone": "var(--series-1)",
  "Granite / igneous": "var(--series-2)",
  "Volcanic / other": "var(--series-3)"
};

class MapVis {
  constructor(parentElement, geoData, crags, onCragClick) {
    this.parentElement = parentElement;
    this.geoData = geoData;
    this.crags = crags;
    this.onCragClick = onCragClick;     // function(crag) called on click

    this.step = 0;
    this.colorByRock = false;
    this.selectedId = null;
    this.initVis();
  }

  initVis() {
    const vis = this;
    const box = document.getElementById(vis.parentElement).getBoundingClientRect();
    vis.width = box.width;
    vis.height = box.height;

    vis.svg = d3.select("#" + vis.parentElement).append("svg")
      .attr("viewBox", `0 0 ${vis.width} ${vis.height}`)
      .attr("role", "img")
      .attr("aria-label", "Map of the United States with ten climbing areas");

    // Everything that zooms lives in this group
    vis.g = vis.svg.append("g");

    // Projection: Albers USA fit to the box
    vis.states = topojson.feature(vis.geoData, vis.geoData.objects.states);
    vis.projection = d3.geoAlbersUsa().fitSize([vis.width, vis.height * 0.92], vis.states);
    vis.path = d3.geoPath(vis.projection);

    vis.g.append("g").attr("class", "states")
      .selectAll("path")
      .data(vis.states.features)
      .join("path")
      .attr("class", "state")
      .attr("d", vis.path);

    // Projected x/y for each crag
    vis.crags.forEach(c => {
      const p = vis.projection([c.lon, c.lat]);
      c.x = p[0];
      c.y = p[1];
    });

    vis.tooltip = d3.select("#map-tooltip");

    // Legend (hidden until the rock-type step)
    vis.legend = vis.svg.append("g")
      .attr("class", "legend")
      .attr("transform", `translate(${vis.width - 170}, ${vis.height - 90})`)
      .style("opacity", 0);
    vis.legend.append("text").attr("y", -10).style("font-weight", 600).text("Rock group");
    ROCK_GROUPS.forEach((grp, i) => {
      const row = vis.legend.append("g").attr("transform", `translate(0, ${i * 20 + 6})`);
      row.append("circle").attr("r", 6).style("fill", ROCK_COLORS[grp]);
      row.append("text").attr("x", 14).attr("dy", "0.35em").text(grp);
    });

    vis.wrangleData();
  }

  wrangleData() {
    // Nothing to filter yet. Later: filter crags by region, compute
    // good-day totals for the current rule to size the circles, etc.
    this.displayData = this.crags;
    this.updateVis();
  }

  updateVis() {
    const vis = this;
    const k = vis.zoomK || 1;               // keep marks the same screen size while zoomed
    const showCrags = vis.step >= 1;

    const nodes = vis.g.selectAll(".crag-node")
      .data(vis.displayData, d => d.id)
      .join(enter => {
        const n = enter.append("g").attr("class", "crag-node")
          .attr("transform", d => `translate(${d.x},${d.y})`);
        // Big invisible circle = easier click target than the visible dot
        n.append("circle").attr("class", "hit").attr("r", 14).style("fill", "transparent");
        n.append("circle").attr("class", "crag").attr("r", 0).attr("stroke-width", 2);
        n.append("text").attr("class", "crag-label")
          .attr("x", d => d.labelLeft ? -11 : 11).attr("dy", "0.35em")
          .attr("text-anchor", d => d.labelLeft ? "end" : "start")
          .text(d => d.name)
          .style("opacity", 0);
        return n;
      });

    nodes.on("mouseover", function (event, d) {
        if (vis.step < 1) return;
        vis.tooltip.classed("hidden", false)
          .html(`<strong>${d.name}, ${d.state}</strong><br>${d.rock}${vis.explore ? " · Click for details" : ""}`);
      })
      .on("mousemove", function (event) {
        const fig = document.querySelector(".sticky").getBoundingClientRect();
        vis.tooltip
          .style("left", (event.clientX - fig.left + 14) + "px")
          .style("top", (event.clientY - fig.top + 14) + "px");
      })
      .on("mouseout", () => vis.tooltip.classed("hidden", true))
      .on("click", function (event, d) {
        if (!vis.explore) return;          // clicks only work in the "Your turn" step
        vis.selectedId = d.id;
        vis.updateVis();
        vis.onCragClick(d);
      });

    nodes.select(".hit")
      .attr("r", 14 / k)
      .style("pointer-events", showCrags ? "all" : "none");

    nodes.select(".crag")
      .classed("selected", d => d.id === vis.selectedId)
      .transition().duration(600)
      .attr("r", showCrags ? 7 / k : 0)
      .attr("stroke-width", d => (d.id === vis.selectedId ? 3 : 2) / k)
      .style("fill", d => vis.colorByRock ? ROCK_COLORS[d.rockGroup] : "var(--neutral-mark)")
      .style("opacity", d => (vis.focusId && d.id !== vis.focusId) ? 0.25 : 1);

    nodes.select(".crag-label")
      .transition().duration(600)
      .attr("x", d => (d.labelLeft ? -11 : 11) / k)
      .style("font-size", (12 / k) + "px")
      .style("stroke-width", (3 / k) + "px")
      .style("opacity", d => {
        if (!showCrags) return 0;
        if (vis.focusId) return d.id === vis.focusId ? 1 : 0;
        return 1;
      });

    vis.legend.transition().duration(400).style("opacity", vis.colorByRock ? 1 : 0);
  }

  // Zoom so that `crag` is centered at scale k (k = 1 resets)
  // centerX: where on screen the crag lands (default: the middle)
  zoomTo(crag, k, centerX = this.width / 2) {
    const vis = this;
    vis.zoomK = k;
    const t = crag
      ? `translate(${centerX - k * crag.x},${vis.height / 2 - k * crag.y}) scale(${k})`
      : "translate(0,0) scale(1)";
    vis.g.transition().duration(900).attr("transform", t);
  }

  // Apply one scroll step's map state (see STEPS in main.js)
  //   showCrags: draw the crag markers
  //   zoom: crag id to zoom into, or null for the whole US
  //   colorByRock: color markers by rock group
  //   selected: crag id to outline (the one the card is showing)
  //   explore: true = the reader can click crags
  setState(state) {
    const vis = this;
    vis.step = state.showCrags ? 1 : 0;
    vis.colorByRock = !!state.colorByRock;
    vis.explore = !!state.explore;
    vis.selectedId = state.selected || null;
    vis.focusId = state.zoom || null;
    vis.svg.classed("explore", vis.explore);

    const target = vis.crags.find(c => c.id === state.zoom);
    // If the card is open, put the zoomed crag left of center so the card doesn't cover it
    const centerX = state.selected ? vis.width * 0.28 : vis.width / 2;
    vis.zoomTo(target || null, target ? 4 : 1, centerX);
    vis.updateVis();
  }
}
