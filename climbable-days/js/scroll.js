/* =========================================================
 * scroll.js: Scrollama wiring. When a .step reaches the trigger line,
 * call onStep(index). main.js decides what each step shows.
 * Scrollama fires on the way up too, so scrolling back replays earlier steps.
 * ========================================================= */

function setupScroll(onStep) {
  const scroller = scrollama();

  scroller
    .setup({
      step: "#scrolly .step",
      offset: 0.6          // a step "enters" when its top reaches 60% down the screen
    })
    .onStepEnter(({ element }) => {
      d3.selectAll(".step").classed("is-active", false);
      d3.select(element).classed("is-active", true);
      onStep(+element.dataset.step);
    });

  window.addEventListener("resize", scroller.resize);
}
