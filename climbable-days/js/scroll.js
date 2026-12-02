/* =========================================================
 * scroll.js: Scrollama wiring. When a .step reaches the trigger line,
 * call onStep(index). main.js decides what each step shows.
 * Scrollama fires on the way up too, so scrolling back replays earlier steps.
 * ========================================================= */

const TRIGGER = 0.6;     // a step "enters" when its top reaches 60% down the screen

function setupScroll(onStep) {
  const scroller = scrollama();
  let current = -1;

  function activate(index) {
    if (index === current) return;
    current = index;
    d3.selectAll(".step").classed("is-active", function () {
      return +this.dataset.step === index;
    });
    onStep(index);
  }

  scroller
    .setup({ step: "#scrolly .step", offset: TRIGGER })
    .onStepEnter(({ element }) => activate(+element.dataset.step));

  // Backup check: a big jump (End key, dragging the scrollbar, a link to the
  // bottom) can skip steps. After scrolling stops, work out which step is
  // past the trigger line and show it.
  let timer;
  window.addEventListener("scroll", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const line = window.innerHeight * TRIGGER;
      let index = -1;
      document.querySelectorAll("#scrolly .step").forEach(el => {
        if (el.getBoundingClientRect().top < line) index = +el.dataset.step;
      });
      if (index >= 0) activate(index);
    }, 150);
  });

  window.addEventListener("resize", scroller.resize);
}