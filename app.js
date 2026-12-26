import {calendars} from './calendar.js';
import { views } from './views.js';
const app = document.querySelector('#app');
export const base = document.querySelector('meta[name="leadtrack-base"]').content;
const apiSetting = document.querySelector('meta[name="leadtrack-api"]')?.content;
const hostedApi = apiSetting?.startsWith('https://') ? apiSetting : '';
const sessionKey = 'vcretix-leadtrack-staging-session';
const authHeaders = () => hostedApi && sessionStorage.getItem(sessionKey)
  ? { Authorization: 'Bearer ' + sessionStorage.getItem(sessionKey) } : {};
const currentUrl = () => hostedApi ? new URL(location.hash.slice(1) || '/', location.origin) : location;
export const appUrl = route => base + (hostedApi ? '/#' : '') + route;
export const routeSearch = () => currentUrl().search;
export let user;
let logo, counter = 0, pageVersion = 0, timer;
const actions = new Map();
const path = () => currentUrl().pathname.slice(hostedApi ? 0 : base.length).replace(/\/$/,'') || '/';
export const params = () => Object.fromEntries(new URLSearchParams(routeSearch()));
export const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const link = (label,url,kind='') => `<a class="button ${kind}" data-route href="${esc(appUrl(url))}">${esc(label)}</a>`;
export const leadLink = (row) => `<a data-route href="${appUrl('/leads/'+Number(row.lead ?? row.id))}">${esc(row.brand)}</a>`;
export const date = value => value ? new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date(value.length===10 ? value+'T00:00:00+05:30' : value)) : '—';
export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',dateStyle:'short'}).format(new Date());
export const pct = (a,b) => b ? Math.round(a/b*100)+'%' : '—';
export const heading = (title,desc='',action='') => `<header class="pagehead"><div><h1>${esc(title)}</h1>${desc?`<p>${esc(desc)}</p>`:''}</div><div class="actions">${action}</div></header>`;
export const empty = text => `<div class="empty">${esc(text)}</div>`;
export const panel = (title,html) => `<section class="panel"><h2>${esc(title)}</h2>${html}</section>`;
export const stack = (...parts) => `<div class="stack">${parts.join('')}</div>`;
export const details = (title,html,open=false) => `<details${open?' open':''}><summary>${esc(title)}</summary>${html}</details>`;
const statusTones = new Map([['approved','approved'],['rejected','rejected'],['not approved','rejected'],['pending','pending'],['waiting for admin check','pending']]);
export const pill = (value,strong=false) => {
  const tone=statusTones.get(String(value).trim().toLowerCase());
  return `<span class="pill${tone?' status-'+tone:strong?' dark':''}">${esc(value)}</span>`;
};
export const metrics = (...rows) => `<div class="metrics">${rows.map(([label,value,sub])=>`<div class="metric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</div>`).join('')}</div>`;
export const table = (names,rows,message='No records in this view.') => rows.length ? `<div class="table-wrap"><div class="scroll" tabindex="0" role="region" aria-label="${esc(names.join(', '))}"><table><thead><tr>${names.map(x=>`<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>` : empty(message);
export const info = rows => `<dl class="definition">${rows.map(([label,data])=>`<dt>${esc(label)}</dt><dd>${data||'—'}</dd>`).join('')}</dl>`;
export const fields = (...html) => `<div class="fields">${html.join('')}</div>`;
export const select = (list,value='') => list.map(item=>{
  const [key,name]=Array.isArray(item)?item:[item,item];
  return `<option value="${esc(key)}"${String(key)===String(value??'')?' selected':''}>${esc(name)}</option>`;
}).join('');
export function field(key,label,{type='text',value='',choices,required=false,placeholder='',accept='',autocomplete='off',full=false}={}){
  const attributes=`name="${esc(key)}"${required?' required':''}`;
  const input=choices?`<select ${attributes}>${select(choices,value)}</select>`:
    type==='textarea'?`<textarea ${attributes}>${esc(value)}</textarea>`:
    `<input ${attributes} type="${esc(type)}" value="${type==='file'?'':esc(value)}" placeholder="${esc(placeholder)}" autocomplete="${esc(autocomplete)}"${accept?` accept="${esc(accept)}"`:''}>`;
  return `<label class="field${full?' full':''}">${esc(label)}${input}</label>`;
}
export const check=(key,label)=>`<label class="check"><input type="checkbox" name="${esc(key)}">${esc(label)}</label>`;
export function form(html,handler,label='Save'){
  const key=++counter;
  actions.set(String(key),handler);
  return `<form data-form="${key}">${html}<div class="error" role="alert"></div><div class="actions"><button class="button primary" type="submit">${esc(label)}</button></div></form>`;
}
export function notify(text){
  clearTimeout(timer);
  const toast=document.querySelector('#toast');
  toast.textContent=text;
  timer=setTimeout(()=>{toast.textContent='';},4500);
}
// One company make-up day. The API supplies dates in IST.
function workingDayView(route, model) {
  if (!['today', 'target-board'].includes(route) || model?.day !== '2026-12-26') return model;
  const work = {...model, holiday:false, weekend:false, makeupDay:true};
  if (route === 'today') {
    work.target = model.target ?? model.scheduledGoal ?? model.weekdayTarget ?? 30;
  } else {
    work.people = model.people.map(row => ({
      ...row, target: row.target ?? (row.exact_day ? row.configured_target : row.weekday_target ?? 30)
    }));
  }
  return work;
}

export async function api(route,data){
  const options=data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
  options.headers = { ...options.headers, ...authHeaders() };
  const response=await fetch((hostedApi || base)+'/api/'+route,options);
  const body=await response.json();
  if (hostedApi && response.ok && route === 'login') sessionStorage.setItem(sessionKey,body.token);
  if (hostedApi && (response.status === 401 || route === 'logout')) sessionStorage.removeItem(sessionKey);
  if(!response.ok){
    if(response.status===401&&route!=='login'){
      user=null;
      notify('Your session expired. Sign in again.');
      await go('/sign-in',true);
    }
    throw Object.assign(new Error(body.error),{details:body.details});
  }
  if(document.documentElement.hasAttribute('data-christmas')){
    let kind=null;
    if(data!==undefined && !body?.repeated){
      if(route==='leads' && body?.id)kind='lead';
      else if(/^leads\/\d+\/action$/.test(route) && ['demo','meeting','won'].includes(data.type))kind=data.type;
      if(route==='settings'&&data.type==='christmas-greeting')window.dispatchEvent(new CustomEvent('leadtrack:christmas-message',{detail:{message:data.message}}));
    }else if(data===undefined&&route==='today'&&user?.role==='intern'&&Number(body.target)>0&&Number(body.qualified)>=Number(body.target)){
      const k='leadtrack-christmas-target:'+user.id+':'+body.day;
      let shown=false;try{shown=localStorage.getItem(k)==='1';if(!shown)localStorage.setItem(k,'1')}catch{}
      if(!shown)kind='target';
    }
    if(kind)window.dispatchEvent(new CustomEvent('leadtrack:christmas-celebrate',{detail:{kind}}));
  }
  return workingDayView(route,body);
}
export async function downloadApi(route) {
  const response = await fetch((hostedApi || base)+'/api/'+route,{headers:authHeaders()});
  if (!response.ok) throw new Error('The download is unavailable.');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') || '')?.[1] || 'LeadTrack attachment';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const post=(route,map=x=>x,message='Saved.')=>async values=>{
  await api(route,await map(values));
  notify(message);
  await reload();
};
export async function fileData(file){
  if(!file?.size)return undefined;
  if(profileCrops.has(file))return profileCrops.get(file);
  if(file.size>4*1024*1024)throw new Error('Choose a file under 4 MB.');
  const raw=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });
  return {name:file.name,mime:file.type,data:raw.split(',')[1]};
}
export const profileFields={name:'Full name',email:'Company email',phone:'Mobile or WhatsApp',city:'City',upi:'UPI ID',
  bank:'Bank name',payee:'UPI account name',college:'College',course:'Course',year:'Year',languages:'Languages'};
const standardPassword={type:'password',required:true,autocomplete:'new-password'};
export const logoBlock=()=>`<div class="brand"><img class="brand-wordmark" src="${base}/vcretix-white.png" alt="Vcretix Technology"><span>LeadTrack</span></div>`;
const authFrame=html=>`<div class="auth"><main class="auth-main" id="main"><div class="auth-inner">${html}</div></main><aside class="auth-brand" aria-label="Vcretix branding"><span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span><img class="auth-logo" src="${base}/vcretix-white.png" width="1636" height="961" alt="Vcretix Technology"><p class="tagline">You Dream. We Create.</p></aside></div>`;
function auth(route){
  if(route==='/join'||route==='/recover'){
    const recover=route==='/recover';
    const data=recover?'':('<p>'+esc(params().position||'Business Development Intern')+'</p>')+Object.entries(profileFields).map(([key,label])=>field(key,label,{required:['name','email','phone','city','upi','bank','payee'].includes(key),
      type:key==='email'?'email':key==='phone'?'tel':'text'})).join('')+field('photo','Profile photo',{type:'file',accept:'image/png,image/jpeg,image/webp'});
    return authFrame(`<h1>${recover?'Reset your password':'Create your account'}</h1><p>${recover?'Use at least 10 characters.':'Use your invited company email. An administrator will review your profile.'}</p>` +
      form(fields(data,field('password','Password',standardPassword)),async values=>{
        await api(recover?'reset':'register',{...values,photo:await fileData(values.photo),token:params().token});
        notify(recover?'Password changed.':'Application submitted.');
        await go('/sign-in',true);
      },recover?'Reset password':'Submit profile'));
  }
  if(user&&user.status!=='active'){
    const labels={pending:'Approval pending',rejected:'Application rejected',inactive:'Account deactivated'};
    return authFrame(`<h1>${labels[user.status]}</h1><p>${esc(user.reason||'Contact the administrator for account updates.')}</p>`+form('',logout,'Sign out'));
  }
  return authFrame(`<h1>Sign in to LeadTrack</h1><p>Manage business leads, outreach and follow-ups.</p>`+
    form(stack(field('email','Company email',{type:'email',required:true,autocomplete:'username'}),field('password','Password',{type:'password',required:true,autocomplete:'current-password'})),
      async values=>{
        user=(await api('login',values)).user;
        await go(user.role==='admin'?'/overview':'/today',true);
      },'Sign in')+'<p class="muted">Forgot your password? Request a secure link from the administrator.</p>');
}
const nav={
  admin:[['Overview','overview'],['All Leads','leads'],['Demos','demos'],['Sales & products','sales'],['Document generator','documents'],['Document library','document-library'],['Follow-ups','queue'],['Interns','interns'],['Approvals','approvals'],['Targets & Points','targets'],['Point History','points'],
    ['Reports','reports'],['Import & Export','transfer'],['Settings','settings'],['Leaderboard','leaderboard'],['Notifications','notifications']],
  intern:[['Today','today'],['My leads','leads'],['Add lead','add'],['Document generator','documents'],['Follow-ups','queue'],['My performance','performance'],['Point History','points'],['Leaderboard','leaderboard'],['Notifications','notifications'],['My profile','profile'],['Account settings','account'],['Me','me']]
};
const adminGroups=[['Work',['overview','leads','documents','document-library','queue','notifications']],['Sales',['demos','sales']],['Team',['interns','approvals','targets','points','leaderboard']],['Admin',['reports','transfer','settings']]];
const internGroups=[['Outreach',['today','leads','add','documents','queue']],['Performance',['performance','points','leaderboard']],['Account',['notifications','profile','account']]];
const openGroups=new Set(adminGroups.map(([group])=>group));
const navigationIcons = {
  points:'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  today: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 15l3 3 5-5',
  leads: 'M4 4h16v16H4z M8 9h8 M8 13h8 M8 17h4',
  add: 'M12 4v16 M4 12h16',
  documents: 'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h5',
  'document-library': 'M3 6h7l2 2h9v12H3z M8 12h8 M8 16h8',
  queue: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2',
  notifications: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 21h4',
  demos: 'M3 5h18v14H3z M10 9v6l5-3z',
  sales: 'M3 18l7-7 4 4 7-10 M15 5h6v6',
  interns: 'M16 21v-2a7 6 0 0 0-14 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4q6 3 0 7 M18 14q4 1 4 7',
  approvals: 'M4 4h16v16H4z M8 12l3 3 6-6',
  targets: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  leaderboard: 'M3 20V10h6v10 M9 20V4h6v16 M15 20v-7h6v7 M2 20h20',
  reports: 'M4 4v16h16 M8 15v-4 M13 15V5 M18 15V9',
  transfer: 'M3 8h17l-4-4 M21 16H4l4 4',
  profile: 'M20 21a8 7 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  settings: 'M3 7h5m4 0h9 M3 17h9m4 0h5 M8 5h4v4H8z M12 15h4v4h-4z'
};
function navIcon(key) {
  const path = navigationIcons[key] || (key === 'performance' ? navigationIcons.reports : navigationIcons.settings);
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
function closeNavigation() {
  app.querySelector('.sidebar.open')?.classList.remove('open');
  app.querySelector('[data-menu]')?.setAttribute('aria-expanded','false');
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && app.querySelector('.sidebar.open')) {
    closeNavigation();
    app.querySelector('[data-menu]')?.focus();
  }
});
function navHtml(current){
  const item=([label,key])=>`<a data-route href="${appUrl('/'+key)}"${current(key)?' aria-current="page"':''}>${navIcon(key)}${esc(label)}</a>`;
  if(user.role!=='admin')return internGroups.map(([group,keys])=>
    '<section class="nav-section"><h2>'+esc(group)+'</h2>'+nav.intern.filter(([,key])=>keys.includes(key)).map(item).join('')+'</section>').join('');
  return adminGroups.map(([group,keys])=>{
    const rows=keys.map(k=>nav.admin.find(([,key])=>key===k)).filter(Boolean);
    return `<details class="nav-group" data-group="${group}"${openGroups.has(group)||keys.some(current)?' open':''}><summary>${group}</summary>${rows.map(item).join('')}</details>`;
  }).join('');
}
let badgeAt=0,badgeCount=0;
async function loadBadge(){
  try{
    if(Date.now()-badgeAt>60000){badgeCount=Number((await api('overview')).tasks)||0;badgeAt=Date.now();}
    if(!badgeCount)return;
    const html=` <span class="badge" aria-label="${badgeCount} pending">${badgeCount}</span>`;
    for(const el of [app.querySelector('a[href$="/approvals"]'),app.querySelector('[data-group=Team] summary')])if(el&&!el.querySelector('.badge'))el.insertAdjacentHTML('beforeend',html);
  }catch{}
}
app.addEventListener('toggle',event=>{const g=event.target.dataset?.group;if(g)event.target.open?openGroups.add(g):openGroups.delete(g);},true);
const menuIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
function shell(route,html){
  const section=route.split('/')[1];
  const current=key=>section===key;
  const mobileCurrent=key=>current(key)||(key==='me'&&['documents','queue','performance','points','leaderboard','profile','account','notifications'].includes(section));
  return `<div class="layout" data-workspace="${user.role}"><aside class="sidebar" id="navigation">${logoBlock()}<nav aria-label="LeadTrack">${navHtml(current)}</nav><div class="workspace-badge"><span class="avatar">${esc(user.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase())}</span><div><strong>${esc(user.name)}</strong><small>${user.role==='admin'?'Administrator':'Intern'}</small></div></div></aside>`+
    `<div><header class="topbar"><p><span class="workspace-label">${user.role==='admin'?'Admin workspace':'Intern workspace'}</span>${esc((nav[user.role].find(([,key])=>current(key))?.[0])??'LeadTrack')}</p><div class="actions"><a class="button small" data-route aria-label="Notifications" href="${appUrl('/notifications')}">${navIcon("notifications")}<span>Notifications</span></a><button class="button small quiet nav-toggle" type="button" data-menu aria-controls="navigation" aria-expanded="false">${menuIcon} Menu</button><button class="button small quiet" type="button" data-logout>Sign out</button></div></header><main class="content" id="main">${html}</main>${user.role==='intern'?'<nav class="mobile-tabs" aria-label="Quick navigation">'+[['Today','today'],['Leads','leads'],['Add','add'],['Me','me']].map(([l,k])=>link(l,'/'+k,mobileCurrent(k)?'primary':'quiet')).join('')+'</nav>':''}</div></div>`;
}
function prepareInputs(){
  calendars(app);
  for(const input of app.querySelectorAll?.('input[type=password]')||[]){
    const b=document.createElement('button');b.type='button';b.className='pw-toggle';b.textContent='Show';b.setAttribute('aria-label','Show password');
    b.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';b.textContent=show?'Hide':'Show';};
    input.parentElement.classList.add('has-toggle');input.after(b);
  }
  const preview=app.querySelector?.('[data-target-preview]');
  if(preview){const f=preview.closest('form'), show=()=>{preview.textContent=(f.elements.person.selectedOptions[0].textContent)+' · '+(f.elements.amount.value||'Exempt')+' · '+(f.elements.exact.value?'One day only':'Recurring weekdays')+' · '+f.elements.day.value;};f.oninput=f.onchange=show;show();}

  for (const input of app.querySelectorAll?.('input[name=photo]') || []) {
    preparePhotoCrop(input);
  }
}
const profileCrops = new WeakMap();

function preparePhotoCrop(input) {
  const preview = document.createElement('canvas');
  preview.className = 'photo-crop-preview';
  preview.width = preview.height = 384;
  preview.hidden = true;
  preview.setAttribute('role', 'img');
  preview.setAttribute('aria-label', 'Selected profile photo crop');
  input.after(preview);

  let selection = 0;
  input.addEventListener('change', async () => {
    const revision = ++selection;
    const file = input.files[0];
    preview.hidden = true;
    input.setCustomValidity('');
    if (!file) return;
    input.setCustomValidity('Finish cropping the profile photo before saving.');

    let photo;
    try {
      photo = await createImageBitmap(file);
    } catch {
      if (revision !== selection || !input.isConnected) return;
      input.value = '';
      input.setCustomValidity('');
      notify('Choose a readable JPG, PNG or WebP photo.');
      return;
    }
    if (revision !== selection || !input.isConnected) {
      photo.close();
      return;
    }

    const dialog = document.createElement('dialog');
    dialog.className = 'action-dialog photo-crop';
    dialog.setAttribute('aria-label', 'Crop profile photo');
    dialog.innerHTML = `<h2>Crop profile photo</h2>
      <p>Drag to reposition or use the arrow keys. Adjust the zoom below.</p>
      <canvas width="384" height="384" tabindex="0" aria-label="Photo crop area"></canvas>
      <label>Zoom <input type="range" min="1" max="5" step="0.01" value="1"></label>
      <div class="actions">
        <button class="button quiet" type="button" data-reset>Reset</button>
        <button class="button" type="button" data-cancel>Cancel</button>
        <button class="button primary" type="button" data-apply>Use photo</button>
      </div>`;
    const canvas = dialog.querySelector('canvas');
    const context = canvas.getContext('2d');
    const slider = dialog.querySelector('input');
    let centerX = photo.width / 2;
    let centerY = photo.height / 2;
    let side;
    let pointer;
    let applied = false;
    const paint = () => {
      side = Math.min(photo.width, photo.height) / Number(slider.value);
      centerX = Math.max(side / 2, Math.min(photo.width - side / 2, centerX));
      centerY = Math.max(side / 2, Math.min(photo.height - side / 2, centerY));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(photo, centerX - side / 2, centerY - side / 2, side, side,
        0, 0, canvas.width, canvas.height);
    };
    slider.addEventListener('input', paint);
    canvas.addEventListener('pointerdown', event => {
      if (pointer || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointermove', event => {
      if (pointer?.id !== event.pointerId) return;
      const ratio = side / canvas.getBoundingClientRect().width;
      centerX -= (event.clientX - pointer.x) * ratio;
      centerY -= (event.clientY - pointer.y) * ratio;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      paint();
    });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; });
    canvas.addEventListener('keydown', event => {
      const motion = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!motion) return;
      event.preventDefault();
      const step = side * (event.shiftKey ? 0.12 : 0.035);
      centerX -= motion[0] * step;
      centerY -= motion[1] * step;
      paint();
    });
    dialog.querySelector('[data-reset]').onclick = () => {
      slider.value = 1;
      centerX = photo.width / 2;
      centerY = photo.height / 2;
      paint();
    };
    dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
    dialog.querySelector('[data-apply]').onclick = () => {
      const data = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
      profileCrops.set(file, { name: 'profile.jpg', mime: 'image/jpeg', data });
      preview.getContext('2d').drawImage(canvas, 0, 0);
      preview.hidden = false;
      applied = true;
      dialog.close();
    };
    dialog.addEventListener('close', () => {
      photo.close();
      if (!applied) input.value = '';
      input.setCustomValidity('');
      dialog.remove();
      input.focus();
    }, { once: true });
    input.parentElement.after(dialog);
    paint();
    dialog.showModal();
    canvas.focus();
  });
}
function prepareLeadActions(){
  const panel=app.querySelector?.('.lead-actions');
  if(!panel)return;
  const choices=document.createElement('div');
  choices.className='action-choices';
  for(const item of panel.querySelectorAll(':scope > details')){
    const label=item.querySelector('summary').textContent;
    const button=document.createElement('button');
    button.className='button';
    button.type='button';
    button.textContent=label;
    const dialog=document.createElement('dialog');
    dialog.className='action-dialog';
    dialog.setAttribute('aria-label',label);
    dialog.innerHTML='<header><h2>'+esc(label)+'</h2><button type="button" class="button small quiet">Close</button></header>';
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.append(item.querySelector('form'));
    item.replaceWith(dialog);
    button.onclick=()=>dialog.showModal();
    button.dataset.label=label;
    choices.append(button);
    if((params().action==='outreach' && label==='Log result') || (params().action==='new-call' && label==='Log new call')){history.replaceState(null,'',appUrl('/leads/'+path().split('/').pop()));queueMicrotask(()=>{if(dialog.isConnected)dialog.showModal();});}
  }
  const main=['Log result','Log new call','Schedule follow-up','Reschedule follow-up','Reopen lead'];
  const rest=[...choices.children].filter(b=>!main.includes(b.dataset.label) && !b.dataset.label.startsWith('Invoice sent?'));
  if(rest.length){const more=document.createElement('details');more.className='more-actions';more.innerHTML='<summary class="button quiet">More actions</summary>';more.append(...rest);choices.append(more);}
  panel.append(choices);
}
let portraitUrl;
async function loadPortrait(){
  if(portraitUrl){URL.revokeObjectURL(portraitUrl);portraitUrl=null;}
  const img=app.querySelector?.('[data-portrait]');
  if(!img)return;
  try{
    const response=await fetch((hostedApi||base)+'/api/media/'+img.dataset.portrait,{headers:authHeaders()});
    if(!response.ok)throw Error();
    const blob=await response.blob();
    if(!img.isConnected)return;
    portraitUrl=URL.createObjectURL(blob);
    img.onload=()=>{img.hidden=false;};
    img.onerror=()=>notify('Your photo could not be displayed.');
    img.src=portraitUrl;
  }catch{if(img.isConnected)notify('Your photo could not be loaded.');}
}
let leadListCache;
export async function reload(){
  const render=++pageVersion;
  actions.clear();
  let route=path();
  if(route==='/search'){ route='/leads'; history.replaceState(null,'',appUrl(route+routeSearch())); }
  const publicPage=!user||user.status!=='active'||['/join','/recover'].includes(route);
  if(!publicPage&&['/','/sign-in'].includes(route)){
    route=user.role==='admin'?'/overview':'/today';
    history.replaceState(null,'',appUrl(route));
  }
  const screen=route.slice(1).split('/')[0];
  const allowed=user?.role==='admin'||!['demos','sales','overview','interns','approvals','settings','targets','reports','transfer'].includes(screen);
  app.setAttribute('aria-busy','true');
  try{
    const html=publicPage?auth(route):shell(route,allowed&&Object.hasOwn(views,screen)?await views[screen](route):heading('Page unavailable'));
    if(render===pageVersion){app.innerHTML=html;
      if(!publicPage && route==='/leads'){
        const root=app.querySelector?.('main');
        if(root && leadListCache?.url===currentUrl().href)requestAnimationFrame(()=>scrollTo(0,leadListCache.scroll));
      }
      if(!publicPage && /^\/leads\/\d+$/.test(route)){
        const main=app.querySelector('main');
        main.classList.add('record-page');
        main.insertAdjacentHTML('afterbegin',link('Back to leads',leadListCache?.route??'/leads','small back-link'));
      }
      prepareLeadActions();prepareInputs();void loadPortrait();if(!publicPage&&user?.role==='admin')void loadBadge();}
  }catch(error){
    if(render===pageVersion)app.innerHTML=publicPage?authFrame(heading('Connection unavailable',error.message)+'<button class="button" data-retry>Retry</button>'):
      shell(route,heading('Page unavailable',error.message)+'<button class="button" data-retry>Retry</button>');
  }finally{
    if(render===pageVersion)app.setAttribute('aria-busy','false');
  }
}
export async function go(url,replace=false){
  if(path()==='/leads' && /^\/leads\/\d+/.test(url))leadListCache={url:currentUrl().href,route:'/leads'+routeSearch(),scroll:scrollY};
  else if(!url.startsWith('/leads'))leadListCache=null;
  history[replace?'replaceState':'pushState'](null,'',appUrl(url));
  await reload();
  const title=document.querySelector('#main h1');
  title?.setAttribute('tabindex','-1');
  title?.focus({preventScroll:true});
  if(path()!=='/leads'||leadListCache?.url!==currentUrl().href)scrollTo(0,0);
}
export function queryGo(url,values){
  const query=new URLSearchParams(Object.entries(values).filter(([,x])=>typeof x==='string'&&x));
  return go(url+(query.size?'?'+query:''));
}
async function logout(){
  await api('logout',{});
  user=null;
  await go('/sign-in',true);
}
export async function refreshSession(){
  const model=await api('session');
  user=model.user;
  logo=model.logo;
  await reload();
}
export function tokenForm(element,endpoint,result){
  const query = new URLSearchParams({token:result.token});
  if(endpoint==='/join')query.set('position',element.elements.position?.value||'Business Development Intern');
  const target = new URL(appUrl(endpoint+'?'+query),location.origin);
  const block=document.createElement('div');
  block.dataset.token='true';
  block.className='banner';
  block.innerHTML=`<strong>Expires ${esc(date(result.expires))}</strong>${field('link','Copy link',{value:target.href})}<button class="button small" type="button">Copy link</button>`;
  block.querySelector('button').onclick=async ()=>{
    try{await navigator.clipboard.writeText(target.href);notify('Link copied.');}
    catch{block.querySelector('input').select();}
  };
  element.parentElement.querySelector('[data-token]')?.remove();
  element.after(block);
}
app.addEventListener('change', event => {
  const choice = event.target;
  if (!choice.matches('[data-domain-choice]') || !choice.checked) return;
  for (const other of choice.form.querySelectorAll('[data-domain-choice]')) {
    if (other !== choice) other.checked = false;
  }
});

app.addEventListener('submit',async event=>{
  const form=event.target.closest('[data-form]');
  if(!form)return;
  event.preventDefault();
  const submit=form.querySelector('[type=submit]');
  const error=form.querySelector('.error');
  error.textContent='';
  submit.disabled=true;submit.classList.add('loading');
  try{
    const callback=actions.get(form.dataset.form);
    const values=Object.fromEntries(new FormData(form));
    if(form.elements.photo)values.photo=form.elements.photo.files[0];
    await callback(values,form);
  }catch(problem){
    error.textContent=problem.message;
    const match=problem.details?.match;
    if(match?.id)error.insertAdjacentHTML('beforeend',' '+leadLink(match));
    if(match?.restricted)error.append(' '+[match.assignee,match.stage,match.lastContact?'Last outreach '+date(match.lastContact):'',match.nextFollowup?'Follow-up '+date(match.nextFollowup):''].filter(Boolean).join(' · '));
  }finally{submit.disabled=false;submit.classList.remove('loading');}
});
app.addEventListener('click',async event=>{
  const anchor=event.target.closest('a[data-route]');
  if(anchor&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){
    event.preventDefault();
    const url=new URL(anchor.href);
    await go(hostedApi ? url.hash.slice(1) : url.pathname.slice(base.length)+url.search);
    return;
  }
  const download = event.target.closest('a[data-download]');
  if (download) {
    event.preventDefault();
    try { await downloadApi(download.dataset.download); } catch (error) { notify(error.message); }
    return;
  }
  if (!event.target.closest('#navigation, [data-menu]')) closeNavigation();
  const menu=event.target.closest('[data-menu]');
  if(menu)menu.setAttribute('aria-expanded',String(document.querySelector('.sidebar').classList.toggle('open')));
  try{
    if(event.target.closest('[data-logout]'))await logout();
    if(event.target.closest('[data-retry]'))await refreshSession();
    if(event.target.closest('[data-print]'))window.print();
    const del=event.target.closest('[data-delete-lead]');
    if(del&&user?.role==='admin'){
      const reason=(prompt('Delete "'+del.dataset.brand+'"? Interns will no longer see it.\n\nWhy are you removing this lead?')||'').trim();
      if(!reason){notify('Delete cancelled. A reason is required.');return;}
      del.disabled=true;
      try{await api('leads/'+del.dataset.deleteLead+'/delete',{reason});notify('Lead removed.');await go('/leads',true);}
      catch(error){del.disabled=false;notify(error.message||'Delete failed.');}
    }
    const alert=event.target.closest('[data-alert]');
    if(alert){await api('alerts/'+alert.dataset.alert,{});await reload();}
  }catch(error){notify(error.message);}
});
if(typeof window!=='undefined')setInterval(()=>{if(!document.hidden && user?.status==='active' && path()==='/notifications')reload();},60000);
addEventListener('leadtrack:christmas-greeting-request',async()=>{
  if(!user||user.status!=='active')return;
  try{const result=await api('christmas-greeting');
    window.dispatchEvent(new CustomEvent('leadtrack:christmas-message',{detail:{message:result.message}}));
  }catch{/* The seasonal greeting falls back to its default. */}
});
addEventListener('popstate',reload);
refreshSession().catch(error=>{
  app.setAttribute('aria-busy','false');
  app.innerHTML=authFrame(heading('Connection unavailable',error.message)+'<button class="button" data-retry>Retry</button>');
});
