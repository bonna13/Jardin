"use strict";
/* ---------- Outils ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const iso = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const jour = s => { const [a, m, j] = s.split("-").map(Number); return new Date(a, m - 1, j); };
const plusJours = (s, n) => { const d = jour(s); d.setDate(d.getDate() + n); return iso(d); };
const ecart = (a, b) => Math.round((jour(b) - jour(a)) / 864e5);
const dateFr = s => jour(s).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const nb = x => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 }).format(x);
const lire = s => { s = String(s ?? "").replace(/[\s\u202f\u00a0]/g, "").replace(",", "."); if (!s) return null; const x = Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };
const rond = x => Math.round(x * 1e6) / 1e6;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pl = (n, m) => nb(n) + " " + m + (n >= 2 ? "s" : "");
const tri = (a, b) => b.date.localeCompare(a.date) || (b.cree || 0) - (a.cree || 0);
const GENRES = { observation: "Observation", arrosage: "Arrosage", taille: "Taille", plantation: "Semis ou plantation", fertilisation: "Engrais", traitement: "Traitement", entretien: "Entretien", recolte: "Récolte" };
const GENRE_CAT = { trait: "traitement", taille: "taille", plant: "plantation", soin: "entretien", surv: "observation", recolte: "recolte" };
const UNITES = ["g", "kg", "ml", "L", "unité"];

/* ---------- Stockage dans le téléphone ---------- */
let base, E;
const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
function ouvrir() {
  const r = indexedDB.open("mon-jardin", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("etat"); r.result.createObjectStore("photos"); };
  return req(r);
}
function ecrire(magasins, f) {
  return new Promise((ok, ko) => { const t = base.transaction(magasins, "readwrite"); f(t); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error); });
}
async function sauver() {
  try { await ecrire(["etat"], t => t.objectStore("etat").put(E, "jardin")); planifier(); return true; }
  catch (e) { toast("Enregistrement impossible : la mémoire du téléphone est peut-être pleine."); return false; }
}
const lirePhoto = id => req(base.transaction("photos").objectStore("photos").get(id));
const enBlob = p => new Blob([p.data], { type: p.type });
function reduire(fichier) {
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(fichier), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(async b => b ? ok({ data: await b.arrayBuffer(), type: "image/jpeg" }) : ko(new Error("image")), "image/jpeg", .82);
    };
    im.onerror = () => { URL.revokeObjectURL(u); ko(new Error("image")); };
    im.src = u;
  });
}

/* ---------- Accès aux données ---------- */
const zone = id => E.zones.find(z => z.id === id), plante = id => E.plantes.find(p => p.id === id), produit = id => E.produits.find(p => p.id === id);
const plantesDe = z => E.plantes.filter(p => p.zone === z && !p.archive);
const entreesPlante = id => E.entrees.filter(e => e.plantes.includes(id)).sort(tri);
const entreesZone = id => E.entrees.filter(e => e.zone === id || e.plantes.some(p => plante(p)?.zone === id)).sort(tri);
const nomP = p => p.nom + (p.variete && p.variete !== p.nom ? " " + p.variete : "");
function nomsCibles(e) {
  const ps = e.plantes.map(plante).filter(Boolean);
  if (!ps.length) return zone(e.zone)?.nom || "Jardin";
  const zs = [...new Set(ps.map(p => p.zone))];
  if (zs.length === 1 && ps.length > 2 && ps.length >= plantesDe(zs[0]).length) return zone(zs[0]).nom;
  if (zs.length === 1 && ps.length > 3) return zone(zs[0]).nom + " (" + ps.length + " plantes)";
  return ps.map(nomP).join(", ");
}
function ciblesRegle(r) {
  if (r.cible.startsWith("zone:")) return { zones: E.zones.filter(z => z.type === r.cible.slice(5)), plantes: [] };
  return { zones: [], plantes: E.plantes.filter(p => p.espece === r.cible && !p.archive) };
}
const active = r => { const c = ciblesRegle(r); return c.zones.length + c.plantes.length > 0; };
/* Une tâche étalée sur plusieurs mois (même à cheval sur deux années) se coche une seule fois. */
function cle(r, an, m) {
  let a = an, x = m, n = 0;
  while (n++ < 11) { const p = x === 1 ? 12 : x - 1; if (!r.mois.includes(p)) break; if (x === 1) a--; x = p; }
  return r.id + "@" + a + "-" + x;
}
const passages = () => E.entrees.filter(e => e.prochain && !e.suite).sort((a, b) => a.prochain.localeCompare(b.prochain));

/* ---------- Morceaux d'interface ---------- */
let minuterie;
function toast(t, action, f) {
  const b = $("#toast"); b.innerHTML = `<span>${h(t)}</span>${action ? `<button>${h(action)}</button>` : ""}`; b.className = "on";
  if (action) $("button", b).onclick = () => { b.className = ""; f(); };
  clearTimeout(minuterie); minuterie = setTimeout(() => b.className = "", action ? 7000 : 4000);
}
const source = r => { const s = SRC[r.src]; return !s ? "Repère courant de jardinage, à ajuster selon ton terrain." : s[1] ? `Source : <a href="${h(s[1])}" target="_blank" rel="noopener">${h(s[0])}</a>` : "Source : " + h(s[0]); };
function vueRegle(r, an, m, avecCible = true) {
  const c = ciblesRegle(r), k = cle(r, an, m), ok = !!E.faites[k];
  const cible = c.zones.length ? c.zones.map(z => z.nom).join(", ") : r.cible === "myrtillier" ? pl(c.plantes.length, "myrtillier") : c.plantes.map(nomP).join(", ");
  return `<div class="tache ${ok ? "ok" : ""} ${r.continu ? "sans" : ""}">${r.continu ? "" : `<label><input type="checkbox" data-a="cocher" data-r="${r.id}" data-k="${k}" ${ok ? "checked" : ""} aria-label="${h(r.titre)}"></label>`}
  <details><summary><b>${h(r.titre)}</b><span class="g"><span class="cat ${r.cat}">${CATS[r.cat]}</span>${avecCible ? " · " + h(cible) : ""}</span></summary><div>${r.detail ? `<p>${h(r.detail)}</p>` : ""}<p class="g">${source(r)}</p>${r.continu ? `<button class="lien" data-a="noterRegle" data-r="${r.id}">Noter dans le journal</button>` : ""}</div></details></div>`;
}
function vueEntree(e, cible = true) {
  const p = produit(e.produit);
  const bouts = [p && p.nom + (e.quantite != null ? " : " + nb(e.quantite) + " " + e.unite : ""), e.recolte != null && nb(e.recolte) + " kg récoltés"].filter(Boolean);
  const ph = E.photos.filter(x => x.entree === e.id);
  return `<li><div class="tete"><h3>${h(e.titre || GENRES[e.genre])}</h3><button class="lien" data-a="editerEntree" data-id="${e.id}" aria-label="Modifier cette note">Modifier</button></div>
  <time datetime="${e.date}">${dateFr(e.date)}</time>${cible ? `<span class="g"> · ${h(nomsCibles(e))}</span>` : ""}
  ${bouts.map(b => `<p>${h(b)}</p>`).join("")}${e.note ? `<p class="pre">${h(e.note)}</p>` : ""}${e.prochain && !e.suite ? `<p class="g">Prochain passage : ${dateFr(e.prochain)}</p>` : ""}${vuePhotos(ph)}</li>`;
}
const vuePhotos = l => l.length ? `<div class="ph">${l.map(x => `<button data-a="photo" data-id="${x.id}" aria-label="Photo du ${dateFr(x.date)}"><img data-ph="${x.id}" alt=""></button>`).join("")}</div>` : "";
const fil = (l, cible) => l.length ? `<ul class="fil bloc">${l.map(e => vueEntree(e, cible)).join("")}</ul>` : `<div class="bloc"><p class="vide">Rien de noté pour l'instant. Touche « Noter » après ta prochaine intervention.</p></div>`;
function vuePassages(l) {
  const auj = iso();
  return `<div class="bloc">${l.map(e => { const n = ecart(auj, e.prochain), p = produit(e.produit);
    return `<div class="ligne passage"><div class="c"><b>${h(p?.nom || e.titre || GENRES[e.genre])}</b><small>${h(nomsCibles(e))}</small><small>${n < 0 ? `<span class="cat recolte">En retard de ${pl(-n, "jour")}</span>` : n === 0 ? "Aujourd'hui" : "Dans " + pl(n, "jour")}, ${dateFr(e.prochain)}</small></div><button class="btn" data-a="refaire" data-id="${e.id}">Noter le passage</button><button class="lien" data-a="clore" data-id="${e.id}">Annuler</button></div>`; }).join("")}</div>`;
}
function vueTachesPerso(l) {
  return l.map(t => `<div class="tache ${t.faite ? "ok" : ""}"><label><input type="checkbox" data-a="cocherPerso" data-id="${t.id}" ${t.faite ? "checked" : ""} aria-label="${h(t.titre)}"></label><details><summary><b>${h(t.titre)}</b><span class="g">${dateFr(t.date)}${!t.faite && t.date < iso() ? ` · <span class="cat recolte">en retard</span>` : ""}${plante(t.plante) ? " · " + h(nomP(plante(t.plante))) : ""}</span></summary><div><button class="lien" data-a="editerTache" data-id="${t.id}">Modifier</button></div></details></div>`).join("");
}
function vueAnnee(espece) {
  const rs = REGLES.filter(r => r.cible === espece); if (!rs.length) return "";
  const m = new Date().getMonth() + 1, cats = Object.keys(CATS).filter(c => rs.some(r => r.cat === c));
  const desc = cats.map(c => CATS[c] + " : " + MOIS.filter((_, i) => rs.some(r => r.cat === c && r.mois.includes(i + 1))).join(", ")).join(". ");
  return `<div class="annee" role="img" aria-label="${h(desc)}"><div class="m">${MOIS.map((x, i) => i + 1 === m ? `<b>${x[0].toUpperCase()}</b>` : `<span>${x[0].toUpperCase()}</span>`).join("")}</div>
  ${cats.map(c => `<div class="l">${MOIS.map((_, i) => `<i class="${rs.some(r => r.cat === c && r.mois.includes(i + 1)) ? c : ""}"></i>`).join("")}</div>`).join("")}<div class="leg">${cats.map(c => `<span class="cat ${c}">${CATS[c]}</span>`).join("")}</div></div>`;
}

const vueFiche = espece => !FICHES[espece] ? "" : `<h2>Repères ${h(ESPECES[espece].toLowerCase())}</h2><div class="bloc fiche">${FICHES[espece].map(([t, l]) => `<details><summary><b>${h(t)}</b></summary><ul>${l.map(x => `<li>${h(x)}</li>`).join("")}</ul></details>`).join("")}</div>`;

/* ---------- Écrans ---------- */
let moisVu = null;
function ecranAccueil() {
  const auj = new Date(), mr = auj.getMonth() + 1, m = moisVu ?? mr, an = auj.getFullYear() + (m < mr ? 1 : 0);
  const rs = REGLES.filter(r => r.mois.includes(m) && active(r)), une = rs.filter(r => !r.continu).sort((a, b) => (b.cat === "trait") - (a.cat === "trait")), cont = rs.filter(r => r.continu);
  const reste = une.filter(r => !E.faites[cle(r, an, m)]), fait = une.filter(r => E.faites[cle(r, an, m)]);
  const prefixe = an + "-" + String(m).padStart(2, "0");
  const perso = E.taches.filter(t => m === mr ? (t.date.startsWith(prefixe) || (!t.faite && t.date < iso())) : t.date.startsWith(prefixe)).sort((a, b) => a.date.localeCompare(b.date));
  const pass = m === mr ? passages().filter(e => ecart(iso(), e.prochain) <= 14) : passages().filter(e => e.prochain.startsWith(prefixe));
  const n = reste.length + perso.filter(t => !t.faite).length;
  const aSauver = !G && E.entrees.length && (!E.sauvegarde || ecart(E.sauvegarde, iso()) >= 30);
  if (!E.zones.length) return `<h1>Mon jardin</h1><p>Le jardin est vide sur cet appareil.</p><div class="rang"><button class="btn p" data-a="connecter">Relier au jardin existant</button><button class="btn" data-a="nouvelleZone">Créer ma première zone</button></div><p class="g">Installe d'abord l'appli sur l'écran d'accueil : dans Safari, bouton Partager, puis « Sur l'écran d'accueil ».</p>`;
  return `<h1>${cap(MOIS[m - 1])} ${an}</h1><p class="g">${n ? pl(n, "tâche") + " à faire" : "Tout est fait pour ce mois"}</p>
  <div class="mois" role="group" aria-label="Choisir un mois">${MOIS.map((x, i) => `<button data-a="mois" data-m="${i + 1}" class="${i + 1 === m ? "on" : ""} ${i + 1 === mr ? "nu" : ""}" aria-label="${x}" aria-pressed="${i + 1 === m}">${x[0].toUpperCase()}</button>`).join("")}</div>
  ${G ? `<div class="avis" ${etatSync === "cle" || etatSync === "acces" ? "" : "hidden"}><span data-statut>${h(texteStatut())}</span></div>` : ""}
  ${aSauver ? `<div class="avis">${E.sauvegarde ? "Dernière sauvegarde le " + dateFr(E.sauvegarde) + "." : "Ton journal n'a pas encore de sauvegarde."} <a href="#/reglages">Sauvegarder</a></div>` : ""}
  ${pass.length ? `<h2>Passages à refaire</h2>${vuePassages(pass)}` : ""}
  <h2>À faire</h2><div class="bloc">${vueTachesPerso(perso.filter(t => !t.faite))}${reste.map(r => vueRegle(r, an, m)).join("")}${n ? "" : `<p class="vide">Rien en attente.</p>`}</div>
  <button class="lien" data-a="nouvelleTache">Ajouter une tâche</button>
  ${cont.length ? `<h2>Tout au long du mois</h2><div class="bloc">${cont.map(r => vueRegle(r, an, m)).join("")}</div>` : ""}
  ${fait.length + perso.filter(t => t.faite).length ? `<h2>Fait</h2><div class="bloc">${vueTachesPerso(perso.filter(t => t.faite))}${fait.map(r => vueRegle(r, an, m)).join("")}</div>` : ""}`;
}
const lignePlante = p => { const e = entreesPlante(p.id)[0]; return `<a class="ligne fl" href="#/plante/${p.id}"><span class="c"><b>${h(nomP(p))}</b><small>${e ? h(e.titre || GENRES[e.genre]) + ", " + dateFr(e.date) : p.nom === ESPECES[p.espece] || p.nom === ESPECES[p.espece] + "s" ? "Aucune note" : h(ESPECES[p.espece])}</small></span>${p.nb != null && p.nb !== 1 ? `<span class="n">× ${nb(p.nb)}</span>` : ""}</a>`; };
function ecranJardin() {
  const arch = E.plantes.filter(p => p.archive);
  return `<div class="tete"><h1>Mon jardin</h1></div><p class="g">${pl(E.zones.length, "zone")}, ${pl(E.plantes.filter(p => !p.archive).length, "fiche")} de plantes</p>
  ${E.zones.map(z => `<h2><a href="#/zone/${z.id}">${h(z.nom)}</a></h2><div class="bloc">${plantesDe(z.id).map(lignePlante).join("") || `<p class="vide">Aucune plante.</p>`}</div>`).join("")}
  <div class="rang"><button class="btn" data-a="nouvellePlante">Ajouter une plante</button><button class="btn" data-a="nouvelleZone">Ajouter une zone</button></div>
  ${arch.length ? `<h2>Archivées</h2><div class="bloc">${arch.map(lignePlante).join("")}</div>` : ""}`;
}
function ecranZone(id) {
  const z = zone(id); if (!z) return ecranJardin();
  return `<a class="lien" href="#/jardin">Mon jardin</a><div class="tete"><h1>${h(z.nom)}</h1><button class="lien" data-a="editerZone" data-id="${id}">Modifier</button></div>
  <p class="g">${TYPES_ZONE[z.type]}${z.surface != null ? ", " + nb(z.surface) + " m²" : ""}</p>${z.note ? `<p class="pre">${h(z.note)}</p>` : ""}
  <div class="rang"><button class="btn p" data-a="noter" data-zone="${id}">Noter</button>${boutonPhoto(`data-zone="${id}"`)}<button class="btn" data-a="demander" data-zone="${id}">Demander à Claude</button></div>
  <h2>Plantes</h2><div class="bloc">${plantesDe(id).map(lignePlante).join("") || `<p class="vide">Aucune plante.</p>`}</div><button class="lien" data-a="nouvellePlante" data-zone="${id}">Ajouter une plante</button>
  ${[...new Set(plantesDe(id).map(p => p.espece))].map(vueFiche).join("")}<h2>Vie de la zone</h2>${fil(entreesZone(id), true)}`;
}
function ecranPlante(id) {
  const p = plante(id); if (!p) return ecranJardin();
  const d = new Date(), m = d.getMonth() + 1, rs = REGLES.filter(r => r.cible === p.espece && r.mois.includes(m));
  const infos = [ESPECES[p.espece], p.nb != null ? pl(p.nb, "pied") : "nombre de pieds à préciser", p.plante && "planté le " + dateFr(p.plante)].filter(Boolean).join(", ");
  const l = entreesPlante(id), rec = l.filter(e => e.recolte != null && e.plantes.length === 1);
  const parAn = {}; rec.forEach(e => parAn[e.date.slice(0, 4)] = rond((parAn[e.date.slice(0, 4)] || 0) + e.recolte));
  return `<a class="lien" href="#/zone/${p.zone}">${h(zone(p.zone)?.nom)}</a><div class="tete"><h1>${h(nomP(p))}</h1><button class="lien" data-a="editerPlante" data-id="${id}">Modifier</button></div>
  <p class="g">${h(infos)}${p.archive ? ", archivée" : ""}</p>${p.note ? `<p class="pre">${h(p.note)}</p>` : ""}
  ${Object.entries(parAn).map(([a, k]) => `<p>Récolte ${a} : <b>${nb(k)} kg</b></p>`).join("")}
  <div class="rang"><button class="btn p" data-a="noter" data-plante="${id}">Noter</button>${boutonPhoto(`data-plante="${id}"`)}<button class="btn" data-a="demander" data-plante="${id}">Demander à Claude</button></div>
  ${vueAnnee(p.espece)}${rs.length && !p.archive ? `<h2>En ${MOIS[m - 1]}</h2><div class="bloc">${rs.map(r => vueRegle(r, d.getFullYear(), m, false)).join("")}</div>` : ""}
  ${p.archive ? "" : vueFiche(p.espece)}<h2>Vie de la plante</h2>${fil(l, false)}`;
}
function vueCalendrierSoins() {
  const d = new Date(), m = d.getMonth() + 1, an = d.getFullYear(), rs = REGLES.filter(r => r.cat === "trait" && active(r)), ici = rs.filter(r => r.mois.includes(m));
  const suite = [...Array(11)].map((_, i) => (m + i) % 12 + 1).map(x => [x, rs.filter(r => r.mois.includes(x))]).filter(x => x[1].length);
  return `<h2>À traiter en ${MOIS[m - 1]}</h2><div class="bloc">${ici.map(r => vueRegle(r, an, m)).join("") || `<p class="vide">Aucun traitement prévu ce mois-ci.</p>`}</div>
  ${suite.length ? `<details><summary><b class="cat plant">Voir les traitements des mois suivants</b></summary><div class="bloc">${suite.map(([x, l]) => `<div class="ligne"><div class="c"><b>${cap(MOIS[x - 1])}</b>${l.map(r => `<small>${h(r.titre)}</small>`).join("")}</div></div>`).join("")}</div></details>` : ""}`;
}
function ecranSoins() {
  const l = E.entrees.filter(e => e.genre === "traitement" || e.genre === "fertilisation").sort(tri), ps = passages();
  return `<h1>Traitements</h1><div class="rang"><button class="btn p" data-a="noter" data-genre="traitement">Noter un traitement</button></div>
  ${vueCalendrierSoins()}${ps.length ? `<h2>Prochains passages</h2>${vuePassages(ps)}` : ""}
  <h2>Mes produits</h2><div class="bloc">${E.produits.map(p => { const bas = p.stock != null && (p.stock <= 0 || (p.seuil != null && p.stock <= p.seuil));
    return `<button class="ligne" data-a="editerProduit" data-id="${p.id}"><span class="c"><b>${h(p.nom)}</b><small>${h(p.role)}</small>${bas ? `<small class="cat recolte">${p.stock < 0 ? "Stock à recompter" : "À racheter"}</small>` : ""}</span><span class="n">${p.stock == null ? "à compter" : nb(p.stock) + " " + h(p.unite)}</span></button>`; }).join("")}</div>
  <button class="lien" data-a="nouveauProduit">Ajouter un produit</button><p class="g">Au jardin, utilise des produits portant la mention EAJ, « emploi autorisé dans les jardins ». La dose est celle de la notice.</p>
  <h2>Historique</h2>${fil(l, true)}`;
}
function ecranReglages() {
  const inst = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return `<h1>Réglages</h1>
  ${inst ? "" : `<div class="avis"><b>Installe l'appli avant de la remplir.</b> iPhone, dans Safari : bouton Partager, puis « Sur l'écran d'accueil ». Android, dans Chrome : menu ⋮, puis « Ajouter à l'écran d'accueil ».</div>`}
  ${blocGithub()}<h2>Sauvegarde dans un fichier</h2>${G ? "" : "<p>Pour l'instant, tes données et tes photos sont seulement dans ce téléphone.</p>"}
  <p>Dernière sauvegarde : ${E.sauvegarde ? dateFr(E.sauvegarde) : "aucune"}</p>
  <div class="rang"><button class="btn p" data-a="exporter">Sauvegarder dans un fichier</button><button class="btn" data-a="choisirImport">Restaurer</button></div><input type="file" id="import" accept=".json,application/json" hidden>
  <p class="g">Enregistre le fichier dans iCloud Drive : si tu changes de téléphone ou supprimes l'appli, il te permettra de tout retrouver.</p>
  <h2>Contenu</h2><p>${pl(E.entrees.length, "note")}, ${pl(E.photos.length, "photo")}.</p>
  <h2>D'où viennent les conseils</h2><p>Chaque tâche indique sa source quand on l'ouvre. Celles sans source sont des repères courants. Les périodes varient avec la météo : observe d'abord ton jardin.</p>`;
}

/* ---------- Navigation ---------- */
const ICO = { accueil: '<path d="M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4"/>', jardin: '<path d="M12 21v-9M12 13c0-5-3-7-8-7 0 5 3 7 8 7zM12 11c0-4 3-6 8-6 0 4-3 6-8 6z"/>', soins: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>', reglages: '<path d="M12 3v12M8 11l4 4 4-4M4 17v3h16v-3"/>' };
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
let urls = [];
function rendre(haut) {
  const [, page = "accueil", id] = (location.hash || "#/accueil").split("/"), y = scrollY;
  const ouverts = haut ? [] : $$("#vue details[open] summary b").map(x => x.textContent);
  urls.forEach(URL.revokeObjectURL); urls = [];
  $("#vue").innerHTML = page === "jardin" ? ecranJardin() : page === "zone" ? ecranZone(id) : page === "plante" ? ecranPlante(id) : page === "soins" ? ecranSoins() : page === "reglages" ? ecranReglages() : ecranAccueil();
  $$("#vue details").forEach(d => { if (ouverts.includes($("summary b", d).textContent)) d.open = true; });
  const o = page === "zone" || page === "plante" ? "jardin" : page, lien = (k, t) => `<a href="#/${k}" ${o === k ? 'aria-current="page"' : ""}>${svg(k)}${t}</a>`;
  $("#nav").innerHTML = lien("accueil", "Ce mois") + lien("jardin", "Jardin") + `<button class="plus" data-a="noter" aria-label="Noter une intervention"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></button>` + lien("soins", "Traitements") + lien("reglages", "Réglages");
  scrollTo(0, haut ? 0 : y); chargerPhotos();
}
async function poserPhoto(im) {
  const p = await obtenirPhoto(im.dataset.ph); if (!im.isConnected) return;
  if (p) { const u = URL.createObjectURL(enBlob(p)); urls.push(u); im.src = u; } else im.alt = "Photo indisponible sans réseau";
}
const oeil = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { oeil.unobserve(x.target); poserPhoto(x.target); } }), { rootMargin: "200px" });
function chargerPhotos(r = document) { $$("img[data-ph]", r).forEach(im => { if (!im.src) oeil.observe(im); }); }
const F = $("#feuille");
F.addEventListener("close", () => { if (encore) { rendre(); planifier(300); } });
function feuille(html) { F.innerHTML = html; if (!F.open) F.showModal(); F.scrollTop = 0; }
const entete = t => `<div class="dt"><h2>${h(t)}</h2><button type="button" class="lien" data-a="fermer">Fermer</button></div>`;
const champ = (t, c, aide) => `<label class="ch"><span>${t}</span>${c}${aide ? `<small class="g">${aide}</small>` : ""}</label>`;
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${h(k)}" ${k === v ? "selected" : ""}>${h(t)}</option>`).join("");
const val = n => F.querySelector(`[name="${n}"]`)?.value.trim() ?? "";
const nombre = (n, t) => { const x = lire(val(n)); if (Number.isNaN(x)) { toast(t + " : écris un nombre, par exemple 2,5."); throw 0; } return x; };
const valN = x => x == null ? "" : String(x).replace(".", ",");
const pied = (id, a) => `<div class="rang"><button class="btn p">Enregistrer</button>${id ? `<button type="button" class="btn d" data-a="${a}" data-id="${id}">Supprimer</button>` : ""}</div>`;
const CAM = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
const boutonPhoto = d => `<label class="btn cam"><input type="file" accept="image/*" capture="environment" data-photo ${d}>${CAM}Prendre une photo</label>`;
let soumettre;
F.addEventListener("submit", async e => { e.preventDefault(); const b = $("button.p", F); if (b.disabled) return; b.disabled = true; try { await soumettre(); } catch (x) { if (x !== 0) { console.error(x); toast("Une erreur a empêché l'enregistrement."); } } if (b.isConnected) b.disabled = false; });

/* ---------- Journal ---------- */
function mouvement(e, sens) { const p = produit(e.produit); if (p && e.quantite != null && p.stock != null && p.unite === e.unite) p.stock = rond(p.stock + sens * e.quantite); }
function alertes(x) {
  const a = [], p = produit(x.produit); if (!p) return a;
  if (p.azote) {
    const autre = E.entrees.find(e => e.id !== x.id && e.produit !== p.id && produit(e.produit)?.azote && Math.abs(ecart(e.date, x.date)) <= 7 && e.plantes.some(i => x.plantes.includes(i)));
    if (autre) a.push(`${produit(autre.produit).nom} a été apporté le ${dateFr(autre.date)} sur une des plantes choisies. Deux engrais azotés la même semaine : risque d'excès d'azote.`);
    if ([10, 11, 12, 1, 2].includes(+x.date.slice(5, 7)) && x.plantes.some(i => plante(i)?.espece === "myrtillier")) a.push("Pas d'azote sur les myrtilliers avant le printemps : les jeunes pousses craignent le gel.");
  }
  return a;
}
function formEntree(e, options = {}) {
  const neuf = !e.id, z0 = e.zone || plante(e.plantes?.[0])?.zone || E.zones[0]?.id;
  if (!E.zones.length) return toast("Ajoute d'abord une zone dans l'onglet Jardin.");
  let nouvelles = [];
  feuille(`<form novalidate>${entete(neuf ? "Noter" : "Modifier la note")}
  <fieldset><legend>Quoi</legend><div class="puces">${Object.entries(GENRES).map(([k, t]) => `<label class="puce"><input type="radio" name="genre" value="${k}" ${k === (e.genre || "observation") ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>
  ${champ("Date", `<input type="date" name="date" value="${e.date || iso()}" required>`)}
  ${champ("Zone", `<select name="zone">${opts(Object.fromEntries(E.zones.map(z => [z.id, z.nom])), z0)}</select>`)}<fieldset id="qui"></fieldset>
  <div id="prod">${champ("Produit", `<select name="produit"><option value="">Aucun</option>${opts(Object.fromEntries(E.produits.map(p => [p.id, p.nom])), e.produit)}</select>`)}
  <div class="deux">${champ("Quantité totale", `<input name="quantite" inputmode="decimal" autocomplete="off" value="${valN(e.quantite)}">`)}${champ("Unité", `<select name="unite">${UNITES.map(u => `<option ${u === (e.unite || "g") ? "selected" : ""}>${u}</option>`).join("")}</select>`)}</div><p class="g" id="calc"></p><div id="alertes"></div></div>
  <div id="rec">${champ("Poids récolté, en kg", `<input name="recolte" inputmode="decimal" autocomplete="off" value="${valN(e.recolte)}">`)}</div>
  ${champ("Remarque", `<textarea name="note">${h(e.note)}</textarea>`)}
  <fieldset><legend>Photos</legend><div class="puces"><label class="puce btn-photo"><input type="file" name="prise" accept="image/*" capture="environment"><span>${CAM}Prendre une photo</span></label><label class="puce"><input type="file" name="photos" accept="image/*" multiple><span>Choisir une photo</span></label></div><div class="ph" id="apercu"></div></fieldset>
  ${champ("Prochain passage, si besoin", `<input type="date" name="prochain" value="${e.prochain || ""}">`)}<div class="puces">${[7, 14, 21, 28].map(n => `<button type="button" class="btn" data-dans="${n}">+ ${n} j</button>`).join("")}</div>
  ${pied(e.id, "supprimerEntree")}</form>`);
  const champF = n => F.querySelector(`[name="${n}"]`);
  const choisies = () => $$('[name="plante"]:checked', F).map(i => i.value);
  const qui = coches => { const l = E.plantes.filter(p => p.zone === val("zone") && (!p.archive || coches?.includes(p.id)));
    $("#qui", F).innerHTML = l.length ? `<legend>Plantes concernées</legend><div class="puces">${l.map(p => `<label class="puce"><input type="checkbox" name="plante" value="${p.id}" ${!coches || coches.includes(p.id) ? "checked" : ""}><span>${h(nomP(p))}</span></label>`).join("")}</div>` : ""; };
  const maj = () => {
    const g = $('[name="genre"]:checked', F).value; $("#prod", F).hidden = !["traitement", "fertilisation"].includes(g); $("#rec", F).hidden = g !== "recolte";
    const q = lire(val("quantite")), ps = choisies().map(plante), n = ps.every(p => p.nb != null) ? ps.reduce((s, p) => s + p.nb, 0) : 0, u = val("unite"), p = produit(val("produit"));
    const t = []; if (q > 0 && n > 1) t.push(`Soit ${nb(q / n)} ${u} par pied pour ${nb(n)} pieds.`);
    if (p) t.push(p.stock == null ? "Stock non renseigné : il ne sera pas déduit." : p.unite !== u ? `Stock suivi en ${p.unite} : il ne sera pas déduit.` : `En stock : ${nb(p.stock)} ${u}.`);
    if (p?.note) t.push(p.note);
    $("#calc", F).textContent = t.join(" ");
    $("#alertes", F).innerHTML = $("#prod", F).hidden || !val("date") ? "" : alertes({ id: e.id, produit: val("produit"), date: val("date"), plantes: choisies() }).map(a => `<div class="avis">${h(a)}</div>`).join("");
  };
  qui(neuf && !e.plantes?.length ? null : e.plantes || []); maj();
  champF("zone").onchange = () => { qui(null); maj(); };
  champF("produit").onchange = () => { const p = produit(val("produit")); if (p) champF("unite").value = p.unite; maj(); };
  $("form", F).oninput = maj;
  $$("[data-dans]", F).forEach(b => b.onclick = () => { champF("prochain").value = plusJours(val("date") || iso(), +b.dataset.dans); });
  const ajouter = async fichiers => {
    for (const f of fichiers) { try { const p = await reduire(f), u = URL.createObjectURL(enBlob(p)); urls.push(u); nouvelles.push(p); const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "Retirer cette photo"); b.innerHTML = `<img src="${u}" alt=""><span aria-hidden="true">×</span>`; b.onclick = () => { nouvelles = nouvelles.filter(x => x !== p); b.remove(); }; $("#apercu", F)?.append(b); } catch { toast("Une photo n'a pas pu être lue."); } }
  };
  /* Tant qu'une photo se prépare, l'enregistrement attend. */
  let attente = Promise.resolve();
  const recevoir = l => { attente = attente.then(() => ajouter(l)); };
  ["prise", "photos"].forEach(n => champF(n).onchange = ev => { recevoir([...ev.target.files]); ev.target.value = ""; });
  if (options.fichiers) recevoir(options.fichiers);
  soumettre = async () => {
    await attente;
    const g = $('[name="genre"]:checked', F).value, prod = ["traitement", "fertilisation"].includes(g);
    if (!val("date")) return toast("Choisis une date.");
    const pr = val("prochain"); if (pr && pr < val("date")) return toast("Le prochain passage doit être après la date de la note.");
    const x = { id: e.id || uid(), cree: e.cree || Date.now(), regle: e.regle || null, titre: g === (e.genre || g) ? e.titre || "" : "", genre: g, date: val("date"), zone: val("zone"), plantes: choisies(), note: val("note"),
      produit: prod ? val("produit") : "", quantite: prod && val("produit") ? nombre("quantite", "Quantité") : null, unite: val("unite"), recolte: g === "recolte" ? nombre("recolte", "Poids") : null, prochain: pr, suite: pr === e.prochain ? e.suite || "" : "" };
    const avant = JSON.stringify(E), ids = nouvelles.map(uid);
    if (!neuf) { const old = E.entrees.find(o => o.id === e.id); if (old) mouvement(old, 1); E.entrees = E.entrees.filter(o => o !== old); }
    mouvement(x, -1); E.entrees.push(x);
    if (options.refait) { const o = E.entrees.find(o => o.id === options.refait); if (o) o.suite = x.id; }
    E.photos.forEach(p => { if (p.entree === x.id) p.date = x.date; });
    ids.forEach(id => E.photos.push({ id, entree: x.id, date: x.date }));
    try { await ecrire(["etat", "photos"], t => { nouvelles.forEach((p, i) => t.objectStore("photos").put(p, ids[i])); t.objectStore("etat").put(E, "jardin"); }); }
    catch { E = JSON.parse(avant); return toast("Enregistrement impossible : la mémoire du téléphone est peut-être pleine."); }
    navigator.storage?.persist?.(); planifier(); F.close(); rendre(); toast("Noté dans le journal");
  };
}
async function effacerPhotos(l) { await ecrire(["photos"], t => l.forEach(p => t.objectStore("photos").delete(p.id))); E.photos = E.photos.filter(p => !l.includes(p)); }

/* ---------- Fiches ---------- */
function formPlante(p) {
  if (!E.zones.length) return toast("Ajoute d'abord une zone.");
  feuille(`<form novalidate>${entete(p.id ? "Modifier la plante" : "Nouvelle plante")}
  ${champ("Espèce", `<select name="espece">${opts(ESPECES, p.espece || "autre")}</select>`, "Elle détermine les tâches proposées. Pour une autre plante, ajoute tes propres tâches.")}
  ${champ("Nom", `<input name="nom" value="${h(p.nom)}" autocomplete="off">`)}${champ("Variété", `<input name="variete" value="${h(p.variete)}" autocomplete="off">`)}
  <div class="deux">${champ("Nombre de pieds", `<input name="nb" inputmode="numeric" value="${valN(p.nb)}">`)}${champ("Plantée le", `<input type="date" name="plante" value="${p.plante || ""}">`)}</div>
  ${champ("Zone", `<select name="zone">${opts(Object.fromEntries(E.zones.map(z => [z.id, z.nom])), p.zone)}</select>`)}${champ("Notes", `<textarea name="note">${h(p.note)}</textarea>`)}
  ${p.id ? `<label class="puce"><input type="checkbox" name="archive" ${p.archive ? "checked" : ""}><span>Archiver, en gardant son histoire</span></label>` : ""}${pied(p.id, "supprimerPlante")}</form>`);
  soumettre = async () => {
    const x = { espece: val("espece"), nom: val("nom") || (val("espece") === "autre" ? "" : ESPECES[val("espece")]), variete: val("variete"), nb: nombre("nb", "Nombre de pieds"), plante: val("plante"), zone: val("zone"), note: val("note"), archive: !!$('[name="archive"]', F)?.checked };
    if (!x.nom) return toast("Donne un nom à la plante.");
    if (p.id) Object.assign(plante(p.id), x); else E.plantes.push({ id: uid(), ...x });
    if (await sauver()) { F.close(); rendre(); }
  };
}
function formZone(z) {
  feuille(`<form novalidate>${entete(z.id ? "Modifier la zone" : "Nouvelle zone")}${champ("Nom", `<input name="nom" value="${h(z.nom)}" autocomplete="off">`)}
  <div class="deux">${champ("Type", `<select name="type">${opts(TYPES_ZONE, z.type || "autre")}</select>`)}${champ("Surface, en m²", `<input name="surface" inputmode="decimal" value="${valN(z.surface)}">`)}</div>${champ("Notes", `<textarea name="note" rows="6">${h(z.note)}</textarea>`)}${pied(z.id, "supprimerZone")}</form>`);
  soumettre = async () => { const x = { nom: val("nom"), type: val("type"), surface: nombre("surface", "Surface"), note: val("note") }; if (!x.nom) return toast("Donne un nom à la zone."); if (z.id) Object.assign(zone(z.id), x); else E.zones.push({ id: uid(), ...x }); if (await sauver()) { F.close(); rendre(); } };
}
function formProduit(p) {
  feuille(`<form novalidate>${entete(p.id ? "Modifier le produit" : "Nouveau produit")}${champ("Nom", `<input name="nom" value="${h(p.nom)}" autocomplete="off">`)}${champ("Usage", `<input name="role" value="${h(p.role)}" autocomplete="off">`)}
  <div class="deux">${champ("Quantité en stock", `<input name="stock" inputmode="decimal" value="${p.stock < 0 ? "" : valN(p.stock)}">`)}${champ("Unité", `<select name="unite">${UNITES.map(u => `<option ${u === (p.unite || "g") ? "selected" : ""}>${u}</option>`).join("")}</select>`)}</div>
  ${champ("M'alerter en dessous de", `<input name="seuil" inputmode="decimal" value="${valN(p.seuil)}">`)}${champ("Dose de la notice et précautions", `<textarea name="note">${h(p.note)}</textarea>`)}
  <label class="puce"><input type="checkbox" name="azote" ${p.azote ? "checked" : ""}><span>Engrais azoté</span></label>${pied(p.id, "supprimerProduit")}</form>`);
  soumettre = async () => { const x = { nom: val("nom"), role: val("role"), stock: nombre("stock", "Stock"), unite: val("unite"), seuil: nombre("seuil", "Seuil"), note: val("note"), azote: $('[name="azote"]', F).checked }; if (!x.nom) return toast("Donne un nom au produit."); if (p.id) Object.assign(produit(p.id), x); else E.produits.push({ id: uid(), ...x }); if (await sauver()) { F.close(); rendre(); } };
}
function formTache(t) {
  feuille(`<form novalidate>${entete(t.id ? "Modifier la tâche" : "Nouvelle tâche")}${champ("À faire", `<input name="titre" value="${h(t.titre)}" autocomplete="off">`)}${champ("Pour le", `<input type="date" name="date" value="${t.date || iso()}">`)}
  ${champ("Plante", `<select name="plante"><option value="">Aucune en particulier</option>${opts(Object.fromEntries(E.plantes.filter(p => !p.archive || p.id === t.plante).map(p => [p.id, nomP(p)])), t.plante)}</select>`)}${pied(t.id, "supprimerTache")}</form>`);
  soumettre = async () => { const x = { titre: val("titre"), date: val("date"), plante: val("plante") }; if (!x.titre || !x.date) return toast("Indique la tâche et sa date."); if (t.id) Object.assign(E.taches.find(o => o.id === t.id), x); else E.taches.push({ id: uid(), faite: "", ...x }); if (await sauver()) { F.close(); rendre(); } };
}

/* ---------- Demander à Claude ---------- */
function contexte(q, pid, zid) {
  const p = plante(pid), z = zone(zid || p?.zone), l = (p ? entreesPlante(pid) : entreesZone(zid)).slice(0, 20), L = [];
  L.push("Question sur mon jardin : " + q, "", "Contexte, extrait de mon appli de jardin le " + dateFr(iso()) + " :", "- Lieu : Provence, climat méditerranéen, sol calcaire", "- Zone : " + z.nom + " (" + TYPES_ZONE[z.type] + (z.surface != null ? ", " + nb(z.surface) + " m²" : "") + ")");
  if (z.note) L.push("- Notes sur la zone : " + z.note.replace(/\n/g, " "));
  if (p) { L.push("- Plante : " + nomP(p) + " (" + ESPECES[p.espece] + (p.nb != null ? ", " + pl(p.nb, "pied") : "") + (p.plante ? ", plantée le " + dateFr(p.plante) : "") + ")"); if (p.note) L.push("- Notes sur la plante : " + p.note.replace(/\n/g, " ")); }
  else L.push("- Plantes : " + (plantesDe(z.id).map(nomP).join(", ") || "aucune"));
  L.push("", l.length ? "Historique, du plus récent au plus ancien :" : "Historique : rien de noté.");
  l.forEach(e => { const d = produit(e.produit); L.push("- " + dateFr(e.date) + ", " + (e.titre || GENRES[e.genre]) + (p ? "" : ", " + nomsCibles(e)) + (d ? ", " + d.nom + (e.quantite != null ? " " + nb(e.quantite) + " " + e.unite + " au total" + (e.plantes.length > 1 ? " pour " + e.plantes.length + " fiches de plantes" : "") : "") : "") + (e.recolte != null ? ", " + nb(e.recolte) + " kg" : "") + (e.note ? " : " + e.note.replace(/\n/g, " ") : "")); });
  L.push("", "Produits que je possède : " + (E.produits.map(d => d.nom + (d.stock != null ? " (" + nb(d.stock) + " " + d.unite + ")" : "")).join(", ") || "aucun") + ".", "Distingue ce qui est vérifié de ce qui est probable, et demande-moi ce qui manque pour conclure.");
  return L.join("\n");
}
async function demander(pid, zid) {
  const ids = (pid ? entreesPlante(pid) : entreesZone(zid)).map(e => e.id), ph = E.photos.filter(x => ids.includes(x.entree)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  feuille(`<form>${entete("Demander à Claude")}${champ("Ta question", `<textarea name="q" placeholder="Exemple : les feuilles jaunissent, que faire ?"></textarea>`)}
  <p class="g">L'appli y joint la fiche, l'historique et la liste de tes produits${ph.length ? ", ainsi que les dernières photos avec « Partager »" : ""}.</p>
  <div class="rang"><button class="btn p">Copier et ouvrir Claude</button>${navigator.share ? `<button type="button" class="btn" id="part">Partager</button>` : ""}</div><details><summary><span class="g">Voir le texte préparé</span></summary><div class="pre" id="txt"></div></details></form>`);
  const texte = () => contexte(val("q") || "quel est l'état de cette plante et que dois-je faire maintenant ?", pid, zid), maj = () => $("#txt", F).textContent = texte();
  maj(); $("form", F).oninput = maj;
  const fichiers = []; for (const x of ph) { const p = await obtenirPhoto(x.id); if (p) fichiers.push(new File([p.data], "photo-" + x.date + "-" + x.id + ".jpg", { type: p.type })); }
  soumettre = async () => { try { await navigator.clipboard.writeText(texte()); } catch { return toast("Copie refusée : ouvre « Voir le texte préparé » pour le copier à la main."); } F.close(); toast("Texte copié. Colle-le dans Claude.", "Ouvrir Claude", () => open("https://claude.ai/new", "_blank", "noopener")); };
  const b = $("#part", F); if (b) b.onclick = async () => { const d = { text: texte() }; if (fichiers.length && navigator.canShare?.({ files: fichiers })) d.files = fichiers; try { await navigator.share(d); } catch (e) { if (e.name !== "AbortError") toast("Le partage n'a pas fonctionné. Utilise la copie."); } };
}

/* ---------- Sauvegarde ---------- */
const b64 = a => { const o = new Uint8Array(a); let s = ""; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
async function exporter() {
  const bouts = ['{"appli":"mon-jardin","etat":' + JSON.stringify({ ...E, sauvegarde: iso() }) + ',"images":{']; let v = "";
  if (E.photos.some(x => x.enLigne)) toast("Récupération des photos…");
  for (const x of E.photos) { const p = await obtenirPhoto(x.id); if (!p) return toast("Une photo n'a pas pu être récupérée. Vérifie le réseau et réessaie."); { bouts.push(v + JSON.stringify(x.id) + ':{"type":' + JSON.stringify(p.type) + ',"b64":"' + b64(p.data) + '"}'); v = ","; } }
  bouts.push("}}"); const f = new File(bouts, "jardin-" + iso() + ".json", { type: "application/json" });
  const fini = async () => { E.sauvegarde = iso(); await sauver(); if (F.open) F.close(); rendre(); toast("Sauvegarde créée"); };
  const telecharger = () => { const u = URL.createObjectURL(f), a = document.createElement("a"); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); };
  /* Le partage iPhone exige un geste récent : on redemande un appui une fois le fichier prêt. */
  if (navigator.canShare?.({ files: [f] })) { feuille(`<form>${entete("Sauvegarde prête")}<p>${pl(E.entrees.length, "note")}, ${pl(E.photos.length, "photo")}, ${nb(Math.round(f.size / 1e4) / 100)} Mo.</p><p class="g">Choisis ensuite « Enregistrer dans Fichiers ».</p><div class="rang"><button class="btn p">Enregistrer le fichier</button></div></form>`); soumettre = async () => { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name === "AbortError") return; telecharger(); } await fini(); }; }
  else { telecharger(); await fini(); }
}
async function importer(f) {
  let d; try { d = JSON.parse(await f.text()); if (d.appli !== "mon-jardin" || !["zones", "plantes", "entrees", "produits", "taches", "photos"].every(k => Array.isArray(d.etat[k])) || typeof d.etat.faites !== "object") throw 1; }
  catch { return toast("Ce fichier n'est pas une sauvegarde de l'appli."); }
  confirmer("Restaurer cette sauvegarde ?", `Elle contient ${pl(d.etat.entrees.length, "note")} et ${pl(d.etat.photos.length, "photo")}. Elle remplacera tout ce qui est actuellement dans l'appli.`, "Remplacer mes données", async () => {
    try { const im = Object.entries(d.images || {}).map(([id, p]) => [id, { type: "image/jpeg", data: deB64(p.b64) }]);
      await ecrire(["etat", "photos"], t => { const s = t.objectStore("photos"); s.clear(); im.forEach(([id, p]) => s.put(p, id)); d.etat.photos.forEach(x => { if (d.images?.[x.id]) delete x.enLigne; }); t.objectStore("etat").put(d.etat, "jardin"); }); }
    catch { return toast("Restauration impossible. Tes données actuelles sont conservées."); }
    E = d.etat; planifier(); F.close(); rendre(true); toast("Données restaurées");
  });
}
function confirmer(t, d, b, f) { feuille(`<form>${entete(t)}<p>${h(d)}</p><div class="rang"><button class="btn p">${h(b)}</button></div></form>`); soumettre = f; }
const apres = async () => { if (await sauver()) { F.close(); rendre(); } };

/* ---------- Actions ---------- */
const A = {
  fermer: () => F.close(),
  mois: d => { const m = +d.m; moisVu = m === new Date().getMonth() + 1 ? null : m; rendre(); },
  noter: d => { const [, page, id] = location.hash.split("/"); const p = d.plante || (page === "plante" && !d.genre ? id : ""), z = d.zone || (page === "zone" && !d.genre ? id : ""); formEntree({ genre: d.genre, zone: z, plantes: p ? [p] : undefined }); },
  noterRegle: d => { const r = REGLES.find(r => r.id === d.r), c = ciblesRegle(r), [, page, id] = location.hash.split("/"), ps = page === "plante" ? [id] : c.plantes.map(p => p.id); const g = r.id.endsWith("-eau") ? "arrosage" : GENRE_CAT[r.cat]; const z = c.zones[0]?.id || plante(ps[0]).zone; formEntree({ genre: g, zone: z, plantes: ps.filter(i => plante(i).zone === z) }); },
  cocher: async (d, el) => {
    const r = REGLES.find(r => r.id === d.r);
    if (el.checked) {
      const c = ciblesRegle(r), id = uid(); E.faites[d.k] = id;
      E.entrees.push({ id, cree: Date.now(), regle: d.k, titre: r.titre, genre: GENRE_CAT[r.cat], date: iso(), zone: c.zones[0]?.id || c.plantes[0].zone, plantes: c.plantes.map(p => p.id), note: "", produit: "", quantite: null, unite: "g", recolte: null, prochain: "", suite: "" });
      if (r.cat === "trait") { if (await sauver()) { rendre(); formEntree(E.entrees.find(e => e.id === id)); toast("Précise le produit et la quantité"); } }
      else if (await sauver()) { rendre(); toast("Fait, et noté dans le journal", "Préciser", () => { const e = E.entrees.find(e => e.id === id); if (e) formEntree(e); }); }
    } else {
      const id = E.faites[d.k], e = E.entrees.find(e => e.id === id), touchee = e && (e.note || e.produit || e.recolte != null || e.prochain || E.photos.some(p => p.entree === id));
      delete E.faites[d.k]; if (e && !touchee) E.entrees = E.entrees.filter(x => x !== e);
      if (await sauver()) { rendre(); if (touchee) toast("Tâche rouverte. Ta note reste dans le journal."); }
    }
  },
  cocherPerso: async (d, el) => { E.taches.find(t => t.id === d.id).faite = el.checked ? iso() : ""; if (await sauver()) rendre(); },
  nouvelleTache: () => formTache({}), editerTache: d => formTache(E.taches.find(t => t.id === d.id)),
  supprimerTache: async d => { E.taches = E.taches.filter(t => t.id !== d.id); await apres(); },
  editerEntree: d => formEntree(E.entrees.find(e => e.id === d.id)),
  supprimerEntree: d => { const e = E.entrees.find(e => e.id === d.id), ph = E.photos.filter(p => p.entree === d.id); confirmer("Supprimer cette note ?", `${ph.length ? pl(ph.length, "photo") + " sera aussi supprimée. ".replace("sera aussi supprimée", ph.length > 1 ? "seront aussi supprimées" : "sera aussi supprimée") : ""}La quantité utilisée sera remise en stock.`, "Supprimer la note", async () => { mouvement(e, 1); E.entrees = E.entrees.filter(x => x !== e); E.entrees.forEach(x => { if (x.suite === e.id) x.suite = ""; }); for (const k in E.faites) if (E.faites[k] === e.id) delete E.faites[k]; await effacerPhotos(ph); await apres(); }); },
  refaire: d => { const e = E.entrees.find(e => e.id === d.id); formEntree({ genre: e.genre, zone: e.zone, plantes: e.plantes, produit: e.produit, quantite: e.quantite, unite: e.unite }, { refait: e.id }); },
  clore: d => { const e = E.entrees.find(e => e.id === d.id); confirmer("Annuler ce passage ?", "Le traitement déjà noté reste dans l'historique.", "Annuler le passage", async () => { e.prochain = ""; await apres(); }); },
  nouvellePlante: d => formPlante({ zone: d.zone }), editerPlante: d => formPlante(plante(d.id)),
  supprimerPlante: d => { if (entreesPlante(d.id).length) return toast("Cette plante a une histoire : archive-la plutôt."); confirmer("Supprimer cette fiche ?", "Aucune note n'y est rattachée.", "Supprimer la fiche", async () => { E.plantes = E.plantes.filter(p => p.id !== d.id); E.taches.forEach(t => { if (t.plante === d.id) t.plante = ""; }); location.hash = "#/jardin"; await apres(); }); },
  nouvelleZone: () => formZone({}), editerZone: d => formZone(zone(d.id)),
  supprimerZone: d => { if (E.plantes.some(p => p.zone === d.id) || entreesZone(d.id).length) return toast("Déplace d'abord ses plantes. Une zone qui a des notes doit être conservée."); confirmer("Supprimer cette zone ?", "Elle ne contient ni plante ni note.", "Supprimer la zone", async () => { E.zones = E.zones.filter(z => z.id !== d.id); location.hash = "#/jardin"; await apres(); }); },
  nouveauProduit: () => formProduit({}), editerProduit: d => formProduit(produit(d.id)),
  supprimerProduit: d => { if (E.entrees.some(e => e.produit === d.id)) return toast("Ce produit figure dans le journal : mets plutôt son stock à 0."); confirmer("Supprimer ce produit ?", "Il n'a servi à aucune intervention notée.", "Supprimer le produit", async () => { E.produits = E.produits.filter(p => p.id !== d.id); await apres(); }); },
  photo: d => { const x = E.photos.find(p => p.id === d.id), e = E.entrees.find(e => e.id === x.entree); feuille(`<div>${entete(dateFr(x.date))}<p class="g">${h(nomsCibles(e))}</p><img class="grande" data-ph="${x.id}" alt="Photo du ${dateFr(x.date)}"><button class="btn d" data-a="supprimerPhoto" data-id="${x.id}">Supprimer la photo</button></div>`); chargerPhotos(F); },
  supprimerPhoto: d => confirmer("Supprimer cette photo ?", "Elle sera effacée du téléphone.", "Supprimer la photo", async () => { await effacerPhotos(E.photos.filter(p => p.id === d.id)); await apres(); }),
  connecter: () => formGithub(), synchro: async () => { toast("Synchronisation…"); await synchroniser(); rendre(); toast(texteStatut()); },
  deconnecter: () => confirmer("Déconnecter GitHub ?", (attenteEnvoi() ? "En attente d'envoi : " + pl(attenteEnvoi(), "photo") + ". " : "") + "Le journal reste dans ce téléphone et dans le dépôt. Les photos en ligne ne seront plus visibles ici. Pense aussi à révoquer la clé sur GitHub si tu ne t'en sers plus.", "Déconnecter", async () => { G = null; etatSync = ""; await garderG(); F.close(); rendre(); }),
  demander: d => demander(d.plante, d.zone), exporter: () => exporter(), choisirImport: () => $("#import").click()
};
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && b.type !== "checkbox") A[b.dataset.a](b.dataset, b); else if (e.target === F) { if (!$("form textarea, form input", F)) F.close(); } });
document.addEventListener("change", e => { const b = e.target; if ("photo" in b.dataset) { const l = [...b.files]; b.value = ""; if (l.length) formEntree({ genre: "observation", zone: b.dataset.zone, plantes: b.dataset.plante ? [b.dataset.plante] : undefined }, { fichiers: l }); } else if (b.id === "import") { if (b.files[0]) importer(b.files[0]); b.value = ""; } else if (b.dataset.a && b.type === "checkbox") A[b.dataset.a](b.dataset, b); });
addEventListener("hashchange", () => rendre(true));
addEventListener("online", () => planifier(500));
let jourVu = iso(); document.addEventListener("visibilitychange", () => { if (!document.hidden) planifier(300); if (!document.hidden && iso() !== jourVu) { jourVu = iso(); if (!F.open) rendre(); } });

(async () => {
  try { base = await ouvrir(); E = await req(base.transaction("etat").objectStore("etat").get("jardin")); if (!E) E = { ...VIDE(), sauvegarde: null }; G = await req(base.transaction("etat").objectStore("etat").get("github")) || null; }
  catch { $("#vue").innerHTML = "<h1>Mémoire indisponible</h1><p>L'appli ne peut pas enregistrer ici. Ouvre-la hors navigation privée.</p>"; return; }
  rendre(true); planifier(100);
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
