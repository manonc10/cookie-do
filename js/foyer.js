/* Cookie Do : foyer partagé (3.6, revu en 5.6).
   Deux comptes (ou plus) partagent le menu de la semaine, le plan des repas, la liste de courses,
   le stock, les portions réglées et les recettes perso du menu, via la table Supabase shared_lists.
   Chacun garde ses favoris, notes et photos. Le foyer est retenu par le compte.
   Fusion à trois voies : ce que j'ai changé depuis la dernière synchro s'applique par-dessus
   ce que l'autre a changé, champ par champ et article par article, pour que deux personnes
   qui cochent en même temps au supermarché ne s'écrasent pas. */

const FOYER_KEY='cd_foyer';            // {id, code}
const FOYER_BASE='cd_foyer_base';      // dernier état commun connu
let foyer=load(FOYER_KEY,null);
let foyerBase=load(FOYER_BASE,null);
/* ce que le foyer partage en plus (5.7) : prénoms, qui a coché quoi, qui cuisine, cuisine à deux.
   Cinq dictionnaires à plat, fusionnés clé par clé ; duo.js les lit et les écrit. */
const FOYER_X='cd_foyerX', FOYER_XK=['members','by','cooks','duo','roles'];
let foyerX=Object.assign({members:{},by:{},cooks:{},duo:{},roles:{}},load(FOYER_X,{}));
function saveFoyerX(){ save(FOYER_X,foyerX); }
let foyerRev=null;                     // dernière version lue en ligne (updated_at)
let foyerBusy=false, foyerAgain=false, foyerTimer=null, foyerPoll=null, foyerErr='';

/* ---- les champs partagés et leur forme ---- */
function foyerLocal(){
  /* les portions réglées et les recettes perso du menu voyagent avec lui : sans elles,
     les deux téléphones n'achètent pas les mêmes quantités, ni les mêmes ingrédients */
  const servings={}; selection.forEach(id=>{ const cs=cookState[id]; if(cs&&cs.servings!=null) servings[id]=cs.servings; });
  const custom=customRecipes.filter(r=>selection.has(r.id));
  if(typeof foyerXPrep==='function') foyerXPrep();
  const {members,by,cooks,duo,roles}=foyerX;
  return JSON.parse(JSON.stringify({members,by,cooks,duo,roles,selection:[...selection], shopChecked:[...shopChecked], removedShop:[...removedShopItems], freeShop:freeItems, pantry, plan, acquired:acquiredItems, history, removedFrom, acquiredFrom, servings, custom}));
}
function foyerApplyLocal(d){
  d=JSON.parse(JSON.stringify(d)); // jamais le même objet que la base commune
  if(Array.isArray(d.selection)) selection=new Set(d.selection);
  if(Array.isArray(d.shopChecked)) shopChecked=new Set(d.shopChecked);
  if(Array.isArray(d.removedShop)) removedShopItems=new Set(d.removedShop);
  if(Array.isArray(d.freeShop)) freeItems=d.freeShop;
  if(Array.isArray(d.pantry)) pantry=d.pantry;
  if(d.plan&&typeof d.plan==='object') plan=d.plan;
  if(d.acquired&&typeof d.acquired==='object') acquiredItems=d.acquired;
  if(Array.isArray(d.history)) history=d.history;
  if(d.removedFrom&&typeof d.removedFrom==='object') removedFrom=d.removedFrom;
  if(d.acquiredFrom&&typeof d.acquiredFrom==='object') acquiredFrom=d.acquiredFrom;
  FOYER_XK.forEach(k=>{ if(d[k]&&typeof d[k]==='object') foyerX[k]=d[k]; }); saveFoyerX();
  if(d.servings&&typeof d.servings==='object'){ let ch=false;
    Object.keys(d.servings).forEach(id=>{ const n=+d.servings[id]; if(!(n>0)) return; const cs=cookState[id]||(cookState[id]={steps:{}}); if(cs.servings!==n){ cs.servings=n; ch=true; } });
    if(ch) save(LS.cookState,cookState); }
  /* une recette perso reçue du foyer s'ajoute au catalogue ; la retirer du menu ne l'efface chez personne */
  if(Array.isArray(d.custom)){ let ch=false;
    d.custom.forEach(r=>{ if(!r||!r.id) return; const ix=customRecipes.findIndex(x=>x.id===r.id);
      if(ix<0){ customRecipes.push(r); ch=true; } else if(JSON.stringify(customRecipes[ix])!==JSON.stringify(r)){ customRecipes[ix]=r; ch=true; } });
    if(ch){ save(LS.custom,customRecipes); allRecipes=[...RECIPES_SEED.filter(s=>!customRecipes.some(c=>c.id===s.id)),...customRecipes]; } }
  save(LS.selection,[...selection]); save(LS.shopChecked,[...shopChecked]); save(LS.removedShop,[...removedShopItems]);
  save(LS.freeShop,freeItems); save(LS.pantry,pantry); save('cd_plan',plan); save('mm_acquired',acquiredItems); save(LS.history,history); saveShopMarks();
}
const keyOf={freeShop:x=>norm(x.name), pantry:x=>norm(x.name)+'|'+(x.unit||''), history:x=>x.id+'|'+x.date, custom:x=>x.id};
/* mergeSet, mergeList, mergeObj : dans app.js (communs avec la synchro du compte) */
function foyerMerge(base,loc,rem){
  base=base||{}; rem=rem||{};
  return {
    selection:mergeSet(base.selection,loc.selection,rem.selection),
    shopChecked:mergeSet(base.shopChecked,loc.shopChecked,rem.shopChecked),
    removedShop:mergeSet(base.removedShop,loc.removedShop,rem.removedShop),
    freeShop:mergeList(base.freeShop,loc.freeShop,rem.freeShop,keyOf.freeShop),
    pantry:mergeList(base.pantry,loc.pantry,rem.pantry,keyOf.pantry),
    history:mergeList(base.history,loc.history,rem.history,keyOf.history),
    plan:mergeObj(base.plan,loc.plan,rem.plan),
    acquired:mergeObj(base.acquired,loc.acquired,rem.acquired),
    removedFrom:mergeObj(base.removedFrom,loc.removedFrom,rem.removedFrom),
    acquiredFrom:mergeObj(base.acquiredFrom,loc.acquiredFrom,rem.acquiredFrom),
    servings:mergeObj(base.servings,loc.servings,rem.servings),
    members:mergeObj(base.members,loc.members,rem.members), by:mergeObj(base.by,loc.by,rem.by), cooks:mergeObj(base.cooks,loc.cooks,rem.cooks),
    duo:mergeObj(base.duo,loc.duo,rem.duo), roles:mergeObj(base.roles,loc.roles,rem.roles),
    custom:mergeList(base.custom,loc.custom,rem.custom,keyOf.custom)
  };
}

/* deux états sont les mêmes quel que soit l'ordre des clés et des listes : sans ça, chaque synchro
   croyait voir un changement et réaffichait toute l'app, toutes les quatre secondes */
function foyerCanon(d){
  const sortObj=o=>Array.isArray(o)?o.map(sortObj):(o&&typeof o==='object')?Object.keys(o).sort().reduce((r,k)=>(r[k]=sortObj(o[k]),r),{}):o;
  const c=sortObj(d||{});
  ['selection','shopChecked','removedShop'].forEach(k=>{ if(Array.isArray(c[k])) c[k]=[...c[k]].sort(); });
  ['freeShop','pantry','history','custom'].forEach(k=>{ if(Array.isArray(c[k])) c[k]=c[k].map(x=>JSON.stringify(x)).sort(); });
  return JSON.stringify(c);
}

/* ---- accès Supabase ---- */
async function foyerApi(path,opts={}){
  if(!Sync.session) throw new Error('Connecte-toi d’abord à ton compte');
  try{ await Sync.refreshIfNeeded(); }catch(e){}
  const h={'apikey':SUPA_KEY,'Authorization':'Bearer '+Sync.session.access_token,'Content-Type':'application/json'};
  if(opts.prefer) h['Prefer']=opts.prefer;
  const r=await fetch(SUPA_URL+path,{method:opts.method||'GET',headers:h,body:opts.body?JSON.stringify(opts.body):undefined});
  const txt=await r.text(); let j=null; try{ j=txt?JSON.parse(txt):null; }catch(e){}
  if(!r.ok){ const msg=(j&&(j.message||j.hint))||('erreur '+r.status);
    if(/permission denied/i.test(msg)) throw new Error('La base refuse l’accès au foyer : il manque la ligne « grant » dans Supabase.');
    throw new Error(msg); }
  return j;
}
function newCode(){ const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<6;i++) s+=A[Math.floor(Math.random()*A.length)]; return s; }
function setFoyer(f){ foyer=f; foyerRev=null; if(!f){ foyerX={members:{},by:{},cooks:{},duo:{},roles:{}}; try{localStorage.removeItem(FOYER_X);}catch(e){} } if(f) save(FOYER_KEY,f); else { try{localStorage.removeItem(FOYER_KEY);localStorage.removeItem(FOYER_BASE);}catch(e){} foyerBase=null; } foyerStartPoll(); }
async function foyerCreate(){
  const data=foyerLocal(); let row=null;
  for(let i=0;i<4&&!row;i++){
    try{ const r=await foyerApi('/rest/v1/shared_lists',{method:'POST',prefer:'return=representation',body:{code:newCode(),data}}); row=r&&r[0]; }
    catch(e){ if(!/duplicate|unique/i.test(e.message)) throw e; }
  }
  if(!row) throw new Error('Création impossible, réessaie');
  foyerBase=JSON.parse(JSON.stringify(data)); save(FOYER_BASE,foyerBase); setFoyer({id:row.id,code:row.code}); touch();
  return row.code;
}
async function foyerJoin(code){
  code=String(code||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(code.length!==6) throw new Error('Le code fait six caractères');
  const id=await foyerApi('/rest/v1/rpc/join_shared_list',{method:'POST',body:{p_code:code}});
  if(!id||typeof id!=='string') throw new Error('Aucun foyer avec ce code');
  setFoyer({id,code}); foyerBase=null;
  /* en rejoignant, on garde ce qu'on avait de son côté et on le fusionne avec le foyer */
  foyerBase={}; await foyerSync(); rebuild(); touch();
}
function foyerLeave(){ setFoyer(null); touch(); toast('Tu as quitté le foyer. Tes données restent sur ce téléphone.'); }

/* lire, fusionner, écrire : une seule synchro à la fois. L'écriture ne passe que si la ligne
   n'a pas changé depuis la lecture (updated_at), sinon on relit et on refusionne. */
async function foyerSync(){
  if(!foyer||!Sync.session) return;
  if(foyerBusy){ foyerAgain=true; return; }
  clearTimeout(foyerTimer); foyerTimer=null;
  foyerBusy=true; const errBefore=foyerErr;
  try{
    /* rien de neuf ici : on ne télécharge le foyer que si quelqu'un d'autre y a écrit */
    if(foyerRev&&foyerBase&&foyerCanon(foyerLocal())===foyerCanon(foyerBase)){
      const h=await foyerApi('/rest/v1/shared_lists?select=updated_at&id=eq.'+foyer.id);
      if(h&&h.length&&h[0].updated_at===foyerRev){ foyerErr=''; return; }
    }
    for(let attempt=0;attempt<4;attempt++){
      const rows=await foyerApi('/rest/v1/shared_lists?select=data,updated_at&id=eq.'+foyer.id);
      if(!rows||!rows.length){ foyerErr='Ce foyer n’existe plus'; return; }
      const rem=rows[0].data||{}; let rev=rows[0].updated_at; const loc=foyerLocal();
      const merged=foyerMerge(foyerBase,loc,rem);
      if(foyerCanon(merged)!==foyerCanon(rem)){
        const w=await foyerApi('/rest/v1/shared_lists?id=eq.'+foyer.id+'&updated_at=eq.'+encodeURIComponent(rev),{method:'PATCH',prefer:'return=representation',body:{data:merged,updated_at:new Date().toISOString()}});
        if(!w||!w.length){ await new Promise(r=>setTimeout(r,150+Math.random()*300)); continue; } // quelqu'un a écrit entre-temps
        rev=w[0].updated_at||null;
      }
      foyerRev=rev;
      foyerBase=JSON.parse(JSON.stringify(merged)); save(FOYER_BASE,foyerBase);
      if(foyerCanon(merged)!==foyerCanon(loc)){
        const gone=loc.selection.filter(id=>!merged.selection.includes(id)), come=merged.selection.filter(id=>!loc.selection.includes(id));
        foyerApplyLocal(merged); foyerRerender(); foyerTell(gone,come,loc);
      }
      foyerErr=''; return;
    }
    foyerErr='Synchro du foyer en attente, nouvel essai bientôt';
  }catch(e){ foyerErr=navigator.onLine===false?'Hors ligne':e.message; }
  finally{ foyerBusy=false; if(foyerErr!==errBefore){ foyerMark(); drawFoyerBox(); } if(foyerAgain){ foyerAgain=false; foyerSchedule(); } }
}
/* le menu a changé depuis un autre téléphone : le dire, et pouvoir reprendre une recette retirée */
function foyerTell(gone,come,before){
  const name=id=>{ const r=byId(id); return r?r.title:''; };
  if(gone.length){
    const one=gone.length===1&&name(gone[0]);
    toast((one?'« '+one+' » retirée':gone.length+' recettes retirées')+' du menu par le foyer',()=>{
      gone.forEach(id=>{ selection.add(id); if(before.plan&&before.plan[id]) plan[id]=before.plan[id]; });
      save(LS.selection,[...selection]); save('cd_plan',plan); touch(); foyerRerender(); });
  } else if(come.length){
    const one=come.length===1&&name(come[0]);
    toast((one?'« '+one+' » ajoutée':come.length+' recettes ajoutées')+' au menu par le foyer');
  }
}
function foyerRerender(){ refreshSelUI(); renderRecipes(); renderShop(); renderWeek(); renderFridge(); if(typeof duoRerender==='function') duoRerender(); }
function foyerSchedule(){ if(!foyer) return; clearTimeout(foyerTimer); foyerTimer=setTimeout(foyerSync,900); }
function foyerStartPoll(){ clearInterval(foyerPoll); if(!foyer) return;
  foyerPoll=setInterval(()=>{ if(document.visibilityState==='visible') foyerSync(); }, currentView==='shop'?4000:10000); }
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') foyerSync(); });
window.addEventListener('online',()=>foyerSync());
window.addEventListener('offline',()=>{ if(foyer){ foyerErr='Hors ligne'; foyerMark(); } });
/* l'iPhone peut fermer l'app dès qu'on la quitte : une coche qui attend son envoi part tout de suite */
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden'&&foyerTimer) foyerSync(); });
window.addEventListener('pagehide',()=>{ if(foyerTimer) foyerSync(); });

/* chaque modification locale part vers le foyer */
const _touch=touch;
touch=function(){ _touch(); foyerSchedule(); };
/* au supermarché, on rafraîchit plus souvent */
const _switchView=switchView;
switchView=function(v){ _switchView(v); foyerStartPoll(); if(v==='shop') foyerSync(); };
$$('.tab').forEach(t=>t.onclick=()=>{ if(currentView===t.dataset.view) window.scrollTo({top:0,behavior:'smooth'}); else switchView(t.dataset.view); });

/* ---- Réglages : rubrique Foyer ---- */
const _renderSettingsSheet2=renderSettingsSheet;
renderSettingsSheet=function(){
  _renderSettingsSheet2();
  const sec=[...document.querySelectorAll('#sheet .sec')].find(x=>x.textContent.trim()==='Compte');
  const g=document.createElement('div'); g.id='foyerBox';
  sec.parentNode.insertBefore(g,sec);
  drawFoyerBox();
};
function drawFoyerBox(){
  const g=$('#foyerBox'); if(!g) return;
  const logged=Sync.enabled&&Sync.session;
  let inner;
  if(!logged) inner=`<div class="rw"><span class="ico" style="background:#FF6B6B"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z" stroke-linejoin="round"/></svg></span><div class="b"><div class="t" style="font-weight:500">Foyer partagé</div><div class="m">Connecte-toi à ton compte (plus bas) pour partager le menu, les courses et le stock avec quelqu’un.</div></div></div>`;
  else if(!foyer) inner=`<div class="rw"><span class="ico" style="background:#FF6B6B"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z" stroke-linejoin="round"/></svg></span><div class="b"><div class="t" style="font-weight:500">Foyer partagé</div><div class="m">Le même menu, les mêmes courses et le même stock sur deux téléphones, cochés en direct.</div></div></div>
      <div class="rw" id="fyCreate" style="color:var(--accT);font-weight:600;cursor:pointer">Créer un foyer</div>
      <div class="rw" style="gap:8px"><input id="fyCode" placeholder="Code reçu (6 lettres)" maxlength="7" autocapitalize="characters" autocomplete="off" style="flex:1;border:1px solid var(--ln);border-radius:9px;padding:8px 10px;background:var(--sur2);font-size:1rem;text-transform:uppercase;min-width:0"><button class="go" id="fyJoin">Rejoindre</button></div>`;
  else inner=`<div class="rw"><span class="ico" style="background:#FF6B6B"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z" stroke-linejoin="round"/></svg></span><div class="b"><div class="t" style="font-weight:500">Foyer partagé</div><div class="m ${foyerErr?'warn':'ok'}">${foyerErr?escapeHtml(foyerErr):'Menu, courses et stock partagés'}</div></div></div>
      <div class="rw"><div class="b"><div class="m">Code à donner à l’autre personne</div><div class="t mono" style="font-size:1.375rem;letter-spacing:.18em">${foyer.code}</div></div><button class="go" id="fyCopy">Copier</button></div>
      <div class="rw" id="fyLeave" style="color:var(--red);cursor:pointer">Quitter le foyer</div>`;
  g.innerHTML=`<div class="sec"><span>Foyer</span></div><div class="grp" style="margin:0 16px">${inner}</div>`;
  const c=$('#fyCreate'); if(c) c.onclick=async()=>{ c.textContent='Création…'; try{ const code=await foyerCreate(); toast('Foyer créé, code '+code); }catch(e){ toast(e.message); } drawFoyerBox(); };
  const j=$('#fyJoin'); if(j) j.onclick=async()=>{ j.textContent='…'; try{ await foyerJoin($('#fyCode').value); toast('Foyer rejoint'); }catch(e){ toast(e.message); } drawFoyerBox(); };
  const cp=$('#fyCopy'); if(cp) cp.onclick=()=>{ copy('Rejoins mon foyer sur Cookie Do (Réglages, Foyer) avec le code '+foyer.code+' : https://cookie-do.netlify.app'); toast('Code copié'); };
  const l=$('#fyLeave'); if(l) l.onclick=()=>confirmSheet('Quitter le foyer ?','Le menu et la liste ne seront plus partagés avec les autres membres. Tes données restent sur ce téléphone.','Quitter le foyer',()=>{ foyerLeave(); openAccountSheet(); });
}
/* courses : rappeler que la liste est partagée */
const _renderShop2=renderShop;
renderShop=function(){ _renderShop2(); foyerMark(); };
function foyerMark(){
  const s=$('#shopSub'); if(!s) return; const old=s.querySelector('.fy'); if(old) old.remove();
  if(!foyer) return;
  const off=foyerErr==='Hors ligne';
  s.insertAdjacentHTML('beforeend',foyerErr?` <span class="fy" style="color:var(--warn)">· ${off?'hors ligne, envoi au retour du réseau':'partage en attente'}</span>`:' <span class="fy" style="color:var(--accT)">· partagée</span>');
}
/* déconnexion : on quitte aussi le foyer sur cet appareil */
const _doSignOut=doSignOut;
doSignOut=async function(){ const r=await _doSignOut(); setFoyer(null); return r; };

/* ---- le foyer suit le compte : un nouveau téléphone, ou une reconnexion, le retrouve sans retaper le code ---- */
const _snapshotF=snapshot;
snapshot=function(){ const s=_snapshotF(); s.foyer=foyer?{id:foyer.id,code:foyer.code}:null; return s; };
const _mergeSnapF=mergeSnap;
mergeSnap=function(base,loc,rem){
  const out=_mergeSnapF(base,loc,rem), same=(a,b)=>((a&&a.id)||null)===((b&&b.id)||null);
  if(!('foyer' in rem)) out.foyer=loc.foyer;                       // copie écrite par une ancienne version : rien à en déduire
  else if(!base||!('foyer' in base)) out.foyer=loc.foyer||rem.foyer; // premier passage : on garde le foyer là où il y en a un
  else out.foyer=same(base.foyer,loc.foyer)?rem.foyer:loc.foyer;
  return out;
};
const _applySnapshotF=applySnapshot;
applySnapshot=function(s){
  _applySnapshotF(s);
  if(!s||typeof s!=='object'||!('foyer' in s)) return;
  if(s.foyer&&s.foyer.id&&(!foyer||foyer.id!==s.foyer.id)){ setFoyer({id:s.foyer.id,code:s.foyer.code}); foyerBase={}; save(FOYER_BASE,foyerBase); foyerSync(); }
  else if(!s.foyer&&foyer) setFoyer(null);
};

foyerStartPoll(); if(foyer) foyerSync();
