const base='https://bsc311-study-sync.lukedanielian143516.chatgpt.site/api/';
const prefix='rachelle.bsc311.v1.';
const get=k=>localStorage.getItem(prefix+k);
const set=(k,v)=>localStorage.setItem(prefix+k,v);
const drop=k=>localStorage.removeItem(prefix+k);
const read=k=>{try{return JSON.parse(get(k))}catch{return null}};
const keys=part=>Object.keys(localStorage).filter(k=>k.startsWith(prefix+part)).map(k=>k.slice(prefix.length));
export const records=new Map();
let pass=get('pass')||'', timer, running=false, again=false, clock=Date.now(), status=pass?'Connecting…':'On this device';
const inform=()=>window.dispatchEvent(new Event('syncstate'));
export const connected=()=>Boolean(pass);
export const syncLabel=()=>status;
export const pairingLink=()=>location.origin+location.pathname+'#study='+pass;
export const getValue=k=>records.get(k)?.v;
function absorb(row){
  if(!row || typeof row.k!=='string' || typeof row.t!=='string')return false;
  clock=Math.max(clock, Number(row.t.slice(0,13))||0);
  if((records.get(row.k)?.t||'')>=row.t)return false;
  records.set(row.k,row);return true;
}
for(const k of keys('row:'))absorb(read(k));
for(const k of keys('pending:'))absorb(read(k));
function update(row){
  const onDisk=read('row:'+row.k);
  if(onDisk)absorb(onDisk);
  if(!absorb(row))return false;
  set('row:'+row.k,JSON.stringify(row));return true;
}
export function save(k,v){
  clock=Math.max(Date.now(),clock+1);
  const id=crypto.randomUUID();
  const row={k,v,id,t:String(clock)+'-'+id};
  set('pending:'+k,JSON.stringify(row));update(row);
  if(pass){status='Saving…';inform();clearTimeout(timer);timer=setTimeout(sync,550)}
}
async function request(path,body,token=pass){
  const response=await fetch(base+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:AbortSignal.timeout(path==='grade'?40000:15000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw Error(data?.error||'Could not reach the study service.');
  return data;
}
export const gradeWritten=(id,answer)=>request('grade',{id,answer});
export async function pair(raw){
  const token=(raw.trim().split('#study=').at(-1)||'').trim();
  if(!/^[a-zA-Z0-9_-]{32}$/.test(token))throw Error('Paste the complete private link or study code.');
  await request('sync',{after:0,changes:[]},token);
  if(pass&&pass!==token)throw Error('This browser is already connected to another study profile.');
  pass=token;set('pass',token);await sync();
}
export async function sync(){
  if(!pass)return;
  if(running){again=true;return}
  running=true;
  let changed=false;
  try{
    let more;
    do{
      again=false;
      const batch=keys('pending:').slice(0,40).map(read).filter(Boolean);
      const data=await request('sync',{after:Number(get('cursor'))||0,changes:batch});
      for(const row of data.changes)changed=update(row)||changed;
      for(const row of batch)if(read('pending:'+row.k)?.id===row.id)drop('pending:'+row.k);
      set('cursor',String(Math.max(Number(get('cursor'))||0,data.cursor)));
      more=data.more||keys('pending:').length||again;
    }while(more);
    status='Cloud saved';
  }catch{status='Offline · saved here'}
  finally{running=false;inform();if(changed)window.dispatchEvent(new Event('studyupdate'))}
}
window.addEventListener('storage',e=>{
  if(e.key?.startsWith(prefix+'row:')&&e.newValue){try{if(absorb(JSON.parse(e.newValue)))window.dispatchEvent(new Event('studyupdate'))}catch{}}
  if(e.key===prefix+'pass'){pass=get('pass')||'';sync()}
});
window.addEventListener('online',sync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
setInterval(()=>{if(!document.hidden)sync()},15000);
