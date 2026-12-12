"use strict";

/* Ofertele de bilete, separate pe festival (pagina Bilete și panoul de cumpărare le citesc de aici).
     Beach, Please!  abonament 5 zile (7–11 iulie 2027) sau bilet de o zi, Day 0 – Day 4.
     NIBIRU          abonament pentru săptămâna de 7 seri (19–25 iulie 2027) sau bilet de o seară, pe evenimentul serii.
   Zilele (data, evenimentul, headlinerul) vin din ghidul de la Artiști (backend/artisti/saptamana.js), ca să fie aceleași.
   Prețul unei zile: prețul de bază al zilei × factorul categoriei (+ un adaos fix), rotunjit la …9 lei.
   „{span}” din avantaje devine „5 zile” / „o zi” / „7 seri” / „o seară”. Prețurile sunt demonstrative. */
const ticketOffers = (() => {
  const nibiru = festivalModel.festival==="nibiru";

  const beachPlease = {
    pass: { label:"Abonament 5 zile", unit:"5 zile", span:"5 zile", when:"7–11 iulie 2027 · Day 0–Day 4" },
    day: { label:"Bilet de o zi", unit:"zi", span:"o zi" },
    code: "BP",
    tiers: [
      { id:"general", name:"General Access", pass:899, factor:1, color:"#9143ea", perks:["Toate scenele, {span}", "Intrarea A", "Cashless pe brățară"] },
      { id:"gaplus", name:"General Access Plus", pass:949, factor:1, add:40, color:"#5dffb0", hot:true, perks:["Tot ce are General Access", "Intrare pe Fast Lane", "Coadă mai scurtă"] },
      { id:"gold", name:"Golden Circle", pass:1499, factor:1.6, color:"#ffd181", soldOut:true, perks:["Zona din fața scenei principale", "Cea mai bună vedere", "Intrare pe Fast Lane"] },
      { id:"vip", name:"VIP", pass:1499, factor:1.75, color:"#c98bff", perks:["Platforme ridicate", "Baruri și toalete private", "Fast Lane"] },
      { id:"ultra", name:"Ultra VIP", pass:1999, factor:2.3, color:"#7fd3ff", perks:["Tot ce are VIP", "Masă rezervabilă", "Băuturi de bun venit"] },
      { id:"camp", name:"Camping", pass:249, passOnly:true, unit:"5 nopți", color:"#67e5dc", perks:["5 nopți lângă festival", "Dușuri, bar, pază", "Se adaugă la orice bilet"] },
    ],
    dayBase: { d0:299, d1:449, d2:429, d3:449, d4:449 },
    compare: [
      ["Toate scenele, {span}", ["general","gaplus","gold","vip","ultra"]],
      ["Intrare pe Fast Lane, fără coadă", ["gaplus","gold","vip","ultra"]],
      ["Zona din fața scenei principale", ["gold"]],
      ["Platforme ridicate cu vedere la scenă", ["vip","ultra"]],
      ["Baruri și toalete private", ["vip","ultra"]],
      ["Masă rezervabilă și băuturi de bun venit", ["ultra"]],
      ["Plata cu brățara și upgrade oricând", ["general","gaplus","gold","vip","ultra"]],
    ],
  };

  const nibiruCity = {
    pass: { label:"Abonament 7 seri", unit:"7 seri", span:"7 seri", when:"19–25 iulie 2027 · 7 seri" },
    day: { label:"Bilet de o seară", unit:"seară", span:"o seară" },
    code: "NB",
    tiers: [
      { id:"general", name:"Acces general", pass:549, factor:1, color:"#9143ea", perks:["Toate scenele, {span}", "Intrarea principală", "Cashless pe brățară"] },
      { id:"fast", name:"Acces general + Fast Lane", pass:599, factor:1, add:30, color:"#5dffb0", hot:true, perks:["Tot ce are Acces general", "Intrare pe Fast Lane", "Coadă mai scurtă"] },
      { id:"front", name:"Arena Front", pass:899, factor:1.8, color:"#ffd181", perks:["Zona din fața scenei NIBIRU Arena", "Cea mai bună vedere", "Intrare pe Fast Lane"] },
      { id:"vip", name:"VIP", pass:1099, factor:2.4, color:"#c98bff", perks:["Terasa VIP cu vedere la Arena", "Baruri și toalete private", "Fast Lane"] },
      { id:"ultra", name:"Ultra VIP", pass:1499, factor:3.2, color:"#7fd3ff", perks:["Tot ce are VIP", "Masă rezervabilă", "Băuturi de bun venit"] },
      { id:"camp", name:"Cazare la NIBIRU", pass:199, passOnly:true, unit:"7 nopți", color:"#67e5dc", perks:["7 nopți în orașul-festival", "Dușuri, bar, pază", "Se adaugă la orice bilet"] },
    ],
    dayBase: { w0:89, w1:99, w2:89, w3:149, w4:149, w5:129, w6:129 },
    compare: [
      ["Toate scenele, {span}", ["general","fast","front","vip","ultra"]],
      ["Intrare pe Fast Lane, fără coadă", ["fast","front","vip","ultra"]],
      ["Zona din fața scenei NIBIRU Arena", ["front"]],
      ["Terasa VIP cu vedere la Arena", ["vip","ultra"]],
      ["Baruri și toalete private", ["vip","ultra"]],
      ["Masă rezervabilă și băuturi de bun venit", ["ultra"]],
      ["Plata cu brățara și upgrade oricând", ["general","fast","front","vip","ultra"]],
    ],
  };

  const offer = nibiru ? nibiruCity : beachPlease;
  const days = (typeof festivalWeek!=="undefined" ? festivalWeek.days : []).map(day => ({
    id: day.id, label: day.label, weekday: day.weekday, date: day.date, event: day.event, today: !!day.today,
    headliner: day.acts[0]?.name || "", base: offer.dayBase[day.id] || 0,
  }));
  const round9 = value => Math.max(9, Math.round(value/10)*10-1);

  /* Prețul unei categorii: pentru abonament cel fix, pentru o zi din prețul de bază al zilei. */
  function price(tier, mode, dayId) {
    if (mode!=="day" || tier.passOnly) return tier.pass;
    const day = days.find(item => item.id===dayId) || days[0];
    return round9(day.base*tier.factor+(tier.add || 0));
  }
  /* Când e valabil biletul, pe scurt (pe card și în cont). */
  function when(mode, dayId) {
    if (mode!=="day") return offer.pass.when;
    const day = days.find(item => item.id===dayId) || days[0];
    return (nibiru ? "" : day.label+" · ")+day.weekday+", "+day.date+" 2027"+(day.event && !day.today ? " · "+day.event : "");
  }
  const spanOf = mode => mode==="day" ? offer.day.span : offer.pass.span;
  const text = (line, mode) => line.replace("{span}", spanOf(mode));

  return { ...offer, days, price, when, text, nibiru };
})();

if (typeof module!=="undefined") module.exports = ticketOffers;
