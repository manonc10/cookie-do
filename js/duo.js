/* Cookie Do 5.7 : le foyer a des prénoms.
   Qui a coché quel article, qui cuisine quel plat, qui fait les courses, et cuisiner à deux
   en direct (chacun ses étapes, on voit où en est l'autre). Tout voyage dans foyerX
   (voir foyer.js) : members {uid:{n}}, by {cléArticle:uid}, cooks {recette:uid|'all'},
   roles {shopper:uid}, duo {'recette|on':1, 'recette|a|3':uid (attribuée), 'recette|d|3':uid (faite)}. */

const NAME_KEY='cd_myName', INVITE_KEY='cd_foyerInvite';
function myId(){ return (Sync.session&&Sync.session.user&&Sync.session.user.id)||null; }
function defaultName(){ const e=(Sync.session&&Sync.session.user&&Sync.session.user.email)||''; const n=e.split('@')[0].split(/[^a-zA-ZÀ-ÿ]/)[0]; return n?n[0].toUpperCase()+n.slice(1).toLowerCase():'Moi'; }
function myName(){ return String(load(NAME_KEY,'')||defaultName()).replace(/["'<>&]/g,'').slice(0,20)||'Moi'; }
const escA=s=>escapeHtml(s).replace(/"/g,'&quot;');
function members(){
  const ids=Object.keys(foyerX.members||{}).sort(), me=myId();
  const list=ids.map((id,i)=>({id,name:String((foyerX.members[id]||{}).n||'?'),c:i%4,me:id===me}));
  list.forEach(m=>{ const one=m.name[0].toUpperCase(); m.ini=list.filter(x=>x.name[0].toUpperCase()===one).length>1?m.name.slice(0,2):one; });
  return list;
}
function memberOf(id){ return members().find(m=>m.id===id)||null; }
function avHtml(id,cls){ const m=memberOf(id); return m?`<span class="av c${m.c} ${cls||''}" title="${escA(m.name)}">${escapeHtml(m.ini)}</span>`:''; }
function shared(){ return !!foyer&&members().length>1; }

/* avant chaque envoi : mon prénom est inscrit, chaque coche a son auteur, rien ne traîne d'un plat sorti du menu */
function foyerXPrep(){
  const me=myId(); if(!foyer||!me) return; let ch=false;
  const n=myName(); if(!foyerX.members[me]||foyerX.members[me].n!==n){ foyerX.members[me]={n}; ch=true; }
  shopChecked.forEach(k=>{ if(!foyerX.by[k]){ foyerX.by[k]=me; ch=true; } });
  Object.keys(foyerX.by).forEach(k=>{ if(!shopChecked.has(k)){ delete foyerX.by[k]; ch=true; } });
  Object.keys(foyerX.cooks).forEach(id=>{ if(!selection.has(id)){ delete foyerX.cooks[id]; ch=true; } });
  Object.keys(foyerX.duo).forEach(k=>{ if(!selection.has(k.split('|')[0])){ delete foyerX.duo[k]; ch=true; } });
  if(ch) saveFoyerX();
}

/* ---- courses : l'article pris est rayé, avec l'initiale de qui l'a pris ---- */
const _renderShopDuo=renderShop;
renderShop=function(){
  _renderShopDuo();
  if(!shared()) return;
  $$('#shopList .rw.d[data-k]').forEach(row=>{ const a=avHtml(foyerX.by[row.dataset.k]||myId()); if(a) row.insertAdjacentHTML('beforeend',a); });
};

/* le générateur de QR n'était plus chargé depuis la 4.4 (« QR indisponible » au partage des étapes) :
   il revient, téléchargé seulement quand on en a besoin */
let qrLoad=null;
function needQR(){ if(typeof renderQR==='function') return Promise.resolve();
  return qrLoad||(qrLoad=new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src='js/vendor/qrcode.js?v=39'; s.onload=ok; s.onerror=()=>{ qrLoad=null; ko(); }; document.head.appendChild(s); })); }
const _openShareSheetDuo=openShareSheet;
openShareSheet=async function(){ try{ await needQR(); }catch(e){} _openShareSheetDuo(); };

/* ---- Réglages : les membres, mon prénom, l'invitation ---- */
function inviteLink(){ return location.origin+location.pathname+'#foyer='+foyer.code; }
const _drawFoyerBoxDuo=drawFoyerBox;
drawFoyerBox=function(){
  _drawFoyerBoxDuo();
  const g=$('#foyerBox'); if(!g||!foyer||!myId()) return;
  foyerXPrep();
  const grp=g.querySelector('.grp'), codeRow=g.querySelector('#fyCopy').closest('.rw');
  const rows=members().map(m=>`<div class="rw fy-m">${avHtml(m.id,'lg')}<div class="b"><div class="t" style="font-weight:500">${escapeHtml(m.name)}</div></div>${m.me?'<button type="button" class="go" id="fyName">Modifier</button>':''}</div>`).join('');
  codeRow.insertAdjacentHTML('beforebegin',rows);
  codeRow.outerHTML=`<div class="rw fy-inv"><div id="fyQr"></div><div class="b"><div class="m">Code du foyer</div><div class="t mono" style="font-size:1.25rem;letter-spacing:.16em">${foyer.code}</div><button type="button" class="go" id="fyShare" style="margin-top:8px">Inviter</button></div></div>`;
  needQR().then(()=>{ const q=$('#fyQr'); if(q) renderQR(q,inviteLink()); }).catch(()=>{ const q=$('#fyQr'); if(q) q.remove(); });
  $('#fyShare').onclick=async()=>{ const text='Rejoins mon foyer sur Cookie Do. Code : '+foyer.code, url=inviteLink();
    if(navigator.share){ try{ await navigator.share({title:'Cookie Do',text,url}); }catch(e){} } else { copy(text+' '+url); toast('Invitation copiée'); } };
  const nb=$('#fyName'); if(nb) nb.onclick=()=>{
    const row=nb.closest('.rw');
    row.innerHTML=`<input id="fyNameIn" aria-label="Mon prénom" maxlength="20" value="${escA(myName())}" autocomplete="given-name" style="flex:1;border:1px solid var(--ln);border-radius:9px;padding:8px 10px;background:var(--sur2);font-size:1rem;min-width:0"><button type="button" class="go" id="fyNameOk">OK</button>`;
    const inp=$('#fyNameIn'); inp.focus(); inp.select();
    const ok=()=>{ const v=inp.value.trim(); if(v){ save(NAME_KEY,v); foyerXPrep(); touch(); } drawFoyerBox(); renderShop(); renderWeek(); };
    $('#fyNameOk').onclick=ok; inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); ok(); } };
  };
};

/* ---- invitation par lien : cookie-do…/#foyer=CODE ---- */
(function(){ const m=location.hash.match(/^#foyer=([A-Za-z0-9]{6})$/); if(!m) return; save(INVITE_KEY,m[1].toUpperCase()); try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){} })();
function tryInvite(){
  const code=load(INVITE_KEY,null); if(!code) return;
  const clear=()=>{ try{ localStorage.removeItem(INVITE_KEY); }catch(e){} };
  if(foyer){ clear(); if(foyer.code!==code) toast('Tu es déjà dans un foyer. Quitte-le dans les Réglages pour en rejoindre un autre.'); return; }
  if(!myId()){ openAccountSheet(); toast('Connecte-toi ou crée un compte pour rejoindre le foyer'); return; }
  clear();
  confirmSheet('Rejoindre le foyer ?','Le menu, les courses et le stock seront partagés avec les autres membres.','Rejoindre',async()=>{ try{ await foyerJoin(code); toast('Foyer rejoint'); }catch(e){ toast(e.message); } });
  const b=$('#cfOk'); if(b) b.classList.remove('danger'), b.classList.add('pri');
}
const _afterLoginDuo=afterLogin;
afterLogin=async function(){ await _afterLoginDuo(); tryInvite(); };
setTimeout(tryInvite,2500);

/* ---- Semaine : qui cuisine, qui fait les courses ---- */
function whoHtml(v){
  if(v==='all') return `<span class="avs">${members().slice(0,3).map(m=>avHtml(m.id)).join('')}</span>`;
  return (v&&avHtml(v))||'<span class="av none" aria-hidden="true">+</span>';
}
function whoLabel(v){ if(v==='all') return 'Ensemble'; const m=memberOf(v); return m?m.name:''; }
function openWhoSheet(title,cur,withAll,set){
  const sh=$('#sheet'), opts=[...members().map(m=>[m.id,avHtml(m.id,'lg'),m.name])];
  if(withAll) opts.push(['all',whoHtml('all'),'Ensemble']);
  opts.push(['','<span class="av none lg" aria-hidden="true"></span>','Personne']);
  sh.innerHTML=`<div class="grab"></div><div class="sh-head"><h3>${title}</h3><button class="sh-x" id="whClose" aria-label="Fermer">${xSvg()}</button></div>
    <div class="grp" style="margin:8px 16px 16px">${opts.map(([v,a,l])=>`<button type="button" class="rw who-opt" data-v="${v}" aria-pressed="${(cur||'')===v}">${a}<span class="b">${escapeHtml(l)}</span>${(cur||'')===v?checkSvg():''}</button>`).join('')}</div>`;
  openSheet(); $('#whClose').onclick=closeSheet;
  sh.querySelectorAll('.who-opt').forEach(b=>b.onclick=()=>{ set(b.dataset.v||null); saveFoyerX(); touch(); closeSheet(); renderWeek(); });
}
const _renderWeekDuo=renderWeek;
renderWeek=function(){
  _renderWeekDuo();
  const old=$('#weekRoles'); if(old) old.remove();
  if(!shared()) return;
  const ids=[...selection].filter(id=>byId(id)&&!isExtra(byId(id)));
  const idOf=t=>ids.find(id=>byId(id).title===t);
  const btn=(id,cls)=>{ const v=foyerX.cooks[id]; return `<button type="button" class="who ${cls||''}" data-id="${id}" aria-label="Qui cuisine${v?' : '+whoLabel(v):''}">${whoHtml(v)}</button>`; };
  const tn=$('#weekTonight .tn-t'), tid=tn&&idOf(tn.textContent);
  if(tid) $('#weekTonight .tn-k').insertAdjacentHTML('beforeend',btn(tid,'tn'));
  $$('#weekList .rw').forEach(row=>{ const t=row.querySelector('.t'), id=t&&idOf(t.textContent); if(!id) return;
    const ch=row.querySelector('.chev'); if(ch) ch.insertAdjacentHTML('beforebegin',btn(id)); else row.insertAdjacentHTML('beforeend',btn(id)); });
  $$('#view-week .who').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const id=b.dataset.id;
    openWhoSheet('Qui cuisine ?',foyerX.cooks[id],true,v=>{ if(v) foyerX.cooks[id]=v; else delete foyerX.cooks[id]; }); });
  if(!ids.length) return;
  const sv=foyerX.roles.shopper, count={}; ids.forEach(id=>{ const v=foyerX.cooks[id]; if(v) count[v]=(count[v]||0)+1; });
  const sum=[...members().filter(m=>count[m.id]).map(m=>`${escapeHtml(m.name)} ${count[m.id]}`),...(count.all?['ensemble '+count.all]:[])].join(' · ');
  const box=document.createElement('div'); box.id='weekRoles';
  box.innerHTML=`<div class="grp"><button type="button" class="rw" id="wrShop">${whoHtml(sv)}<span class="b"><span class="t" style="font-weight:500">Les courses</span>${sv&&memberOf(sv)?`<span class="m">${escapeHtml(memberOf(sv).name)} s’en charge</span>`:''}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M9 5.5l6.5 6.5L9 18.5"/></svg></button></div>${sum?`<div class="wr-sum">Aux fourneaux : ${sum}</div>`:''}`;
  $('#weekList').after(box);
  $('#wrShop').onclick=()=>openWhoSheet('Qui fait les courses ?',sv,false,v=>{ if(v) foyerX.roles.shopper=v; else delete foyerX.roles.shopper; });
};

/* ---- cuisiner à deux, en direct ---- */
let duoView=null, duoDraft=null, duoPos=null;
const dk=(rid,t,i)=>rid+'|'+t+'|'+i;
function duoOn(rid){ return !!foyer&&!!foyerX.duo[rid+'|on']; }
function duoWho(rid,i){ return foyerX.duo[dk(rid,'a',i)]||null; }
function duoDone(rid,i){ return !!foyerX.duo[dk(rid,'d',i)]; }
function duoStop(rid){ Object.keys(foyerX.duo).forEach(k=>{ if(k.startsWith(rid+'|')) delete foyerX.duo[k]; }); saveFoyerX(); touch(); }
/* poids d'une étape pour équilibrer : une heure de mijotage n'occupe personne une heure */
function stepMin(r,i){ const s=stepSecs(r,i); return s?Math.min(5,Math.max(1,Math.round(s/60))):2; }
/* répartition proposée : chaque étape va à la personne la moins chargée en minutes */
function duoPropose(r){
  const ms=members(), load_={}, out={}; ms.forEach(m=>load_[m.id]=0);
  r.steps.forEach((s,i)=>{ const m=ms.reduce((a,b)=>load_[b.id]<load_[a.id]?b:a); out[i]=m.id; load_[m.id]+=stepMin(r,i); });
  return out;
}
function stepPlain(r,i){ const d=document.createElement('div'); d.innerHTML=stepText(r,r.steps[i],scaleFactor(r)); return d.textContent; }

function renderDuoSplit(){
  const rid=currentCook, r=byId(rid), ms=members();
  if(!duoDraft){ duoDraft={}; r.steps.forEach((s,i)=>{ duoDraft[i]=duoWho(rid,i); }); if(!r.steps.every((s,i)=>memberOf(duoDraft[i]))) duoDraft=duoPropose(r); }
  $('#cookMeta').textContent='Qui fait quoi';
  const tot=ms.map(m=>{ const mine=r.steps.map((s,i)=>i).filter(i=>duoDraft[i]===m.id); return `${escapeHtml(m.name)} · ${mine.length} étape${mine.length>1?'s':''}`; });
  $('#cookInner').innerHTML=`<div class="grp duo-split">${r.steps.map((s,i)=>{ const m=memberOf(duoDraft[i])||ms[0];
      return `<div class="rw"><span class="num">${i+1}</span><span class="b duo-t">${escapeHtml(stepPlain(r,i))}</span><button type="button" class="duo-chip c${m.c}" data-i="${i}">${escapeHtml(m.name)}</button></div>`; }).join('')}</div>
    <div class="duo-tot">${tot.map(t=>`<span>${t}</span>`).join('')}</div>
    <div class="ck-nav"><button class="btn" id="dsBack" type="button">Retour</button><button class="btn pri" id="dsGo" type="button">Commencer à ${ms.length===2?'deux':'plusieurs'}</button></div>`;
  $$('#cookInner .duo-chip').forEach(b=>b.onclick=()=>{ const i=+b.dataset.i, ix=ms.findIndex(m=>m.id===duoDraft[i]); duoDraft[i]=ms[(ix+1)%ms.length].id; const top=$('#cookModal .modal-body').scrollTop; renderDuoSplit(); $('#cookModal .modal-body').scrollTop=top; });
  $('#dsBack').onclick=()=>{ duoView=null; duoDraft=null; renderCookBody(); };
  $('#dsGo').onclick=()=>{
    Object.keys(foyerX.duo).forEach(k=>{ if(k.startsWith(rid+'|a|')) delete foyerX.duo[k]; });
    r.steps.forEach((s,i)=>{ foyerX.duo[dk(rid,'a',i)]=duoDraft[i]; }); foyerX.duo[rid+'|on']=1;
    const cs=cookState[rid]; delete cs.list; save(LS.cookState,cookState);
    saveFoyerX(); touch(); foyerSync(); duoView=null; duoDraft=null; duoPos=null; renderCookBody(); $('#cookModal .modal-body').scrollTop=0;
  };
}
function renderDuoStep(){
  const rid=currentCook, r=byId(rid), n=r.steps.length, me=myId(), factor=scaleFactor(r);
  const all=r.steps.map((s,i)=>i), mine=all.filter(i=>duoWho(rid,i)===me), nDone=all.filter(i=>duoDone(rid,i)).length;
  let p=duoPos; if(p==null||p>=mine.length){ p=mine.findIndex(i=>!duoDone(rid,i)); }
  const finished=p<0, i=finished?-1:mine[p], allDone=nDone===n;
  const others=members().filter(m=>!m.me).map(m=>{ const theirs=all.filter(x=>duoWho(rid,x)===m.id), cur=theirs.find(x=>!duoDone(rid,x));
    return `<div class="rw">${avHtml(m.id,'lg')}<div class="b"><div class="t">${escapeHtml(m.name)}${cur!=null?' · étape '+(cur+1):''}</div><div class="m">${cur!=null?escapeHtml(stepPlain(r,cur)):theirs.length?'a fini ses étapes':'aucune étape'}</div></div></div>`; }).join('');
  $('#cookMeta').textContent=finished?(allDone?'Tout est fait':'Tes étapes sont faites'):`Ton étape ${p+1} sur ${mine.length} · étape ${i+1} de la recette`;
  const qtyOf=([q,u,item,aisle])=>{ const sc=niceQty(q,u,factor,aisle); return (sc!=null?`<b>${fmtQty(sc)}${u?' '+unitLabel(u,sc):''}</b> `:'')+itemFor(item,sc,u); };
  let body='';
  if(!finished){ const m=stepMeta(r,i), secs=stepSecs(r,i), ings=(m.ing||[]).map(x=>r.ingredients[x]).filter(Boolean);
    body=`<div class="ck-txt">${stepText(r,r.steps[i],factor)}</div>
      ${ings.length?`<div class="ck-ings">${ings.map(g=>`<span>${qtyOf(g)}</span>`).join('')}</div>`:''}
      ${m.mark?`<div class="ck-mark">${m.mark}</div>`:''}
      ${secs?`<button class="ck-timer" id="ckTimer" type="button"><b>${fmtSecs(secs)}</b>Lancer le minuteur</button>`:''}
      ${m.why?`<details class="stp-why ck-why"><summary>Pourquoi ?</summary><div>${m.why}</div></details>`:''}`;
  }
  $('#cookInner').innerHTML=`<div class="ck-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${nDone}"><i style="width:${nDone/n*100}%"></i></div>
    <div class="ck-body">${body}<div class="ck-lab">${finished?'Les autres':'Pendant ce temps'}</div><div class="grp duo-others">${others}</div></div>
    <div class="ck-links"><button class="ck-all" id="ckAll" type="button">Voir toute la recette</button><button class="ck-all" id="ckSolo" type="button">Arrêter le mode à deux</button></div>
    <div class="ck-nav">${!finished&&p>0?'<button class="btn" id="ckPrev" type="button">Précédente</button>':'<span></span>'}<button class="btn pri" id="ckNext" type="button">${finished?'Marquer comme cuisiné':'Fait, étape suivante'}</button></div>`;
  const tb=$('#ckTimer'); if(tb) tb.onclick=()=>startTimer(stepSecs(r,i),'Étape '+(i+1));
  const pv=$('#ckPrev'); if(pv) pv.onclick=()=>{ duoPos=p-1; renderDuoStep(); };
  $('#ckAll').onclick=()=>{ cookState[rid].list=true; save(LS.cookState,cookState); renderCookBody(); $('#cookModal .modal-body').scrollTop=0; };
  $('#ckSolo').onclick=()=>{ duoStop(rid); duoPos=null; renderCookBody(); };
  $('#ckNext').onclick=()=>{
    if(finished){ duoPos=null; markDone(rid); return; }
    foyerX.duo[dk(rid,'d',i)]=me; saveFoyerX(); touch(); foyerSync();
    duoPos=null; renderDuoStep(); $('#cookModal .modal-body').scrollTop=0;
  };
}
const _renderCookBodyDuo=renderCookBody;
renderCookBody=function(){
  const rid=currentCook, cs=cookState[rid];
  if(duoView==='split'&&shared()){ renderDuoSplit(); return; }
  if(duoOn(rid)&&!cs.list&&myId()){ renderDuoStep(); return; }
  _renderCookBodyDuo();
  if(!shared()||cs.list||(cs.cur!=null&&cs.cur>=0)) return;
  const links=$('#cookInner .ck-links'); if(!links||$('#ckDuo')) return;
  links.insertAdjacentHTML('afterbegin',`<button class="ck-all" id="ckDuo" type="button">Cuisiner à ${members().length===2?'deux':'plusieurs'}</button>`);
  $('#ckDuo').onclick=()=>{ duoView='split'; duoDraft=null; renderCookBody(); $('#cookModal .modal-body').scrollTop=0; };
};
const _closeCookDuo=closeCook;
closeCook=function(){ duoView=null; duoDraft=null; duoPos=null; _closeCookDuo(); };
$('#cookClose').onclick=closeCook;
/* ce que l'autre vient de faire arrive sans toucher à l'écran : on redessine l'étape, pas la répartition en cours */
let duoSeen='';
function duoRerender(){
  if($('#foyerBox')&&!$('#fyNameIn')) drawFoyerBox();
  if(!currentCook||!byId(currentCook)||duoView==='split') return;
  const sig=JSON.stringify(Object.keys(foyerX.duo).filter(k=>k.startsWith(currentCook+'|')).sort().map(k=>[k,foyerX.duo[k]]));
  if(sig===duoSeen) return; duoSeen=sig;
  const top=$('#cookModal .modal-body').scrollTop; renderCookBody(); $('#cookModal .modal-body').scrollTop=top;
}
/* en cuisine à deux, on relit le foyer aussi souvent qu'au supermarché */
setInterval(()=>{ if(currentCook&&duoOn(currentCook)&&document.visibilityState==='visible') foyerSync(); },4000);

if(document.readyState!=='loading'){ renderShop(); renderWeek(); }
