"use strict";

/* Radar pe machetă, bazat pe locuri declarate de prieteni, nu pe distanțe Bluetooth/GPS. */
const vsSquadRadar = (() => {
  const directions = ["sus", "dreapta-sus", "dreapta", "dreapta-jos", "jos", "stânga-jos", "stânga", "stânga-sus"];
  function locate(from, to, at, now = Date.now()) {
    if (!from || !to || ![from.x,from.y,to.x,to.y].every(Number.isFinite)) return null;
    const dx=(to.x-from.x)*1.77, dy=to.y-from.y;
    const distance=Math.hypot(dx,dy), angle=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
    const age=Number(at)>0 ? Math.max(0, now-Number(at)) : Infinity;
    return {angle, direction:distance<.15 ? "același reper" : directions[Math.round(angle/45)%8],
      minutes:distance<.15 ? 0 : Math.max(1,Math.round(distance*.12)), stale:age>10*60*1000};
  }
  return {locate};
})();
if (typeof module !== "undefined") module.exports = vsSquadRadar;
