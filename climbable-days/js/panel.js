/* =========================================================
 * CragPanel: the card that pops up when a crag is clicked.
 * Shows crag facts, good-day rule sliders, summary numbers
 * and a month x decade heatmap.
 * ========================================================= */

class CragPanel {
  constructor(panelId) {
    this.panel = d3.select("#" + panelId);
    this.content = this.panel.select("#panel-content");
    this.tooltip = d3.select("#map-tooltip");
    this.cache = new Map();              // crag id -> weather rows (load each file once)
    this.rule = { ...DEFAULT_RULE };     // the rule stays the same when you switch crags
    this.crag = null;
    this.rows = null;

    d3.select("#panel-close").on("click", () => this.hide());
  }

  hide() { this.panel.classed("hidden", true); }

  // Open the card for a crag.
  // opts (all optional, used by the scroll steps in main.js):
  //   side:      "left" or "right" (which side of the map the card sits on)
  //   rule:      rule values to apply, e.g. { rain: 0.01 }. Missing values use DEFAULT_RULE.
  //   animate:   true = slide the sliders to the new rule so the reader sees the change
  //   highlight: { year, month } = outline that cell and print its exact count
  async show(crag, opts = {}) {
    const p = this;
    p.opts = opts;
    p.tooltip.classed("hidden", true);
    p.panel.classed("hidden", false).classed("left", opts.side === "left");
    const target = { ...DEFAULT_RULE, ...(opts.rule || {}) };

    // Same crag already on screen: only change the rule and highlight
    if (p.crag === crag && p.rows && p.svg) {
      p.highlight = opts.highlight || null;
      p.setRule(target, opts.animate);
      return;
    }

    p.crag = crag;
    p.rows = null;
    p.svg = null;
    p.content.html(`
      <h3>${crag.name}</h3>
      <p class="sub">${crag.state} · ${crag.rock} · ~${d3.format(",")(crag.elevationFt)} ft</p>
      ${crag.wetRockCaution ? `<p class="caution">This rock is weak when wet. Try 1–2 dry days first.</p>` : ""}
      <div id="panel-weather"><p class="missing">Loading weather…</p></div>
    `);

    let rows = p.cache.get(crag.id);
    if (!rows) {
      try {
        rows = await d3.csv(`data/weather/${crag.id}.csv`, parseWeatherRow);
        rows.sort((a, b) => a.date - b.date);
        p.cache.set(crag.id, rows);
      } catch (err) {
        if (p.crag === crag) d3.select("#panel-weather").html(
          `<p class="missing">No weather file yet. Run <code>python scripts/fetch_weather.py</code> to create <code>data/weather/${crag.id}.csv</code>.</p>`);
        return;
      }
    }
    if (p.crag !== crag) return;           // the reader scrolled on while this file loaded

    // Use the newest options in case another step fired during the load
    const latest = p.opts;
    p.rows = rows;
    p.highlight = latest.highlight || null;
    const finalRule = { ...DEFAULT_RULE, ...(latest.rule || {}) };
    p.rule = latest.animate ? { ...DEFAULT_RULE } : finalRule;
    p.buildControls();
    p.initHeatmap();
    p.update();
    if (latest.animate) p.setRule(finalRule, true);
  }

  // Change the rule, either instantly or with a short animation of the sliders
  setRule(target, animate) {
    const p = this;
    if (p.timer) p.timer.stop();
    if (!animate) { p.rule = target; p.update(); return; }

    const lerp = d3.interpolateObject({ ...p.rule }, target);
    const ms = 1400;
    p.timer = d3.timer(elapsed => {
      const t = Math.min(1, elapsed / ms);
      const r = lerp(d3.easeCubicInOut(t));
      p.rule = {
        lo: Math.round(r.lo), hi: Math.round(r.hi),
        rain: Math.round(r.rain * 100) / 100,
        dryDays: Math.round(r.dryDays)
      };
      p.update(true);
      if (t === 1) p.timer.stop();
    });
  }

  /* ---------- Sliders ---------- */
  buildControls() {
    const p = this;
    const r = p.rule;
    d3.select("#panel-weather").html(`
      <div class="controls">
        <label>Lowest high <input type="range" id="r-lo" min="20" max="80" step="1" value="${r.lo}"><b id="r-lo-o"></b></label>
        <label>Highest high <input type="range" id="r-hi" min="40" max="100" step="1" value="${r.hi}"><b id="r-hi-o"></b></label>
        <label>Rain limit <input type="range" id="r-rain" min="0" max="0.25" step="0.01" value="${r.rain}"><b id="r-rain-o"></b></label>
        <label>Dry days first <input type="range" id="r-dry" min="0" max="2" step="1" value="${r.dryDays}"><b id="r-dry-o"></b></label>
      </div>
      <div class="stats">
        <div class="stat"><span>Best month (last full decade)</span><strong id="s-best">–</strong></div>
        <div class="stat"><span>Good days per year</span><strong id="s-total">–</strong></div>
        <div class="stat"><span>Change vs. 1960s</span><strong id="s-change">–</strong></div>
      </div>
      <p class="chart-title">Good days by month and decade</p>
      <div id="panel-heatmap"></div>
      <div id="hl-note"></div>
      <div class="hm-legend"><span>Fewer</span><svg id="hm-legend" width="120" height="10"></svg><span>More good days</span></div>
    `);

    const read = (event) => {
      let lo = +d3.select("#r-lo").property("value");
      let hi = +d3.select("#r-hi").property("value");
      if (lo > hi) {                         // keep the two temperature handles in order
        if (event.target.id === "r-lo") hi = lo; else lo = hi;
      }
      if (p.timer) p.timer.stop();       // the reader grabbed a slider: stop any animation
      p.rule = {
        lo, hi,
        rain: +d3.select("#r-rain").property("value"),
        dryDays: +d3.select("#r-dry").property("value")
      };
      d3.select("#r-lo").property("value", lo);
      d3.select("#r-hi").property("value", hi);
      p.update();
    };
    d3.selectAll(".controls input").on("input", read);
  }

  /* ---------- Heatmap setup (axes and legend, drawn once per crag) ---------- */
  initHeatmap() {
    const p = this;
    p.margin = { top: 18, right: 4, bottom: 4, left: 42 };
    p.cellW = 28;
    p.cellH = 22;

    const { decades } = decadeMonthGrid(p.rows, p.rule);
    p.decades = decades;
    const width = 12 * p.cellW, height = decades.length * p.cellH;

    p.svg = d3.select("#panel-heatmap").append("svg")
      .attr("viewBox", `0 0 ${width + p.margin.left + p.margin.right} ${height + p.margin.top + p.margin.bottom}`)
      .attr("width", "100%")
      .append("g").attr("transform", `translate(${p.margin.left},${p.margin.top})`);

    p.x = d3.scaleBand().domain(d3.range(12)).range([0, width]);
    p.y = d3.scaleBand().domain(decades).range([0, height]);
    p.color = d3.scaleSequential(d3.interpolateBlues).domain([0, 1]);

    p.svg.append("g").attr("class", "axis")
      .call(d3.axisTop(p.x).tickFormat(m => MONTHS[m][0]).tickSize(0))
      .call(g => g.select(".domain").remove());
    p.svg.append("g").attr("class", "axis")
      .call(d3.axisLeft(p.y).tickFormat(d => d + "s").tickSize(0).tickPadding(6))
      .call(g => g.select(".domain").remove());

    const lg = d3.select("#hm-legend");
    d3.range(12).forEach(i => lg.append("rect")
      .attr("x", i * 10).attr("width", 10).attr("height", 10)
      .attr("fill", p.color(i / 11)));
  }

  /* ---------- Redraw when the rule changes ---------- */
  // instant = true while a slider animation is running (skip the color fade)
  update(instant = false) {
    const p = this;
    const r = p.rule;
    d3.select("#r-lo").property("value", r.lo);
    d3.select("#r-hi").property("value", r.hi);
    d3.select("#r-rain").property("value", r.rain);
    d3.select("#r-dry").property("value", r.dryDays);
    d3.select("#r-lo-o").text(r.lo + "°F");
    d3.select("#r-hi-o").text(r.hi + "°F");
    d3.select("#r-rain-o").text(r.rain.toFixed(2) + " in");
    d3.select("#r-dry-o").text(r.dryDays);

    const { cells } = decadeMonthGrid(p.rows, r);

    p.svg.selectAll(".cell")
      .data(cells, d => d.decade + "-" + d.month)
      .join("rect")
      .attr("class", "cell")
      .attr("x", d => p.x(d.month) + 1)
      .attr("y", d => p.y(d.decade) + 1)
      .attr("width", p.cellW - 2)
      .attr("height", p.cellH - 2)
      .attr("rx", 3)
      .on("mouseover", (event, d) => {
        p.tooltip.classed("hidden", false).html(
          `<strong>${MONTHS[d.month]}, ${d.decade}s</strong><br>
           ${d.perMonth.toFixed(1)} good days per month<br>
           ${Math.round(d.share * 100)}% of days`);
      })
      .on("mousemove", event => {
        const fig = document.querySelector(".sticky").getBoundingClientRect();
        p.tooltip.style("left", (event.clientX - fig.left - 70) + "px")
                 .style("top", (event.clientY - fig.top - 80) + "px");
      })
      .on("mouseout", () => p.tooltip.classed("hidden", true))
      .transition().duration(instant ? 0 : 300)
      .attr("fill", d => p.color(d.share));

    p.drawHighlight();

    // Summary numbers. Use the last *complete* decade so a partial 2020s doesn't skew it.
    const thisYear = new Date().getFullYear();
    const fullDecades = p.decades.filter(dec => dec + 9 < thisYear);
    const last = fullDecades[fullDecades.length - 1];
    const rowOf = dec => cells.filter(c => c.decade === dec);
    const total = dec => d3.sum(rowOf(dec), c => c.perMonth);

    const best = rowOf(last).reduce((a, b) => (b.perMonth > a.perMonth ? b : a));
    d3.select("#s-best").text(best.perMonth > 0 ? `${MONTHS[best.month]} (${last}s)` : "None");
    d3.select("#s-total").text(`${Math.round(total(last))} (${last}s)`);
    if (p.decades.includes(1960)) {
      const diff = Math.round(total(last) - total(1960));
      d3.select("#s-change").text((diff > 0 ? "+" : "") + diff + " days/yr");
    }
  }

  /* ---------- Story highlight: outline one month of one year ---------- */
  drawHighlight() {
    const p = this;
    const h = p.highlight;
    const box = p.svg.selectAll(".hl-box").data(h ? [h] : []);
    box.join("rect")
      .attr("class", "hl-box")
      .attr("x", d => p.x(d.month))
      .attr("y", d => p.y(Math.floor(d.year / 10) * 10))
      .attr("width", p.cellW)
      .attr("height", p.cellH)
      .attr("rx", 4)
      .raise();

    if (!h) { d3.select("#hl-note").html(""); return; }

    // Count the good days in that exact month and year
    let good = 0, days = 0;
    p.rows.forEach((d, i) => {
      if (d.date.getFullYear() === h.year && d.date.getMonth() === h.month) {
        days++;
        if (isGoodDay(p.rows, i, p.rule)) good++;
      }
    });
    d3.select("#hl-note").attr("class", "hl-note").html(
      `${MONTHS[h.month]} ${h.year}: <strong>${good} of ${days}</strong> days were good under this rule`);
  }
}
