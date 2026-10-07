/* Small, dependency-free motion helpers shared by the scene and its regression tests. */
(function (root) {
  'use strict';

  function damp(current, target, elapsedMs, timeConstantMs = 120) {
    const next = current + (target - current) * (1 - Math.exp(-Math.max(0, elapsedMs) / timeConstantMs));
    return Math.abs(target - next) < 0.0005 ? target : next;
  }

  function progress(scrollY, range) {
    return Math.max(0, Math.min(1, scrollY / Math.max(1, range)));
  }

  // One frame per input batch. Continue only while a finite interaction settles.
  function createDemandLoop({ requestFrame, cancelFrame, onFrame }) {
    let pending = null;
    let active = true;
    let previous = null;
    function request() {
      if (!active || pending !== null) return;
      pending = requestFrame(time => {
        pending = null;
        if (!active) return;
        const elapsed = previous === null ? 1000 / 60 : Math.min(64, Math.max(0, time - previous));
        previous = time;
        if (onFrame(time, elapsed)) request();
        else previous = null;
      });
    }
    function setActive(value) {
      active = value;
      if (!active) {
        if (pending !== null) cancelFrame(pending);
        pending = null;
        previous = null;
      } else request();
    }
    return { request, setActive };
  }

  const api = { damp, progress, createDemandLoop };
  root.WildcrumbMotion = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
