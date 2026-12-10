/* 12 Pubs: voorpret. Adventskalender met quiz, voorspellingen, kroegbingo en "wie is erbij".
   Werkt alleen voor deelnemers van een groep (zie groep.js). */
const G = window.groep;
const $v = id => document.getElementById(id);
const BINGO_OPEN = new Date('2026-12-19T12:00:00+01:00');
const LINES = [[0,1,2,3],[4,5,6,7],[8,9,10,11],[12,13,14,15],[0,4,8,12],[1,5,9,13],[2,6,10,14],[3,7,11,15],[0,5,10,15],[3,6,9,12]];

/* ---------- inhoud ---------- */
const QUIZ = [
  { dag:9,  v:"Sinds welk jaar is 't Hoekpandje (stop 3) een kroeg?", o:["1874","1921","1977"], g:0, u:"Al sinds 1874. Er werd daar ooit zelfs door internationale toppers gedart." },
  { dag:10, v:"Welk dier staat op het wapen van Den Haag?", o:["Een ooievaar","Een leeuw","Een meeuw"], g:0, u:"De ooievaar, al eeuwe lang. Un echte Haagse vogel." },
  { dag:11, v:"Met welke Haagse brouwerij maakte Huppel de Pub (stop 4) een eigen bier?", o:["Kompaan","Grolsch","Bavaria"], g:0, u:"Kompaan, gewoon uit Den Haag. Proeve op de 19e!" },
  { dag:12, v:"Den Haag is de regeringsstad. Maar wat is de hoofdstad van Nederland?", o:["Amsterdam","Den Haag","Utrecht"], g:0, u:"Amsterdam. Maar de echte beslissingen vallen hier, op ut Binnenhof." },
  { dag:13, v:"In welke bouwstijl kreeg de gevel van de American Bar (stop 1) zijn ontwerp?", o:["Haagse School","Amsterdamse School","Art Nouveau"], g:1, u:"Amsterdamse School, uit 1921. De Haagse School is een schildersstroming." },
  { dag:14, v:"Hoe heette Sixpence (stop 5) toen de pub in 2019 openging?", o:["Flat Cap Inn","Shelby Public House","Peaky Pub"], g:1, u:"Shelby Public House. Later werd het Sixpence, naar de flat cap." },
  { dag:15, v:"Welk snoepje is echt Haags?", o:["Zeeuwse babbelaars","Goudse stroopwafels","Haagse hopjes"], g:2, u:"Haagse hopjes, de koffiesnoepjes. Lekkâh bij un bakkie pleuâh." },
  { dag:16, v:"Wat hing volgens een oude beschrijving aan het plafond van Café Happy End (stop 12)?", o:["Honderden hoge hakken","Oude fietsen","Voetbalsjaals"], g:0, u:"Honderden hoge hakken, en heksen op bezems. Kijk de 19e maar omhoog." },
  { dag:17, v:"Sinds wanneer bestaat Café Duijnstee (stop 10)?", o:["1982","1896","1931"], g:1, u:"Sinds 1896. Een van de oudste cafés van de stad." },
  { dag:18, v:"Aan welke straat staat het werkpaleis van de koning, vlak bij O'Casey's (stop 6)?", o:["Lange Voorhout","Denneweg","Noordeinde"], g:2, u:"Noordeinde. Zwaai effûh als je langsloopt." },
  { dag:19, v:"Hoe schrijft deze site 'lekker' in het Haags?", o:["Lekkur","Lekkâh","Lekkerrr"], g:1, u:"Lekkâh! Vanavond ga je ut vaak zegge." }
];
const BINGO = [
  "Proost met een barman of barvrouw","Zeg een Haags zinnetje tegen een vreemde","Foto met een kerstboom","Iemand geeft je trui een compliment",
  "Zing een stukje kerstlied","Drink een Haags biertje","Vind iemand met een foutere trui","Groepsfoto met minstens 5 man",
  "Geef een rondje","Dans in een kroeg","Leer de naam van een vaste gast","Kroeg vol kerstlampjes gevonden",
  "Haal een inhaalbiertje","Proost in drie talen","Kersttrui gespot buiten de groep","Tussendoor een glas water 💧"
];
const STATUS = { ja:'✅ Ik ben erbij', misschien:'🤔 Misschien', nee:'❌ Kan niet' };
const VERVOER = { lopend:'🚶 Lopend', fiets:'🚲 Fiets (en hij blijft staan)', tram:'🚋 Tram of bus', trein:'🚆 Trein', gebracht:'🚗 Word gebracht' };

/* ---------- tijd ---------- */
function vandaag(){
  const p = Object.fromEntries(new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  const j = +p.year, m = +p.month, d = +p.day;
  if (j > 2026 || (j === 2026 && m === 12 && d > 19)) return 99;
  if (j < 2026 || m < 12) return 0;
  return d;
}
const voorStart = () => new Date() < START;
const naAfloop = () => new Date() >= EIND;

/* ---------- punten ---------- */
const extraVan = l => (l && l.extra) || {};
function quizPunten(l){ const q = extraVan(l).quiz || {}; return QUIZ.filter(x => q[x.dag] === x.g).length * 50; }
function bingoLijnen(l){ const b = new Set(extraVan(l).bingo || []); return LINES.filter(r => r.every(i => b.has(i))).length; }
function bingoPunten(l){ const b = extraVan(l).bingo || []; return bingoLijnen(l)*100 + (b.length === 16 ? 300 : 0); }
let voorspellingen = [], voorspelPunten = new Map();
function rekenVoorspellingen(){
  voorspelPunten = new Map();
  if (!naAfloop() || !G.leden.length) return;
  const basis = l => punten(Math.min(12,(l.kroegen||[]).length+(l.inhaal||0))) + quizPunten(l) + bingoPunten(l);
  const winnaar = [...G.leden].sort((a,b) => basis(b) - basis(a))[0];
  const fotos = G.fotos.length;
  const metFoto = voorspellingen.filter(v => Number.isFinite(+v.data.fotos) && v.data.fotos !== '');
  const besteAfstand = Math.min(...metFoto.map(v => Math.abs(+v.data.fotos - fotos)));
  voorspellingen.forEach(v => {
    const lid = G.leden.find(l => l.id === v.user_id); if (!lid) return;
    const echt = Math.min(12,(lid.kroegen||[]).length+(lid.inhaal||0));
    let p = 0;
    if (v.data.eigen !== undefined && v.data.eigen !== ''){ const d = Math.abs(+v.data.eigen - echt); p += d === 0 ? 150 : d === 1 ? 75 : 0; }
    if (winnaar && v.data.winnaar === winnaar.id) p += 100;
    if (metFoto.includes(v) && Math.abs(+v.data.fotos - fotos) === besteAfstand) p += 100;
    voorspelPunten.set(v.user_id, p);
  });
}
const OORDEEL_PUNTEN = 25;
const oordeelAantal = l => Object.values(extraVan(l).oordeel || {}).filter(o => o && o.s).length;
const oordeelPunten = l => oordeelAantal(l) * OORDEEL_PUNTEN;
const INVUL_PUNTEN = 50;
const invulPunten = l => extraVan(l).voorspeld ? INVUL_PUNTEN : 0;
const FOTO_PUNTEN = 25, FOTO_MAX = 10, FOTO_VOORAF = 1;   // 1 foto vooraf om in te komen + max 10 op de dag = max 275 punten
window.FOTO_PUNTEN = FOTO_PUNTEN;
const dagFotos = l => (G.fotos || []).filter(f => f.user_id === l.id && new Date(f.gemaakt) >= START);
const fotoAantal = l => {
  const alle = (G.fotos || []).filter(f => f.user_id === l.id).length, dag = dagFotos(l).length;
  return Math.min(alle - dag, FOTO_VOORAF) + Math.min(dag, FOTO_MAX);
};


const fotoPunten = l => fotoAantal(l) * FOTO_PUNTEN;
window.FOTO_MAX = FOTO_MAX;
window.bonusVan = l => quizPunten(l) + bingoPunten(l) + oordeelPunten(l) + invulPunten(l) + fotoPunten(l) + (voorspelPunten.get(l.id) || 0);
window.bonusDetail = l => ({
  quizGoed:QUIZ.filter(x => (extraVan(l).quiz || {})[x.dag] === x.g).length, quiz:quizPunten(l),
  bingoLijnen:bingoLijnen(l), bingoVol:(extraVan(l).bingo || []).length === 16, bingo:bingoPunten(l),
  oordelen:oordeelAantal(l), oordeel:oordeelPunten(l),
  fotos:fotoAantal(l), foto:fotoPunten(l),
  ingevuld:invulPunten(l), voorspel:voorspelPunten.get(l.id) || 0, voorspelKlaar:naAfloop()
});
window.eigenBonus = () => G && G.ik ? window.bonusVan(G.ik) : 0;

async function zetExtra(patch){
  const nieuw = window.puntStempel ? window.puntStempel(G.ik, { ...extraVan(G.ik), ...patch }) : { ...extraVan(G.ik), ...patch };
  G.ik.extra = nieuw;
  const me = G.leden.find(l => l.id === G.ik.id); if (me) me.extra = nieuw;
  render(); renderAlles(false); window.groepHerteken && window.groepHerteken();
  const { error } = await G.sb.from('deelnemers').update({ extra:nieuw }).eq('id', G.ik.id);
  if (error) toast('Opslaan lukte niet. Heb je internet?');
}

/* ---------- weergave ---------- */
let tab = (() => { try { return sessionStorage.getItem('12pubs-vp-tab'); } catch(e) { return null; } })()
  || (new Date() >= BINGO_OPEN ? 'bingo' : 'kalender');
let openDag = null;

function render(){
  const el = $v('voorpret');
  el.hidden = false;
  if (!G || !G.ik){ el.innerHTML = `<div class="kicker">Voorpret</div><h2>Op weg naar 19 december</h2>
    <p>Elke dag een quizvraag, voorspellingen, kroegbingo en wie er allemaal meegaat. Meld je eerst aan bij de groep.</p>
    <button class="btn geel" onclick="naarView('groep')">🏆 Naar de groep</button>`; return; }
  const tabs = [['kalender','📅','Quiz'],['voorspel','🔮','Voorspel'],['bingo','🎯','Bingo'],['erbij','🙋','Wie gaat'],['todo','📋','Te doen']];
  el.innerHTML = `<div class="kicker">Voorpret</div><h2>Op weg naar 19 december</h2>
    <details class="vp-uitleg"><summary>Je hebt <b>⭐ ${window.eigenBonus()}</b> bonuspunten · <u>zo verdien je punten</u></summary>${zoScoor()}</details>
    <div class="vp-tabs" role="tablist">${tabs.map(([k,i,t]) => `<button role="tab" aria-selected="${k===tab}" data-tab="${k}"><span>${i}</span>${t}</button>`).join('')}</div>
    <div class="vp-inhoud" id="vpInhoud"></div>`;
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { bezig = false; tab = b.dataset.tab; try { sessionStorage.setItem('12pubs-vp-tab', tab); } catch(e) {} render(); });
  ({ kalender:renderKalender, voorspel:renderVoorspel, bingo:renderBingo, erbij:renderErbij, todo:renderTodo }[tab] || renderKalender)();
}

/* ---------- startpagina: klassement en punten ---------- */
const zoScoor = () => `<ul class="zo-scoor">
  <li><span>📅</span><span>Dagelijkse quizvraag goed<small>Elke dag een nieuwe vraag, van 9 t/m 19 december</small></span><b>+50</b></li>
  <li><span>✍️</span><span>Voorspelling ingevuld<small>Invullen kan tot 19 december 15.00 uur</small></span><b>+50</b></li>
  <li><span>🔮</span><span>Voorspellingen raak<small>Na afloop zie je wie het goed had</small></span><b>tot +350</b></li>
  <li><span>🎯</span><span>Kroegbingo op de avond<small>Per volle rij, en extra voor een volle kaart</small></span><b>+100 / +300</b></li>
  <li><span>🍻</span><span>Kroeg beoordeeld voor volgend jaar<small>1 tot 5 biertjes, per kroeg</small></span><b>+25</b></li>
  <li><span>📸</span><span>Foto op de waslijn<small>1 foto vooraf om in te komen, op de dag zelf max 10</small></span><b>+25</b></li>
  <li><span>🍺</span><span>Elke kroeg afgevinkt<small>Bij elke 3e kroeg krijg je 250 bonus</small></span><b>+100</b></li>
</ul>`;
function renderThuis(){
  zetStip(); renderActies();
  const el = $v('vpKaart'); if (!el) return;
  if (!G || !G.sb || naAfloop() || !voorStart()){ el.hidden = true; return; }
  el.hidden = false;
  if (!G.ik){
    el.innerHTML = `<div class="kicker">🏆 Strijd om de eerste plek</div><h2>Er is een klassement!</h2>
      <p>Al vóór 19 december punten pakken: met de dagelijkse quiz, voorspellingen en straks de kroegbingo. Op de avond zelf tellen je kroegen mee.</p>
      <div class="vp-grid"><div>${zoScoor()}</div>
      <div><p><b>Meld je aan met de groepscode</b> om mee te doen en te zien wie er bovenaan staat.</p>
      <div class="vp-knoppen"><button class="btn geel" data-ga="groep">🍻 Doe mee</button><button class="btn lijn" data-deel>📣 Deel met vrienden</button></div></div></div>`;
  } else {
    const score = window.groepScore || (() => 0);
    const lijst = window.groepKlassement ? window.groepKlassement() : [...G.leden].sort((a,b) => score(b) - score(a));
    const plek = lijst.findIndex(l => l.id === G.ik.id) + 1;
    const top = lijst.slice(0, 3);
    if (plek > 3) top.push(G.ik);
    const dag = vandaag(), vraag = QUIZ.find(x => x.dag === dag);
    const gedaan = vraag && (extraVan(G.ik).quiz || {})[vraag.dag] !== undefined;
    const voorspeld = voorspellingen.some(x => x.user_id === G.ik.id);
    const status = (extraVan(G.ik).erbij || {}).status;
    const taken = [
      vraag ? (gedaan ? '<span class="vp-taak klaar">✅ Quizvraag van vandaag gedaan</span>' : '<button class="vp-taak" data-tab-ga="kalender">📅 Quizvraag van vandaag: +50</button>')
            : (dag < 9 ? '<span class="vp-taak klaar">📅 Quiz start 9 december</span>' : ''),
      voorspeld ? '<span class="vp-taak klaar">✅ Voorspelling ingevuld</span>' : '<button class="vp-taak" data-tab-ga="voorspel">🔮 Voorspelling invullen: +50</button>',
      status ? '' : '<button class="vp-taak" data-tab-ga="erbij">🙋 Laat weten of je erbij bent</button>'
    ].join('');
    el.innerHTML = `<div class="kicker">🏆 Klassement · groep ${esc(G.ik.groep)}</div>
      <h2>Je staat ${plek}e van ${lijst.length}</h2>
      <p>Met ⭐ <b>${score(G.ik)}</b> punten. Pak nu al bonuspunten:</p>
      <div class="vp-taken">${taken}</div>
      <div class="vp-grid">
        <div><ol class="vp-mini">${top.map(l => `<li class="${l.id === G.ik.id ? 'ik' : ''}"><span>${['🥇','🥈','🥉'][lijst.indexOf(l)] || (lijst.indexOf(l)+1)+'.'}</span><span>${window.avatarVan ? window.avatarVan(l) : ''} ${esc(l.naam)}</span><b>⭐ ${score(l)}</b></li>`).join('')}</ol>
          <div class="vp-knoppen"><button class="btn geel klein" data-ga="voorpret">🎄 Naar de voorpret</button><button class="btn lijn klein" data-ga="groep">🏆 Hele klassement</button><button class="btn lijn klein" data-deel>📣 Nodig vrienden uit</button></div>
          ${window.WA_GROEP ? `<a class="wa-groep" href="${window.WA_GROEP}" target="_blank" rel="noopener"><b>💬</b><span><b>Doe mee in de WhatsApp-groep</b><small>Voor afspraken, grappen en wie er te laat is</small></span><i>›</i></a>` : ''}</div>
      </div>
      <details class="vp-uitleg"><summary><u>Zo verdien je punten</u></summary>${zoScoor()}</details>`;
  }
  el.querySelectorAll('[data-ga]').forEach(b => b.onclick = () => naarView(b.dataset.ga));
  el.querySelectorAll('[data-tab-ga]').forEach(b => b.onclick = () => {
    tab = b.dataset.tabGa; try { sessionStorage.setItem('12pubs-vp-tab', tab); } catch(e) {}
    naarView('voorpret');
  });
}
window.voorpretThuis = renderThuis;
function renderActies(){
  const el = $v('actieKaart'); if (!el) return;
  if (!G || !G.ik || voorStart()){ el.hidden = true; return; }
  const a = openActies(G.ik);
  el.hidden = false;
  el.innerHTML = `<div class="kicker">📋 Jouw actiepunten</div>${a.length
    ? `<div class="vp-taken">${a.map(x => `<button class="vp-taak" data-actie="${x.tab}">${x.ico} ${x.tekst}</button>`).join('')}</div>`
    : '<p class="actie-klaar">✅ Alles gedaan. Proost!</p>'}`;
  el.querySelectorAll('[data-tab-ga]').forEach(b => b.onclick = () => { tab = b.dataset.tabGa; try { sessionStorage.setItem('12pubs-vp-tab', tab); } catch(e) {} naarView('voorpret'); });
  el.querySelectorAll('[data-actie]').forEach(b => b.onclick = () => {
    if (b.dataset.actie === 'beoordelen') return window.beoordeelAlles();
    tab = b.dataset.actie; try { sessionStorage.setItem('12pubs-vp-tab', tab); } catch(e) {} naarView('voorpret');
  });
}
function zetStip(){
  const knop = document.querySelector('.onderbalk [data-view-knop="voorpret"]'); if (!knop) return;
  let open = false;
  if (G && G.ik && !naAfloop()){
    const vraag = QUIZ.find(x => x.dag === vandaag());
    open = (vraag && (extraVan(G.ik).quiz || {})[vraag.dag] === undefined) || (voorStart() && !voorspellingen.some(x => x.user_id === G.ik.id));
  }
  knop.classList.toggle('stip', open);
  knop.setAttribute('aria-label', open ? 'Voorpret, er staat iets voor je klaar' : 'Voorpret');
}

function renderKalender(){
  const q = extraVan(G.ik).quiz || {}, nu = vandaag();
  const goed = QUIZ.filter(x => q[x.dag] === x.g).length, gedaan = QUIZ.filter(x => q[x.dag] !== undefined).length;
  if (openDag === null){ const vrij = QUIZ.find(x => x.dag === nu && q[x.dag] === undefined); openDag = vrij ? vrij.dag : null; }
  const deur = x => {
    const dicht = x.dag > nu, ant = q[x.dag];
    const st = dicht ? 'dicht' : ant === undefined ? (x.dag === nu ? 'open' : 'verlopen') : ant === x.g ? 'goed' : 'fout';
    return `<button class="deur ${st}${openDag===x.dag?' actief':''}" data-dag="${x.dag}" ${dicht?'disabled':''} aria-label="${x.dag} december${dicht?', nog dicht':''}">
      <b>${x.dag}</b><span>${dicht ? '🔒' : st==='open' ? '🎁' : st==='verlopen' ? '⌛' : st==='goed' ? '✅' : '❌'}</span></button>`;
  };
  let vraag = '';
  const x = QUIZ.find(x => x.dag === openDag);
  if (x){
    const ant = q[x.dag], weg = ant === undefined && x.dag !== nu;
    vraag = `<div class="vraag"><div class="kicker">${x.dag} december</div><h3>${esc(x.v)}</h3>
      <div class="opties">${x.o.map((o,i) => {
        const cls = weg ? (i === x.g ? 'goed' : 'uit') : ant === undefined ? '' : i === x.g ? 'goed' : i === ant ? 'fout' : 'uit';
        return `<button data-i="${i}" class="${cls}" ${ant!==undefined||weg?'disabled':''}>${esc(o)}</button>`; }).join('')}</div>
      ${weg ? `<p class="uitleg">⌛ Gemist: deze dag is voorbij. ${esc(x.u)}</p>` : ant !== undefined ? `<p class="uitleg">${ant === x.g ? '🎉 Goed! +50 punten.' : 'Helaas.'} ${esc(x.u)}</p>` : '<p class="klein">Eén poging, alleen vandaag. Goed antwoord = +50 punten.</p>'}</div>`;
  }
  $v('vpInhoud').innerHTML = `<p class="klein">Elke dag gaat er een vakje open met een vraag over de kroegen of Den Haag. Je kunt alleen de vraag van vandaag beantwoorden, gemist is gemist. Score: <b>${goed} van ${gedaan}</b> goed.</p>
    <div class="deuren">${QUIZ.map(deur).join('')}</div>${vraag}`;
  $v('vpInhoud').querySelectorAll('.deur').forEach(b => b.onclick = () => { openDag = Number(b.dataset.dag); renderKalender(); });
  $v('vpInhoud').querySelectorAll('.opties button:not([disabled])').forEach(b => b.onclick = async () => {
    // meteen alles op slot, zodat dubbel tikken niet kan
    $v('vpInhoud').querySelectorAll('.opties button').forEach(k => k.disabled = true);
    if (x.dag !== vandaag()){ toast('Te laat: deze vraag is verlopen. ⌛'); return renderKalender(); }
    if ((extraVan(G.ik).quiz || {})[x.dag] !== undefined) return renderKalender();
    // al beantwoord op een ander toestel? Dan telt dat antwoord
    const { data } = await G.sb.from('deelnemers').select('extra').eq('id', G.ik.id).single();
    const vers = (data && data.extra) || {};
    if ((vers.quiz || {})[x.dag] !== undefined){
      G.ik.extra = { ...extraVan(G.ik), quiz:vers.quiz };
      toast('Deze vraag heb je al beantwoord. Eén poging per dag!'); return render();
    }
    await zetExtra({ quiz:{ ...(vers.quiz || {}), ...(extraVan(G.ik).quiz || {}), [x.dag]:Number(b.dataset.i) } });
    toast(Number(b.dataset.i) === x.g ? 'Goed! +50 punten 🎉' : 'Helaas, volgende keer beter.');
  });
}

async function laadVoorspellingen(){
  const { data } = await G.sb.from('voorspellingen').select('*');
  voorspellingen = data || [];
  rekenVoorspellingen();
  // zichtbaar maken voor de groep dat je voorspeld hebt (de inhoud blijft geheim)
  if (G.ik && voorspellingen.some(x => x.user_id === G.ik.id) && !extraVan(G.ik).voorspeld) zetExtra({ voorspeld:true });
}

/* ---------- openstaande acties per persoon ---------- */
function openActies(l){
  const e = extraVan(l), q = e.quiz || {}, nu = vandaag(), uit = [];
  const quizOpen = QUIZ.filter(x => x.dag === nu && q[x.dag] === undefined).length;
  if (quizOpen && !naAfloop()) uit.push({ ico:'📅', tekst:`${quizOpen} ${quizOpen === 1 ? 'quizvraag' : 'quizvragen'} open`, tab:'kalender' });
  if (voorStart() && !e.voorspeld) uit.push({ ico:'🔮', tekst:'Voorspelling invullen (+50)', tab:'voorspel' });
  if (!(e.erbij || {}).status && voorStart()) uit.push({ ico:'🙋', tekst:'Doorgeven of je erbij bent', tab:'erbij' });
  if (!voorStart()){
    const gehad = (l.kroegen || []), beoordeeld = Object.keys(e.oordeel || {}).map(Number);
    const nogNiet = gehad.filter(n => !beoordeeld.includes(n)).length;
    if (nogNiet) uit.push({ ico:'🍻', tekst:`${nogNiet} ${nogNiet === 1 ? 'kroeg' : 'kroegen'} beoordelen (+${nogNiet * OORDEEL_PUNTEN})`, tab:'beoordelen' });
  }
  return uit;
}
window.openActies = openActies;
window.voorpretTab = k => { tab = k; try { sessionStorage.setItem('12pubs-vp-tab', k); } catch(e) {} };
function renderTodo(){
  const lijst = [...G.leden].sort((a,b) => openActies(b).length - openActies(a).length || a.naam.localeCompare(b.naam));
  const klaar = lijst.filter(l => !openActies(l).length).length;
  $v('vpInhoud').innerHTML = `<p class="klein">Wie moet er nog wat doen? <b>${klaar} van ${lijst.length}</b> ${klaar === 1 ? 'is' : 'zijn'} helemaal bij. Stuur de achterblijvers gerust een appje. 😉</p>
    <ul class="todo-lijst">${lijst.map(l => { const a = openActies(l), ik = l.id === G.ik.id;
      return `<li class="${ik ? 'ik' : ''}"><span class="todo-wie">${window.avatarVan ? window.avatarVan(l) : ''} <b>${esc(l.naam)}${ik ? ' <em>(jij)</em>' : ''}</b></span>
        <span class="todo-chips">${a.length ? a.map(x => ik && x.tab ? `<button class="todo-chip" data-naar-tab="${x.tab}">${x.ico} ${x.tekst}</button>` : `<span class="todo-chip${ik ? '' : ' ander'}">${x.ico} ${x.tekst}</span>`).join('') : '<span class="todo-chip klaar">✅ Alles gedaan</span>'}</span></li>`; }).join('')}</ul>`;
  $v('vpInhoud').querySelectorAll('[data-naar-tab]').forEach(b => b.onclick = () => { if (b.dataset.naarTab === 'beoordelen') return window.beoordeelAlles(); tab = b.dataset.naarTab; try { sessionStorage.setItem('12pubs-vp-tab', tab); } catch(e) {} render(); });
}
function renderVoorspel(){
  const mijn = (voorspellingen.find(v => v.user_id === G.ik.id) || {}).data || {};
  const open = voorStart();
  const leden = [...G.leden].sort((a,b) => a.naam.localeCompare(b.naam));
  const kies = (naam, waarde) => `<select name="${naam}" ${open?'':'disabled'}><option value="">Kies…</option>${leden.map(l => `<option value="${l.id}" ${waarde===l.id?'selected':''}>${esc(l.naam)}</option>`).join('')}</select>`;
  let uitslag = '';
  if (naAfloop()){
    const rij = v => { const l = G.leden.find(x => x.id === v.user_id); if (!l) return '';
      const nm = id => esc((G.leden.find(x => x.id === id) || {}).naam || '–');
      return `<tr><td><b>${window.avatarVan ? window.avatarVan(l) : ''} ${esc(l.naam)}</b></td><td>${v.data.eigen ?? '–'}</td><td>${nm(v.data.winnaar)}</td><td>${v.data.fotos ?? '–'}</td><td>${nm(v.data.afhaker)}</td><td>${esc(v.data.thuis || '–')}</td><td><b>+${voorspelPunten.get(v.user_id)||0}</b></td></tr>`; };
    uitslag = `<h3>De onthulling</h3><div class="tabelwrap"><table class="vp-tabel"><thead><tr><th>Wie</th><th>Eigen kroegen</th><th>Winnaar</th><th>Foto's</th><th>Eerste afhaker</th><th>Thuis om</th><th>Punten</th></tr></thead>
      <tbody>${voorspellingen.map(rij).join('')}</tbody></table></div><p class="klein">Echte aantal foto's: <b>${G.fotos.length}</b>.</p>`;
  }
  $v('vpInhoud').innerHTML = `<p class="klein">${open ? 'Vul in vóór 19 december 15.00 uur. Niemand ziet je voorspellingen tot na afloop.' : naAfloop() ? 'Iedereen kan de voorspellingen nu zien.' : 'De voorspellingen zijn dicht. Na afloop (23.30 uur) zie je die van iedereen.'}</p>
    <form class="voorspel" id="vpForm">
      <label>Hoeveel kroegen haal jij zelf? <small>Precies goed +150, één ernaast +75</small>
        <select name="eigen" ${open?'':'disabled'}><option value="">Kies…</option>${Array.from({length:13},(_,i)=>`<option ${String(mijn.eigen)===String(i)?'selected':''}>${i}</option>`).join('')}</select></label>
      <label>Wie wint het klassement? <small>Goed +100</small>${kies('winnaar', mijn.winnaar)}</label>
      <label>Hoeveel foto's staan er na afloop op de fotomuur? <small>Wie het dichtst zit +100</small>
        <input name="fotos" type="number" min="0" max="999" inputmode="numeric" value="${mijn.fotos ?? ''}" ${open?'':'disabled'}></label>
      <label>Wie haakt als eerste af? <small>Voor de lol</small>${kies('afhaker', mijn.afhaker)}</label>
      <label>Hoe laat lig jij in bed? <small>Voor de lol</small>
        <input name="thuis" type="time" value="${esc(mijn.thuis || '')}" ${open?'':'disabled'}></label>
      ${open ? '<button class="btn geel" type="submit">🔮 Voorspelling opslaan</button>' : ''}
    </form>${uitslag}`;
  const f = $v('vpForm');
  if (open) f.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(f));
    const { error } = await G.sb.from('voorspellingen').upsert({ user_id:G.ik.id, groep:G.ik.groep, data, bijgewerkt:new Date().toISOString() });
    if (error){ toast('Opslaan lukte niet.'); return; }
    bezig = false; await laadVoorspellingen(); if (!extraVan(G.ik).voorspeld) await zetExtra({ voorspeld:true }); render(); toast('Voorspelling opgeslagen: +50 punten! Geheim tot na afloop. 🔮');
  };
}

function renderBingo(){
  const b = new Set(extraVan(G.ik).bingo || []), open = new Date() >= BINGO_OPEN;
  const lijnen = bingoLijnen(G.ik);
  $v('vpInhoud').innerHTML = `<p class="klein">${open ? 'Tik een vakje aan als het gelukt is. Elke volle rij, kolom of diagonaal = +100, de hele kaart vol = +300 extra.' : 'Hier oefen je alvast op. Vanaf 19 december 12.00 uur kun je vakjes afvinken.'}
      ${open ? ` Nu: <b>${lijnen} ${lijnen===1?'lijn':'lijnen'}</b> · ${bingoPunten(G.ik)} punten.` : ''}</p>
    <div class="bingo">${BINGO.map((t,i) => `<button data-i="${i}" class="${b.has(i)?'aan':''}" ${open?'':'disabled'} aria-pressed="${b.has(i)}">${esc(t)}</button>`).join('')}</div>`;
  if (open) $v('vpInhoud').querySelectorAll('.bingo button').forEach(k => k.onclick = () => {
    const i = Number(k.dataset.i), voor = bingoLijnen(G.ik);
    b.has(i) ? b.delete(i) : b.add(i);
    zetExtra({ bingo:[...b].sort((x,y)=>x-y) });
    const na = bingoLijnen(G.ik);
    if (b.size === 16) toast('VOLLE KAART! +300 bonus 🏆'); else if (na > voor) toast('BINGO! +100 punten 🎯');
  });
}

function renderErbij(){
  const mijn = extraVan(G.ik).erbij || {};
  const tel = s => G.leden.filter(l => (extraVan(l).erbij||{}).status === s).length;
  const onbekend = G.leden.filter(l => !(extraVan(l).erbij||{}).status).length;
  const lijst = [...G.leden].sort((a,b) => ['ja','misschien','nee',undefined].indexOf((extraVan(a).erbij||{}).status) - ['ja','misschien','nee',undefined].indexOf((extraVan(b).erbij||{}).status));
  $v('vpInhoud').innerHTML = `
    <div class="erbij-form">
      <div class="status-knoppen">${Object.entries(STATUS).map(([k,t]) => `<button data-s="${k}" class="${mijn.status===k?'aan':''}">${t}</button>`).join('')}</div>
      <label>Ik sluit aan bij <select id="ebVanaf"><option value="">Vanaf het begin</option>${stops.slice(1).map(s => `<option value="${s.n}" ${String(mijn.vanaf)===String(s.n)?'selected':''}>${s.n}. ${esc(s.name)} (${s.time})</option>`).join('')}</select></label>
      <label>Ik kom met <select id="ebVervoer"><option value="">Kies…</option>${Object.entries(VERVOER).map(([k,t]) => `<option value="${k}" ${mijn.vervoer===k?'selected':''}>${t}</option>`).join('')}</select></label>
    </div>
    <p class="klein"><b>${tel('ja')}</b> erbij · <b>${tel('misschien')}</b> misschien · <b>${tel('nee')}</b> kan niet${onbekend ? ` · ${onbekend} nog niet ingevuld` : ''}</p>
    <ul class="erbij-lijst">${lijst.map(l => { const e = extraVan(l).erbij || {};
      return `<li><span>${e.status ? STATUS[e.status].split(' ')[0] : '❔'}</span><b>${window.avatarVan ? window.avatarVan(l) : ''} ${esc(l.naam)}</b><small>${e.status==='nee' ? '' : [e.vanaf ? `vanaf ${esc((stops.find(s=>s.n==e.vanaf)||{}).name||'')}` : e.status ? 'vanaf het begin' : '', e.vervoer ? VERVOER[e.vervoer].split(' ').slice(1).join(' ') : ''].filter(Boolean).join(' · ')}</small></li>`; }).join('')}</ul>`;
  const bewaar = patch => zetExtra({ erbij:{ ...mijn, ...patch } });
  $v('vpInhoud').querySelectorAll('[data-s]').forEach(b => b.onclick = () => bewaar({ status:b.dataset.s }));
  $v('ebVanaf').onchange = e => bewaar({ vanaf:e.target.value ? Number(e.target.value) : null });
  $v('ebVervoer').onchange = e => bewaar({ vervoer:e.target.value || null });
}

/* ---------- opstarten ---------- */
let geladen = false, bezig = false;
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('#vpForm')) bezig = true; });
window.addEventListener('groepdata', async () => {
  if (G.ik && !geladen){ geladen = true; await laadVoorspellingen(); }
  if (!G.ik) geladen = false;
  rekenVoorspellingen(); if (!bezig) render(); renderThuis(); renderAlles(false); window.groepHerteken && window.groepHerteken();
});
setInterval(() => { if (G && G.ik && !document.hidden && tab === 'kalender') renderKalender(); }, 60000);
window.voorpretRender = () => render();
setTimeout(renderThuis, 2500); setTimeout(renderThuis, 6000);
setInterval(() => { if (!document.hidden) renderThuis(); }, 60000);
