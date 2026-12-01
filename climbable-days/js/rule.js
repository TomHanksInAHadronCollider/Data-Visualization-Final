/* =========================================================
 * rule.js: the "good climbing day" rule and the math on top of it
 * ========================================================= */

// Default rule from the pitch. Later, sliders can change these values.
const DEFAULT_RULE = {
  lo: 40,       // lowest acceptable daily high (°F)
  hi: 65,       // highest acceptable daily high (°F)
  rain: 0.04,   // max rain that day (in)
  dryDays: 0    // days that must be dry beforehand (useful for sandstone)
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// rows must be sorted by date. i = index of the day being tested.
function isGoodDay(rows, i, rule) {
  const d = rows[i];
  if (d.tmax < rule.lo || d.tmax > rule.hi || d.precip > rule.rain) return false;
  for (let k = 1; k <= rule.dryDays; k++) {
    if (i - k >= 0 && rows[i - k].precip > rule.rain) return false;
  }
  return true;
}

// Average number of good days in each month, over the years [startYear, endYear].
// Returns 12 objects: { month: 0-11, avg: number, years: number }
function monthlyGoodDays(rows, rule, startYear, endYear) {
  // count good days per (year, month)
  const counts = new Map(); // key "year-month" -> count
  rows.forEach((d, i) => {
    const y = d.date.getFullYear();
    if (y < startYear || y > endYear) return;
    const key = y + "-" + d.date.getMonth();
    if (!counts.has(key)) counts.set(key, 0);
    if (isGoodDay(rows, i, rule)) counts.set(key, counts.get(key) + 1);
  });

  return d3.range(12).map(m => {
    const values = [];
    for (let y = startYear; y <= endYear; y++) {
      const c = counts.get(y + "-" + m);
      if (c !== undefined) values.push(c);
    }
    return { month: m, avg: values.length ? d3.mean(values) : 0, years: values.length };
  });
}

// Month x decade grid for the heatmap.
// Returns one object per cell: { decade, month, share, perMonth }
//   share    = fraction of days in that month/decade that were good (0-1)
//   perMonth = average number of good days in that month, per year
function decadeMonthGrid(rows, rule) {
  const good = new Map(), days = new Map(), years = new Map();
  rows.forEach((d, i) => {
    const y = d.date.getFullYear();
    const key = Math.floor(y / 10) * 10 + "-" + d.date.getMonth();
    days.set(key, (days.get(key) || 0) + 1);
    if (!years.has(key)) years.set(key, new Set());
    years.get(key).add(y);
    if (isGoodDay(rows, i, rule)) good.set(key, (good.get(key) || 0) + 1);
  });

  const decades = Array.from(new Set(rows.map(d => Math.floor(d.date.getFullYear() / 10) * 10))).sort();
  const cells = [];
  decades.forEach(decade => {
    d3.range(12).forEach(month => {
      const key = decade + "-" + month;
      if (!days.has(key)) return;
      const g = good.get(key) || 0;
      cells.push({
        decade, month,
        share: g / days.get(key),
        perMonth: g / years.get(key).size
      });
    });
  });
  return { decades, cells };
}

// Parse one CSV row from data/weather/<id>.csv
function parseWeatherRow(d) {
  return {
    date: d3.timeParse("%Y-%m-%d")(d.date),
    tmax: +d.tmax,
    tmin: +d.tmin,
    precip: +d.precip
  };
}
