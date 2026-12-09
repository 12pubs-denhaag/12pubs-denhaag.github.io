/* 12 Pubs: groepsfunctie (klassement, groep op de kaart, fotomuur, terugblik)
   Werkt met Supabase: anoniem inloggen + naam + groepscode. Zonder verbinding blijft de site gewoon werken. */
const SB_URL = 'https://ftzlwwpcggikjdfjputc.supabase.co';
const SB_KEY = 'sb_publishable_ls4XTROHX5Ijvly1IRBBFw_VCwPtAk4'; // publieke sleutel, mag in de site staan

const G = { sb:null, ik:null, leden:[], fotos:[], urls:new Map(), urlTot:0, kanaal:null };
window.groep = G;
const $g = id => document.getElementById(id);
const hierKey = KEY + '-hier';

function hier(){
  const h = Number(localStorage.getItem(hierKey));
  if (h && visited.has(h)) return h;
  let laatste = null; stops.forEach(s => { if (visited.has(s.n)) laatste = s.n; });
  return laatste;
}
const kroegNaam = n => n === 0 ? 'Vooraf' : (stops.find(s => s.n === n) || {}).name || '';
// kroeg 0 = foto van vóór de tocht, leeg = onderweg
const VOORAF = { n:0, name:'Vooraf', time:'', address:'Op weg naar 19 december' };
const stopVan = k => k === 0 ? VOORAF : (stops.find(s => s.n === k) || null);
const plekNaam = k => k === 0 ? 'Vooraf' : k ? kroegNaam(k) : 'Onderweg';
const plekVolg = k => k === 0 ? 0 : (k || 99);
// een foto zonder kroeg van vóór de start telt als 'Vooraf' (groep 0)
const fotoK = f => f.kroeg ? f.kroeg : (new Date(f.gemaakt) < START ? 0 : null);
const fotoPlek = f => plekNaam(fotoK(f));
const fotoVolg = f => plekVolg(fotoK(f));
function geleden(iso){
  const m = Math.round((Date.now() - new Date(iso)) / 6e4);
  if (m < 1) return 'net nu'; if (m < 60) return `${m} min geleden`;
  const u = Math.round(m/60); return u < 24 ? `${u} uur geleden` : new Date(iso).toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
}
// kroegen tellen pas mee vanaf de start
const totaalVan = l => new Date() < START ? 0 : Math.min(12, (l.kroegen||[]).length + (l.inhaal||0));
// totale score = kroegpunten + bonus uit de voorpret (quiz, bingo, voorspellingen)
const scoreVan = l => punten(totaalVan(l)) + (window.bonusVan ? window.bonusVan(l) : 0);
// gelijke stand? Wie die stand het eerst bereikte, staat bovenaan (extra.punt = moment van de laatste puntenstijging)
const puntTijd = l => { const t = Date.parse((l.extra || {}).punt); return isNaN(t) ? 0 : t; };   // zonder stempel = punten van vóór deze regel, dus eerder
const opScore = (a,b) => scoreVan(b) - scoreVan(a) || totaalVan(b) - totaalVan(a) || puntTijd(a) - puntTijd(b) || String(a.naam).localeCompare(String(b.naam), 'nl');
// zet het tijdstempel als de score van een deelnemer omhoog gaat
window.puntStempel = (voor, extraNa, rijNa = {}) => {
  const na = { ...voor, ...rijNa, extra:extraNa };
  return scoreVan(na) > scoreVan(voor) ? { ...extraNa, punt:new Date().toISOString() } : extraNa;
};
window.groepScore = scoreVan;
window.groepKlassement = () => [...G.leden].sort(opScore);   // één volgorde voor overal
window.groepHerteken = () => renderKlassement();
window.groepDia = () => dia();

/* ---------- opstarten ---------- */
async function start(){
  try {
    const mod = await Promise.race([
      import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'),
      new Promise((_,nee) => setTimeout(() => nee(new Error('time-out')), 8000))
    ]);
    G.sb = mod.createClient(SB_URL, SB_KEY, { auth:{ persistSession:true, storageKey:'12pubs-auth' } });
  } catch(e) { return; } // geen verbinding of geblokkeerd: groepsdeel blijft verborgen
  $g('groep').hidden = false;
  document.querySelectorAll('.onderbalk [data-view-knop="groep"], .onderbalk [data-view-knop="fotos"], .onderbalk [data-view-knop="voorpret"]').forEach(b => b.removeAttribute('hidden'));
  $g('fotos').hidden = false;
  try { const v = sessionStorage.getItem('12pubs-view'); if (v === 'groep' || v === 'voorpret' || v === 'fotos') window.naarView(v, false); } catch(e) {}
  const { data:{ session } } = await G.sb.auth.getSession();
  if (session){
    const { data } = await G.sb.from('deelnemers').select('*').eq('id', session.user.id).maybeSingle();
    if (data){ G.ik = data; await binnen(); return; }
  }
  toonMeedoen();
  let later = false; try { later = sessionStorage.getItem('12pubs-welkom-later') === '1'; } catch(e) {}
  if (!later) toonWelkom();
}

/* ---------- meedoen ---------- */
const bezet = naam => `"${naam}" is al bezet in deze groep. Kies een andere naam, bijvoorbeeld "${naam} 2" of je naam met de eerste letter van je achternaam.`;
const AVATARS = Array.from({length:16}, (_,i) => 'a' + (i+1));
const AVATAR_NAMEN = ['Lazarus-kerstman','Rendier met pils','Dansende kerstboom','Coole sneeuwpop','Chagrijnige elf','ADO-meeuw','Haring met strik','Foute-trui-gozer','Gewei-giechelaar','Oma met pilsie','Gebakken peperkoek','Pinguïn met maretak','Hipster met ballen','Feestbeest met lampenkap','Ooievaar met bier','Kebabkoning'];
function avatarVan(l){
  const a = (l && l.extra && l.extra.avatar) || 'a1';
  if (/^a\d+$/.test(a)) return `<img class="av" src="img/avatar/${a}.webp" alt="">`;
  if (a.startsWith('foto:')){ const u = G.urls.get(a.slice(5)); return u ? `<img class="av av-foto" src="${u}" alt="">` : '<span class="av av-leeg">📸</span>'; }
  return `<span class="av av-emoji">${esc(a)}</span>`;
}
async function avatarUrls(){
  const paden = G.leden.map(l => (l.extra || {}).avatar).filter(a => a && a.startsWith('foto:')).map(a => a.slice(5));
  if (paden.length) await zorgVoorUrls(paden);
}
window.avatarVan = avatarVan;
const willekeurig = () => AVATARS[Math.floor(Math.random()*AVATARS.length)];
function avatarKiezer(gekozen, selfie){
  return `<fieldset class="avatarkeuze"><legend>Kies je avatar</legend><div>${selfie ? `<label class="selfieknop" title="Selfie maken"><input type="file" accept="image/*" capture="user" data-selfie><span>📸<small>Selfie</small></span></label>` : ''}${AVATARS.map((a,i) =>
    `<label title="${AVATAR_NAMEN[i]}"><input type="radio" name="avatar" value="${a}" aria-label="${AVATAR_NAMEN[i]}" ${a===gekozen?'checked':''}><span><img src="img/avatar/${a}.webp" alt=""></span></label>`).join('')}</div>${selfie ? '' : '<small class="selfie-tip">📸 Liever een selfie? Die kun je na het aanmelden maken bij "avatar wijzigen".</small>'}</fieldset>`;
}
async function sessie(){
  let { data:{ session } } = await G.sb.auth.getSession();
  if (!session){ const r = await G.sb.auth.signInAnonymously(); if (r.error) throw r.error; session = r.data.session; }
  return session;
}
async function meedoen(naam, code, avatar, pin){
  try {
    const session = await sessie();
    const rij = { id:session.user.id, naam, groep:code, kroegen:[...visited].sort((a,b)=>a-b), inhaal, huidige:hier(), bijgewerkt:new Date().toISOString(), extra:{ avatar } };
    const { data, error } = await G.sb.from('deelnemers').upsert(rij).select().single();
    if (error) return error.code === '42501' ? 'Die groepscode kennen we niet. Check hem even bij de organisator.'
      : error.code === '23505' ? bezet(naam) + ' Deed je al eerder mee? Kies dan "Ik deed al mee".'
      : 'Dat lukte niet. Heb je internet?';
    G.ik = data;
    await G.sb.rpc('zet_pin', { pin });
    await binnen(); toast(`Welkom in de groep, ${naam}!`); return '';
  } catch(err){ return 'Dat lukte niet. Heb je internet?'; }
}
async function terugkomen(naam, code, pin){
  try {
    const session = await sessie();
    const { data, error } = await G.sb.rpc('terugkomen', { p_naam:naam, p_code:code, p_pin:pin });
    if (error) return 'Dat lukte niet. Heb je internet?';
    const fouten = {
      code:'Die groepscode kennen we niet. Check hem even bij de organisator.',
      onbekend:`We kennen niemand die "${naam}" heet in deze groep. Check de spelling, of meld je opnieuw aan.`,
      geenpin:'Voor deze naam is nog geen pincode ingesteld. Vraag de organisator om hulp.',
      fout:'Die pincode klopt niet. Na 5 foute pogingen gaat het een kwartier op slot.',
      dicht:'Te vaak een foute pincode. Probeer het over een kwartier nog eens.',
      albezig:'Deze telefoon doet al mee onder een andere naam.'
    };
    if (data !== 'ok') return fouten[data] || 'Dat lukte niet.';
    const r = await G.sb.from('deelnemers').select('*').eq('id', session.user.id).single();
    if (r.error) return 'Dat lukte niet. Heb je internet?';
    G.ik = r.data;
    // haal je eigen voortgang terug op deze telefoon
    visited.clear(); (G.ik.kroegen || []).forEach(n => visited.add(n));
    inhaal = G.ik.inhaal || 0; save();
    await binnen(); renderAlles(false); toast(`Welkom terug, ${G.ik.naam}!`); return '';
  } catch(err){ return 'Dat lukte niet. Heb je internet?'; }
}
const pinVeld = (label = 'Pincode (4 cijfers)', uitleg = '') => `<label>${label}<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" minlength="4" maxlength="4" required autocomplete="off" placeholder="4 cijfers">${uitleg ? `<small>${uitleg}</small>` : ''}</label>`;
function formulier(id, fout, w, modus){
  const terug = modus === 'terug';
  return `<form id="${id}" class="meedoen-form" autocomplete="off" data-modus="${terug ? 'terug' : 'nieuw'}">
    ${terug ? '<p class="formuitleg">🔑 Kom terug met je naam, de groepscode en je pincode. Je punten, foto\'s en voorspellingen komen mee.</p>' : ''}
    <label>Je naam<input name="naam" maxlength="30" required placeholder="Bijvoorbeeld Sanne" value="${esc(w.naam || '')}"></label>
    <label>Groepscode<input name="code" maxlength="30" required placeholder="Krijg je van de organisator" autocapitalize="characters" value="${esc(w.code || '')}"></label>
    ${terug ? pinVeld('Je pincode') : pinVeld('Kies een pincode (4 cijfers)', 'Hiermee kom je terug als je telefoon je vergeet. Onthouden dus!') + avatarKiezer(w.avatar || willekeurig())}
    ${fout ? `<div class="fout">${esc(fout)}</div>` : ''}
    <button class="btn geel" type="submit">${terug ? '🔑 Terugkomen' : '🍻 Doe mee'}</button>
    <button class="linkknop wissel" type="button" data-wissel>${terug ? 'Nee, ik ben nieuw' : 'Ik deed al mee'}</button></form>`;
}
function koppelFormulier(id, opnieuw){
  const f = $g(id);
  const waarden = () => ({ naam:f.naam.value.trim(), code:f.code.value.trim().toUpperCase(), avatar:f.avatar ? f.avatar.value : '' });
  f.querySelector('[data-wissel]').onclick = () => opnieuw('', waarden(), f.dataset.modus === 'terug' ? 'nieuw' : 'terug');
  f.onsubmit = async e => {
    e.preventDefault();
    const w = waarden(), pin = f.pin.value.trim();
    if (!w.naam || !w.code) return;
    if (!/^[0-9]{4}$/.test(pin)) { opnieuw('Een pincode is precies 4 cijfers.', w, f.dataset.modus); return; }
    const knop = e.submitter; knop.disabled = true; knop.textContent = 'Even geduld…';
    const fout = f.dataset.modus === 'terug' ? await terugkomen(w.naam, w.code, pin) : await meedoen(w.naam, w.code, w.avatar || 'a1', pin);
    if (fout) opnieuw(fout, w, f.dataset.modus); else $g('welkom').hidden = true;
  };
}
function toonWelkom(fout = '', w = {}, modus = 'nieuw'){
  const el = $g('welkom');
  el.innerHTML = `<div class="welkom-kaart"><img src="img/fase0.webp" alt="">
    <div class="kicker">Den Haag · Foute Kersttrui Tocht 2026</div><h1>12 PUBS</h1>
    <p>Meld je aan met je naam en de groepscode. Dan zie je het klassement, wie waar zit en de foto's van de groep.</p>
    ${formulier('welkomForm', fout, w, modus)}
    <button class="later" id="welkomLater">Eerst even rondkijken zonder groep</button></div>`;
  el.hidden = false;
  koppelFormulier('welkomForm', toonWelkom);
  $g('welkomLater').onclick = () => { el.hidden = true; try { sessionStorage.setItem('12pubs-welkom-later','1'); } catch(e) {} };
  setTimeout(() => el.querySelector('input')?.focus(), 50);
}
function toonMeedoen(fout = '', w = {}, modus = 'nieuw'){
  $g('groepInhoud').innerHTML = `
    <div class="meedoen">
      <div><div class="kicker">Samen op stap</div><h2>Doe mee met je groep</h2>
        <p>Zie wie in welke kroeg zit, strijd om de eerste plek in het klassement en deel foto's van de avond. Achteraf maken we er een diavoorstelling van.</p>
        <p class="klein">Je deelt alleen je naam, je afgevinkte kroegen en de foto's die je zelf plaatst, en alleen met mensen die de groepscode hebben. Geen locatie, geen account.</p></div>
      ${formulier('meedoenForm', fout, w, modus)}
    </div>`;
  koppelFormulier('meedoenForm', toonMeedoen);
  $g('fotoInhoud').innerHTML = `<div class="kicker">Foto's</div><h2>📸 De waslijn</h2><p>Hier hangen straks alle foto's van de groep aan de waslijn. Meld je eerst aan.</p><button class="btn geel" onclick="naarView('groep')">🍻 Doe mee</button>`;
}

/* pincode voor wie nog geen pincode heeft, of wil wijzigen */
async function pinBlok(forceer){
  const el = $g('gkPin'); if (!el) return;
  if (!forceer){
    const { data } = await G.sb.rpc('heeft_pin');
    if (data !== false){ el.hidden = true; return; }
  }
  el.innerHTML = `<form class="pinform" autocomplete="off">
    <div><b>🔑 ${forceer ? 'Nieuwe pincode kiezen' : 'Kies een pincode'}</b><br><small>Ben je je telefoon kwijt, wis je je browser of verloopt je sessie? Met je naam, de groepscode en deze pincode kom je terug met al je punten en foto's.</small></div>
    ${pinVeld('Pincode (4 cijfers)')}<button class="btn geel klein" type="submit">Opslaan</button></form>`;
  el.hidden = false;
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const pin = e.target.pin.value.trim();
    if (!/^[0-9]{4}$/.test(pin)){ toast('Een pincode is precies 4 cijfers.'); return; }
    const { error } = await G.sb.rpc('zet_pin', { pin });
    if (error){ toast('Dat lukte niet. Heb je internet?'); return; }
    el.hidden = true; toast('Pincode opgeslagen. Onthouden, hè!');
  };
}

/* ---------- in de groep ---------- */
// alleen zichtbaar voor wie in de groep zit
const WA_GROEP = 'https://chat.whatsapp.com/DjGJ9b4BIuN5JejoLIDPJH';
window.WA_GROEP = WA_GROEP;
async function binnen(){
  $g('groepInhoud').innerHTML = `
    <div class="groep-kop">
      <div><div class="kicker">Groep ${esc(G.ik.groep)}</div><h2>Klassement &amp; kroegranking</h2></div>
      <details class="profiel"><summary><span id="gkAvatar">${avatarVan(G.ik)}</span> <b id="gkNaam">${esc(G.ik.naam)}</b> <span class="profiel-pijl">⚙️ Mijn profiel</span></summary>
        <div class="profiel-menu">
          <button id="gkAvatarKnop">🎭 Avatar of selfie</button>
          <button id="gkWijzig">✏️ Naam wijzigen</button>
          <button id="gkPinKnop">🔑 Pincode</button>
          <button id="gkWeg" class="gevaar">🚪 Uit de groep stappen</button>
        </div></details>
    </div>
    <div class="deelbalk"><span>Hoe meer zielen, hoe meer vreugd. Nodig je maten uit!</span><span class="deelbalk-knoppen"><a class="btn groen klein" href="${WA_GROEP}" target="_blank" rel="noopener">💬 WhatsApp-groep</a><button class="btn geel klein" data-deel>📣 Deel</button></span></div>
    <div id="gkPin" class="gkpin" hidden></div>
    <div id="gkAvatarKies" hidden></div>
    <div class="groep-grid">
      <div class="klassement-blok"><h3>🏆 Klassement</h3><ol class="klassement" id="klassement"></ol></div>
      <div class="ranking-blok"><h3>🍻 Kroegranking</h3><p class="ranking-uitleg">De 2 laagst gewaardeerde kroegen vallen volgend jaar uit de route. Geef elke kroeg 1 tot 5 biertjes en een korte opmerking: <b>+25 punten per kroeg</b>.</p><div class="seg" role="tablist"><button role="tab" id="rkTabRanking" aria-selected="true">🏆 Ranking</button><button role="tab" id="alleOordelenKnop" aria-selected="false">✍️ Mijn oordelen <span id="aoTeller"></span></button></div>
        <div class="alle-oordelen" id="alleOordelen" hidden></div>
        <ol class="kroegranking" id="kroegRanking"></ol></div>
    </div>`;
  $g('fotoInhoud').innerHTML = `
      <div class="foto-blok">
        <div class="foto-kop"><div><div class="kicker">Groep ${esc(G.ik.groep)}</div><h2>📸 De waslijn <span id="fotoAantal"></span></h2></div>
          <div class="foto-acties">
            <button class="btn lijn klein" id="collageKnop">🧩 Collage</button>
            <button class="btn lijn klein" id="diaKnop">▶ Diavoorstelling</button>
            <button class="btn lijn klein" id="diaKiesKnop">🎞️ Kies foto's &amp; video</button>
          </div></div>
        <div class="upload-kaart">
          <label class="uk-kies"><span class="uk-stap">📍 Deze foto hoort bij</span>
            <select id="fotoKroeg" aria-label="Kroeg voor je foto"></select></label>
          <div class="uk-knoppen">
            <label class="btn geel"><input type="file" id="fotoCamera" accept="image/*" capture="environment" hidden>📷 <span class="uk-naam">Foto maken</span></label>
            <label class="btn lijn"><input type="file" id="fotoInput" accept="image/*" multiple hidden>🖼️ Uit galerij</label>
          </div>
          <div class="uk-status" id="uploadStatus"></div>
        </div>
        <div class="ooievaarlucht" aria-hidden="true"><div class="ooievaar" id="ooievaar"><img src="img/ooievaar.webp" alt=""><div class="ov-touw"></div><div class="ov-foto"><img alt=""></div></div></div>
        <div class="fotomuur" id="fotomuur"></div>
      </div>`;
  $g('fotoKroeg').innerHTML = `<option value="">${new Date() < START ? '🎄 Vooraf (voorpret)' : '🚶 Onderweg'}</option>` + stops.map(s => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
  const standaardPlek = () => new Date() < START ? '' : (hier() || '');
  $g('fotoKroeg').value = standaardPlek();
  const ukNaam = () => { const w = $g('fotoKroeg').value, s = w === '' ? null : stopVan(+w); document.querySelector('.uk-naam').textContent = s ? 'Foto bij ' + s.name : new Date() < START ? 'Foto vooraf' : 'Foto maken'; $g('fotoKroeg').classList.toggle('leeg', !s && new Date() >= START); };
  $g('fotoKroeg').onchange = ukNaam; ukNaam(); window.groepUkNaam = ukNaam;
  $g('fotoInput').onchange = e => { const b = [...e.target.files]; e.target.value = ''; voorvertoning(b); };
  $g('fotoCamera').onchange = e => { const b = [...e.target.files]; e.target.value = ''; voorvertoning(b); };
  window.groepFotoMaken = () => { $g('fotoKroeg').value = standaardPlek(); ukNaam(); $g('fotoCamera').click(); };
  renderAlles(false);
  $g('diaKnop').onclick = () => dia();
  $g('diaKiesKnop').onclick = () => diaKiezen();
  $g('collageKnop').onclick = () => collage();
  $g('alleOordelenKnop').onclick = () => beoordeelAlles(false);
  // profielmenu sluiten na een keuze of bij tikken ernaast
  const profiel = document.querySelector('#groepInhoud .profiel');
  profiel.querySelectorAll('.profiel-menu button').forEach(b => b.addEventListener('click', () => profiel.open = false));
  if (!window.__profielDicht){ window.__profielDicht = true;
    document.addEventListener('click', e => { const p = document.querySelector('#groepInhoud .profiel'); if (p && p.open && !p.contains(e.target)) p.open = false; }); }
  $g('rkTabRanking').onclick = () => rankingTab('ranking');
  const sluitProfiel = () => { const d = document.querySelector('.profiel'); if (d) d.open = false; };
  ['gkAvatarKnop','gkWijzig','gkPinKnop'].forEach(id => $g(id).addEventListener('click', sluitProfiel));
  $g('gkPinKnop').onclick = () => { const el = $g('gkPin'); if (!el.hidden) el.hidden = true; else pinBlok(true); };
  pinBlok(false);
  $g('gkAvatarKnop').onclick = () => {
    const el = $g('gkAvatarKies');
    if (!el.hidden){ el.hidden = true; return; }
    el.innerHTML = avatarKiezer((G.ik.extra || {}).avatar, true); el.hidden = false;
    const zet = async waarde => {
      const extra = { ...(G.ik.extra || {}), avatar:waarde };
      const { error } = await G.sb.from('deelnemers').update({ extra }).eq('id', G.ik.id);
      if (error){ toast('Dat lukte niet. Heb je internet?'); return; }
      G.ik.extra = extra; el.hidden = true; await laadLeden(); $g('gkAvatar').innerHTML = avatarVan(G.ik);
    };
    el.querySelectorAll('input[name=avatar]').forEach(r => r.onchange = () => zet(r.value));
    el.querySelector('[data-selfie]').onchange = async e => {
      const b = e.target.files[0]; if (!b) return;
      toast('Selfie uploaden…');
      try {
        const blob = await vierkant(b, 320);
        const pad = `${G.ik.groep}/${G.ik.id}/avatar-${Date.now()}.jpg`;
        const { error } = await G.sb.storage.from('fotos').upload(pad, blob, { contentType:'image/jpeg' });
        if (error) throw error;
        const oud = (G.ik.extra || {}).avatar;
        await zet('foto:' + pad);
        if (oud && oud.startsWith('foto:')) G.sb.storage.from('fotos').remove([oud.slice(5)]);
        toast('Lekkâh koppie! Je selfie is je avatar.');
      } catch(err){ toast('Uploaden lukte niet. Heb je internet?'); }
    };
  };
  $g('gkWijzig').onclick = async () => {
    const n = prompt('Je nieuwe naam:', G.ik.naam); if (!n || !n.trim()) return;
    const { error } = await G.sb.from('deelnemers').update({ naam:n.trim().slice(0,30) }).eq('id', G.ik.id);
    if (error){ toast(error.code === '23505' ? `"${n.trim()}" is al bezet. Kies een andere naam.` : 'Dat lukte niet. Heb je internet?'); return; }
    { G.ik.naam = n.trim().slice(0,30); $g('gkNaam').textContent = G.ik.naam; laadLeden(); }
  };
  $g('gkWeg').onclick = async e => {
    const b = e.currentTarget;
    if (!b.dataset.zeker){ b.dataset.zeker = '1'; b.textContent = 'zeker weten? klik nog een keer'; setTimeout(() => { delete b.dataset.zeker; b.textContent = 'uit de groep stappen'; }, 4000); return; }
    await G.sb.from('deelnemers').delete().eq('id', G.ik.id);
    window.groepFotoMaken = null; G.ik = null; G.leden = []; document.body.classList.remove('ingroep'); window.dispatchEvent(new Event('groepdata')); $g('tbRang').hidden = true; G.kanaal && G.sb.removeChannel(G.kanaal); G.kanaal = null;
    renderAlles(false); toonMeedoen(); toast('Je bent uit de groep. Je eigen voortgang blijft gewoon staan.');
  };
  await Promise.all([laadLeden(), laadFotos()]);
  // live bijwerken, met een rustige terugval als realtime even niet werkt
  G.kanaal = G.sb.channel('groep-' + G.ik.groep)
    .on('postgres_changes', { event:'*', schema:'public', table:'deelnemers' }, () => laadLeden())
    .on('postgres_changes', { event:'*', schema:'public', table:'fotos' }, () => laadFotos())
    .subscribe();
  clearInterval(G.poll); G.poll = setInterval(() => { if (!document.hidden && G.ik){ laadLeden(); laadFotos(); } }, 30000);
  sync();
}

async function laadLeden(){
  if (!G.ik) return;
  const { data } = await G.sb.from('deelnemers').select('*');
  if (!data) return;
  G.leden = data; document.body.classList.add('ingroep');
  await avatarUrls();
  if (!data.some(l => l.id === G.ik.id)) { G.ik = null; toonMeedoen(); return; }
  // oude test-vinkjes in de database? Vóór de start ruimen we die op
  const mij = data.find(l => l.id === G.ik.id);
  if (new Date() < START && mij && ((mij.kroegen || []).length || mij.inhaal)) sync();
  renderKlassement(); renderRanking(); renderAlles(false);
  window.dispatchEvent(new Event('groepdata'));
}

const openRijen = new Set();
function puntenDetail(l){
  const k = new Date() < START ? 0 : (l.kroegen || []).length, ih = Math.min(l.inhaal || 0, 12 - Math.min(k,12)), c = totaalVan(l);
  const b = window.bonusDetail ? window.bonusDetail(l) : null;
  const regel = (ico, tekst, pnt, uit) => `<li${uit ? ' class="uit"' : ''}><span>${ico}</span><span>${tekst}</span><b>${typeof pnt === 'number' ? '+' + pnt : pnt}</b></li>`;
  return `<ul class="kl-punten">
    ${regel('🍺', `${c} ${c === 1 ? 'kroeg' : 'kroegen'} × 100${ih ? ` <small>(waarvan ${ih} inhaal)</small>` : ''}`, c*100, !c)}
    ${regel('🎉', `Bonus elke 3e kroeg: ${Math.floor(c/3)} × 250`, Math.floor(c/3)*250, c < 3)}
    ${b ? regel('📅', `Quiz: ${b.quizGoed} goed × 50`, b.quiz, !b.quiz) : ''}
    ${b ? regel('🎯', `Bingo: ${b.bingoLijnen} ${b.bingoLijnen === 1 ? 'rij' : 'rijen'}${b.bingoVol ? ' + volle kaart' : ''}`, b.bingo, !b.bingo) : ''}
    ${b ? regel('🍻', `Kroegen beoordeeld: ${b.oordelen} × 25`, b.oordeel, !b.oordeel) : ''}
    ${b ? regel('📸', `Foto's: ${b.fotos} × ${window.FOTO_PUNTEN || 25} <small>(1 vooraf + max 10 op de dag)</small>`, b.foto, !b.foto) : ''}
    ${b ? regel('✍️', 'Voorspelling ingevuld', b.ingevuld, !b.ingevuld) : ''}
    ${b ? regel('🔮', 'Voorspellingen raak', b.voorspelKlaar ? b.voorspel : 'na afloop', !b.voorspel) : ''}
    <li class="totaal"><span>⭐</span><span>Totaal</span><b>${scoreVan(l)}</b></li></ul>
    ${window.openActies ? (a => `<div class="kl-todo"><b>Nog te doen:</b> ${a.length ? a.map(x => `<span class="todo-chip ander">${x.ico} ${x.tekst}</span>`).join('') : '<span class="todo-chip klaar">✅ Alles gedaan</span>'}</div>`)(window.openActies(l)) : ''}`;
}
function renderKlassement(){
  const el = $g('klassement'); if (!el) return;
  const lijst = [...G.leden].sort(opScore);
  const plek = lijst.findIndex(l => l.id === G.ik.id) + 1, tb = $g('tbRang');
  if (tb && plek){ tb.hidden = false; tb.textContent = `🏆 ${plek}e/${lijst.length}`; tb.title = `Je staat ${plek}e van ${lijst.length} in het klassement`; tb.onclick = () => window.naarView('groep'); }
  const medaille = ['🥇','🥈','🥉'];
  el.innerHTML = lijst.map((l,i) => {
    const c = totaalVan(l), f = fase(c), ik = l.id === G.ik.id;
    const open = openRijen.has(l.id);
    return `<li class="${ik?'ik':''}${open?' open':''}" data-lid="${l.id}" role="button" tabindex="0" aria-expanded="${open}" title="Tik voor de puntentelling"><span class="plek">${medaille[i] || (i+1)}</span>
      <span class="kl-avatar">${avatarVan(l)}</span>
      <div class="kl-info"><b>${esc(l.naam)}${ik?' <em>(jij)</em>':''}</b>
        <span>${esc(rang(c).titel)}</span>
        <small>${l.huidige ? `📍 ${esc(kroegNaam(l.huidige))} · ` : ''}${geleden(l.bijgewerkt)}</small></div>
      <div class="kl-score"><b>${c}<small>/12</small></b><span>⭐ ${scoreVan(l)} <i class="kl-pijl">▾</i></span></div>
      ${open ? `<div class="kl-detail">${puntenDetail(l)}</div>` : ''}</li>`;
  }).join('') || '<li class="leeg">Nog niemand. Deel de groepscode!</li>';
  el.querySelectorAll('li[data-lid]').forEach(li => {
    const wissel = () => { const id = li.dataset.lid; openRijen.has(id) ? openRijen.delete(id) : openRijen.add(id); renderKlassement(); };
    li.onclick = wissel;
    li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wissel(); } };
  });
}

/* ---------- eigen voortgang delen ---------- */
let syncTimer;
function sync(){
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (!G.ik) return;
    const rij = { kroegen:[...visited].sort((a,b)=>a-b), inhaal, huidige:hier(), bijgewerkt:new Date().toISOString() };
    const ex = window.puntStempel(G.ik, G.ik.extra || {}, rij); if (ex !== (G.ik.extra || {})) rij.extra = ex;
    const { error } = await G.sb.from('deelnemers').update(rij).eq('id', G.ik.id);
    if (!error){ Object.assign(G.ik, rij); const me = G.leden.find(l => l.id === G.ik.id); if (me) Object.assign(me, rij); renderKlassement(); renderAlles(false); }
    if ($g('fotoKroeg') && rij.huidige) { $g('fotoKroeg').value = rij.huidige; window.groepUkNaam && window.groepUkNaam(); }
  }, 700);
}
window.addEventListener('voortgang', sync);

/* ---------- groep op de kaart en bij de kroeg ---------- */
window.groepNamen = n => (G.ik ? G.leden.filter(l => l.huidige === n).map(l => ({ naam:l.naam, ik:l.id === G.ik.id, avatar:avatarVan(l) })) : []);
window.groepOpKaart = (svg, pp, k) => {
  if (!G.ik || !G.leden.length) return '';
  return pp.map(([x,y], i) => {
    const n = stops[i].n, wie = G.leden.filter(l => l.huidige === n);
    if (!wie.length) return '';
    const w = 34*k, hh = 20*k, bx = x + 8*k, by = y - 32*k;
    return `<g class="groepbol" pointer-events="none"><rect x="${bx}" y="${by}" width="${w}" height="${hh}" rx="${10*k}" fill="#06331d" stroke="#ffd200" stroke-width="${2*k}"/>
      <text x="${bx + w/2}" y="${by + 14*k}" text-anchor="middle" font-size="${11.5*k}" font-weight="800" fill="#ffd200">👥${wie.length}</text></g>`;
  }).join('');
};
window.groepBijKroeg = n => {
  if (!G.ik) return '';
  const wie = G.leden.filter(l => l.huidige === n).map(l => avatarVan(l) + ' ' + esc(l.naam) + (l.id === G.ik.id ? ' (jij)' : ''));
  const fotos = G.fotos.filter(f => f.kroeg === n).length;
  if (!wie.length && !fotos) return '';
  return `<div class="hierzitten">${wie.length ? `👥 Hier zitten nu: <b>${wie.join(', ')}</b>` : ''}${wie.length && fotos ? '<br>' : ''}${fotos ? `📸 ${fotos} foto${fotos===1?'':"'s"} van deze kroeg op de fotomuur` : ''}</div>`;
};

/* ---------- foto's ---------- */
async function laadFotos(){
  if (!G.ik) return;
  const { data } = await G.sb.from('fotos').select('*').order('gemaakt', { ascending:false });
  if (!data) return;
  const oud = G.fotoIds;
  G.fotos = data; G.fotoIds = new Set(data.map(f => f.id));
  await zorgVoorUrls(data.map(f => f.pad));
  renderMuur(); renderDetail(); renderKlassement(); window.dispatchEvent(new Event('groepdata'));
  // nieuwe foto van een ander? Dan komt er een ooievaar langs om hem te brengen
  const nieuw = oud ? data.find(f => !oud.has(f.id) && f.user_id !== G.ik.id) : null;
  if (nieuw){ setTimeout(() => ooievaar(nieuw), 400); toast(`Een ooievaar brengt een nieuwe foto van ${naamVan(nieuw.user_id)}!`); }
}
async function zorgVoorUrls(paden){
  if (Date.now() > G.urlTot) { G.urls.clear(); G.urlTot = Date.now() + 50*60e3; }
  const nodig = paden.filter(p => !G.urls.has(p));
  for (let i=0;i<nodig.length;i+=100){
    const { data } = await G.sb.storage.from('fotos').createSignedUrls(nodig.slice(i,i+100), 3600);
    (data||[]).forEach(d => { if (d.signedUrl) G.urls.set(d.path, d.signedUrl); });
  }
}
function renderMuur(){
  const el = $g('fotomuur'); if (!el) return;
  $g('fotoAantal').textContent = G.fotos.length ? `(${G.fotos.length})` : '';
  $g('diaKnop').disabled = !G.fotos.length;
  $g('diaKiesKnop').disabled = !G.fotos.length;
  $g('collageKnop').disabled = !G.fotos.length;
  if (!G.fotos.length){ el.innerHTML = '<p class="leeg">De waslijn is nog leeg. Hang de eerste foto op! Foute truien, volle tafels, de laatste tram: alles mag.</p>'; return; }
  const groepen = new Map();
  G.fotos.map((f,i) => ({ f, i })).sort((a,b) => fotoVolg(a.f) - fotoVolg(b.f) || new Date(a.f.gemaakt) - new Date(b.f.gemaakt))
    .forEach(x => { const k = fotoK(x.f) ?? 'weg'; if (!groepen.has(k)) groepen.set(k, []); groepen.get(k).push(x); });
  el.innerHTML = [...groepen].map(([k, lijst]) => {
    const n = lijst.length;
    return `<div class="waslijn"><div class="wl-bord">${k === 0 ? '<b>🎄</b>Vooraf' : k === 'weg' ? '<b>🚶</b>Onderweg' : `<b>${k}</b>${esc(kroegNaam(k))}`}</div>
      <div class="wl-scroll"><div class="wl-lijn" style="--n:${n}">${lijst.map((x,j) => {
        const t = (j + .5) / n, zak = Math.round(Math.sin(Math.PI * t) * Math.min(26, 8 + n*4));
        return `<button class="wl-foto" data-i="${x.i}" style="--zak:${zak}px;--d:${((x.i*37)%9)-4}deg;--v:${(j%4)*.4}s" aria-label="Foto van ${esc(naamVan(x.f.user_id))}">
          <i class="knijper"></i><img src="${G.urls.get(x.f.pad) || ''}" alt="" loading="lazy"><span>${esc(naamVan(x.f.user_id))}</span></button>`; }).join('')}</div></div></div>`;
  }).join('');
  lijnenCheck();
  el.querySelectorAll('.wl-foto').forEach(b => b.onclick = () => lichtbak(Number(b.dataset.i)));
}
function lijnenCheck(){
  // te veel voor één lijn? dan laten we de lijn rustig voorbij draaien
  document.querySelectorAll('#fotomuur .wl-scroll:not(.loopt)').forEach(sc => {
    if (!sc.clientWidth) return;
    const lijn = sc.firstElementChild;
    if (lijn.scrollWidth <= sc.clientWidth + 4) return;
    sc.classList.add('loopt');
    lijn.insertAdjacentHTML('beforeend', [...lijn.children].map(k => k.outerHTML.replace('<button ', '<button aria-hidden="true" tabindex="-1" ')).join(''));
    lijn.style.setProperty('--duur', (lijn.children.length * 2.6) + 's');
    lijn.querySelectorAll('.wl-foto[aria-hidden]').forEach(b => b.onclick = () => lichtbak(Number(b.dataset.i)));
  });
}

/* ooievaars hangen foto's aan de waslijn */
let ovTimer, ovBezig = false;
const wacht = ms => new Promise(r => setTimeout(r, ms));
async function ooievaar(f){
  const ov = $g('ooievaar'), lucht = ov && ov.parentElement;
  if (!ov || ovBezig || document.body.dataset.view !== 'fotos' || document.hidden) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const kaarten = [...document.querySelectorAll('#fotomuur .wl-foto:not([aria-hidden])')];
  const doel = f ? kaarten.find(k => G.fotos[k.dataset.i] && G.fotos[k.dataset.i].id === f.id)
                 : kaarten[Math.floor(Math.random() * kaarten.length)];
  if (!doel) return;
  const r = doel.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;            // niet in beeld: geen show
  ovBezig = true;
  const lijn = doel.closest('.wl-lijn'); lijn.classList.add('pauze');
  ov.querySelector('.ov-foto img').src = doel.querySelector('img').src;
  const fv = ov.querySelector('.ov-foto'), L = lucht.getBoundingClientRect();
  // de ooievaar zo plaatsen dat zijn bungelende foto precies over de plek op de lijn valt
  const x = r.left - L.left - fv.offsetLeft, y = r.top - L.top - fv.offsetTop - 4;
  const breed = lucht.clientWidth;
  doel.classList.add('wordt-gebracht');
  ov.classList.add('actief');
  try {
    await ov.animate([
      { transform:`translate(${-ov.offsetWidth - 40}px, ${y - 120}px)` },
      { transform:`translate(${x - 30}px, ${y - 18}px)`, offset:.85 },
      { transform:`translate(${x}px, ${y}px)` }
    ], { duration:2600, easing:'ease-out', fill:'forwards' }).finished;
    ov.classList.add('loslaten');
    await wacht(450);
    doel.classList.remove('wordt-gebracht'); doel.classList.add('opgehangen');
    await wacht(250);
    await ov.animate([
      { transform:`translate(${x}px, ${y}px)` },
      { transform:`translate(${x + 60}px, ${y - 50}px)`, offset:.25 },
      { transform:`translate(${breed + 60}px, ${y - 220}px)` }
    ], { duration:2200, easing:'ease-in', fill:'forwards' }).finished;
  } catch(e) {}
  ov.classList.remove('actief', 'loslaten'); ov.getAnimations().forEach(a => a.cancel());
  doel.classList.remove('wordt-gebracht');
  setTimeout(() => doel.classList.remove('opgehangen'), 800);
  lijn.classList.remove('pauze');
  ovBezig = false;
}
function ooievaarLus(){ requestAnimationFrame(lijnenCheck); clearInterval(ovTimer); ovTimer = setInterval(() => ooievaar(), 16000); setTimeout(() => ooievaar(), 1500); }
window.groepOoievaar = ooievaarLus;
const naamVan = id => (G.leden.find(l => l.id === id) || {}).naam || 'Oud-deelnemer';

async function vierkant(bestand, maat){
  const bron = await createImageBitmap(bestand);
  const z = Math.min(bron.width, bron.height);
  const c = document.createElement('canvas'); c.width = c.height = maat;
  c.getContext('2d').drawImage(bron, (bron.width - z)/2, (bron.height - z)/2, z, z, 0, 0, maat, maat);
  return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}
async function verklein(bestand){
  const bron = await createImageBitmap(bestand);
  const max = 1600, schaal = Math.min(1, max / Math.max(bron.width, bron.height));
  const c = document.createElement('canvas'); c.width = Math.round(bron.width*schaal); c.height = Math.round(bron.height*schaal);
  c.getContext('2d').drawImage(bron, 0, 0, c.width, c.height);
  return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}
/* eerst laten zien, dan pas ophangen */
function voorvertoning(bestanden){
  if (!bestanden.length) return;
  const urls = bestanden.map(b => URL.createObjectURL(b));
  const ov = document.createElement('div'); ov.className = 'voorvertoning'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Foto controleren');
  const n = bestanden.length;
  ov.innerHTML = `<div class="vv-binnen">
      <div class="kicker">Nog niet geplaatst</div>
      <h2>${n === 1 ? 'Deze foto ophangen?' : `Deze ${n} foto's ophangen?`}</h2>
      <div class="vv-fotos${n === 1 ? ' een' : ''}">${urls.map(u => `<img src="${u}" alt="">`).join('')}</div>
      <label class="vv-kroeg"><span>📍 Hoort bij</span><select>${$g('fotoKroeg').innerHTML}</select></label>
      <p class="vv-noot">Iedereen in de groep ziet hem op de waslijn. Je kunt hem later zelf weer verwijderen.</p>
      <div class="vv-knoppen"><button class="btn lijn" data-vv="nee">✕ Annuleren</button><button class="btn geel" data-vv="ja">📌 Ophangen</button></div>
    </div>`;
  document.body.appendChild(ov);
  const kies = ov.querySelector('select'); kies.value = $g('fotoKroeg').value;
  const weg = () => { ov.remove(); urls.forEach(u => URL.revokeObjectURL(u)); };
  ov.querySelector('[data-vv=nee]').onclick = () => { weg(); toast('Niet opgehangen.'); };
  ov.querySelector('[data-vv=ja]').onclick = () => { $g('fotoKroeg').value = kies.value; window.groepUkNaam && window.groepUkNaam(); weg(); uploaden(bestanden); };
}
async function uploaden(bestanden){
  if (!bestanden.length || !G.ik) return;
  const w = $g('fotoKroeg').value, st = $g('uploadStatus'), kroeg = w === '' ? null : Number(w);
  const scoreVoor = scoreVan(G.ik);
  const waar = kroeg ? kroegNaam(kroeg) : new Date() < START ? 'Vooraf' : 'Onderweg';
  let gelukt = 0;
  for (const [i, b] of bestanden.entries()){
    st.textContent = `Uploaden naar ${waar}: ${i+1} van ${bestanden.length}…`;
    try {
      const blob = await verklein(b);
      const pad = `${G.ik.groep}/${G.ik.id}/${Date.now()}-${Math.random().toString(36).slice(2,7)}.jpg`;
      const up = await G.sb.storage.from('fotos').upload(pad, blob, { contentType:'image/jpeg' });
      if (up.error) throw up.error;
      const ins = await G.sb.from('fotos').insert({ groep:G.ik.groep, kroeg, pad });
      if (ins.error){ await G.sb.storage.from('fotos').remove([pad]); throw ins.error; }
      gelukt++;
    } catch(e){ toast('Eén foto lukte niet. Probeer hem nog een keer.'); }
  }
  st.textContent = '';
  if (gelukt) toast(gelukt === 1 ? `📸 Foto hangt bij ${waar}!` : `📸 ${gelukt} foto's hangen bij ${waar}!`);
  await laadFotos();
  if (gelukt && scoreVan(G.ik) > scoreVoor){
    const extra = { ...(G.ik.extra || {}), punt:new Date().toISOString() };
    const { error } = await G.sb.from('deelnemers').update({ extra }).eq('id', G.ik.id);
    if (!error) G.ik.extra = extra;
  }
}

/* ---------- lichtbak ---------- */
/* ---------- collage: alle foto's als polaroidmuur, ook te bewaren als afbeelding ---------- */
function collage(){
  if (!G.fotos.length) return;
  const el = $g('collage');
  const fotos = [...G.fotos].sort((a,b) => fotoVolg(a) - fotoVolg(b) || new Date(a.gemaakt) - new Date(b.gemaakt));
  el.innerHTML = `<div class="collage-kop">
      <div><div class="kicker">Groep ${esc(G.ik.groep)} · 19 december 2026</div><h2>12 PUBS · de collage</h2></div>
      <div class="collage-knoppen"><button class="btn geel klein" id="collageBewaar">💾 Bewaar als afbeelding</button><button class="btn lijn klein" id="collageDicht">✕ Sluiten</button></div></div>
    <div class="collage-muur">${fotos.map((f,i) => `<figure class="cpol" style="--d:${((i*47)%11)-5}deg;animation-delay:${Math.min(i,30)*0.05}s" data-i="${G.fotos.indexOf(f)}">
      <img src="${G.urls.get(f.pad)}" alt="" loading="lazy"><figcaption>${esc(fotoPlek(f))} · ${esc(naamVan(f.user_id))}</figcaption></figure>`).join('')}</div>`;
  el.hidden = false; document.body.style.overflow = 'hidden';
  const dicht = () => { el.hidden = true; document.body.style.overflow = ''; document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') dicht(); };
  document.addEventListener('keydown', esc_);
  $g('collageDicht').onclick = dicht;
  el.querySelectorAll('.cpol').forEach(f => f.onclick = () => lichtbak(+f.dataset.i));
  $g('collageBewaar').onclick = async e => {
    const knop = e.currentTarget; knop.disabled = true; knop.textContent = 'Even plakken…';
    try { await bewaarCollage(fotos); } catch(err){ toast('Bewaren lukte niet. Probeer het nog eens.'); }
    knop.disabled = false; knop.textContent = '💾 Bewaar als afbeelding';
  };
}
async function bewaarCollage(fotos){
  const laad = src => new Promise((ok, nee) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = nee; im.src = src; });
  const lijst = fotos.slice(0, 48);
  const kol = Math.ceil(Math.sqrt(lijst.length * 1.2)), rij = Math.ceil(lijst.length / kol);
  const T = 340, P = 18, kop = 170, B = kol*(T+40) + 80, H = kop + rij*(T+90) + 60;
  const c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0,0,0,H); gr.addColorStop(0,'#0b4d2a'); gr.addColorStop(1,'#03170c'); x.fillStyle = gr; x.fillRect(0,0,B,H);
  x.fillStyle = '#ffd200'; x.font = '900 84px "Bricolage Grotesque", system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('12 PUBS', B/2, 100);
  x.fillStyle = '#e9f3ec'; x.font = '700 28px system-ui, sans-serif'; x.fillText(`Foute Kersttrui Tocht · Den Haag · 19 december 2026 · groep ${G.ik.groep}`, B/2, 145);
  const beelden = await Promise.all(lijst.map(f => laad(G.urls.get(f.pad)).catch(() => null)));
  beelden.forEach((im, i) => {
    const f = lijst[i], cx = 40 + (i % kol)*(T+40) + (T+40)/2, cy = kop + Math.floor(i / kol)*(T+90) + (T+70)/2;
    x.save(); x.translate(cx, cy); x.rotate((((i*47)%11)-5) * Math.PI/180);
    x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 24; x.shadowOffsetY = 10;
    x.fillStyle = '#fffdf5'; x.fillRect(-T/2-P, -T/2-P, T+2*P, T+2*P+50); x.shadowColor = 'transparent';
    if (im){ const z = Math.min(im.width, im.height); x.drawImage(im, (im.width-z)/2, (im.height-z)/2, z, z, -T/2, -T/2, T, T); }
    else { x.fillStyle = '#ccc'; x.fillRect(-T/2, -T/2, T, T); }
    x.fillStyle = '#062b17'; x.font = '700 22px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText(`${fotoPlek(f)} · ${naamVan(f.user_id)}`.slice(0, 34), 0, T/2 + 38);
    x.restore();
  });
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88));
  const bestand = new File([blob], '12pubs-collage.jpg', { type:'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files:[bestand] })) {
    try { await navigator.share({ files:[bestand], title:'12 Pubs collage' }); return; } catch(e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '12pubs-collage.jpg'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- kroegbeoordeling voor volgend jaar ---------- */
const oordelen = n => G.leden.map(l => ({ l, o:((l.extra || {}).oordeel || {})[n] })).filter(x => x.o && x.o.s);
const gemiddelde = lijst => lijst.length ? lijst.reduce((t,x) => t + x.o.s, 0) / lijst.length : 0;
const bierStand = (s, klein) => `<span class="bierstand${klein ? ' klein' : ''}" aria-label="${s.toFixed(1).replace('.',',')} van 5">${[1,2,3,4,5].map(i => `<i class="${s >= i - .25 ? 'vol' : s >= i - .75 ? 'half' : ''}">🍺</i>`).join('')}</span>`;
const concept = {};
window.groepOordeel = n => {
  if (!G.ik) return '';
  const mag = visited.has(n) || Date.now() >= START.getTime() || window.TESTMODUS;
  const mijn = ((G.ik.extra || {}).oordeel || {})[n] || {};
  const alle = oordelen(n), gem = gemiddelde(alle);
  const groep = alle.length ? `<div class="oordeel-groep">Groep: ${bierStand(gem, true)} <b>${gem.toFixed(1).replace('.',',')}</b> · ${alle.length} ${alle.length === 1 ? 'stem' : 'stemmen'}</div>` : '';
  if (!mag) return `<div class="oordeel"><div class="kicker">🍻 Kroegranking</div><p class="oordeel-dicht">Beoordelen kan zodra je hier bent geweest.</p>${groep}</div>`;
  const s = concept[n]?.s ?? mijn.s ?? 0, t = concept[n]?.t ?? mijn.t ?? '';
  return `<div class="oordeel" data-kroeg="${n}"><div class="kicker">🍻 Jouw oordeel voor volgend jaar · +25 punten</div>
    <div class="oordeel-bier" role="radiogroup" aria-label="Hoeveel biertjes geef je deze kroeg?">${[1,2,3,4,5].map(i => `<button type="button" role="radio" aria-checked="${s === i}" aria-label="${i} van 5" data-score="${i}" class="${s >= i ? 'vol' : ''}">🍺</button>`).join('')}
      <span class="oordeel-label">${['Tik op de biertjes','Nooit meer','Matig','Prima','Lekkâh!','Volgend jaar wéér!'][s]}</span></div>
    <textarea class="oordeel-tekst" maxlength="140" rows="2" placeholder="Korte opmerking, bijv. 'te vol, wel lekker bier'">${esc(t)}</textarea>
    <div class="oordeel-voet"><button type="button" class="btn geel klein" data-oordeel-opslaan>${mijn.s ? 'Bijwerken' : 'Opslaan'}</button><span class="oordeel-teller">${t.length}/140</span>${mijn.s ? '<span class="oordeel-ok">✅ Opgeslagen</span>' : ''}</div>
    ${groep}</div>`;
};
document.addEventListener('click', async e => {
  const blok = e.target.closest && e.target.closest('.oordeel[data-kroeg]'); if (!blok) return;
  const n = +blok.dataset.kroeg;
  const knop = e.target.closest('[data-score]');
  if (knop){
    concept[n] = { ...(concept[n] || {}), s:+knop.dataset.score, t:blok.querySelector('textarea').value };
    const s = concept[n].s;
    blok.querySelectorAll('[data-score]').forEach(b => { b.classList.toggle('vol', +b.dataset.score <= s); b.setAttribute('aria-checked', +b.dataset.score === s); });
    blok.querySelector('.oordeel-label').textContent = ['','Nooit meer','Matig','Prima','Lekkâh!','Volgend jaar wéér!'][s];
    return;
  }
  if (e.target.closest('[data-oordeel-opslaan]')){
    const mijn = ((G.ik.extra || {}).oordeel || {})[n] || {};
    const s = concept[n]?.s ?? mijn.s, t = blok.querySelector('textarea').value.trim().slice(0,140);
    if (!s){ toast('Geef eerst 1 tot 5 biertjes.'); return; }
    let extra = { ...(G.ik.extra || {}) }; extra.oordeel = { ...(extra.oordeel || {}), [n]:{ s, t } };
    extra = window.puntStempel(G.ik, extra);
    const { error } = await G.sb.from('deelnemers').update({ extra }).eq('id', G.ik.id);
    if (error){ toast('Dat lukte niet. Heb je internet?'); return; }
    G.ik.extra = extra; delete concept[n]; document.activeElement?.blur();
    toast(mijn.s ? 'Oordeel bijgewerkt. 🍻' : 'Dank je! +25 punten, en je oordeel telt mee voor volgend jaar. 🍻');
    await laadLeden();
  }
});
document.addEventListener('input', e => {
  const blok = e.target.closest && e.target.closest('.oordeel[data-kroeg]'); if (!blok) return;
  const n = +blok.dataset.kroeg;
  concept[n] = { ...(concept[n] || {}), t:e.target.value };
  blok.querySelector('.oordeel-teller').textContent = e.target.value.length + '/140';
});
function renderAlleOordelen(){
  const el = $g('alleOordelen'); if (!el) return;
  if ($g('aoTeller')) $g('aoTeller').textContent = stops.filter(s => (((G.ik.extra || {}).oordeel || {})[s.n] || {}).s).length + '/12';
  if (el.hidden) return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('#alleOordelen')) return;
  const klaar = stops.filter(s => (((G.ik.extra || {}).oordeel || {})[s.n] || {}).s).length;
  if ($g('aoTeller')) $g('aoTeller').textContent = `${klaar}/12`;
  el.innerHTML = `<p class="ranking-uitleg"><b>${klaar} van 12</b> beoordeeld. Tik op de biertjes, schrijf eventueel iets en druk op Opslaan.</p>` +
    stops.map(s => `<div class="ao-rij"><div class="ao-kop"><b>${s.n}</b>${esc(s.name)}</div>${window.groepOordeel(s.n)}</div>`).join('');
}
function rankingTab(welke){
  const mijn = welke === 'mijn';
  $g('alleOordelen').hidden = !mijn; $g('kroegRanking').hidden = mijn;
  $g('rkTabRanking').setAttribute('aria-selected', !mijn); $g('alleOordelenKnop').setAttribute('aria-selected', mijn);
  if (mijn) renderAlleOordelen(); else renderRanking();
}
function beoordeelAlles(scroll = true){
  window.naarView('groep');
  if (!$g('alleOordelen')) return;
  rankingTab('mijn');
  if (scroll) setTimeout(() => $g('alleOordelenKnop').scrollIntoView({ behavior:'smooth', block:'start' }), 50);
}
window.beoordeelAlles = beoordeelAlles;
function renderRanking(){
  renderAlleOordelen();
  const el = $g('kroegRanking'); if (!el) return;
  const rij = stops.map(s => { const a = oordelen(s.n); return { s, a, gem:gemiddelde(a), som:a.reduce((t,o) => t + o.o.s, 0) }; })
    .sort((x,y) => (y.a.length ? 1 : 0) - (x.a.length ? 1 : 0) || y.gem - x.gem || y.a.length - x.a.length || x.s.n - y.s.n);
  // de streep staat altijd boven plek 11: de onderste 2 van de 12 vallen eruit (kroegen zonder stemmen staan onderaan)
  const GRENS = stops.length - 2;
  const oordeelTekst = i => i >= GRENS ? '<span class="verdict nee">❌ Valt eruit</span>' : '<span class="verdict ja">✅ Blijft erin</span>';
  el.innerHTML = rij.map((x,i) => (i === GRENS ? '<li class="degradatie" aria-label="Degradatiestreep: hieronder valt eruit"><span>⬇️ Degradatiestreep ⬇️</span></li>' : '') + `<li class="${x.a.length ? '' : 'leeg'}${i >= GRENS ? ' eruit' : ''}">
    <span class="kr-plek">${x.a.length ? i+1 : '–'}</span>
    <div class="kr-main"><button type="button" class="kr-naam" data-kroeg-ga="${x.s.n}">${esc(x.s.name)}</button>
      ${x.a.length ? `<div class="kr-score"><b class="kr-som">🍺 ${x.gem.toFixed(1).replace('.',',')}</b> gemiddeld · ${x.a.length} ${x.a.length===1?'stem':'stemmen'} ${oordeelTekst(i)}</div>` : `<div class="kr-score">Nog geen stemmen${i >= GRENS ? ' · <b class="verdict nee">zakt nu</b>' : ''}</div>`}
      ${x.a.filter(o => o.o.t).length ? `<details class="kr-opm-d"><summary>💬 ${x.a.filter(o => o.o.t).length} ${x.a.filter(o => o.o.t).length === 1 ? 'opmerking' : 'opmerkingen'}</summary><ul class="kr-opm">${x.a.filter(o => o.o.t).map(o => `<li>${avatarVan(o.l)} <b>${esc(o.l.naam)}</b> ${'🍺'.repeat(o.o.s)}<br>"${esc(o.o.t)}"</li>`).join('')}</ul></details>` : ''}
    </div></li>`).join('');
  el.querySelectorAll('[data-kroeg-ga]').forEach(b => b.onclick = () => { const i = stops.findIndex(s => s.n === +b.dataset.kroegGa); kies(i, true); });
}

function lichtbak(i){
  const f = G.fotos[i]; if (!f) return;
  const eigen = f.user_id === G.ik.id;
  const el = $g('lichtbak');
  el.innerHTML = `<div class="lb-binnen">
      <img src="${G.urls.get(f.pad) || ''}" alt="">
      <div class="lb-onder"><div><b>${esc(naamVan(f.user_id))}</b> · ${esc(fotoPlek(f))} · ${new Date(f.gemaakt).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})}</div>
        <div class="lb-knoppen">${eigen ? '<button class="btn lijn klein" id="lbWeg">🗑️ Verwijderen</button>' : ''}<a class="btn groen klein" href="${G.urls.get(f.pad)}" download target="_blank" rel="noopener">⬇ Opslaan</a></div></div>
      <button class="lb-x" aria-label="Sluiten">×</button>
      ${i > 0 ? '<button class="lb-pijl links" aria-label="Vorige">‹</button>' : ''}
      ${i < G.fotos.length-1 ? '<button class="lb-pijl rechts" aria-label="Volgende">›</button>' : ''}
    </div>`;
  el.hidden = false;
  el.querySelector('.lb-x').onclick = () => { el.hidden = true; };
  el.onclick = e => { if (e.target === el) el.hidden = true; };
  el.querySelector('.links')?.addEventListener('click', () => lichtbak(i-1));
  el.querySelector('.rechts')?.addEventListener('click', () => lichtbak(i+1));
  const weg = $g('lbWeg');
  if (weg) weg.onclick = async () => {
    if (!weg.dataset.zeker){ weg.dataset.zeker = '1'; weg.textContent = 'Zeker? Klik nog een keer'; return; }
    await G.sb.storage.from('fotos').remove([f.pad]);
    await G.sb.from('fotos').delete().eq('id', f.id);
    el.hidden = true; toast('Foto verwijderd.'); laadFotos();
  };
}

/* ---------- muziek: Jingle Bells (1857, vrij te gebruiken) als 8-bit deuntje ---------- */
const MUZIEK = (() => {
  const N = { C4:261.63, D4:293.66, E4:329.63, F4:349.23, G4:392, A4:440, B4:493.88, C5:523.25, D5:587.33, E5:659.25, F5:698.46, G5:783.99, C3:130.81, D3:146.83, F3:174.61, G3:196, A3:220, E3:164.81, B3:246.94 };
  const m = 'E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 E5 1 D5 1 D5 1 E5 1 D5 2 G5 2 '
          + 'E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 G5 1 G5 1 F5 1 D5 1 C5 4';
  const melodie = []; const t = m.trim().split(/\s+/); for (let i=0;i<t.length;i+=2) melodie.push([N[t[i]], +t[i+1]]);
  const bas = ['C3','C3','C3','C3','F3','C3','D3','G3','C3','C3','C3','C3','F3','C3','G3','C3'].map(n => N[n]);
  const kwint = { [N.C3]:N.G3, [N.F3]:N.C4, [N.D3]:N.A3, [N.G3]:N.D4 };
  let ctx, master, timer, aan = false, volgendeTijd = 0, stap = 0, maat = 0, belTel = 0;
  const BEAT = 60/168;
  const melTijden = []; { let s = 0; melodie.forEach(([f,d]) => { melTijden.push([s,f,d]); s += d; }); }
  const LENGTE = 64; // 16 maten x 4 tellen
  function toon(f, start, duur, type, vol){
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.setValueAtTime(vol, start + duur*0.7); g.gain.linearRampToValueAtTime(0, start + duur*0.95);
    o.connect(g).connect(master); o.start(start); o.stop(start + duur);
  }
  let ruis;
  function bel(start, vol){
    const s = ctx.createBufferSource(); s.buffer = ruis;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, start); g.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    s.connect(hp).connect(g).connect(master); s.start(start); s.stop(start + 0.13);
  }
  let rondeStart = 0;
  function plan(){
    while (volgendeTijd < ctx.currentTime + 0.25){
      const tel = stap; // positie in tellen (achtsten = stap/2)
      melTijden.forEach(([s,f,d]) => { if (Math.abs(s - tel) < 1e-6) toon(f, volgendeTijd, d*BEAT, 'square', 0.07); });
      if (Number.isInteger(tel)){
        const b = bas[Math.floor(tel/4) % 16];
        toon(tel % 2 === 0 ? b : (kwint[b] || b), volgendeTijd, BEAT*0.9, 'triangle', 0.16);
      }
      bel(volgendeTijd, Number.isInteger(tel) ? 0.18 : 0.09);
      volgendeTijd += BEAT/2; stap += 0.5;
      if (stap >= LENGTE) stap = 0;
    }
  }
  return {
    get aan(){ return aan; },
    start(){
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        if (!ruis){ ruis = ctx.createBuffer(1, ctx.sampleRate*0.15, ctx.sampleRate); const d = ruis.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1; }
        master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
        ctx.resume(); stap = 0; volgendeTijd = ctx.currentTime + 0.1; aan = true;
        clearInterval(timer); timer = setInterval(plan, 60); plan();
      } catch(e) { aan = false; }
    },
    stop(){
      aan = false; clearInterval(timer);
      if (master){ const g = master; g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => g.disconnect(), 500); }
    }
  };
})();

/* echte muziek (muziek/dia.mp3, anders kerst.mp3) als die er is, anders het 8-bit deuntje */
const LIED = (() => {
  let audio, val = false;
  return {
    get aan(){ return val ? MUZIEK.aan : !!(audio && !audio.paused); },
    start(){
      if (val){ MUZIEK.start(); return; }
      // eerst het deephouse-kerstnummer, dan het kerstliedje, anders het 8-bit deuntje
      audio = audio || Object.assign(new Audio('muziek/dia.mp3'), { loop:true, volume:0.85 });
      audio.onerror = () => {
        if (!audio.src.includes('kerst.mp3')){ audio.src = 'muziek/kerst.mp3'; audio.play().catch(() => {}); return; }
        val = true; MUZIEK.start();
      };
      audio.play().catch(() => { val = true; MUZIEK.start(); });
    },
    stop(){ if (audio) audio.pause(); MUZIEK.stop(); }
  };
})();

/* ---------- diavoorstelling: de terugblik op de avond ---------- */
/* ---------- dia-planning: hele show max 1 minuut ---------- */
const DIA_MAX = 60, DIA_FOTO = 3.2, DIA_COLLAGE = 3.8, DIA_KROEG = 2, DIA_TITEL = 3.5, DIA_EINDE = 4.5, COLLAGE_MAX = 6;
function diaPlan(volg){
  // per kroeg groeperen (volg is al gesorteerd op kroeg en tijd)
  const groepen = []; volg.forEach(f => { const k = fotoVolg(f); const gr = groepen[groepen.length-1]; if (gr && gr.k === k) gr.f.push(f); else groepen.push({ k, f:[f] }); });
  const vast = DIA_TITEL + DIA_EINDE;
  // past het met halte-bordjes? anders zetten we de kroegnaam bóven de foto's
  let bordjes = vast + groepen.length * (DIA_KROEG + DIA_FOTO) <= DIA_MAX;
  const ruimte = DIA_MAX - vast - (bordjes ? groepen.length * DIA_KROEG : 0);
  const totaal = volg.length;
  let n = groepen.map(gr => gr.f.length);                              // eerst: elke foto een eigen dia
  if (totaal * DIA_FOTO > ruimte){
    // te veel: verdeel het aantal dia's naar verhouding, minimaal 1 per kroeg
    const N = Math.max(groepen.length, Math.floor(ruimte / DIA_COLLAGE));
    n = groepen.map(gr => Math.max(1, Math.min(gr.f.length, Math.round(N * gr.f.length / totaal))));
    while (n.reduce((a,b) => a+b, 0) > N){ const j = n.indexOf(Math.max(...n)); if (n[j] <= 1) break; n[j]--; }
  }
  const dias = [{ soort:'titel', duur:DIA_TITEL }];
  groepen.forEach((gr, j) => {
    const s = stopVan(gr.k === 99 ? null : gr.k);
    if (bordjes) dias.push({ soort:'kroeg', s, duur:DIA_KROEG });
    let fotos = gr.f;
    // gelijke stapels: liever 10 × 2 foto's dan afwisselend 1 en 2
    if (n[j] < fotos.length) n[j] = Math.min(n[j], Math.ceil(fotos.length / Math.min(COLLAGE_MAX, Math.ceil(fotos.length / n[j]))));
    const max = n[j] * COLLAGE_MAX;
    if (fotos.length > max) fotos = Array.from({ length:max }, (_, k) => gr.f[Math.floor(k * gr.f.length / max)]); // gelijkmatig uitdunnen
    for (let k = 0; k < n[j]; k++){
      const stuk = fotos.slice(Math.floor(k * fotos.length / n[j]), Math.floor((k+1) * fotos.length / n[j]));
      if (stuk.length) dias.push({ soort:'foto', fs:stuk, s, kop:!bordjes && k === 0, duur:stuk.length > 1 ? DIA_COLLAGE : DIA_FOTO });
    }
  });
  dias.push({ soort:'einde', duur:DIA_EINDE });
  return dias;
}
window.groepDiaPlan = diaPlan;

function dia(){
  const volg = diaFotos();
  if (!volg.length){ if (G.fotos.length){ toast('Alle foto\'s staan uit. Kies er een paar bij 🎞️.'); diaKiezen(); } return; }
  const dias = diaPlan(volg);
  const top = [...G.leden].sort(opScore).slice(0,3);
  dias[dias.length-1].top = top;

  const el = $g('diashow'); let i = 0, timer, pauze = false, stijl = 0;
  const sneeuw = Array.from({length:40}, (_,k) => `<i style="left:${(k*37)%100}%;animation-delay:${-(k*0.53)%8}s;animation-duration:${6+(k%5)}s;font-size:${10+(k%4)*5}px">❄</i>`).join('');
  const overgangen = ['in-links','in-val','in-draai','in-zoom'];
  const toon = () => {
    const d = dias[i];
    let html = '';
    if (d.soort === 'titel') html = `
      <div class="dia-titel">
        <div class="kicker">Terugblik · groep ${esc(G.ik.groep)}</div>
        <h2 class="springletters">${'12 PUBS'.split('').map((c,k) => `<span style="animation-delay:${k*0.08}s">${c===' '?'&nbsp;':c}</span>`).join('')}</h2>
        <p>Foute Kersttrui Tocht · 19 december 2026</p>
        <img class="dansend" src="img/fase4.webp" alt="">
      </div>`;
    else if (d.soort === 'kroeg') html = `
      ${d.s ? `<img class="dia-achter" src="${fotoVan(d.s)}" alt="">` : ''}
      <div class="haltebord">
        <div class="hb-lijn"><b>12</b> Kroegenlijn</div>
        <div class="hb-kicker">Volgende halte</div>
        <div class="hb-nr">${d.s ? (d.s.n || '🎄') : '🚶'}</div>
        <h2>${d.s ? esc(d.s.name) : 'Onderweg'}</h2>
        <p>${d.s ? `${d.s.time ? d.s.time + ' uur · ' : ''}${esc(d.s.address)}` : 'Tussen de kroegen door'}</p>
      </div>
      <div class="proostjes">${'🍺🍻🥂🍺🍻'.match(/./gu).map((e,k) => `<span style="left:${12+k*18}%;animation-delay:${0.3+k*0.15}s">${e}</span>`).join('')}</div>`;
    else if (d.soort === 'foto' && d.fs.length > 1){
      const kop = `<div class="col-kop">📍 ${d.s ? `${d.s.n ? d.s.n + '. ' : '🎄 '}${esc(d.s.name)}` : 'Onderweg'}</div>`;
      html = `${kop}<div class="dia-collage n${d.fs.length}">${d.fs.map((f, k) => `<figure class="polaroid mini" style="--draai:${((i*7+k*37)%9)-4}deg;animation-delay:${k*0.18}s">
          <div class="pol-foto"><img src="${G.urls.get(f.pad)}" alt=""></div><figcaption>${esc(naamVan(f.user_id))}</figcaption></figure>`).join('')}</div>`;
    }
    else if (d.soort === 'foto'){
      const f = d.fs[0], draai = ((i*37)%9) - 4, over = overgangen[stijl++ % overgangen.length];
      html = `${d.kop ? `<div class="col-kop">📍 ${d.s ? `${d.s.n ? d.s.n + '. ' : '🎄 '}${esc(d.s.name)}` : 'Onderweg'}</div>` : ''}<figure class="polaroid ${over}" style="--draai:${draai}deg">
          <div class="pol-foto"><img src="${G.urls.get(f.pad)}" alt=""></div>
          <figcaption>${avatarVan(G.leden.find(l => l.id === f.user_id))} ${esc(naamVan(f.user_id))}${fotoK(f) != null ? ` · ${esc(fotoPlek(f))}` : ''}</figcaption>
        </figure>`;
    }
    else html = `<div class="dia-einde">
        <div class="kicker">Eindstand</div><h2>Proost, Hagenees!</h2>
        <div class="podium">${[1,0,2].map(k => { const l = d.top[k]; if (!l) return '<div class="trede leeg"></div>';
          return `<div class="trede plek${k+1}" style="animation-delay:${0.4 + (2-k)*0.5}s">
            <img src="img/fase${fase(totaalVan(l))}.webp" alt=""><div class="pod-naam">${avatarVan(l)} ${esc(l.naam)}</div>
            <div class="blok"><b>${['🥇','🥈','🥉'][k]}</b><span>${scoreVan(l)} pnt</span></div></div>`; }).join('')}</div>
        <p class="tot-volgend">Tot volgend jaâh! 🎄</p></div>`;
    el.querySelector('.dia-podium').innerHTML = `<div class="dia-dia dia-${d.soort}">${html}</div>${d.soort==='einde' ? confetti() : ''}`;
    el.querySelector('.dia-teller').textContent = `${i+1} / ${dias.length}`;
    el.querySelector('.dia-voortgang i').style.width = ((i+1)/dias.length*100) + '%';
    clearTimeout(timer);
    if (!pauze && i < dias.length-1) timer = setTimeout(() => { i++; toon(); }, d.duur * 1000);
  };
  const confetti = () => `<div class="dia-confetti">${Array.from({length:60},(_,k) => `<i style="left:${(k*17)%100}%;background:${['#ffd200','#009b48','#d8342b','#fff'][k%4]};animation-delay:${(k%12)*0.12}s;--x:${(k%7-3)*30}px"></i>`).join('')}</div>`;
  el.innerHTML = `<div class="dia-sneeuw" aria-hidden="true">${sneeuw}</div><div class="dia-podium"></div>
    <div class="dia-voortgang"><i></i></div>
    <div class="dia-balk"><button data-a="terug" aria-label="Vorige">‹</button><button data-a="pauze" aria-label="Pauze">⏸</button><button data-a="verder" aria-label="Volgende">›</button>
      <button data-a="muziek" aria-label="Muziek aan of uit">🔊</button>
      <span class="dia-teller"></span><button data-a="kies" aria-label="Foto's kiezen">🎞️</button><button data-a="video" class="dia-video" aria-label="Exporteer als video">⬇ Video</button><button data-a="dicht" aria-label="Sluiten">✕</button></div>`;
  el.hidden = false;
  const knopMuziek = el.querySelector('[data-a=muziek]');
  const sluit = () => { clearTimeout(timer); LIED.stop(); el.hidden = true; document.removeEventListener('keydown', toetsen); document.exitFullscreen?.().catch(()=>{}); };
  const toetsen = e => { if (e.key === 'ArrowRight'){ i = Math.min(dias.length-1,i+1); toon(); } else if (e.key === 'ArrowLeft'){ i = Math.max(0,i-1); toon(); } else if (e.key === 'Escape') sluit(); };
  document.addEventListener('keydown', toetsen);
  el.querySelector('[data-a=terug]').onclick = () => { i = Math.max(0,i-1); toon(); };
  el.querySelector('[data-a=verder]').onclick = () => { i = Math.min(dias.length-1,i+1); toon(); };
  el.querySelector('[data-a=pauze]').onclick = e => { pauze = !pauze; e.currentTarget.textContent = pauze ? '▶' : '⏸'; toon(); };
  knopMuziek.onclick = () => { if (LIED.aan){ LIED.stop(); knopMuziek.textContent = '🔇'; } else { LIED.start(); knopMuziek.textContent = '🔊'; } };
  el.querySelector('[data-a=dicht]').onclick = sluit;
  el.querySelector('[data-a=kies]').onclick = () => { sluit(); diaKiezen(); };
  el.querySelector('[data-a=video]').onclick = () => { sluit(); maakVideo(); };
  el.requestFullscreen?.().catch(()=>{});
  LIED.start(); if (!LIED.aan) knopMuziek.textContent = '🔇';
  toon();
}

start();

/* ---------- diavoorstelling: foto's kiezen en als video exporteren ---------- */
const DIA_UIT = '12pubs-dia-uit';
const diaUit = () => { try { return new Set(JSON.parse(localStorage.getItem(DIA_UIT) || '[]')); } catch(e) { return new Set(); } };
const diaFotos = () => { const uit = diaUit(); return [...G.fotos].filter(f => !uit.has(f.id))
  .sort((a,b) => fotoVolg(a) - fotoVolg(b) || new Date(a.gemaakt) - new Date(b.gemaakt)); };

function diaKiezen(){
  const el = $g('collage'); const uit = diaUit();
  const volg = [...G.fotos].sort((a,b) => fotoVolg(a) - fotoVolg(b) || new Date(a.gemaakt) - new Date(b.gemaakt));
  const teken = () => {
    const gekozen = volg.filter(f => !uit.has(f.id)), aan = gekozen.length;
    const plan = gekozen.length ? diaPlan(gekozen) : [];
    const inBeeld = new Set(plan.flatMap(d => d.fs || []).map(f => f.id));
    const sec = Math.round(plan.reduce((t, d) => t + d.duur, 0));
    const valtWeg = aan - inBeeld.size;
    el.innerHTML = `<div class="collage-kop"><div><div class="kicker">Diavoorstelling</div><h2>🎞️ Kies je foto's</h2>
        <p class="dk-uitleg">Tik op een foto om hem erin of eruit te halen. <b>${aan} van ${volg.length}</b> gekozen${aan ? ` · show en video duren <b>${sec} sec</b>` : ''}.${valtWeg > 0 ? `<br>⏱ Max 1 minuut: <b>${valtWeg}</b> gekozen foto's passen er niet in (grijs gestreept). Haal er een paar uit om zelf te bepalen welke.` : ''}</p></div>
      <div class="collage-knoppen"><button class="btn lijn klein" data-dk="alles">${aan === volg.length ? '○ Alles uit' : '● Alles aan'}</button>
        <button class="btn geel klein" data-dk="speel" ${aan ? '' : 'disabled'}>▶ Afspelen</button>
        <button class="btn groen klein" data-dk="video" ${aan ? '' : 'disabled'}>⬇ Maak video</button>
        <button class="btn lijn klein" data-dk="dicht">✕ Klaar</button></div></div>
      <div class="dk-grid">${volg.map(f => `<button class="dk-foto${uit.has(f.id) ? ' uit' : inBeeld.has(f.id) ? '' : ' past-niet'}" data-id="${f.id}" aria-pressed="${!uit.has(f.id)}">
        <img src="${G.urls.get(f.pad) || ''}" alt="" loading="lazy"><i>${uit.has(f.id) ? '✕' : inBeeld.has(f.id) ? '✓' : '⏱'}</i>
        <span>${f.kroeg ? f.kroeg + '. ' + esc(kroegNaam(f.kroeg)) : esc(plekNaam(f.kroeg))} · ${esc(naamVan(f.user_id))}</span></button>`).join('')}</div>`;
    el.querySelectorAll('.dk-foto').forEach(b => b.onclick = () => { const id = isNaN(+b.dataset.id) ? b.dataset.id : +b.dataset.id; uit.has(id) ? uit.delete(id) : uit.add(id); bewaar(); teken(); });
    el.querySelector('[data-dk=alles]').onclick = () => { if (aan === volg.length) volg.forEach(f => uit.add(f.id)); else uit.clear(); bewaar(); teken(); };
    el.querySelector('[data-dk=speel]').onclick = () => { el.hidden = true; dia(); };
    el.querySelector('[data-dk=video]').onclick = () => maakVideo();
    el.querySelector('[data-dk=dicht]').onclick = () => { el.hidden = true; };
  };
  const bewaar = () => { try { localStorage.setItem(DIA_UIT, JSON.stringify([...uit])); } catch(e) {} };
  teken(); el.hidden = false; el.scrollTop = 0;
}

async function maakVideo(){
  // geluid meteen bij de tik klaarzetten: telefoons staan geluid alleen toe direct na een tik
  let ac = null, audio = null;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    audio = new Audio(); audio.crossOrigin = 'anonymous'; audio.preload = 'auto'; audio.src = 'muziek/dia.mp3';
    audio.muted = true; audio.play().then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; }).catch(() => {});
    ac.resume && ac.resume();
  } catch(e) {}
  try { await maakVideoEcht(ac, audio); }
  catch(e){
    console.error(e);
    document.querySelector('.video-bezig')?.remove();
    toast('Video maken lukte niet: ' + (e && e.message ? e.message : e));
    try { audio && audio.pause(); ac && ac.close(); } catch(x) {}
  }
}
async function maakVideoEcht(ac, audio){
  const fotos = diaFotos(); if (!fotos.length) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream){ toast('Video maken kan niet in deze browser. Probeer Chrome.'); return; }
  const W = 1080, H = 1920, FPS = 30;
  const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';

  // voortgang tonen
  const ov = document.createElement('div'); ov.className = 'video-bezig';
  ov.innerHTML = `<div class="vb-binnen"><div class="kicker">Video maken</div><h2>🎬 Even geduld…</h2>
    <p>De diavoorstelling wordt opgenomen. Laat dit scherm open staan.</p><div class="dia-voortgang vb-balk"><i></i></div><p class="vb-tijd"></p>
    <button class="btn lijn klein" data-vb="stop">Annuleren</button></div>`;
  document.body.appendChild(ov);
  let gestopt = false; ov.querySelector('[data-vb=stop]').onclick = () => { gestopt = true; };

  const laad = src => new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  const dias = diaPlan(fotos);
  const nodig = [...new Set(dias.flatMap(d => d.fs || []))];
  const [beelden, mascotte] = await Promise.all([Promise.all(nodig.map(f => laad(G.urls.get(f.pad)))), laad('img/fase4.webp')]);
  const beeldVan = new Map(nodig.map((f, k) => [f.id, beelden[k]]));
  await document.fonts?.ready;

  // de dia's op een rij, met duur in seconden
  dias[dias.length-1].top = [...G.leden].sort(opScore).slice(0,3);
  dias.forEach((d, i) => { if (d.fs){ d.ims = d.fs.map(f => beeldVan.get(f.id)); d.f = d.fs[0]; d.im = d.ims[0]; d.draai = (((i*37)%9)-4) * Math.PI/180; } });
  let t0 = 0; dias.forEach(d => { d.start = t0; t0 += d.duur; }); const TOTAAL = t0;

  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  if (!x.roundRect) x.roundRect = function(rx, ry, rw, rh){ this.rect(rx, ry, rw, rh); };
  const F = (w, s) => `${w} ${s}px "Bricolage Grotesque", system-ui, sans-serif`;
  const groen = () => { const g = x.createLinearGradient(0,0,0,H); g.addColorStop(0,'#0d5a33'); g.addColorStop(1,'#03170c'); x.fillStyle = g; x.fillRect(0,0,W,H); };
  const sneeuw = t => { x.fillStyle = 'rgba(255,255,255,.75)'; for (let k = 0; k < 60; k++){ const sx = (k*173 % W) + Math.sin(t + k) * 20, sy = ((k*311) + t*(60 + k%5*25)) % H; x.beginPath(); x.arc(sx, sy, 2 + k%4, 0, 7); x.fill(); } };
  const tekst = (s, y, font, kleur, max = W - 120) => { x.font = font; x.fillStyle = kleur; x.textAlign = 'center'; let t = s; while (x.measureText(t).width > max && t.length > 4) t = t.slice(0,-2); x.fillText(t === s ? s : t + '…', W/2, y); };
  const cover = (im, dx, dy, dw, dh, zoom = 1) => { const r = Math.max(dw/im.width, dh/im.height) * zoom, sw = dw/r, sh = dh/r; x.drawImage(im, (im.width-sw)/2, (im.height-sh)/2, sw, sh, dx, dy, dw, dh); };

  const kroegKop = d => {
    const naam = d.s ? `${d.s.n ? d.s.n + '. ' : ''}${d.s.name}` : 'Onderweg';
    x.font = F(800, 54); let n = naam; while (x.measureText(n).width > W - 260) n = n.slice(0,-1);
    const bw = x.measureText(n).width + 120;
    x.fillStyle = '#ffd200'; x.strokeStyle = '#009b48'; x.lineWidth = 10; x.beginPath(); x.roundRect(W/2 - bw/2, 140, bw, 100, 50); x.fill(); x.stroke();
    x.fillStyle = '#06331d'; x.textAlign = 'center'; x.fillText(n, W/2, 208);
  };
  const tekenDia = (d, p, t) => {       // p = 0..1 binnen de dia
    if (d.soort === 'titel'){
      groen(); sneeuw(t);
      tekst('TERUGBLIK · GROEP ' + G.ik.groep, 560, F(800, 40), '#ffd200');
      const s = Math.min(1, p * 3); x.save(); x.translate(W/2, 760); x.scale(.6 + .4*s, .6 + .4*s);
      x.font = F(800, 230); x.textAlign = 'center'; x.fillStyle = '#009b48'; x.fillText('12 PUBS', 0, 16); x.fillStyle = '#ffd200'; x.fillText('12 PUBS', 0, 0); x.restore();
      tekst('Foute Kersttrui Tocht · Den Haag', 880, F(700, 50), '#ffffff');
      tekst('19 december 2026', 950, F(700, 50), '#cfe8d9');
      if (mascotte){ const h = 620, w = h * mascotte.width / mascotte.height; x.save(); x.translate(W/2, 1680); x.rotate(Math.sin(t*5) * .06); x.drawImage(mascotte, -w/2, -h, w, h); x.restore(); }
    } else if (d.soort === 'kroeg'){
      groen(); sneeuw(t);
      const s = Math.min(1, p * 4), y = 760 + (1 - s) * -400;
      x.save(); x.translate(W/2, y); x.rotate(Math.sin(p * 9) * .04 * (1 - p));
      x.fillStyle = '#06331d'; x.fillRect(-8, -460, 16, 460);
      x.fillStyle = '#ffd200'; x.strokeStyle = '#009b48'; x.lineWidth = 18; const bw = 820, bh = 560;
      x.beginPath(); x.roundRect(-bw/2, 0, bw, bh, 40); x.fill(); x.stroke();
      x.fillStyle = '#009b48'; x.beginPath(); x.roundRect(-bw/2 + 40, 40, 120, 80, 14); x.fill();
      x.fillStyle = '#fff'; x.font = F(800, 52); x.textAlign = 'center'; x.fillText('12', -bw/2 + 100, 98);
      x.fillStyle = '#06331d'; x.textAlign = 'left'; x.font = F(800, 44); x.fillText('Kroegenlijn', -bw/2 + 185, 96);
      x.textAlign = 'center'; x.font = F(700, 38); x.fillText('VOLGENDE HALTE', 0, 190);
      x.font = F(800, 150); x.fillText(d.s ? (d.s.n ? String(d.s.n) : '🎄') : '🚶', 0, 350);
      x.font = F(800, 64); let n = d.s ? d.s.name : 'Onderweg'; while (x.measureText(n).width > bw - 80) n = n.slice(0,-1); x.fillText(n, 0, 440);
      x.font = F(600, 36); x.fillText(d.s ? `${d.s.time ? d.s.time + ' uur · ' : ''}${d.s.address}` : 'Tussen de kroegen door', 0, 500);
      x.restore();
    } else if (d.soort === 'foto' && d.fs.length > 1){
      groen(); sneeuw(t);
      kroegKop(d);
      const n = d.fs.length, cols = 2, rows = Math.ceil(n / cols), gap = 50;
      const cw = (W - 120 - gap) / cols, ch = Math.min(cw + 90, (H - 520 - gap * (rows - 1)) / rows), T = Math.min(cw - 40, ch - 110);
      d.fs.forEach((f, k) => {
        const in_ = Math.max(0, Math.min(1, p * 6 - k * .35)); if (!in_) return;
        const rij = Math.floor(k / cols), kol = k % cols, inRij = Math.min(cols, n - rij * cols);
        const y0 = Math.max(300, (H - rows * ch - (rows - 1) * gap) / 2 + 60);
        const cx = W/2 + (kol - (inRij - 1) / 2) * (cw + gap), cy = y0 + rij * (ch + gap) + ch / 2;
        x.save(); x.translate(cx, cy + (1 - in_) * 200); x.rotate(((k*37 % 9) - 4) * Math.PI / 180 * in_ + (1 - in_) * .4); x.globalAlpha = in_;
        x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 30; x.shadowOffsetY = 12;
        x.fillStyle = '#fffdf5'; x.fillRect(-T/2 - 20, -T/2 - 20 - 30, T + 40, T + 110); x.shadowColor = 'transparent';
        const im = d.ims[k]; if (im){ x.save(); x.beginPath(); x.rect(-T/2, -T/2 - 30, T, T); x.clip(); cover(im, -T/2, -T/2 - 30, T, T, 1 + p * .06); x.restore(); }
        x.fillStyle = '#062b17'; x.font = F(800, 34); x.textAlign = 'center'; let cap = naamVan(f.user_id); while (x.measureText(cap).width > T) cap = cap.slice(0,-1);
        x.fillText(cap, 0, T/2 + 30); x.restore();
      });
    } else if (d.soort === 'foto'){
      x.fillStyle = '#03170c'; x.fillRect(0,0,W,H);
      if (d.im){ x.save(); x.globalAlpha = .35; x.filter = 'blur(30px)'; cover(d.im, -60, -60, W+120, H+120, 1.1); x.restore(); }
      const in_ = Math.min(1, p * 5), T = 860;
      x.save(); x.translate(W/2, 860 + (1 - in_) * 300); x.rotate(d.draai * in_ + (1 - in_) * .3);
      x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 50; x.shadowOffsetY = 20;
      x.fillStyle = '#fffdf5'; x.fillRect(-T/2 - 36, -T/2 - 36, T + 72, T + 200); x.shadowColor = 'transparent';
      if (d.im){ x.save(); x.beginPath(); x.rect(-T/2, -T/2, T, T); x.clip(); cover(d.im, -T/2, -T/2, T, T, 1 + p * .08); x.restore(); }
      x.fillStyle = '#062b17'; x.font = F(800, 48); x.textAlign = 'center';
      let cap = naamVan(d.f.user_id) + (fotoK(d.f) != null ? ' · ' + fotoPlek(d.f) : ''); while (x.measureText(cap).width > T) cap = cap.slice(0,-1);
      x.fillText(cap, 0, T/2 + 110);
      x.restore();
      if (d.kop) kroegKop(d);
    } else {
      groen(); sneeuw(t);
      tekst('EINDSTAND', 380, F(800, 44), '#ffd200');
      tekst('Proost, Hagenees!', 500, F(800, 96), '#ffffff');
      const plek = [[1, -330, 260], [0, 0, 380], [2, 330, 180]];
      plek.forEach(([k, dx, hoogte], j) => {
        const l = d.top[k]; if (!l) return;
        const s = Math.max(0, Math.min(1, p * 3 - j * .4)), hh = hoogte * s, y = 1500;
        x.fillStyle = ['#ffd200','#e9f3ec','#e8b800'][k]; x.fillRect(W/2 + dx - 140, y - hh, 280, hh);
        if (s > .9){ x.fillStyle = '#06331d'; x.font = F(800, 90); x.textAlign = 'center'; x.fillText(['🥇','🥈','🥉'][k], W/2 + dx, y - hh + 110);
          x.fillStyle = '#fff'; x.font = F(800, 46); let n = l.naam; while (x.measureText(n).width > 300) n = n.slice(0,-1); x.fillText(n, W/2 + dx, y - hh - 30);
          x.fillStyle = '#06331d'; x.font = F(700, 38); x.fillText(scoreVan(l) + ' pnt', W/2 + dx, y - 30); }
      });
      tekst('Tot volgend jaâh! 🎄', 1700, F(800, 64), '#ffd200');
    }
  };

  // muziek erbij, alleen naar de opname (niet door de speaker)
  const stream = c.captureStream(FPS);
  try {
    if (!ac || !audio) throw new Error('geen geluid');
    if (audio.readyState < 3) await new Promise(ok => { audio.oncanplay = ok; audio.onerror = () => { audio.src = 'muziek/kerst.mp3'; audio.onerror = ok; }; setTimeout(ok, 4000); });
    if (ac.state === 'suspended') await ac.resume().catch(() => {});
    const bron = ac.createMediaElementSource(audio), gain = ac.createGain(), doel = ac.createMediaStreamDestination();
    bron.connect(gain); gain.connect(doel);
    gain.gain.setValueAtTime(.9, ac.currentTime); gain.gain.setValueAtTime(.9, ac.currentTime + TOTAAL - 2); gain.gain.linearRampToValueAtTime(0, ac.currentTime + TOTAAL);
    doel.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    await audio.play();
  } catch(e) { /* dan zonder muziek */ }

  const stukjes = [];
  let rec;
  try { rec = new MediaRecorder(stream, mime ? { mimeType:mime, videoBitsPerSecond:6e6 } : undefined); }
  catch(e) { rec = new MediaRecorder(stream); }
  rec.ondataavailable = e => e.data.size && stukjes.push(e.data);
  const klaar = new Promise(ok => rec.onstop = ok);
  rec.start(1000);
  const begin = performance.now();
  await new Promise(ok => {
    const stap = () => {
      const t = (performance.now() - begin) / 1000;
      if (gestopt || t >= TOTAAL) return ok();
      const i = dias.findIndex(d => t < d.start + d.duur), d = dias[i], p = (t - d.start) / d.duur;
      tekenDia(d, p, t);
      // zachte overgang naar de volgende dia
      const rest = d.start + d.duur - t;
      if (rest < .35 && dias[i+1]){ x.save(); x.globalAlpha = 1 - rest / .35; tekenDia(dias[i+1], 0, t); x.restore(); }
      ov.querySelector('.vb-balk i').style.width = (t / TOTAAL * 100) + '%';
      ov.querySelector('.vb-tijd').textContent = `${Math.floor(t)} van ${Math.ceil(TOTAAL)} seconden`;
      setTimeout(stap, 1000 / FPS);
    };
    stap();
  });
  rec.stop(); await klaar;
  try { audio && audio.pause(); ac && ac.close(); } catch(e) {}
  if (gestopt){ ov.remove(); return; }
  const blob = new Blob(stukjes, { type:(mime || 'video/webm').split(';')[0] });
  const bestand = new File([blob], `12pubs-diavoorstelling.${ext}`, { type:blob.type });
  const url = URL.createObjectURL(blob);
  ov.querySelector('.vb-binnen').innerHTML = `<div class="kicker">Klaar!</div><h2>🎬 Je video staat klaar</h2>
    <video src="${url}" controls playsinline class="vb-video"></video>
    <div class="vb-knoppen">${navigator.share ? '<button class="btn geel" data-vb="deel">📤 Delen of bewaren</button>' : ''}
      <a class="btn groen" href="${url}" download="${bestand.name}">⬇ Opslaan</a><button class="btn lijn" data-vb="dicht">Sluiten</button></div>
    <p class="vb-noot">${(blob.size/1e6).toFixed(1).replace('.',',')} MB · ${ext.toUpperCase()}${/iPhone|iPad/.test(navigator.userAgent) ? '<br>iPhone: kies Delen en dan "Bewaar video".' : ''}</p>`;
  ov.querySelector('[data-vb=dicht]').onclick = () => { ov.remove(); URL.revokeObjectURL(url); };
  const deel = ov.querySelector('[data-vb=deel]');
  if (deel) deel.onclick = async () => {
    try {
      if (navigator.canShare && !navigator.canShare({ files:[bestand] })) throw new Error('kan niet');
      await navigator.share({ files:[bestand], title:'12 Pubs diavoorstelling' });
    } catch(e) { if (e.name !== 'AbortError') toast('Delen lukte niet. Gebruik Opslaan.'); }
  };
  if (!stukjes.length || blob.size < 1000) throw new Error('de opname is leeg gebleven');
}
window.groepDiaKiezen = diaKiezen;
