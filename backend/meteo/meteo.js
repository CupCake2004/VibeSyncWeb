"use strict";

/* Vremea la festival și alertele meteo.
   - Prognoza pentru Costinești vine de la Open-Meteo (gratuit, fără cheie): doar coordonatele festivalului pleacă în
     cerere, nimic despre om. vsWeather.url() face adresa, vsWeather.parse() o transformă în „acum” + orele următoare.
   - vsWeather.risks() citește prognoza și propune organizatorului alerte gata scrise (furtună, vânt, caniculă, ploaie, UV).
   - Alerta o trimite organizatorul (weatherAlerts/<id>, cu push la toți); participanții o văd ca bandă sus pe telefon.
   Funcții pure: le folosesc telefonul, panoul organizatorului, serverul și testele (backend/teste/meteo.test.cjs). */
const vsWeather = (() => {
  const PLACE = { name: "Costinești", lat: 43.9465, lon: 28.6378 };
  const LEVELS = {
    info: { label: "Info", color: "#8adcff" },
    atentie: { label: "Atenție", color: "#f6c981" },
    pericol: { label: "Pericol", color: "#ff5a6e" },
  };
  /* Felurile de alertă, cu textul propus (organizatorul îl poate schimba). */
  const KINDS = {
    storm: { emoji: "⛈️", name: "Furtună", title: "Furtună în zonă", text: "Mergi spre zonele acoperite (Food Corner, terasa VIP). Stai departe de schele, ecrane și copaci." },
    wind: { emoji: "💨", name: "Vânt puternic", title: "Vânt puternic", text: "Concertele pot face pauză. Ține-te departe de schele și ecrane și ascultă indicațiile echipei." },
    heat: { emoji: "🥵", name: "Caniculă", title: "Caniculă", text: "Bea apă des: apa e gratuită la punctele de apă. Caută umbra și pune-ți ceva pe cap." },
    rain: { emoji: "🌧️", name: "Ploaie", title: "Vine ploaia", text: "Pelerinele sunt la standurile de merch. Atenție pe aleile de pe nisip." },
    uv: { emoji: "☀️", name: "Soare puternic", title: "Soare puternic", text: "UV ridicat: cremă cu protecție, ochelari și umbră între 12 și 17." },
    other: { emoji: "📣", name: "Altceva", title: "Anunț meteo", text: "" },
  };
  /* Codurile WMO ale vremii (Open-Meteo), pe scurt. */
  function describe(code) {
    const c = Number(code);
    if (c === 0) return { label: "Senin", emoji: "☀️" };
    if (c <= 2) return { label: "Parțial noros", emoji: "🌤️" };
    if (c === 3) return { label: "Înnorat", emoji: "☁️" };
    if (c === 45 || c === 48) return { label: "Ceață", emoji: "🌫️" };
    if (c >= 51 && c <= 57) return { label: "Burniță", emoji: "🌦️" };
    if (c >= 61 && c <= 67) return { label: "Ploaie", emoji: "🌧️" };
    if (c >= 71 && c <= 77) return { label: "Ninsoare", emoji: "🌨️" };
    if (c >= 80 && c <= 82) return { label: "Averse", emoji: "🌧️" };
    if (c >= 85 && c <= 86) return { label: "Averse de ninsoare", emoji: "🌨️" };
    if (c >= 95) return { label: "Furtună", emoji: "⛈️" };
    return { label: "—", emoji: "🌡️" };
  }
  function url() {
    const params = new URLSearchParams({
      latitude: PLACE.lat, longitude: PLACE.lon, timezone: "Europe/Bucharest", forecast_days: "2", wind_speed_unit: "kmh",
      current: "temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,uv_index",
      hourly: "temperature_2m,precipitation_probability,weather_code,wind_gusts_10m,uv_index",
    });
    return "https://api.open-meteo.com/v1/forecast?" + params;
  }
  const round = value => Number.isFinite(Number(value)) ? Math.round(Number(value)) : null;
  /* Răspunsul Open-Meteo → { now, hours: următoarele 12 ore }. now: ora curentă („2026-07-09T21:00”, ora României). */
  function parse(json, nowText) {
    const current = json?.current || {};
    const hourly = json?.hourly || {};
    const times = hourly.time || [];
    const start = Math.max(0, times.findIndex(time => time >= String(nowText || current.time || "").slice(0, 13)));
    const hours = times.slice(start, start + 12).map((time, i) => {
      const index = start + i;
      return { time: time.slice(11, 16), temp: round(hourly.temperature_2m?.[index]), rain: round(hourly.precipitation_probability?.[index]) ?? 0,
        gusts: round(hourly.wind_gusts_10m?.[index]) ?? 0, uv: round(hourly.uv_index?.[index]) ?? 0, code: hourly.weather_code?.[index],
        ...describe(hourly.weather_code?.[index]) };
    });
    return {
      place: PLACE.name,
      now: { temp: round(current.temperature_2m), feels: round(current.apparent_temperature), wind: round(current.wind_speed_10m) ?? 0,
        gusts: round(current.wind_gusts_10m) ?? 0, uv: round(current.uv_index) ?? 0, rain: Number(current.precipitation) || 0,
        code: current.weather_code, ...describe(current.weather_code) },
      hours,
    };
  }
  /* Ce alertă ar avea sens acum, din prognoza pe următoarele 3 ore (și ora curentă). Cea mai gravă prima. */
  function risks(forecast) {
    if (!forecast?.now) return [];
    const soon = [forecast.now, ...(forecast.hours || []).slice(0, 3)];
    const out = [];
    const storm = soon.find(hour => Number(hour.code) >= 95);
    if (storm) out.push({ kind: "storm", level: "pericol", why: `Furtună în prognoză${storm.time ? " la " + storm.time : " acum"}.` });
    const gusts = Math.max(...soon.map(hour => hour.gusts || 0));
    if (gusts >= 45) out.push({ kind: "wind", level: gusts >= 60 ? "pericol" : "atentie", why: `Rafale de până la ${gusts} km/h.` });
    const hot = Math.max(forecast.now.feels ?? -99, forecast.now.temp ?? -99, ...soon.map(hour => hour.temp ?? -99));
    if (hot >= 33) out.push({ kind: "heat", level: hot >= 37 ? "pericol" : "atentie", why: `Se simt ${hot}°C.` });
    const rain = Math.max(...soon.map(hour => hour.rain || 0));
    if (rain >= 70 && !storm) out.push({ kind: "rain", level: "info", why: `${rain}% șanse de ploaie în următoarele ore.` });
    const uv = Math.max(forecast.now.uv || 0, ...soon.map(hour => hour.uv || 0));
    if (uv >= 8) out.push({ kind: "uv", level: "atentie", why: `Indice UV ${uv}.` });
    const rank = { pericol: 0, atentie: 1, info: 2 };
    return out.sort((a, b) => rank[a.level] - rank[b.level]).map(item => ({ ...item, title: KINDS[item.kind].title, text: KINDS[item.kind].text }));
  }

  return { PLACE, LEVELS, KINDS, describe, url, parse, risks };
})();

if (typeof module !== "undefined") module.exports = vsWeather;
