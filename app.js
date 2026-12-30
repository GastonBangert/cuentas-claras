// Cuentas Claras: lógica de la app (va en un archivo aparte para poder bloquear código inyectado).
{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CUR={ARS:'$',USD:'US$',EUR:'€',BRL:'R$',UYU:'$U',CLP:'CLP$'};
const fmtC=(n,c)=>c&&c!=='ARS'?CUR[c]+' '+fmt(n).slice(2):fmt(n);
// Valor en pesos de un gasto (si está en otra moneda, se usa la cotización de la juntada).
const val=(m,x)=>x.cur&&x.cur!=='ARS'?Math.round(x.amount*((m.rates||{})[x.cur]||0)*100)/100:x.amount;
const xAmt=(m,x)=>x.cur&&x.cur!=='ARS'?fmtC(x.amount,x.cur)+((m.rates||{})[x.cur]?' = '+fmt(val(m,x)):' (falta cotización)'):fmt(x.amount);
const CATS=[['comida','🍖','Comida'],['bebida','🍺','Bebida'],['super','🛒','Súper'],['transporte','🚗','Transporte'],['alojamiento','🏠','Alojamiento'],['salidas','🎉','Salidas'],['otros','📦','Otros']];
const catOf=x=>x.cat||guessCat(x.desc)||'otros',catInfo=c=>CATS.find(k=>k[0]===c)||CATS[CATS.length-1];
// Si no eligen categoría, la adivinamos por el concepto.
function guessCat(d){d=(d||'').toLowerCase();if(!d)return '';
  const R=[['bebida',/birra|cerve|vino|fernet|bebida|gaseosa|coca|hielo|agua|trago|whisky|vodka|gin\b|champ|aperitivo|sidra/],['comida',/carne|asado|chori|pizza|empanada|\bpan\b|comida|helado|postre|factura|achura|pollo|verdura|ensalada|sushi|hambur|carb[oó]n|le[nñ]a|cena|almuerzo|desayuno|picada|queso|fiambre|torta/],['super',/s[uú]per|chino|almac[eé]n|mercado|kiosco|descartable|servilleta|vaso|plato/],['transporte',/nafta|combustible|gasoil|peaje|uber|taxi|cabify|didi|remis|colectivo|tren|estacionamiento|cochera|vuelo|pasaje|micro/],['alojamiento',/airbnb|hotel|caba[nñ]a|alquiler|hostel|quinta|depto|departamento|camping/],['salidas',/entrada|boliche|\bbar\b|cine|recital|show|excursi|teatro|museo/]];
  for(const [c,r] of R)if(r.test(d))return c;return ''}
const fmt=n=>'$ '+(Math.round(n*100)/100).toLocaleString('es-AR',{minimumFractionDigits:0,maximumFractionDigits:2});
const uid=()=>{try{const a=new Uint8Array(15);crypto.getRandomValues(a);return [...a].map(b=>b.toString(36).padStart(2,'0')).join('').slice(0,22)}catch(e){return Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)}};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
// Montos como se escriben acá: "1.500" = mil quinientos, "1.500,50" o "2,5" con coma decimal.
const parseNum=s=>{s=String(s).trim().replace(/\s|\$/g,'');
  if(/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(s))s=s.replace(/\./g,'').replace(',','.');      // 1.500 · 12.000 · 1.500,50
  else if(/^\d{1,3}(,\d{3})+$/.test(s))s=s.replace(/,/g,'');                         // 1,500 (miles con coma)
  else if(/^\d*,\d*$/.test(s))s=s.replace(',','.');                                   // 2,5
  else if(!/^\d*\.?\d*$/.test(s))return NaN;                                          // cualquier otra cosa: inválido
  return s===''||s==='.'?NaN:Number(s)};

let meets={};      // id -> meeting
let cur=null;
let view='active';
let logN=15;
const fts=t=>{const d=new Date(t);return d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})};
let focus=null; // juntada abierta desde un link de invitación
const invLink=id=>location.origin+location.pathname+'#j-'+id;
// Claves de los links para editar y marca de "puedo editar" en este dispositivo.
const keyOf=id=>{try{return localStorage.getItem('cc-k-'+id)||''}catch(e){return ''}};
const edOf=id=>{try{return localStorage.getItem('cc-ed-'+id)==='1'}catch(e){return false}};
const setEd=(id,k)=>{try{if(k)localStorage.setItem('cc-k-'+id,k);localStorage.setItem('cc-ed-'+id,'1')}catch(e){}};
const editLink=id=>keyOf(id)?invLink(id)+'.'+keyOf(id):'';
const readHash=()=>{
  const g=/^#([mn])-([a-z0-9.~]+)$/i.exec(location.hash);   // link con varias juntadas (pasarlas a otro celular)
  if(g){const items=g[2].split('.').map(x=>x.split('~')).filter(([i,k])=>/^[a-z0-9]{10,}$/i.test(i)&&(!k||/^[a-z0-9]{20,}$/i.test(k))).slice(0,200);
    history.replaceState(null,'',location.pathname+location.search);readHash.imported=items.map(x=>x[0]);items.forEach(([i,k])=>{if(k)(readHash.keys=readHash.keys||{})[i]=k});focus=null;return}
  const h=/^#j-([a-z0-9]+)(?:\.([a-z0-9]{20,}))?$/i.exec(location.hash);focus=h?h[1]:null;
  // El link para editar trae la clave: la guardamos y la sacamos de la barra de direcciones.
  if(h&&h[2]){(readHash.keys=readHash.keys||{})[h[1]]=h[2];history.replaceState(null,'',location.pathname+location.search+'#j-'+h[1])}};
// Con la clave de un link para editar, este dispositivo se anota como editor.
async function joinKeys(){const ks=readHash.keys;if(!ks||!fb)return;readHash.keys=null;let ok=0;
  for(const [id,k] of Object.entries(ks)){if(edOf(id)&&keyOf(id)===k){ok++;continue}try{await fb.join(id,k);setEd(id,k);ok++}catch(e){console.error(e);toast('Ese link para editar no es válido')}}
  if(ok){render();if(Object.keys(ks).length===1)toast('Listo, ya podés cargar gastos')}}
const fdate=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?m[3]+'/'+m[2]+'/'+m[1]:''};
let fb=null, mode='local';
const LS='cc-cache-v1', MINE='cc-mis-juntadas';
let mine=[];const subs={};

function toast(t,act){const e=$('toast');e.textContent=t;e.classList.toggle('act',!!act);
  if(act){const b=document.createElement('button');b.type='button';b.textContent=act.label;b.onclick=()=>{e.classList.remove('on','act');clearTimeout(toast.t);act.fn()};e.appendChild(b)}
  e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on','act'),act?6000:1800)}
// Compartir: usa el menú del celular si existe; si no, abre WhatsApp.
function share(text){if(navigator.share)navigator.share({text}).catch(()=>{});else open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener')}

/* ---------- datos que llegan de afuera ---------- */
// Cualquiera con el link puede escribir en la juntada, así que todo lo que llega se revisa antes de mostrarlo.
// Los renglones válidos quedan exactamente iguales; los que tienen algo raro se ignoran.
const okId=v=>typeof v==='string'&&/^[\w-]{1,40}$/.test(v),okStr=(v,n)=>typeof v==='string'&&v.length<=n,okNum=v=>typeof v==='number'&&isFinite(v);
const okNums=o=>o==null||typeof o==='object'&&!Array.isArray(o)&&Object.entries(o).every(([k,v])=>okId(k)&&okNum(v)&&v>=0);
const okMember=p=>p&&okId(p.id)&&okStr(p.name,60)&&p.name.trim()&&(p.alias==null||okStr(p.alias,100))&&(p.pid==null||okId(p.pid));
const okExpense=x=>x&&okId(x.id)&&okId(x.payer)&&okNum(x.amount)&&x.amount>0&&(x.desc==null||okStr(x.desc,200))&&(x.among==null||Array.isArray(x.among)&&x.among.every(okId))
  &&(x.cur==null||Object.hasOwn(CUR,x.cur))&&(x.cat==null||okStr(x.cat,20))&&okNums(x.w)&&okNums(x.fx)&&(x.t==null||okNum(x.t));
const okPayment=y=>y&&okId(y.id)&&okId(y.from)&&okId(y.to)&&okNum(y.amount)&&y.amount>0;
// Transferencias elegidas a mano (quién le paga a quién).
const okPlan=v=>v&&typeof v==='object'&&Array.isArray(v.tr)&&v.tr.length<=500&&v.tr.every(okPayment);
const okLog=l=>l&&okStr(l.msg,500)&&okStr(l.a,20)&&okStr(l.who,60)&&okNum(l.t);
function clean(id,d){
  if(!d||typeof d!=='object')return null;
  const arr=(v,f)=>Array.isArray(v)?v.filter(f):[];
  const rates={};if(d.rates&&typeof d.rates==='object')for(const c of Object.keys(CUR))if(okNum(d.rates[c])&&d.rates[c]>0)rates[c]=d.rates[c];
  return{...d,id,name:okStr(d.name,100)&&d.name.trim()?d.name:'Juntada',date:typeof d.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)?d.date:'',
    members:arr(d.members,okMember),expenses:arr(d.expenses,okExpense),payments:arr(d.payments,okPayment),settled:arr(d.settled,v=>okStr(v,200)),log:arr(d.log,okLog),trashE:arr(d.trashE,okExpense),trashM:arr(d.trashM,okMember),trashP:arr(d.trashP,okPayment),prot:d.prot===true,
    ...(Object.keys(rates).length||d.rates?{rates}:{}),closed:okNum(d.closed)?d.closed:null,plan:okPlan(d.plan)?d.plan:null};
}

/* ---------- storage ---------- */
// Cada dispositivo recuerda qué juntadas creó o abrió (no se pueden listar las de otros).
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(meets));localStorage.setItem(MINE,JSON.stringify(mine))}catch(e){}}
function loadLocal(){try{mine=(JSON.parse(localStorage.getItem(MINE)||'[]')||[]).filter(okId);const o=JSON.parse(localStorage.getItem(LS)||'{}')||{},r={};for(const k of Object.keys(o)){if(!okId(k))continue;const c=clean(k,o[k]);if(c)r[k]=c}return r}catch(e){return{}}}
// Amigos frecuentes: se guardan en este dispositivo para reusarlos en todas las juntadas.
const AMI='cc-amigos';
function getAmigos(){try{return JSON.parse(localStorage.getItem(AMI)||'{}')||{}}catch(e){return{}}}
// La app ya no maneja alias ni CBU: se borran los que habían quedado en este dispositivo.
function dropAlias(){const am=getAmigos();let ch=false;for(const a of Object.values(am))if(a&&'alias' in a){delete a.alias;ch=true}if(ch)try{localStorage.setItem(AMI,JSON.stringify(am))}catch(e){}}
dropAlias();
// Las juntadas viejas pueden traer alias en sus integrantes y en el historial: no se muestran ni se vuelven a guardar.
const noAlias=p=>{const {alias:_,...q}=p;return q};
const logMsg=s=>/^Sumó a /.test(s)?s.replace(/ \(alias .*\)$/,''):/^Editó a /.test(s)?s.replace(/alias ".*" → ".*"$/,'datos de pago'):s;
function learn(m){
  const am=getAmigos();let ch=false;
  for(const p of m.members||[]){
    const k=p.pid&&am[p.pid]?p.pid:Object.keys(am).find(x=>am[x].name.toLowerCase()===p.name.toLowerCase())||p.pid||p.id;
    const prev=am[k]||{};const nx={pid:k,name:p.name,last:Math.max(prev.last||0,m.updated||0)};
    if(JSON.stringify(prev)!==JSON.stringify(nx)){am[k]=nx;ch=true}
  }
  if(ch)try{localStorage.setItem(AMI,JSON.stringify(am))}catch(e){}
}
function addMine(id){if(!mine.includes(id)){mine.push(id);saveLocal()}watch(id)}
function watch(id){
  if(!fb||subs[id])return;
  subs[id]=fb.watch(id,(data,cached)=>{
    if(data){const c=clean(id,JSON.parse(JSON.stringify(data)));if(c){meets[id]=c;learn(c);if(c.prot&&!edOf(id)&&!watch.checked?.[id]){(watch.checked=watch.checked||{})[id]=1;fb.isEditor(id).then(y=>{if(y){setEd(id,'');render()}})}}}
    else if(!cached){delete meets[id];mine=mine.filter(x=>x!==id);if(subs[id]){subs[id]();delete subs[id]}}
    saveLocal();
    const ae=document.activeElement,dlg=$('dlg').open;
    if(!dlg&&!(ae&&['memName','expAmt','expDesc'].includes(ae.id)&&ae.value))render();
  },err=>{console.error(err);toast('No se pudo leer una juntada')});
}
const yoKey=id=>'cc-yo-'+id;
function whoAmI(m){try{const id=localStorage.getItem(yoKey(m.id));return m.members.find(p=>p.id===id)?.name||''}catch(e){return ''}}
/* Guardado sin pisar a otros: en vez de reemplazar la juntada entera, se mandan solo los cambios
   (qué renglones se sacan y cuáles se agregan). Así, si dos personas cargan a la vez, quedan las dos cargas. */
const LISTS=['members','expenses','settled','payments','log','trashE','trashM','trashP'],FIELDS=['name','date','closed','rates','plan'];
const TRASH={expenses:'trashE',members:'trashM',payments:'trashP'};
const sj=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,y)=>(o[y]=x[y],o),{}):x);
const plain=v=>JSON.parse(JSON.stringify(v));
// La nube deja al final los renglones editados; "t" guarda su lugar para mostrarlos en el orden de siempre.
function stamp(nw,old){
  old=old||[];const was=new Set(old.map(sj)),pos=Object.fromEntries(old.map((x,i)=>[x.id,x.t??i]));let k=0;
  return (nw||[]).map(x=>x.t!=null||was.has(sj(x))?x:{...x,t:x.id in pos?pos[x.id]-0.5:Date.now()+(k++)});
}
const sorted=a=>(a||[]).map((x,i)=>[x.t??i,i,x]).sort((p,q)=>p[0]-q[0]||p[1]-q[1]).map(p=>p[2]);
const ordered=m=>m&&{...m,members:sorted(m.members),expenses:sorted(m.expenses)};
function changes(o,c){
  const rem={},add={},set={updated:c.updated};
  for(const f of LISTS){const a=o[f]||[],b=c[f]||[],sa=new Set(a.map(sj)),sb=new Set(b.map(sj));
    const r=a.filter(x=>!sb.has(sj(x))),n=b.filter(x=>!sa.has(sj(x)));if(r.length)rem[f]=r;if(n.length)add[f]=n}
  for(const f of FIELDS)if(sj(o[f]??null)!==sj(c[f]??null))set[f]=c[f]??null;
  return{set,rem,add};
}
async function save(m,a,msg){
  const old=meets[m.id];
  if(old&&!canEdit(old)){toast('Esta juntada es solo para ver. Pedí el link para editar.');return}
  const newKey=!old&&fb&&m.prot?uid()+uid():'';if(newKey)setEd(m.id,newKey);   // juntada nueva protegida: este dispositivo edita
  // Papelera: lo que se saca (o la versión vieja de lo que se edita) queda guardado para poder recuperarlo.
  if(old)for(const [f,tf] of Object.entries(TRASH)){const now=new Set((m[f]||[]).map(sj)),gone=(old[f]||[]).filter(x=>!now.has(sj(x)));if(gone.length)m={...m,[tf]:[...(m[tf]||old[tf]||[]),...gone.filter(x=>!(m[tf]||old[tf]||[]).some(y=>sj(y)===sj(x)))]}}
  setTimeout(()=>learn(m));
  if(a){m={...m,log:[...(m.log||[]),{t:Date.now(),who:whoAmI(m)||'Alguien',a,msg,...(fb&&fb.uid?{u:fb.uid}:{})}]}}
  m={...m,members:stamp(m.members,old&&old.members),expenses:stamp(m.expenses,old&&old.expenses)};
  m.updated=Date.now();meets[m.id]=m;
  if(!mine.includes(m.id))mine.push(m.id);
  saveLocal();render();
  if(fb){watch(m.id);const c=plain(m);try{
      if(!old){if(newKey)await fb.create(m.id,c,newKey);else await fb.set(m.id,c)}
      else{const ch=changes(plain(old),c);try{await fb.apply(m.id,ch)}catch(e){if(e&&e.code==='not-found')await fb.set(m.id,c);else throw e}}
    }catch(e){toast('No se pudo guardar. Revisá la conexión.');console.error(e)}}
}
function forget(id){
  delete meets[id];mine=mine.filter(x=>x!==id);if(cur===id)cur=null;if(focus===id){focus=null;history.replaceState(null,'',location.pathname+location.search)}
  if(subs[id]){subs[id]();delete subs[id]}saveLocal();render();
}
const isOwner=m=>!fb||!!(fb.uid&&m.owner===fb.uid);   // sin nube (solo este navegador) siempre se puede borrar
const canEdit=m=>!fb||!m||!m.prot||edOf(m.id);       // juntadas protegidas: solo con el link para editar
async function remove(id){
  delete meets[id];mine=mine.filter(x=>x!==id);if(cur===id)cur=null;saveLocal();render();
  if(subs[id]){subs[id]();delete subs[id]}
  if(fb){try{await fb.del(id)}catch(e){toast('No se pudo borrar')}}
}

/* ---------- math ---------- */
function compute(m){
  const bal={};m.members.forEach(p=>bal[p.id]={paid:0,owe:0});
  let total=0,missing=0;const cats={};
  m.expenses.forEach(x=>{
    const among=(x.among&&x.among.length?x.among:m.members.map(p=>p.id)).filter(id=>bal[id]);
    if(!bal[x.payer]||!among.length)return;
    const v=val(m,x);if(!(v>0)){missing++;return}                 // en otra moneda sin cotización: no cuenta todavía
    total+=v;bal[x.payer].paid+=v;const c=catOf(x);cats[c]=(cats[c]||0)+v;
    const k=v/x.amount,fx=x.fx||{},fixed=among.filter(id=>fx[id]!=null),rest=among.filter(id=>fx[id]==null);
    const w=id=>x.w&&x.w[id]>0?x.w[id]:1,tw=rest.reduce((s,id)=>s+w(id),0);   // partes de cada uno (1 si no se indicó)
    const fsum=fixed.reduce((s,id)=>s+fx[id]*k,0);
    fixed.forEach(id=>bal[id].owe+=fx[id]*k);                          // montos fijos
    if(rest.length)rest.forEach(id=>bal[id].owe+=(v-fsum)*w(id)/tw);  // el resto, en partes
    else if(fsum>0)fixed.forEach(id=>bal[id].owe+=(v-fsum)*fx[id]*k/fsum);  // redondeos
  });
  // Pagos ya hechos entre ellos: quien transfirió queda más a favor y quien recibió, menos.
  (m.payments||[]).forEach(y=>{if(bal[y.from]&&bal[y.to]){bal[y.from].sent=(bal[y.from].sent||0)+y.amount;bal[y.to].got=(bal[y.to].got||0)+y.amount}});
  const net=m.members.map(p=>{const b=bal[p.id];return{id:p.id,name:p.name,paid:b.paid,owe:b.owe,net:Math.round((b.paid-b.owe+(b.sent||0)-(b.got||0))*100)/100}});
  const cr=net.filter(n=>n.net>0.009).map(n=>({...n,r:n.net})).sort((a,b)=>b.r-a.r);
  const de=net.filter(n=>n.net<-0.009).map(n=>({...n,r:-n.net})).sort((a,b)=>b.r-a.r);
  const tr=[];let i=0,j=0;
  // Si alguien cambió a mano quién le paga a quién, vale eso mientras deje a todos a mano. Si cambiaron las cuentas, se vuelve a sugerir.
  const paidIds=new Set((m.payments||[]).map(y=>y.mid).filter(Boolean)),pend=(m.plan?m.plan.tr:[]).filter(y=>!paidIds.has(y.id));
  const left=Object.fromEntries(net.map(n=>[n.id,n.net]));
  const usable=pend.length>0&&pend.every(y=>{if(!(y.from in left&&y.to in left)||y.from===y.to)return false;left[y.from]+=y.amount;left[y.to]-=y.amount;return true})
    &&Object.values(left).every(v=>Math.abs(v)<0.01*(net.length+1));
  if(usable){const nm=Object.fromEntries(net.map(n=>[n.id,n.name]));
    return{total,net,cats,missing,plan:'on',tr:pend.map(y=>({from:nm[y.from],to:nm[y.to],fromId:y.from,toId:y.to,amount:y.amount,key:y.from+'>'+y.to+':'+y.amount,pid:y.id,h:!!y.h}))}}
  while(i<de.length&&j<cr.length){
    const a=Math.min(de[i].r,cr[j].r);
    if(a>0.009){const amount=Math.round(a*100)/100;tr.push({from:de[i].name,to:cr[j].name,fromId:de[i].id,toId:cr[j].id,amount,key:de[i].id+'>'+cr[j].id+':'+amount})}
    de[i].r-=a;cr[j].r-=a;
    if(de[i].r<0.01)i++;if(cr[j].r<0.01)j++;
  }
  return{total,net,tr,cats,missing,plan:pend.length?'off':null};
}

/* ---------- cambiar quién le paga a quién ---------- */
// Cambia una transferencia y acomoda las demás para que todos sigan quedando a mano.
// Las que ya se eligieron a mano o se marcaron pagadas no se tocan. Devuelve {tr} o {err}.
function rearrange(m,key,from,to){
  const cur=compute(m).tr,t=cur.find(y=>y.key===key),paid=y=>(m.settled||[]).includes(y.key);
  if(!t)return{err:'Esa transferencia ya cambió. Probá de nuevo.'};
  if(from===to)return{err:'Elegí dos personas distintas.'};
  const c2=n=>Math.round(n*100)/100,free=y=>!y.h&&!paid(y),A=t.fromId,B=t.toId,X=t.amount;
  let ed=cur.filter(y=>y!==t).map(y=>({...y}));const add=(f,g,a)=>{if(f!==g&&a>0.009)ed.push({fromId:f,toId:g,amount:c2(a)})};
  // "to" recibe de más: lo que iban a pagarle otros va para B y, si falta, "to" le pasa el resto.
  if(to!==B){let l=X;for(const y of ed.slice())if(l>0.009&&y.toId===to&&y.fromId!==from&&free(y)){const k=Math.min(l,y.amount);y.amount=c2(y.amount-k);l=c2(l-k);add(y.fromId,B,k)}add(to,B,l)}
  // "from" paga de más: A se hace cargo de lo que "from" iba a pagarles a otros y, si falta, le devuelve el resto.
  if(from!==A){let l=X;for(const y of ed.slice())if(l>0.009&&y.fromId===from&&y.toId!==to&&free(y)){const k=Math.min(l,y.amount);y.amount=c2(y.amount-k);l=c2(l-k);add(A,y.toId,k)}add(A,from,l)}
  ed=[{fromId:from,toId:to,amount:X,h:true},...ed.filter(y=>y.amount>0.009)];
  const by=new Map();for(const y of ed){const k=y.fromId+'>'+y.toId,p=by.get(k);if(p){if(paid(p)||paid(y))return{err:'Esa transferencia ya está marcada como pagada. Desmarcala primero.'};p.amount=c2(p.amount+y.amount);p.h=p.h||y.h}else by.set(k,{...y})}
  const tr=[...by.values()],nm=id=>byIdName(m,id);
  // Si la plata termina volviendo a quien la puso, ese cambio no tiene sentido.
  const seen=new Set(),go=id=>id===from||!seen.has(id)&&(seen.add(id),tr.some(y=>y.fromId===id&&go(y.toId)));
  if(go(to))return{err:`Así la plata daría vueltas y volvería a ${nm(from)}. Probá con otra persona.`};
  return{t,tr:tr.map(y=>{const k=y.fromId+'>'+y.toId+':'+y.amount,o=cur.find(z=>z.key===k);return{id:o&&o.pid||uid(),from:y.fromId,to:y.toId,amount:y.amount,...(y.h?{h:true}:{})}})};
}
// Lo que se guarda: null si coincide con lo sugerido. Las ya pagadas se conservan para poder deshacer esos pagos.
function planOf(m,tr){
  const paid=new Set((m.payments||[]).map(y=>y.mid).filter(Boolean)),old=(m.plan?m.plan.tr:[]).filter(y=>paid.has(y.id));
  const ks=a=>a.map(y=>y.from+'>'+y.to+':'+y.amount).sort().join(),sug=compute({...m,plan:null}).tr.map(y=>({from:y.fromId,to:y.toId,amount:y.amount}));
  return !old.length&&ks(tr)===ks(sug)?null:{tr:[...old,...tr]};
}
// Pago de una transferencia; "mid" la une con la elegida a mano, si lo era.
const payFor=t=>({id:uid(),from:t.fromId,to:t.toId,amount:t.amount,t:Date.now(),...(t.pid?{mid:t.pid}:{})});
// Al deshacer un pago que no era del arreglo a mano, esa transferencia se suma al arreglo para no perderlo.
function undoPay(m,y){
  const payments=m.payments.filter(z=>z.id!==y.id),keep=compute(m).plan==='on'&&!m.plan.tr.some(z=>z.id===y.mid);
  return{...m,payments,...(keep?{plan:{tr:[...m.plan.tr,{id:uid(),from:y.from,to:y.to,amount:y.amount}]}}:{})};
}
function changePreview(f,m){
  const box=f.querySelector('.chprev'),g=n=>f.querySelector(`[name="${n}"]`).value,key=f.querySelector('[name=key]').value,nm=id=>esc(byIdName(m,id));
  const same=key.startsWith(g('from')+'>'+g('to')+':'),r=same?null:rearrange(m,key,g('from'),g('to')),before=new Set(compute(m).tr.map(y=>y.key));
  f.querySelector('button[value=ok]').disabled=same||!!r.err;
  box.innerHTML=same?'<p class="note">Elegí otra persona y te mostramos cómo quedan las transferencias.</p>':r.err?`<p class="sub neg">${esc(r.err)}</p>`
    :`<h3>Así quedarían</h3><ul class="list">${r.tr.map(y=>`<li><span class="grow">${nm(y.from)} → ${nm(y.to)}${before.has(y.from+'>'+y.to+':'+y.amount)?'':' <span class="badge">cambia</span>'}</span><span class="amt">${fmt(y.amount)}</span></li>`).join('')}</ul><p class="note">Todos siguen quedando a mano.</p>`;
}

// "entre todos" / "entre Ana, Beto (2 partes)" / "entre Ana ($ 8.000), Beto"
function amongText(m,x){
  const nm=Object.fromEntries(m.members.map(p=>[p.id,p.name]));const ids=x.among&&x.among.length?x.among:m.members.map(p=>p.id);
  const fx=x.fx||{},w=x.w||{};
  const lbl=id=>nm[id]+(fx[id]!=null?' ('+fmtC(fx[id],x.cur)+')':w[id]>0&&w[id]!==1?' ('+String(w[id]).replace('.',',')+' partes)':'');
  const special=ids.some(id=>fx[id]!=null||w[id]>0&&w[id]!==1);
  return 'entre '+(!special&&!(x.among&&x.among.length&&x.among.length<m.members.length)?'todos':ids.filter(id=>nm[id]).map(lbl).join(', '));
}
// Campos de un gasto (se usan al cargar y al editar). p = prefijo de los ids.
function expFields(m,x,p){
  const cur=x?x.cur||'ARS':render.lastCur||'ARS',rate=(m.rates||{})[cur]||'';
  const inc=x&&x.among&&x.among.length?x.among:m.members.map(q=>q.id),w=x&&x.w||{},fx=x&&x.fx||{};
  const mode=Object.keys(fx).length?'fx':Object.values(w).some(v=>v!==1)?'w':'eq';
  const amt=x?(x.cur&&x.cur!=='ARS'?fmtC(x.amount,x.cur):fmt(x.amount)).replace(/^\S+ /,''):'';
  return `<div class="row" style="align-items:start">
    <div><label for="${p}Payer">Quién pagó</label><select id="${p}Payer" name="payer">${m.members.map(q=>`<option value="${esc(q.id)}"${(x?x.payer:render.lastPayer)===q.id?' selected':''}>${esc(q.name)}</option>`).join('')}</select></div>
    <div><label for="${p}Amt">Monto</label><div style="display:flex;gap:6px"><select name="cur" class="cur" aria-label="Moneda" style="width:4.7em;flex:none;padding:0 4px">${Object.keys(CUR).map(c=>`<option value="${c}"${c===cur?' selected':''}>${CUR[c]}</option>`).join('')}</select><input id="${p}Amt" name="amount" class="amtin" inputmode="decimal" placeholder="Ej: 15.000" autocomplete="off" value="${esc(amt)}"></div><div class="sub amthint" aria-live="polite"></div></div>
  </div>
  <div class="ratebox" style="margin-top:8px"${cur==='ARS'?' hidden':''}><label for="${p}Rate">Cotización: 1 <span class="curlbl">${esc(cur)}</span> = $</label><input id="${p}Rate" name="rate" class="ratein" inputmode="decimal" placeholder="Ej: 1.200" value="${esc(rate?fmt(rate).slice(2):'')}"><div class="sub">Vale para todos los gastos en esta moneda de la juntada.</div></div>
  <div class="row" style="margin-top:10px;align-items:start">
    <div><label for="${p}Desc">Concepto (opcional)</label><input id="${p}Desc" name="desc" maxlength="80" placeholder="Ej: carne, bebidas" autocomplete="off" value="${esc(x?.desc||'')}"></div>
    <div><label for="${p}Cat">Categoría</label><select id="${p}Cat" name="cat"><option value="">Automática</option>${CATS.map(c=>`<option value="${c[0]}"${x?.cat===c[0]?' selected':''}>${c[1]} ${c[2]}</option>`).join('')}</select></div>
  </div>
  <details style="margin-top:10px"${x&&(mode!=='eq'||x.among&&x.among.length)?' open':''}><summary class="sub" style="cursor:pointer">Se divide entre: <span class="amonglbl">${x?esc(amongText(m,x).slice(6)):'todos'}</span></summary>
    <label style="margin-top:8px">Cómo se divide</label><select name="smode" class="smode"><option value="eq"${mode==='eq'?' selected':''}>En partes iguales</option><option value="w"${mode==='w'?' selected':''}>Por partes (una pareja = 2)</option><option value="fx"${mode==='fx'?' selected':''}>Con montos fijos por persona</option></select>
    <div class="among">${m.members.map(q=>`<span class="wl"><label><input type="checkbox" class="amg" name="among" value="${esc(q.id)}"${inc.includes(q.id)?' checked':''}>${esc(q.name)}</label><input class="parts" name="w-${esc(q.id)}" inputmode="decimal" aria-label="Partes de ${esc(q.name)}" value="${esc(String(w[q.id]||1).replace('.',','))}"${mode==='w'?'':' hidden'}><input class="parts fix" name="f-${esc(q.id)}" inputmode="decimal" aria-label="Monto fijo de ${esc(q.name)}" placeholder="resto" value="${fx[q.id]!=null?esc(fmt(fx[q.id]).slice(2)):''}"${mode==='fx'?'':' hidden'}></span>`).join('')}</div>
    <p class="note fxnote"${mode==='fx'?'':' hidden'}>Poné cuánto le toca a quien tenga un monto fijo. El resto se divide en partes iguales entre los demás marcados.</p>
  </details>`;
}
// Lee el formulario de un gasto. Devuelve los datos o {err}.
function readExp(f,m){
  const g=n=>f.querySelector(`[name="${n}"]`);const cur=g('cur')?.value||'ARS';
  const a=parseNum(g('amount').value);if(!(a>0))return{err:'Poné un monto válido'};const amount=Math.round(a*100)/100;
  let rate=null;if(cur!=='ARS'){rate=parseNum(g('rate').value);if(!(rate>0))return{err:'Poné la cotización de '+cur};rate=Math.round(rate*10000)/10000}
  const am=[...f.querySelectorAll('input[name=among]:checked')].map(c=>c.value);if(!am.length)return{err:'Elegí al menos una persona'};
  const mode=g('smode')?.value||'eq',w={},fx={};
  if(mode==='w')for(const id of am){const v=parseNum(g('w-'+id)?.value||'1');if(!(v>0))return{err:'Las partes tienen que ser números mayores a 0'};if(v!==1)w[id]=Math.round(v*100)/100}
  if(mode==='fx'){for(const id of am){const t=(g('f-'+id)?.value||'').trim();if(!t)continue;const v=parseNum(t);if(!(v>=0))return{err:'Revisá los montos fijos'};fx[id]=Math.round(v*100)/100}
    const sum=Object.values(fx).reduce((s,v)=>s+v,0),all=am.every(id=>fx[id]!=null);
    if(sum>amount+0.01)return{err:'Los montos fijos suman '+fmtC(sum,cur)+', más que el gasto'};
    if(all&&Math.abs(sum-amount)>0.01)return{err:'Si todos tienen monto fijo, tienen que sumar '+fmtC(amount,cur)+' (suman '+fmtC(sum,cur)+')'}}
  const desc=g('desc').value.trim(),cat=g('cat')?.value||'';
  return{payer:g('payer').value,amount,desc,among:am.length===m.members.length?[]:am,...(cur!=='ARS'?{cur}:{}),...(cat?{cat}:{}),...(Object.keys(w).length?{w}:{}),...(Object.keys(fx).length?{fx}:{}),rate};
}
// Junta las cotizaciones nuevas en la juntada.
const withRate=(m,cur,rate)=>cur&&cur!=='ARS'&&rate&&(m.rates||{})[cur]!==rate?{...m,rates:{...(m.rates||{}),[cur]:rate}}:m;

/* ---------- saldo con amigos (todas las juntadas abiertas) ---------- */
const myIdSet=m=>{try{const id=localStorage.getItem(yoKey(m.id));return m.members.some(p=>p.id===id)?id:null}catch(e){return null}};
// Quién sos en una juntada: lo que elegiste ahí, o si no, el integrante con tu mismo nombre en otras juntadas.
function myId(m){const id=myIdSet(m);if(id)return id;
  const names=new Set(),pids=new Set();for(const o of Object.values(meets)){const y=myIdSet(o);const p=y&&o.members.find(q=>q.id===y);if(p){names.add(p.name.trim().toLowerCase());if(p.pid)pids.add(p.pid)}}
  const c=m.members.filter(p=>p.pid&&pids.has(p.pid)||names.has(p.name.trim().toLowerCase()));return c.length===1?c[0].id:null}
function friendBalances(){
  const per={},noMe=[];
  for(const m of Object.values(meets).filter(m=>!m.closed)){
    const me=myId(m);if(!me){if(m.expenses.length)noMe.push(m);continue}
    for(const t of compute(m).tr){
      if(t.fromId!==me&&t.toId!==me||(m.settled||[]).includes(t.key))continue;
      const p=m.members.find(q=>q.id===(t.fromId===me?t.toId:t.fromId));const k=p.name.trim().toLowerCase();   // la misma persona en distintas juntadas: por nombre
      const e=per[k]=per[k]||{key:k,name:p.name,net:0,items:[]};const amt=t.fromId===me?-t.amount:t.amount;   // + = te debe
      e.net+=amt;e.items.push({m,t,amt});
    }
  }
  const list=Object.values(per).map(e=>({...e,net:Math.round(e.net*100)/100})).sort((a,b)=>b.net-a.net);
  return{list,noMe};
}
function renderSaldos(){
  const {list,noMe}=friendBalances(),inF=list.filter(e=>e.net>0).reduce((s,e)=>s+e.net,0),outF=list.filter(e=>e.net<0).reduce((s,e)=>s-e.net,0);
  const jl=x=>`<button class="ghost" style="min-height:32px;padding:0 4px;color:var(--acc)" data-openj="${esc(x.m.id)}">${esc(x.m.name)}${x.m.date?' ('+esc(fdate(x.m.date).slice(0,5))+')':''}</button>`;
  return `<div class="panel"><h2>Saldo con amigos</h2>
    <p class="sub" style="margin-top:-6px">Suma lo que queda pendiente en todas tus juntadas abiertas.</p>
    ${list.length?`<div class="big"><div>Te deben<b style="color:var(--pos)">${fmt(inF)}</b></div><div>Debés<b style="color:var(--neg)">${fmt(outF)}</b></div></div>`:''}
    ${list.map(e=>`<div class="tr" style="margin-top:10px">
      <b>${esc(e.name)}</b><span class="amt" style="font-size:18px;color:${e.net>0.009?'var(--pos)':e.net<-0.009?'var(--neg)':'var(--mute)'}">${e.net>0.009?'te debe '+fmt(e.net):e.net<-0.009?'le debés '+fmt(-e.net):'a mano'}</span>
      <div class="ali" style="display:block">${e.items.map(x=>`<div>${jl(x)}: ${x.amt>0?'te debe':'le debés'} ${fmt(Math.abs(x.amt))}</div>`).join('')}
      ${e.items.length>1&&Math.abs(e.net)>0.009?`<div style="margin-top:4px">Sumando todo, ${e.net>0?esc(e.name)+' te transfiere':'le transferís'} una sola vez ${fmt(Math.abs(e.net))}.</div>`:''}</div>
      <div class="trb">${e.net>0.009?`<button data-askfriend="${esc(e.key)}">Pedir por WhatsApp</button>`:''}<button class="done" data-settlefriend="${esc(e.key)}">Marcar todo como pagado</button></div>
    </div>`).join('')||`<p class="empty">${noMe.length?'Todavía no sabemos quién sos en tus juntadas.':'No tenés nada pendiente con nadie. ¡Estás a mano! 🙌'}</p>`}
    ${noMe.length?`<p class="note">En ${noMe.length===1?'esta juntada':'estas juntadas'} no elegiste quién sos, así que no entran en la cuenta: ${noMe.map(m=>`<button class="ghost" style="min-height:32px;padding:0 4px;color:var(--acc)" data-openj="${esc(m.id)}">${esc(m.name)}</button>`).join(', ')}. Abrila y elegí tu nombre en "¿Quién sos?", abajo de todo.</p>`:''}
    <p class="note">A la misma persona la reconocemos por el nombre en cada juntada.</p>
    <button data-act="view" style="margin-top:6px">← Volver a las juntadas</button></div>`;
}

const byIdName=(m,id)=>m.members.find(p=>p.id===id)?.name||'—';

/* ---------- orden de los gastos ---------- */
// Es solo cómo se ven en este dispositivo: no cambia la juntada ni lo que ven los demás.
// Cada orden parte de "más nuevos primero", así que los empates quedan con lo último arriba.
const byVal=(m,s)=>(a,b)=>{const x=val(m,a),y=val(m,b);return !(x>0)||!(y>0)?(y>0)-(x>0):s*(x-y)};   // sin cotización, al final
const payerName=(m,x)=>byIdName(m,x.payer);
const ORD={
  nuevos:['Más nuevos primero',(m,l)=>l],
  viejos:['Más viejos primero',(m,l)=>l.reverse()],
  mayor:['Mayor monto primero',(m,l)=>l.sort(byVal(m,-1))],
  menor:['Menor monto primero',(m,l)=>l.sort(byVal(m,1))],
  pago:['Por quién pagó',(m,l)=>l.sort((a,b)=>payerName(m,a).localeCompare(payerName(m,b),'es')||a.payer.localeCompare(b.payer))],
  cat:['Por categoría',(m,l)=>{const i=x=>CATS.indexOf(catInfo(catOf(x)));return l.sort((a,b)=>i(a)-i(b))}]
};
let ordMem='nuevos';   // por si el navegador no deja guardar
const getOrd=()=>{let o=null;try{o=localStorage.getItem('cc-orden')}catch(e){}o=o||ordMem;return Object.hasOwn(ORD,o)?o:'nuevos'};
const setOrd=o=>{ordMem=o;try{localStorage.setItem('cc-orden',o)}catch(e){}};
function expList(m){
  const ro=!!m.closed||!canEdit(m);
  return ORD[getOrd()][1](m,m.expenses.slice().reverse()).map(x=>{
    const inner=`<span title="${esc(catInfo(catOf(x))[2])}">${catInfo(catOf(x))[1]}</span> <b>${esc(byIdName(m,x.payer))}</b> ${x.desc?'· '+esc(x.desc):''}<div class="sub">${esc(amongText(m,x))}</div>`;
    return `<li>${ro?`<div class="grow">${inner}</div>`:`<button class="editx" title="Editar gasto" data-editexp="${esc(x.id)}">${inner}</button>`}<span class="amt"${x.cur&&x.cur!=='ARS'?' style="white-space:normal;text-align:right"':''}>${esc(xAmt(m,x))}</span>${ro?'':`<button class="ghost" aria-label="Borrar gasto" data-delexp="${esc(x.id)}">✕</button>`}</li>`}).join('')||'<li class="empty">Nadie cargó gastos todavía.</li>';
}

/* ---------- render ---------- */
function render(){
  const all=Object.values(meets).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.created||0)-(a.created||0));
  const past=all.filter(m=>m.closed),list=view==='past'?past:all.filter(m=>!m.closed);
  if(focus){
    $('tabs').innerHTML=`<button class="tab past" data-act="all">Ver todas las juntadas</button>`;
    if(!meets[focus]){$('app').innerHTML=`<div class="panel"><h2>${fb?'Buscando la juntada…':'Cargando la juntada…'}</h2>${fb?'<p class="sub">Puede que la hayan borrado o que el link esté incompleto.</p>':''}</div>`;return}
    cur=focus;
  }else{
  if(view==='saldos')cur=null;else if(!cur||!list.some(m=>m.id===cur))cur=view==='past'?null:list[0]?.id||null;
  $('tabs').innerHTML=(view!=='active'?[]:list).map(m=>`<button class="tab${m.id===cur?' on':''}" data-tab="${esc(m.id)}">${esc(m.name)}<small>${esc(fdate(m.date)||'sin fecha')}</small></button>`).join('')
    +(view==='saldos'?`<button class="tab on">👥 Saldo con amigos</button><button class="tab past" data-act="view">← Juntadas activas</button>`:view==='past'?`<button class="tab past" data-act="view">← Juntadas activas</button>`:(all.length?`<button class="tab past" data-act="saldos">👥 Saldo con amigos</button>`:'')+(past.length?`<button class="tab past" data-act="view">Juntadas anteriores (${past.length})</button>`:''));
  }
  const app=$('app');
  if(view==='saldos'){app.innerHTML=renderSaldos();return}
  if(!cur&&view==='past'){app.innerHTML=`<div class="panel"><h2>Juntadas anteriores</h2>${past.length?`<ul class="list">${past.map(m=>{const r=compute(m);return `<li><button class="ghost grow" style="text-align:left;color:var(--ink);padding:0" data-open="${esc(m.id)}"><b>${esc(m.name)}</b><div class="sub">${esc(fdate(m.date)||'sin fecha')} · ${m.members.length} personas</div></button><span class="amt">${fmt(r.total)}</span><span class="badge">✓</span></li>`}).join('')}</ul>`:'<p class="empty">Todavía no hay juntadas finalizadas.</p>'}<button data-act="view" style="margin-top:10px">← Volver a las activas</button></div>`;return}
  if(!cur){app.innerHTML=`<div class="panel"><h2>¿Se viene una juntada?</h2><p class="sub">Creá la reunión y sumá a los amigos. Después cargá lo que pagó cada uno y te decimos cómo quedar a mano.</p><button class="pri" data-act="new">+ Nueva juntada</button></div>`;return}
  const m=ordered(meets[cur]);const r=compute(m);
  const maxAbs=Math.max(1,...r.net.map(n=>Math.abs(n.net)));
  const byId=Object.fromEntries(m.members.map(p=>[p.id,p.name]));const viewer=!canEdit(m),ro=!!m.closed||viewer;
  app.innerHTML=(view==='past'&&!focus?`<button data-act="list" style="margin-bottom:12px">← Volver al listado</button>`:'')
  +(viewer?`<div class="allpaid" style="margin:0 0 12px;background:color-mix(in srgb,var(--acc) 12%,transparent)"><span>👀 <b>Estás viendo esta juntada.</b> Para cargar gastos, pedile el link para editar a quien la creó.</span></div>`:'')+`
  <div class="panel" style="margin-bottom:16px">
    <div class="row" style="align-items:center">
      <div><h2 style="margin:0">${esc(m.name)}</h2><div class="sub">${esc(fdate(m.date))}</div></div>
      <div class="acts"><button data-act="invite">Invitar</button>${viewer?'':'<button data-act="rename">Editar</button>'}<button data-act="del">${isOwner(m)?'Borrar':'Quitar de mi lista'}</button>${viewer?'':m.closed?`<button class="done" style="background:var(--pos);color:light-dark(#fff,#06281d);font-weight:700" data-act="reopen" title="Tocá para reabrir">✓ FINALIZADO</button>`:`<button class="done" data-act="finish">Finalizar</button>`}</div>
    </div>
    <div class="big">
      <div>Gasto total<b>${fmt(r.total)}</b></div>
      <div>Integrantes<b>${m.members.length}</b></div>
    </div>
    ${(()=>{const used=[...new Set(m.expenses.map(x=>x.cur).filter(c=>c&&c!=='ARS'))];if(!used.length)return '';
      return `<div class="sub" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center">Cotización: ${used.map(c=>(m.rates||{})[c]?`1 ${esc(c)} = <b>${fmt(m.rates[c])}</b>`:`<b class="neg">falta la de ${esc(c)}</b>`).join(' · ')}${ro?'':'<button class="ghost" style="min-height:32px;padding:0 6px" data-act="rates">Cambiar</button>'}</div>`})()}
    ${r.missing?`<p class="sub neg" style="margin:6px 0 0">Hay ${r.missing===1?'un gasto':r.missing+' gastos'} en otra moneda sin cotización: todavía no cuentan en las cuentas.</p>`:''}
  </div>
  <div class="grid">
    <div style="display:grid;gap:16px">
      <div class="panel">
        <h2>Integrantes</h2>
        ${ro?'':`<form class="row" id="addMem"><div><label for="memName">Nombre</label><input id="memName" maxlength="40" autocomplete="off" list="amigosList" placeholder="Ej: Juan"><datalist id="amigosList">${Object.values(getAmigos()).filter(a=>!m.members.some(p=>p.name.toLowerCase()===a.name.toLowerCase())).map(a=>`<option value="${esc(a.name)}">`).join('')}</datalist></div><button class="pri">Sumar amigo</button></form>${(()=>{const fr=Object.values(getAmigos()).filter(a=>!m.members.some(p=>p.pid===a.pid||p.name.toLowerCase()===a.name.toLowerCase())).sort((a,b)=>(b.last||0)-(a.last||0)).slice(0,16);return fr.length?`<div class="sub" style="margin-top:12px">Amigos de otras juntadas (tocá para sumar):</div><div class="chips" style="margin-top:6px">${fr.map(a=>`<button class="fchip" data-addfriend="${esc(a.pid)}">+ ${esc(a.name)}</button>`).join('')}</div>`:''})()}`}
        <div class="chips">${m.members.map(p=>`<span class="chip"${ro?' style="padding-right:12px"':''}>${ro?esc(p.name):`<button class="nm" title="Editar nombre" data-editmem="${esc(p.id)}">${esc(p.name)}</button>`}${ro?'':`<button title="Quitar" aria-label="Quitar a ${esc(p.name)}" data-delmem="${esc(p.id)}">✕</button>`}</span>`).join('')||'<span class="empty">Sumá a los amigos que participan.</span>'}</div>
      </div>
      <div class="panel">
        <h2>Gastos</h2>
        ${ro?'':m.members.length?`<form id="addExp">${expFields(m,null,'exp')}<button class="pri" style="margin-top:12px;width:100%">Cargar gasto</button></form>`:'<p class="empty">Primero sumá a los amigos.</p>'}
        <div class="exphead"><h3>Cargados</h3>${m.expenses.length>1?`<select id="expOrd" aria-label="Ordenar los gastos">${Object.entries(ORD).map(([k,o])=>`<option value="${k}"${k===getOrd()?' selected':''}>${o[0]}</option>`).join('')}</select>`:''}</div>
        <ul class="list" id="expList">${expList(m)}</ul>
      </div>
    </div>
    <div style="display:grid;gap:16px;align-content:start">
      <div class="panel">
        <h2>Para quedar a mano</h2>
        ${(r.tr.length?r.tr.every(t=>(m.settled||[]).includes(t.key)):(m.payments||[]).length>0)&&!ro?`<div class="allpaid"><span><b>¡Todas las transferencias están pagadas!</b></span><button class="done" data-act="finish">Finalizar</button></div>`:''}
        ${r.tr.length?r.tr.map(t=>{const pd=(m.settled||[]).includes(t.key);
          return `<div class="tr${pd?' paid':''}"><b>${esc(t.from)}</b><span class="arrow">→</span><b>${esc(t.to)}</b><span class="amt">${fmt(t.amount)}</span><div class="trb">${ro?(pd?'<span class="badge">✓ Pagado</span>':''):`<button class="${pd?'payon':'done'}" data-paytr="${esc(t.key)}">${pd?'✓ Pagado':'Marcar pagado'}</button>${pd?'':`<button data-askpay="${esc(t.key)}">Pedir por WhatsApp</button>${m.members.length>2?`<button data-chtr="${esc(t.key)}" aria-label="Cambiar quién paga: ${esc(t.from)} a ${esc(t.to)}">Cambiar</button>`:''}`}`}</div></div>`}).join(''):`<p class="empty">${r.total?'¡Están todos a mano! 🙌':'Cuando haya gastos, acá aparecen las transferencias.'}</p>`}
        ${(m.payments||[]).length?`<h3>Pagos hechos</h3><ul class="list">${m.payments.map(y=>`<li><span class="badge">✓</span><span class="grow">${esc(byId[y.from]||'—')} → ${esc(byId[y.to]||'—')}</span><span class="amt">${fmt(y.amount)}</span>${ro?'':`<button class="ghost" data-unpay="${esc(y.id)}" title="Deshacer este pago">Deshacer</button>`}</li>`).join('')}</ul>`:''}
        ${r.total?'<div class="row" style="margin-top:6px"><button data-act="copy">Copiar resumen</button><button data-act="sharesum">Compartir por WhatsApp</button></div>':''}
        ${r.plan?`<p class="note">${r.plan==='on'?'Cambiaron a mano quién le paga a quién.':'Habían cambiado a mano quién le paga a quién, pero después cambiaron las cuentas: esto es lo que sugerimos ahora.'}</p>${ro?'':`<button data-act="unplan">${r.plan==='on'?'Volver a lo sugerido':'Entendido'}</button>`}`:'<p class="note">Se calcula con la menor cantidad de transferencias posible.</p>'}
      </div>
      <div class="panel">
        <h2>Saldo de cada uno</h2>
        ${r.net.map(n=>{const w=Math.abs(n.net)/maxAbs*50;const pos=n.net>=0;
          return `<div class="bal"><div><b>${esc(n.name)}</b><div class="sub">pagó ${fmt(n.paid)}</div></div><div class="bar"><i style="${pos?'left:50%':'right:50%'};width:${w}%;background:${pos?'var(--pos)':'var(--neg)'}"></i></div><div class="amt ${pos?'pos':'neg'}" style="text-align:right">${n.net>0?'+':''}${fmt(n.net)}<div class="sub" style="font-weight:400">${n.net>0.009?'le deben':n.net<-0.009?'tiene que poner':'a mano'}</div></div></div>`}).join('')||'<p class="empty">Sin integrantes.</p>'}
      </div>
      ${r.total?`<div class="panel">
        <h2>En qué se gastó</h2>
        ${Object.entries(r.cats).sort((a,b)=>b[1]-a[1]).map(([c,v])=>{const k=catInfo(c),pc=v/r.total*100;
          return `<div class="bal" style="grid-template-columns:8.5em minmax(0,1fr) 6.5em"><div>${k[1]} <b>${esc(k[2])}</b></div><div class="bar cbar"><i style="left:0;width:${pc}%;background:var(--acc)"></i></div><div class="amt" style="text-align:right">${fmt(v)}<div class="sub" style="font-weight:400">${Math.round(pc)}%</div></div></div>`}).join('')}
        <p class="note">Por persona: ${fmt(r.total/Math.max(1,m.members.length))} en promedio. Tocá un gasto para cambiarle la categoría.</p>
      </div>`:''}
      ${(()=>{const ids=new Set(m.expenses.map(x=>x.id)),mids=new Set(m.members.map(p=>p.id)),pids=new Set((m.payments||[]).map(y=>y.id));
        const last=(a,has)=>[...new Map((a||[]).filter(x=>!has.has(x.id)).map(x=>[x.id,x])).values()].reverse();
        const te=last(m.trashE,ids),tm=last(m.trashM,mids),tp=last(m.trashP,pids);if(!te.length&&!tm.length&&!tp.length)return '';
        const nm=id=>byId[id]||(m.trashM||[]).find(p=>p.id===id)?.name||'—';const rb=(k,v)=>ro?'':`<button class="ghost" data-restore="${k}:${esc(v)}">Recuperar</button>`;
        return `<div class="panel"><details><summary style="cursor:pointer"><h2 style="display:inline">🗑️ Papelera</h2> <span class="sub">(${te.length+tm.length+tp.length})</span></summary>
          <p class="sub">Lo que se borró. Si alguien borró algo por error (o a propósito), lo podés recuperar.</p><ul class="list">
          ${tm.map(p=>`<li><span class="grow">👤 ${esc(p.name)}</span>${rb('m',p.id)}</li>`).join('')}
          ${te.map(x=>`<li><span class="grow">${catInfo(catOf(x))[1]} ${esc(nm(x.payer))}${x.desc?' · '+esc(x.desc):''}</span><span class="amt">${esc(xAmt(m,x))}</span>${rb('e',x.id)}</li>`).join('')}
          ${tp.map(y=>`<li><span class="grow">✓ Pago ${esc(nm(y.from))} → ${esc(nm(y.to))}</span><span class="amt">${fmt(y.amount)}</span>${rb('p',y.id)}</li>`).join('')}
          </ul></details></div>`})()}
      <div class="panel">
        <h2>Historial de cambios</h2>
        ${m.members.length&&!m.closed?`<div class="row" style="margin-bottom:8px"><div><label for="yo">¿Quién sos? (para el historial)</label><select id="yo"><option value="">Elegí tu nombre</option>${m.members.map(p=>`<option value="${esc(p.id)}"${(()=>{try{return localStorage.getItem(yoKey(m.id))===p.id}catch(e){return false}})()?' selected':''}>${esc(p.name)}</option>`).join('')}</select></div></div>`:''}
        ${(m.log||[]).length?`<ul class="list log">${(m.log||[]).slice().reverse().slice(0,logN).map(l=>`<li><span class="lg ${l.a==='alta'?'pos':l.a==='eliminación'?'neg':''}">${esc(l.a)}</span><div class="grow">${esc(logMsg(l.msg))}<div class="sub">${esc(l.who)} · ${esc(fts(l.t))}</div></div></li>`).join('')}</ul>${m.log.length>logN?'<button class="ghost" data-act="more">Ver más</button>':''}`:'<p class="empty">Todavía no hay cambios registrados.</p>'}
      </div>
    </div>
  </div>`;
  const f=$('memName');if(render.focusMem){f.focus();render.focusMem=false}
  if(focus===m.id&&!render.claimNext)setTimeout(()=>askWho(m),400);
  if(render.focusAmt&&$('expAmt')){$('expAmt').focus();render.focusAmt=false}
}

/* ---------- integrantes ---------- */
// Si ya hay gastos "entre todos", preguntamos si el que se suma participa de ellos o solo de los nuevos.
function addMember(m,p){
  const claim=render.claimNext;render.claimNext=false;
  const done=mm=>{if(claim){try{localStorage.setItem(yoKey(m.id),p.id)}catch(e){}}save(mm,'alta','Sumó a '+p.name)};
  const shared=m.expenses.filter(x=>!x.among||!x.among.length);
  if(!shared.length)return done({...m,members:[...m.members,p]});
  const ids=m.members.map(q=>q.id);
  ask({title:'¿'+p.name+' participa de lo ya cargado?',ok:'Sí, de todo',alt:'No, solo de lo nuevo',cancel:false,
    html:`<p class="sub">Hay ${shared.length===1?'un gasto':shared.length+' gastos'} "entre todos" (${fmt(shared.reduce((s,x)=>s+val(m,x),0))}). Si ${esc(p.name)} llegó más tarde, elegí "solo de lo nuevo" y esos gastos quedan entre los que ya estaban.</p>`},
    (fd,v)=>done({...m,members:[...m.members,p],expenses:v==='alt'?m.expenses.map(x=>!x.among||!x.among.length?{...x,among:ids}:x):m.expenses}));
}
// Al abrir el link de una juntada, preguntamos quién es para que el historial tenga su nombre.
const asked=new Set();
function askWho(m){
  if(asked.has(m.id)||$('dlg').open||m.closed||!m.members.length)return;asked.add(m.id);
  try{if(localStorage.getItem(yoKey(m.id))||localStorage.getItem(yoKey(m.id)+'-no'))return}catch(e){return}
  ask({title:'¿Quién sos?',ok:'Listo',alt:canEdit(m)?'No estoy en la lista':'',cancel:'Después',html:`<p class="sub">Así los cambios que hagas en "${esc(m.name)}" quedan con tu nombre en el historial.</p><select name="yo" aria-label="Tu nombre"><option value="">Elegí tu nombre</option>${m.members.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>`},(fd,v)=>{
    if(v==='alt'){render.claimNext=true;render();setTimeout(()=>{$('memName')?.focus()});toast('Sumate a la lista con tu nombre');return}
    const id=String(fd.get('yo')||'');if(!id)return;try{localStorage.setItem(yoKey(m.id),id)}catch(e){}render();toast('Listo, tus cambios quedan con tu nombre');
  });
}

/* ---------- dialog ---------- */
function ask({title,html,ok,danger,alt,cancel},cb){
  const d=$('dlg'),f=$('dlgForm');
  f.innerHTML=`<h2>${esc(title)}</h2>${html||''}<div class="row" style="margin-top:16px;justify-content:flex-end">${cancel===false?'':`<button value="cancel" type="submit" formnovalidate>${esc(cancel||'Cancelar')}</button>`}${alt?`<button value="alt" type="submit" formnovalidate>${esc(alt)}</button>`:''}<button value="ok" class="pri" type="submit" ${danger?'style="background:var(--neg);border-color:var(--neg)"':''}>${esc(ok)}</button></div>`;
  d.onclose=()=>{if(d.returnValue==='ok'||d.returnValue==='alt')cb(new FormData(f),d.returnValue)};
  d.returnValue='';d.showModal();
  const first=f.querySelector('input');if(first)first.focus();
}
function newMeeting(){
  ask({title:'Nueva juntada',ok:'Crear',html:`<label for="nm">Nombre de la juntada</label><input id="nm" name="name" maxlength="80" required placeholder="Ej: Asado del sábado"><label for="nd" style="margin-top:10px">Fecha</label><input id="nd" name="date" type="date" value="${today()}">`},fd=>{
    const name=String(fd.get('name')||'').trim();if(!name)return;
    const m={id:uid(),name,date:fd.get('date')||'',members:[],expenses:[],created:Date.now(),...(fb&&fb.uid?{owner:fb.uid,prot:true}:{})};
    cur=m.id;render.focusMem=true;save(m,'alta','Creó la juntada "'+name+'"');
  });
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('button,[data-tab]');if(!t)return;
  if(t.id==='newMeet'||t.dataset.act==='new')return newMeeting();
  if(t.dataset.tab){cur=t.dataset.tab;render();return}
  if(t.dataset.open){cur=t.dataset.open;render();scrollTo(0,0);return}
  if(t.dataset.act==='list'){cur=null;render();return}
  if(t.dataset.act==='more'){logN+=30;render();return}
  if(t.dataset.act==='all'){const id=focus;history.replaceState(null,'',location.pathname+location.search);focus=null;view=meets[id]?.closed?'past':'active';cur=id;render();return}
  if(t.dataset.act==='view'){view=view==='active'?'past':'active';cur=null;render();return}
  if(t.dataset.act==='saldos'){view='saldos';cur=null;render();scrollTo(0,0);return}
  if(t.dataset.openj){const mm=meets[t.dataset.openj];if(!mm)return;view=mm.closed?'past':'active';cur=mm.id;render();scrollTo(0,0);return}
  if(t.dataset.askfriend||t.dataset.settlefriend){const {list}=friendBalances(),e=list.find(x=>x.key===(t.dataset.askfriend||t.dataset.settlefriend));if(!e)return;
    if(t.dataset.askfriend)return share(`¡Hola ${e.name}! 👋 Sumando nuestras juntadas te toca transferirme *${fmt(e.net)}*:\n`+e.items.map(x=>`• ${x.m.name}: ${x.amt>0?'me debés':'te debo'} ${fmt(Math.abs(x.amt))}`).join('\n'));
    return ask({title:'¿Ya quedaron a mano con '+e.name+'?',ok:'Marcar todo pagado',html:`<p class="sub">Se marcan como pagadas estas transferencias en cada juntada:</p><ul class="list">${e.items.map(x=>`<li><span class="grow">${esc(x.m.name)}: ${esc(x.t.from)} → ${esc(x.t.to)}</span><span class="amt">${fmt(x.t.amount)}</span></li>`).join('')}</ul>`},()=>{
      let skip=0;for(const x of e.items){const mm=meets[x.m.id];if(!mm)continue;if(!canEdit(mm)){skip++;continue}const tt=compute(mm).tr.find(y=>y.key===x.t.key);if(!tt)continue;
        save({...mm,payments:[...(mm.payments||[]),payFor(tt)]},'alta','Marcó como pagada la transferencia '+tt.from+' → '+tt.to+' '+fmt(tt.amount)+' (desde Saldo con amigos)')}
      view='saldos';render();toast(skip?'Hay '+skip+' juntada(s) que son solo para ver: marcalo ahí quien tenga el link para editar':'Listo, quedaron a mano con '+e.name)})}
  if(t.dataset.act==='transfer'){const ids=mine.filter(id=>meets[id]);
    if(!ids.length)return ask({title:'Todavía no tenés juntadas',ok:'Entendido',cancel:false,html:'<p class="sub">Cuando crees o abras una juntada, desde acá vas a poder pasarlas a otro celular o computadora.</p>'},()=>{});
    const link=location.origin+location.pathname+'#n-'+ids.map(id=>keyOf(id)?id+'~'+keyOf(id):id).join('.');
    return ask({title:'Ver mis juntadas en otro celular',ok:'Listo',cancel:false,html:`<p class="sub">Abrí este link en el otro celular o computadora y van a aparecer tus ${ids.length} juntadas. Tenelo a mano por si cambiás de celular o se borra el navegador.</p><input readonly value="${esc(link)}" data-sel><div class="row" style="margin-top:10px"><button type="button" data-copytransfer="${esc(link)}">Copiar link</button></div><p class="note">Ojo: quien tenga este link puede ver y editar todas estas juntadas. Mandátelo solo a vos.</p>`},()=>{})}
  if(t.dataset.copytransfer){navigator.clipboard.writeText(t.dataset.copytransfer).then(()=>toast('Link copiado'),()=>toast('No se pudo copiar'));return}
  const m=ordered(meets[cur]);if(!m)return;
  if(t.dataset.act==='rename')return ask({title:'Editar juntada',ok:'Guardar',html:`<label for="rn">Nombre</label><input id="rn" name="name" maxlength="80" required value="${esc(m.name)}"><label for="rd" style="margin-top:10px">Fecha</label><input id="rd" name="date" type="date" value="${esc(m.date||'')}">`},fd=>{const n=String(fd.get('name')||'').trim(),dt=fd.get('date')||'';if(!n)return;const ch=[];if(n!==m.name)ch.push('nombre "'+m.name+'" → "'+n+'"');if(dt!==(m.date||''))ch.push('fecha '+(fdate(m.date)||'sin fecha')+' → '+(fdate(dt)||'sin fecha'));if(ch.length)save({...m,name:n,date:dt},'modificación','Cambió '+ch.join(' y '))});
  if(t.dataset.act==='del'){
    if(isOwner(m))return ask({title:'¿Borrar "'+m.name+'"?',ok:'Borrar para todos',danger:1,alt:fb?'Solo quitar de mi lista':'',html:`<p class="sub">Se borran los amigos y todos los gastos de esta juntada${fb?' para todos los que tienen el link':''}.</p>`},(fd,v)=>v==='alt'?forget(m.id):remove(m.id));
    return ask({title:'¿Quitar "'+m.name+'" de tu lista?',ok:'Quitar de mi lista',html:'<p class="sub">Deja de aparecerte en este dispositivo, pero sigue igual para los demás. Podés volver a verla abriendo el link de invitación.</p><p class="note">Solo quien creó la juntada puede borrarla para todos.</p>'},()=>forget(m.id));
  }
  if(t.dataset.act==='rates'){const used=[...new Set(m.expenses.map(x=>x.cur).filter(c=>c&&c!=='ARS'))];
    return ask({title:'Cotizaciones',ok:'Guardar',html:`<p class="sub">Cuántos pesos vale cada moneda en esta juntada. Se recalculan todos los gastos en esa moneda.</p>${used.map(c=>`<label for="rt-${esc(c)}" style="margin-top:10px">1 ${esc(c)} = $</label><input id="rt-${esc(c)}" name="${esc(c)}" inputmode="decimal" value="${(m.rates||{})[c]?esc(fmt(m.rates[c]).slice(2)):''}">`).join('')}`},fd=>{
      const nr={...(m.rates||{})},ch=[];for(const c of used){const v=parseNum(fd.get(c)||'');if(v>0&&v!==nr[c]){nr[c]=Math.round(v*10000)/10000;ch.push(c+' '+fmt(nr[c]))}}
      if(ch.length)save({...m,rates:nr},'modificación','Cambió la cotización: '+ch.join(', '))})}
  if(t.dataset.act==='finish'){const n=compute(m).tr.filter(y=>!(m.settled||[]).includes(y.key)).length;return ask({title:'¿Finalizar "'+m.name+'"?',ok:'Finalizar',html:`<p class="sub">${n?'Confirmá que ya se hicieron las '+n+' transferencias. ':''}La juntada pasa a Juntadas anteriores y queda solo para ver. Podés reabrirla cuando quieras.</p>`},()=>{save({...m,closed:Date.now()},'modificación','Finalizó la juntada');toast('¡Quedaron a mano! La encontrás en Juntadas anteriores')})}
  if(t.dataset.act==='reopen')return ask({title:'¿Reabrir "'+m.name+'"?',ok:'Reabrir',html:'<p class="sub">Vuelve a las juntadas activas y se puede editar de nuevo.</p>'},()=>{view='active';cur=m.id;save({...m,closed:null},'modificación','Reabrió la juntada')});
  if(t.dataset.act==='copy'||t.dataset.act==='sharesum'){
    const r=compute(m);
    const nm=Object.fromEntries(m.members.map(p=>[p.id,p.name]));
    const gastos=m.expenses.map(x=>`• ${catInfo(catOf(x))[1]} ${nm[x.payer]||'—'} pagó ${xAmt(m,x)}${x.desc?' ('+x.desc+')':''} · ${amongText(m,x)}`).join('\n');
    const pagos=(m.payments||[]).map(y=>`• ${nm[y.from]||'—'} → ${nm[y.to]||'—'}: ${fmt(y.amount)} ✅`).join('\n');
    const txt=`*${m.name}*${m.date?' ('+fdate(m.date)+')':''}\nTotal: ${fmt(r.total)} · ${m.members.length} personas\nIntegrantes: ${m.members.map(p=>p.name).join(', ')}\n\n*Gastos:*\n${gastos}\n\n*Transferencias${pagos?' pendientes':''}:*\n`+(r.tr.map(x=>{const pd=(m.settled||[]).includes(x.key);return `• ${x.from} → ${x.to}: ${fmt(x.amount)}${pd?' ✅ pagado':''}`}).join('\n')||'¡Ninguna, están todos a mano!')+(pagos?'\n\n*Pagos hechos:*\n'+pagos:'')+'\n\nHecho con Quién Puso 💸';
    if(t.dataset.act==='sharesum')return share(txt);
    navigator.clipboard.writeText(txt).then(()=>toast('Resumen copiado'),()=>toast('No se pudo copiar'));return;
  }
  if(t.dataset.act==='invite'){const vl=invLink(m.id),el=editLink(m.id),btns=w=>`<div class="row" style="margin-top:8px"><button type="button" data-copyinv="${w}-link">Copiar link</button><button type="button" data-copyinv="${w}-share">Compartir por WhatsApp</button></div>`;
    if(fb&&m.prot&&!canEdit(m))return ask({title:'Invitar a "'+m.name+'"',ok:'Listo',cancel:false,html:`<p class="sub">Este es el link para <b>ver</b> la juntada. Lo podés reenviar tranquilo: con él no se puede cambiar nada.</p><input readonly value="${esc(vl)}" data-sel>${btns('v')}`},()=>{});
    if(fb&&m.prot&&el)return ask({title:'Invitar a "'+m.name+'"',ok:'Listo',cancel:false,html:`<p class="sub"><b>✏️ Para cargar gastos:</b> mandalo solo al grupo de la juntada.</p><input readonly value="${esc(el)}" data-sel>${btns('e')}<p class="sub" style="margin-top:16px"><b>👀 Solo para ver:</b> se puede reenviar a cualquiera, no deja cambiar nada.</p><input readonly value="${esc(vl)}" data-sel>${btns('v')}`},()=>{});
    if(fb&&m.prot)return ask({title:'Invitar a "'+m.name+'"',ok:'Listo',cancel:false,html:`<p class="sub">Desde este dispositivo podés editar, pero no tenemos guardado el link para editar. Pediselo a quien creó la juntada. Este es el link para ver:</p><input readonly value="${esc(vl)}" data-sel>${btns('v')}`},()=>{});
    if(fb&&isOwner(m)&&m.owner)return ask({title:'Invitar a "'+m.name+'"',ok:'Proteger y crear links',alt:'Seguir sin proteger',html:`<p class="sub">Esta juntada es de antes: cualquiera con el link puede editarla. Te recomendamos protegerla: se crea un <b>link para editar</b> (para el grupo) y otro <b>solo para ver</b>. El link viejo pasa a ser solo para ver.</p>`},(fd,v)=>{
      if(v==='alt')return ask({title:'Invitar a "'+m.name+'"',ok:'Listo',cancel:false,html:`<p class="sub">Cualquiera con este link puede ver y editar la juntada. Mandalo solo al grupo.</p><input readonly value="${esc(vl)}" data-sel>${btns('v')}`},()=>{});
      const k=uid()+uid();fb.protect(m.id,k).then(()=>{setEd(m.id,k);meets[m.id]={...meets[m.id],prot:true};render();toast('Listo, la juntada quedó protegida');setTimeout(()=>$('app').querySelector('[data-act=invite]')?.click(),300)},e=>{console.error(e);toast('No se pudo proteger. Revisá la conexión.')})});
    return ask({title:'Invitar a "'+m.name+'"',ok:'Listo',html:`<p class="sub">Mandá este link a los amigos de la juntada. Al abrirlo ven directo esta juntada y pueden cargar sus gastos.</p><input readonly value="${esc(vl)}" data-sel>${btns('v')}<p class="note">${fb?'Esta juntada es de antes: cualquiera que tenga este link puede editarla, así que mandalo solo al grupo.':'No necesitan cuenta ni instalar nada.'}</p>`},()=>{})}
  if(t.dataset.copyinv&&t.dataset.copyinv.includes('-')){const [w,how]=t.dataset.copyinv.split('-');const link=w==='e'?editLink(m.id):invLink(m.id);
    const txt=how==='link'?link:w==='e'?`¡Hola! Armé "${m.name}"${m.date?' ('+fdate(m.date)+')':''} en Quién Puso para dividir los gastos.\nEntrá, cargá lo que pagaste y mirá cuánto te toca 👇\n${link}`:`Mirá cómo quedaron las cuentas de "${m.name}" en Quién Puso 👇\n${link}`;
    if(how==='share')return share(txt);navigator.clipboard.writeText(txt).then(()=>toast('Link copiado'),()=>toast('No se pudo copiar'));return}
  if(t.dataset.copyinv){const link=invLink(m.id);const txt=t.dataset.copyinv==='link'?link:`¡Hola! Armé "${m.name}"${m.date?' ('+fdate(m.date)+')':''} en Quién Puso para dividir los gastos.\nEntrá, cargá lo que pagaste y mirá cuánto te toca 👇\n${link}`;if(t.dataset.copyinv==='share')return share(txt);navigator.clipboard.writeText(txt).then(()=>toast(t.dataset.copyinv==='link'?'Link copiado':'Invitación copiada'),()=>toast('No se pudo copiar'));return}
  if(t.dataset.paytr){const k=t.dataset.paytr,tt=compute(m).tr.find(y=>y.key===k);
    if((m.settled||[]).includes(k))return save({...m,settled:m.settled.filter(x=>x!==k)},'modificación','Desmarcó como pagada la transferencia '+(tt?tt.from+' → '+tt.to+' '+fmt(tt.amount):''));   // marcas viejas
    if(!tt)return;
    return save({...m,payments:[...(m.payments||[]),payFor(tt)]},'alta','Marcó como pagada la transferencia '+tt.from+' → '+tt.to+' '+fmt(tt.amount));
  }
  if(t.dataset.act==='unplan'){const on=compute(m).plan==='on';return on?save({...m,plan:null},'modificación','Volvió a las transferencias sugeridas'):save({...m,plan:null})}
  if(t.dataset.chtr){const tt=compute(m).tr.find(y=>y.key===t.dataset.chtr);if(!tt)return;
    const op=id=>m.members.map(p=>`<option value="${esc(p.id)}"${p.id===id?' selected':''}>${esc(p.name)}</option>`).join('');
    ask({title:'¿Quién le paga a quién?',ok:'Guardar',html:`<input type="hidden" name="key" value="${esc(tt.key)}"><p class="sub">${esc(tt.from)} → ${esc(tt.to)}: <b>${fmt(tt.amount)}</b></p><div class="row"><div><label for="chFrom">Paga</label><select id="chFrom" name="from" class="chsel">${op(tt.fromId)}</select></div><div><label for="chTo">Le paga a</label><select id="chTo" name="to" class="chsel">${op(tt.toId)}</select></div></div><div class="chprev" aria-live="polite"></div>`},fd=>{
      const mm=ordered(meets[m.id]);if(!mm)return;const f=String(fd.get('from')),g=String(fd.get('to')),r=rearrange(mm,tt.key,f,g);if(r.err)return toast(r.err);
      save({...mm,plan:planOf(mm,r.tr)},'modificación','Cambió la transferencia '+tt.from+' → '+tt.to+' '+fmt(tt.amount)+' por '+byIdName(mm,f)+' → '+byIdName(mm,g));toast('Listo, transferencias cambiadas')});
    return changePreview($('dlgForm'),m)}
  if(t.dataset.askpay){const tt=compute(m).tr.find(y=>y.key===t.dataset.askpay);if(!tt)return;
    return share(`¡Hola ${tt.from}! 👋 De "${m.name}" te toca transferirle *${fmt(tt.amount)}* a ${tt.to}\nCuando lo hagas, marcalo como pagado acá 👉 ${invLink(m.id)}`)}
  if(t.dataset.restore){const [k,id]=t.dataset.restore.split(':');const pick=a=>[...(a||[])].reverse().find(x=>x.id===id);
    if(k==='m'){const p=pick(m.trashM);if(!p||m.members.some(q=>q.id===id))return;return save({...m,members:[...m.members,noAlias(p)]},'alta','Recuperó a '+p.name+' de la papelera')}
    if(k==='e'){const x=pick(m.trashE);if(!x||m.expenses.some(y=>y.id===id))return;if(!m.members.some(p=>p.id===x.payer))return toast('Primero recuperá a quien pagó ese gasto');
      return save({...m,expenses:[...m.expenses,x]},'alta','Recuperó de la papelera el gasto de '+(byIdName(m,x.payer))+' por '+fmtC(x.amount,x.cur))}
    if(k==='p'){const y=pick(m.trashP);if(!y||(m.payments||[]).some(z=>z.id===id))return;return save({...m,payments:[...(m.payments||[]),y]},'alta','Recuperó un pago de la papelera')}
    return}
  if(t.dataset.unpay){const y=(m.payments||[]).find(z=>z.id===t.dataset.unpay);if(!y)return;const nm=id=>m.members.find(p=>p.id===id)?.name||'—';
    return ask({title:'¿Deshacer este pago?',ok:'Deshacer',html:`<p class="sub">${esc(nm(y.from))} → ${esc(nm(y.to))}: ${fmt(y.amount)}. La transferencia vuelve a aparecer como pendiente.</p>`},()=>save(undoPay(m,y),'eliminación','Deshizo el pago '+nm(y.from)+' → '+nm(y.to)+' '+fmt(y.amount)));
  }
  if(t.dataset.editmem){const p=m.members.find(x=>x.id===t.dataset.editmem);if(!p)return;
    return ask({title:'Editar integrante',ok:'Guardar',html:`<label for="em">Nombre</label><input id="em" name="name" maxlength="40" required value="${esc(p.name)}">`},fd=>{
      const n=String(fd.get('name')||'').trim();if(!n)return;
      if(m.members.some(x=>x.id!==p.id&&x.name.toLowerCase()===n.toLowerCase()))return toast('Ya hay alguien con ese nombre');
      if(n!==p.name)save({...m,members:m.members.map(x=>x.id===p.id?{...noAlias(x),name:n}:x)},'modificación','Editó a '+p.name+': nombre "'+p.name+'" → "'+n+'"')})}
  if(t.dataset.editexp){const x=m.expenses.find(y=>y.id===t.dataset.editexp);if(!x)return;
    return ask({title:'Editar gasto',ok:'Guardar',html:expFields(m,x,'x')},()=>{
      const r=readExp($('dlgForm'),m);if(r.err)return toast(r.err);const {rate,...d}=r;
      const {w:_w,fx:_f,cur:_c,cat:_k,...base}=x;const nx={...base,...d};const nm=id=>m.members.find(p=>p.id===id)?.name||'—';const ch=[];
      if(nx.payer!==x.payer)ch.push('pagó '+nm(x.payer)+' → '+nm(nx.payer));
      if(nx.amount!==x.amount||(nx.cur||'ARS')!==(x.cur||'ARS'))ch.push('monto '+fmtC(x.amount,x.cur)+' → '+fmtC(nx.amount,nx.cur));
      if(nx.desc!==(x.desc||''))ch.push('concepto "'+(x.desc||'-')+'" → "'+(nx.desc||'-')+'"');
      if((nx.cat||'')!==(x.cat||''))ch.push('categoría');
      if(JSON.stringify(nx.among)!==JSON.stringify(x.among||[])||sj(nx.w||{})!==sj(x.w||{})||sj(nx.fx||{})!==sj(x.fx||{}))ch.push('cambió cómo se divide');
      const mm=withRate(m,nx.cur,rate);if(mm!==m)ch.push('cotización '+nx.cur+' '+fmt(rate));
      if(ch.length)save({...mm,expenses:m.expenses.map(y=>y.id===x.id?nx:y)},'modificación','Editó el gasto '+(x.desc?'"'+x.desc+'" ':'')+'de '+nm(x.payer)+': '+ch.join(', '))})}
  if(t.dataset.addfriend){const a=getAmigos()[t.dataset.addfriend];if(!a)return;if(m.members.some(p=>p.name.toLowerCase()===a.name.toLowerCase()))return toast('Ya está en la lista');
    return addMember(m,{id:uid(),name:a.name,pid:a.pid})}
  if(t.dataset.delmem){
    const id=t.dataset.delmem;const p=m.members.find(x=>x.id===id);
    if(m.expenses.some(x=>x.payer===id))return ask({title:'No se puede quitar a '+p.name,ok:'Entendido',html:'<p class="sub">Tiene gastos cargados. Borrá primero sus gastos.</p>'},()=>{});
    if((m.payments||[]).some(y=>y.from===id||y.to===id))return ask({title:'No se puede quitar a '+p.name,ok:'Entendido',html:'<p class="sub">Tiene pagos marcados. Deshacé primero esos pagos.</p>'},()=>{});
    // Si es el único que comparte un gasto, al quitarlo ese gasto quedaría "entre todos": hay que editarlo antes.
    const solo=m.expenses.filter(x=>x.among&&x.among.length&&x.among.every(a=>a===id||!m.members.some(q=>q.id===a)));
    if(solo.length)return ask({title:'No se puede quitar a '+p.name,ok:'Entendido',html:`<p class="sub">Es el único que comparte ${solo.length===1?'este gasto':'estos gastos'}. Edita${solo.length===1?'lo':'los'} o borra${solo.length===1?'lo':'los'} antes de quitarlo:</p><ul class="list">${solo.map(x=>`<li><span class="grow">${esc(m.members.find(q=>q.id===x.payer)?.name||'—')}${x.desc?' · '+esc(x.desc):''}</span><span class="amt">${esc(xAmt(m,x))}</span></li>`).join('')}</ul>`},()=>{});
    return save({...m,members:m.members.filter(x=>x.id!==id),expenses:m.expenses.map(x=>{const touches=(x.among||[]).includes(id)||x.w&&id in x.w||x.fx&&id in x.fx;if(!touches)return x;const {[id]:_,...w}=x.w||{};const {[id]:_2,...fx}=x.fx||{};const {w:_w,fx:_f,...rest}=x;return{...rest,among:(x.among||[]).filter(a=>a!==id),...(Object.keys(w).length?{w}:{}),...(Object.keys(fx).length?{fx}:{})}})},'eliminación','Quitó a '+p.name);
  }
  if(t.dataset.delexp){const x=m.expenses.find(x=>x.id===t.dataset.delexp);if(!x)return;const who=m.members.find(p=>p.id===x.payer)?.name||'—';const d=fmtC(x.amount,x.cur)+(x.desc?' ("'+x.desc+'")':'');
    return ask({title:'¿Borrar este gasto?',ok:'Borrar',danger:1,html:`<p class="sub">${esc(xAmt(m,x))}${x.desc?' · '+esc(x.desc):''}</p>`},()=>{
      save({...m,expenses:m.expenses.filter(y=>y.id!==x.id)},'eliminación','Borró el gasto de '+who+' por '+d);
      toast('Gasto borrado',{label:'Deshacer',fn:()=>{const mm=meets[m.id];if(!mm||mm.expenses.some(y=>y.id===x.id))return;save({...mm,expenses:[...mm.expenses,x]},'alta','Recuperó el gasto de '+who+' por '+d)}});
    })}
});
document.addEventListener('submit',e=>{
  if(e.target.id==='dlgForm')return;
  e.preventDefault();const m=ordered(meets[cur]);if(!m)return;
  if(e.target.id==='addMem'){
    const n=$('memName').value.trim();if(!n)return;
    if(m.members.some(p=>p.name.toLowerCase()===n.toLowerCase()))return toast('Ya está en la lista');
    const id=uid();const fr=Object.values(getAmigos()).find(a=>a.name.toLowerCase()===n.toLowerCase());
    render.focusMem=true;addMember(m,{id,name:fr?fr.name:n,pid:fr?fr.pid:id});
  }
  if(e.target.id==='addExp'){
    const r=readExp(e.target,m);if(r.err)return toast(r.err);const {rate,...d}=r;
    render.focusAmt=true;render.lastPayer=d.payer;render.lastCur=d.cur||'ARS';
    save({...withRate(m,d.cur,rate),expenses:[...m.expenses,{id:uid(),...d}]},'alta','Cargó un gasto de '+(m.members.find(p=>p.id===d.payer)?.name||'—')+' por '+fmtC(d.amount,d.cur)+(d.desc?' ("'+d.desc+'")':''));
  }
});
function amtHint(f){const h=f&&f.querySelector('.amthint');if(!h)return;
  const v=f.querySelector('[name=amount]').value.trim(),a=parseNum(v),cur=f.querySelector('[name=cur]')?.value||'ARS',rt=parseNum(f.querySelector('[name=rate]')?.value||'');
  h.textContent=!v?'':!(a>0)?'Monto no válido':'Se carga: '+fmtC(a,cur)+(cur!=='ARS'&&rt>0?' = '+fmt(a*rt):'');h.className='sub amthint'+(v&&!(a>0)?' neg':'')}
document.addEventListener('input',e=>{
  if(e.target.classList.contains('amtin')||e.target.classList.contains('ratein'))amtHint(e.target.closest('form'));
});
document.addEventListener('change',e=>{
  // Se rehace solo la lista, para no perder un gasto a medio escribir en el formulario.
  if(e.target.id==='expOrd'){setOrd(e.target.value);const m=ordered(meets[cur]);if(m)$('expList').innerHTML=expList(m);return}
  if(e.target.id==='yo'&&cur){try{e.target.value?localStorage.setItem(yoKey(cur),e.target.value):localStorage.removeItem(yoKey(cur))}catch(x){}toast(e.target.value?'Listo, tus cambios quedan con tu nombre':'Ok');return}
  const f=e.target.closest('form');
  if(e.target.classList.contains('chsel')){const m=ordered(meets[cur]);if(m)changePreview(f,m);return}
  if(e.target.classList.contains('cur')){const c=e.target.value,box=f.querySelector('.ratebox');box.hidden=c==='ARS';box.querySelector('.curlbl').textContent=c;
    const r=(meets[cur]?.rates||{})[c];box.querySelector('[name=rate]').value=r?fmt(r).slice(2):'';amtHint(f);return}
  if(e.target.classList.contains('smode')){const v=e.target.value;f.querySelectorAll('.parts').forEach(i=>i.hidden=i.classList.contains('fix')?v!=='fx':v!=='w');f.querySelector('.fxnote').hidden=v!=='fx';return}
  if(e.target.classList.contains('amg')){
    const c=[...f.querySelectorAll('.amg')],on=c.filter(x=>x.checked);
    f.querySelector('.amonglbl').textContent=on.length===c.length?'todos':on.length?on.length+' personas':'nadie';
  }
});

/* ---------- app instalable y sin señal ---------- */
// Guarda la app en el celular para que abra aunque no haya conexión.
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn(e)));
let installEv=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;$('installBtn').hidden=false});
addEventListener('appinstalled',()=>{$('installBtn').hidden=true;toast('¡Listo! Ya la tenés como app')});
document.addEventListener('click',e=>{if(e.target.id!=='installBtn')return;
  if(installEv){installEv.prompt();installEv.userChoice.finally(()=>{installEv=null;$('installBtn').hidden=true});return}
  ask({title:'Instalar Quién Puso',ok:'Entendido',cancel:false,html:'<p class="sub">En iPhone: tocá el botón Compartir de Safari y elegí <b>Agregar a pantalla de inicio</b>.<br>En Android: abrí el menú ⋮ de Chrome y elegí <b>Instalar app</b>.</p>'},()=>{})});
// En iPhone no hay aviso automático: mostramos el botón con instrucciones si no está instalada.
if(/iphone|ipad/i.test(navigator.userAgent)&&!navigator.standalone)$('installBtn').hidden=false;

/* ---------- boot ---------- */
readHash();addEventListener('hashchange',()=>{readHash();if(focus)addMine(focus);render();joinKeys()});
meets=loadLocal();render();
const setStatus=t=>$('status').textContent=t;
setStatus('Guardando en este navegador');
addEventListener('online',()=>fb&&setStatus('Guardado en la nube · sin cuenta'));addEventListener('offline',()=>setStatus('Sin conexión: se sincroniza al volver'));
const startFb=()=>{if(fb||!window.ccFB)return;fb=window.ccFB;mode='cloud';setStatus('Guardado en la nube · sin cuenta');if(focus)addMine(focus);mine.forEach(watch);joinKeys()};
addEventListener('cc-fb-ready',startFb);startFb();
if(focus&&!mine.includes(focus)){mine.push(focus);saveLocal()}
const importIds=()=>{const ids=readHash.imported;if(!ids)return;readHash.imported=null;const n=ids.filter(id=>!mine.includes(id)).length;ids.forEach(id=>addMine(id));saveLocal();toast(n>1?'Se sumaron '+n+' juntadas':n?'Se sumó 1 juntada':'Ya tenías todas estas juntadas')};
importIds();addEventListener('hashchange',importIds);
}
// Al tocar un link de solo lectura se selecciona entero para copiarlo.
document.addEventListener('focusin',e=>{if(e.target.matches&&e.target.matches('input[data-sel]'))e.target.select()});
