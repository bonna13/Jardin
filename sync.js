"use strict";
/* Synchronisation avec un dépôt GitHub privé : journal.json et photos/<id>.jpg.
   Fusion à trois versions (dernière commune, locale, distante) : deux téléphones peuvent écrire. */
const LISTES = ["zones", "plantes", "produits", "entrees", "taches", "photos"];
const stable = x => Array.isArray(x) ? "[" + x.map(stable).join() + "]" : x && typeof x === "object" ? "{" + Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => JSON.stringify(k) + ":" + stable(x[k])).join() + "}" : JSON.stringify(x ?? null);
const pareil = (a, b) => stable(a) === stable(b);
const partage = e => { const o = { version: 1, faites: e.faites || {} }; LISTES.forEach(k => o[k] = e[k] || []); return o; };
function fusionFiche(b, l, d) {
  if (!l && !d) return;
  if (!b) return d || l;
  if (!l) return pareil(b, d) ? undefined : d;
  if (!d) return pareil(b, l) ? undefined : l;
  const r = { ...d };
  for (const k of new Set([...Object.keys(l), ...Object.keys(b)])) if (!pareil(l[k], b[k]))
    r[k] = k === "stock" && [l, b, d].every(o => typeof o.stock === "number") ? Math.round((d.stock + l.stock - b.stock) * 1e6) / 1e6 : l[k];
  return r;
}
function fusion(b, l, d) {
  const o = { version: 1, faites: {} }, par = (e, k) => new Map(e[k].map(x => [x.id, x]));
  for (const k of LISTES) { const B = par(b, k), L = par(l, k), D = par(d, k); o[k] = [...new Set([...D.keys(), ...L.keys()])].map(id => fusionFiche(B.get(id), L.get(id), D.get(id))).filter(Boolean); }
  for (const k of new Set([...Object.keys(d.faites), ...Object.keys(l.faites)])) { const B = b.faites[k], L = l.faites[k], D = d.faites[k], v = L === B ? D : D === B ? L : D || L; if (v) o.faites[k] = v; }
  /* Une fiche effacée d'un côté mais utilisée de l'autre est rétablie. */
  const retablir = (k, id) => { if (id && !o[k].some(x => x.id === id)) { const x = [d, l, b].map(e => e[k].find(y => y.id === id)).find(Boolean); if (x) o[k].push(x); } };
  o.entrees.forEach(e => { e.plantes.forEach(p => retablir("plantes", p)); retablir("produits", e.produit); retablir("zones", e.zone); });
  o.plantes.forEach(p => retablir("zones", p.zone));
  return o;
}
const VIDE = () => partage({});

let G = null, enCours = false, encore = false, delai, etatSync = "";
class ErreurGh extends Error { constructor(s) { super("GitHub " + s); this.statut = s; } }
async function gh(chemin, o = {}, brut) {
  const r = await fetch("https://api.github.com/repos/" + G.depot + chemin, { cache: "no-store", ...o, headers: { Authorization: "Bearer " + G.cle, Accept: brut ? "application/vnd.github.raw+json" : "application/vnd.github+json" } });
  if (!r.ok) throw new ErreurGh(r.status);
  return brut ? r.arrayBuffer() : r.json();
}
const chemPhoto = id => "/contents/photos/" + encodeURIComponent(id) + ".jpg";
const garderG = () => ecrire(["etat"], t => G ? t.objectStore("etat").put(G, "github") : t.objectStore("etat").delete("github"));
const enUtf8 = s => b64(new TextEncoder().encode(s)), deUtf8 = a => new TextDecoder().decode(a);
async function lireJournal() {
  let j; try { j = await gh("/contents/journal.json"); } catch (e) { if (e.statut === 404) return {}; throw e; }
  const c = j.content ? deB64(j.content.replace(/\s/g, "")) : await gh("/git/blobs/" + j.sha, {}, true);
  return { sha: j.sha, d: partage(JSON.parse(deUtf8(c))) };
}
async function envoyerPhotos() {
  for (const id of await req(base.transaction("photos").objectStore("photos").getAllKeys())) {
    if (!E.photos.some(x => x.id === id)) continue;
    const p = await lirePhoto(id); if (!p) continue;
    try { await gh(chemPhoto(id), { method: "PUT", body: JSON.stringify({ message: "Photo du jardin", content: b64(p.data) }) }); }
    catch (e) { if (e.statut !== 422) throw e; await gh(chemPhoto(id)); /* déjà envoyée */ }
    const x = E.photos.find(x => x.id === id); if (x) x.enLigne = true; else G.aSuppr.push(id);
    await ecrire(["etat", "photos"], t => { t.objectStore("etat").put(E, "jardin"); t.objectStore("etat").put(G, "github"); t.objectStore("photos").delete(id); });
  }
}
async function effacerDistantes() {
  for (const id of [...G.aSuppr]) {
    if (!E.photos.some(x => x.id === id)) try { const f = await gh(chemPhoto(id)); await gh(chemPhoto(id), { method: "DELETE", body: JSON.stringify({ message: "Photo retirée", sha: f.sha }) }); } catch (e) { if (e.statut !== 404) throw e; }
    G.aSuppr = G.aSuppr.filter(x => x !== id); await garderG();
  }
}
async function synchroniser() {
  if (!G) return; if (enCours) { encore = true; return; }
  enCours = true; encore = false;
  try {
    await envoyerPhotos();
    for (let n = 0; ; n++) {
      const { sha, d } = await lireJournal();
      if (!G) return; if (F.open) { encore = true; break; } /* on ne change rien sous une fiche ouverte */
      const l = partage(E), neuf = !G.ref && d && !E.entrees.length && !E.taches.length;
      const f = !d ? l : neuf ? d : fusion(G.ref || VIDE(), l, d);
      if (!pareil(f, l)) { Object.assign(E, f); await ecrire(["etat"], t => t.objectStore("etat").put(E, "jardin")); if (!F.open) rendre(); }
      const envoye = JSON.parse(JSON.stringify(f));
      if (!d || !pareil(f, d)) try { await gh("/contents/journal.json", { method: "PUT", body: JSON.stringify({ message: "Journal du jardin", content: enUtf8(JSON.stringify(envoye, null, 1)), ...(sha ? { sha } : {}) }) }); }
        catch (e) { if ((e.statut === 409 || e.statut === 422) && n < 4) { await new Promise(r => setTimeout(r, 400 * (n + 1))); continue; } throw e; }
      if (!G) return;
      const ids = new Set(envoye.photos.map(x => x.id)); (G.ref?.photos || []).forEach(x => { if (!ids.has(x.id) && !G.aSuppr.includes(x.id)) G.aSuppr.push(x.id); });
      G.ref = envoye; G.derniere = Date.now(); await garderG(); break;
    }
    await effacerDistantes(); etatSync = "";
  } catch (e) {
    console.warn(e); etatSync = e.statut === 401 ? "cle" : e.statut === 403 || e.statut === 404 ? "acces" : e.statut ? "erreur" : "reseau";
  } finally {
    enCours = false; majStatut(); if (encore && !F.open) planifier();
  }
}
function planifier(ms = 2000) { if (!G) return; clearTimeout(delai); delai = setTimeout(synchroniser, ms); }
const memoirePhotos = new Map();
async function obtenirPhoto(id) {
  const p = await lirePhoto(id); if (p) return p;
  if (memoirePhotos.has(id)) return memoirePhotos.get(id);
  if (!G || !E.photos.find(x => x.id === id)?.enLigne) return null;
  try { const x = { type: "image/jpeg", data: await gh(chemPhoto(id), {}, true) }; if (memoirePhotos.size > 40) memoirePhotos.delete(memoirePhotos.keys().next().value); memoirePhotos.set(id, x); return x; } catch { return null; }
}
const attenteEnvoi = () => E.photos.filter(x => !x.enLigne).length;
function texteStatut() {
  const n = attenteEnvoi(), ph = n ? " " + pl(n, "photo") + " en attente d'envoi." : "";
  return ({ cle: "GitHub refuse la clé : elle est peut-être expirée. Remplace-la dans Réglages.", acces: "Dépôt privé inaccessible : vérifie son nom et le droit « Contents » en lecture et écriture de la clé.", erreur: "GitHub ne répond pas correctement. Nouvel essai plus tard.", reseau: "Pas de réseau." }[etatSync] || (G.derniere ? "Synchronisé le " + new Date(G.derniere).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + "." : "Première synchronisation en cours.")) + ph;
}
function majStatut() { $$("[data-statut]").forEach(b => { b.textContent = G ? texteStatut() : ""; const w = b.closest(".avis"); if (w) w.hidden = !(etatSync === "cle" || etatSync === "acces"); }); }
function blocGithub() {
  return G ? `<h2>Synchronisation</h2><p>Journal et photos rangés dans <b>${h(G.depot)}</b>, dépôt privé.</p><p class="g" data-statut>${h(texteStatut())}</p><div class="rang"><button class="btn p" data-a="synchro">Synchroniser maintenant</button><button class="btn" data-a="connecter">Changer la clé</button><button class="btn d" data-a="deconnecter">Déconnecter</button></div>`
    : `<h2>Synchronisation</h2><p>Relie l'appli à ton dépôt GitHub privé : les photos y sont envoyées puis effacées du téléphone, et le journal est partagé entre vos appareils.</p><div class="rang"><button class="btn p" data-a="connecter">Relier à GitHub</button></div>`;
}
function formGithub() {
  const hote = location.hostname.endsWith(".github.io") ? location.hostname.split(".")[0] : "";
  feuille(`<form novalidate>${entete("Relier à GitHub")}
  ${champ("Dépôt privé", `<input name="depot" value="${h(G?.depot || (hote ? hote + "/Jardin-donnees" : ""))}" autocomplete="off" autocapitalize="off" spellcheck="false">`)}
  ${champ("Clé d'accès", `<input type="password" name="cle" autocomplete="off" placeholder="github_pat_…">`, "Elle reste dans ce téléphone et ne figure pas dans les sauvegardes.")}
  <details><summary><b>Créer la clé</b></summary><div><p>1. Ouvre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">la page des clés GitHub</a>.</p><p>2. « Repository access » : « Only select repositories », puis le dépôt privé seulement.</p><p>3. « Permissions » : ajoute « Contents » en « Read and write ».</p><p>4. Crée la clé, copie-la et colle-la ici.</p></div></details>
  <div class="rang"><button class="btn p">Relier</button></div></form>`);
  soumettre = async () => {
    const depot = val("depot").replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), cle = val("cle");
    if (!/^[\w.-]+\/[\w.-]+$/.test(depot) || !cle) return toast("Indique le dépôt, comme nom/depot, et la clé.");
    const avant = G; G = { depot, cle, ref: avant?.depot === depot ? avant.ref : null, aSuppr: avant?.depot === depot ? avant.aSuppr : [], derniere: avant?.depot === depot ? avant.derniere : null };
    try {
      const r = await gh("");
      if (!r.private) { G = avant; return toast("Ce dépôt est public : tes photos seraient visibles par tous. Passe-le en privé."); }
    } catch (e) { G = avant; return toast(e.statut === 401 ? "GitHub refuse cette clé." : e.statut ? "Dépôt introuvable avec cette clé." : "Pas de réseau. Réessaie une fois connecté."); }
    await garderG(); etatSync = ""; F.close(); rendre(); toast("Dépôt relié, envoi en cours"); await synchroniser(); rendre(); toast(etatSync ? texteStatut() : "Tout est synchronisé");
  };
}
