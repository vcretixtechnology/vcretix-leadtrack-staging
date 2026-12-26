import { appUrl,routeSearch, downloadApi,api,base,today,user,params,esc,leadLink,link,date,pct,heading,panel,stack,details,pill,metrics,table,empty,info,fields,field,select,check,
  form,post,fileData,notify,go,queryGo,reload,refreshSession,profileFields} from './app.js';
import {adminViews} from './admin.js';
import {documentPanel} from './leadtrack-documents/documents.js?v=archive-1';

export const stages=['New','Contacted','Interested','Demo Sent','Meeting Booked','Won','Lost'];
const interestBadge=value=>interests.includes(value)?`<span class="pill" data-interest="${esc(value)}">${esc(value)}</span>`:pill(value);
const interests=['Hot','Warm','Cold','Not interested'];
export const peopleOptions=(people,label='All interns')=>[['',label],...people.map(x=>[x.id,x.name])];
const outcomes={Call:['Answered and spoke','No answer','Switched off','Not reachable','Callback requested','Wrong number'],
  WhatsApp:['Client replied','Message sent','Message read','Callback requested','Wrong number'],
  Email:['Client replied','Message sent','Message read','Callback requested','Wrong number'],
  'In person':['In-person conversation','Visit attempted','Callback requested']};
const safeWeb=value=>{
  try{
    const url=new URL(value);
    return ['https:','http:'].includes(url.protocol)?`<a href="${esc(url.href)}" target="_blank" rel="noreferrer">${esc(value)}</a>`:esc(value);
  }catch{return esc(value);}
};
function queueTable(rows){
  const admin=user.role==='admin';
  return table(['Lead','Due','Next action','Status',...(admin?['Assignee']:[])],rows.map(row=>[
    leadLink(row),esc(date(row.due_day)+(row.due_time?' · '+row.due_time:'')),esc(row.action),pill(row.queue,row.queue==='Overdue'),...(admin?[esc(row.intern)]:[])
  ]),'No follow-ups in this view.');
}
// Target credit is separate from the points ledger and conversation counts.
function generatedOn(person,day) {
  return person.work?.find(row=>row.day===day)?.generated ??
    person.days?.find(row=>row.day===day)?.generated;
}
async function leadDays(person,from,to,creator) {
  if (Array.isArray(person.work)) return new Map(person.work.map(x=>[x.day,Number(x.generated)]));
  if (Array.isArray(person.days) && person.days.every(x=>x.generated!=null)) return new Map(person.days.map(x=>[x.day,Number(x.generated)]));
  if (user.role==='admin') {
    const data=await api('overview?'+new URLSearchParams({from,to,assignee:creator}));
    const intern=data.performance.find(x=>String(x.id)===String(creator));
    if (intern?.work) return new Map(intern.work.map(x=>[x.day,Number(x.generated)]));
  }
  const rows=await api('leads?'+new URLSearchParams({from,to}));
  const days=new Map(), seen=new Set();
  for (const row of rows) {
    if(row.restricted || row.deleted_at || row.merged_into || row.duplicate_of || row.review_state==='duplicate') continue;
    const owner=row.created_by??row.creator_id??row.created_by_id;
    if(owner!=null && String(owner)!==String(creator)) continue;
    if(!row.created_at || row.id==null || owner==null) return null;
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date(row.created_at));
    if(day<from || day>to || seen.has(row.id)) continue;
    seen.add(row.id);
    days.set(day,(days.get(day)??0)+1);
  }
  return days;
}
async function dailyCount(model) {
  if(model.leadsGenerated!=null) return model.leadsGenerated;
  const stats=await api('performance?from='+model.day+'&to='+model.day).catch(()=>null);
  const count=stats && (generatedOn(stats,model.day)??stats.leadsGenerated);
  if(count!=null) return count;
  const days=await leadDays({},model.day,model.day,user.id).catch(()=>null);
  return days ? days.get(model.day)??0 : null;
}
async function todayView(){
  const [model,ranking]=await Promise.all([api('today'),api('leaderboard?period=weekly').catch(()=>null)]);
  const carryover=await api('carryover').catch(()=>null);
  const carry=carryover?.people?.find(p=>p.id===user.id);
  const reportRoute='/performance?from='+model.day+'&to='+model.day;
  const target=model.target;
  const created=await dailyCount(model);
  const earned = Number(model.qualified);
  const remaining = target === null ? null : Math.max(0, target - earned);
  const targetNote=target===null?(model.holiday?(model.weekend?'Weekend holiday':'Company holiday'):'No target assigned today'):
    remaining===0?'Daily target met':remaining+(remaining===1?' more qualified lead needed':' more qualified leads needed');
  const progress=target>0?`<progress aria-label="Qualified lead target" max="${Number(target)}" value="${Math.min(earned,target)}"></progress>`:'';
  const pointCard=panel("Today's points",`<strong class="stat-value">${esc(model.points??'Unavailable')}</strong><p>Points after deductions</p><small>${esc(model.awaiting??0)} awaiting review across all dates</small>`+link('View points history',reportRoute,'small'));
  const targetCard=panel("Qualified lead target",`<strong class="stat-value">${target===null && model.scheduledGoal==null?'No target due':esc(earned)+' / '+esc(target??model.scheduledGoal)}</strong>${progress}<p>${esc(targetNote)}${model.holiday && model.scheduledGoal!=null?' · Scheduled goal, no missed-target deduction':''}</p>`+
    `<small>Leads added today · ${esc(created??'—')}</small>` + (target===null?`<small>Weekday target · ${esc(model.weekdayTarget??'Unassigned')} &nbsp; | &nbsp; Qualified today · ${esc(model.qualified)}</small>`:''));
  const minus=n=>'<strong class="carry-number '+(n>0?'is-negative':'is-clear')+'">'+(n>0?'−'+esc(n):'0')+'</strong>';
  const carryPanel='<div class="carry-section">'+panel('Carried-forward lead target',
    carry?'<p class="muted">Your earlier missed targets are tracked separately. Extra qualifications after today’s regular target reduce this balance.</p>'+
    '<div class="carry-grid"><div class="carry-stat"><span>Missed leads from earlier days</span>'+minus(carry.carried)+'</div><div class="carry-stat"><span>Combined requirement today</span><strong>'+esc(carry.required)+'</strong><small>'+esc(carry.target??0)+' regular + '+esc(carry.carried)+' carried</small></div><div class="carry-stat"><span>Old balance remaining</span>'+minus(carry.carryRemaining)+'<small>'+esc(carry.recovered)+' recovered today</small></div><div class="carry-stat"><span>Remaining combined leads</span><strong>'+esc(carry.remaining)+'</strong><small>'+esc(carry.qualified)+' qualified today</small></div></div>'+
    '<p class="muted">'+(carry.target===null?'No regular target today. Catch-up is optional. ':'')+'Today’s unfinished combined requirement carries forward when the day closes. Your regular target and points stay unchanged.</p>':
    empty('Carry-forward balance is temporarily unavailable. Reload to retry.'))+'</div>';
  const tasks=model.items.filter(x=>x.queue==='Overdue'||x.queue==='Due Today');
  const nextTask=tasks[0];
  const number=nextTask && String(nextTask.whatsapp||nextTask.phone||'').replace(/[^0-9]/g,'');
  const intl=number?.length===10?'91'+number:number;
  const nextLinks=nextTask?'<div class="actions">'+(intl?`<a class="button" href="tel:+${esc(intl)}">Call</a><a class="button" target="_blank" rel="noreferrer" href="https://wa.me/${esc(intl)}">Chat on WhatsApp</a>`:'')+link('Log result','/leads/'+nextTask.lead+'?action=outreach','primary')+'</div>':'';
  const list=tasks.slice(1,5).map(row=>`<li><div>${leadLink(row)}<small>${esc(row.action)}</small></div><div>${pill(row.queue,row.queue==='Overdue')}<small>${esc(date(row.due_day))} ${esc(row.due_time)}</small></div></li>`).join('');
  const reminders=model.alerts.map(row=>`<div class="actions">${pill(row.kind)}${leadLink(row)}<button type="button" class="button small" data-alert="${Number(row.id)}">Dismiss</button></div>`).join('');
  const rankingPanel=panel('Weekly leaderboard','<div class="compact-ranking">'+leaderboardTable(ranking?.slice(0,5),true)+'</div>'+
    '<div class="actions">'+link('Full leaderboard','/leaderboard?period=weekly')+'</div>');
  return heading('Today',date(model.day)+' (IST)'+(model.makeupDay?' · Working day':''),link('My leads','/leads')+link('Add lead','/add','primary'))+stack(
    '<div class="daily-progress">'+targetCard+pointCard+'</div>',
    model.makeupDay ? panel('Follow-ups due', '<div class="actions">'+
      pill('Due today · '+tasks.filter(x=>x.queue==='Due Today').length)+
      pill('Overdue · '+tasks.filter(x=>x.queue==='Overdue').length,true)+
      link('Track follow-ups','/queue','small')+'</div>') : '',
    carryPanel,
    newYearBanner(),
    '<div class="intern-priorities">'+panel('Next follow-ups',nextTask?'<div class="next-task"><div><span class="muted">Next to contact</span>'+leadLink(nextTask)+'<small>'+esc(nextTask.action)+' · '+esc(date(nextTask.due_day))+' '+esc(nextTask.due_time)+'</small></div>'+nextLinks+'</div><ul class="task-list">'+list+'</ul>'+link('All follow-ups','/queue'):empty('You’re caught up. Open a lead to record outreach.')+link('My leads','/leads'))+rankingPanel+'</div>',
    details('How do I earn credit?', '<p>To qualify a lead, add a business name and a valid contact, clear any duplicate review and log a call where you spoke, a client reply or an in-person conversation. Other details can be added later. Each lead qualifies once.</p><p>Demos, meetings and wins earn points after approval. Check History on the lead for its review status. Credit appears on the activity date.</p>'),
    reminders?details('Reminders ('+model.alerts.length+')',reminders):'');
}
const queueItems = (rows, view) => rows.filter(row => row.queue === view);
async function queueView(){
  const labels=['Due Today','Overdue','Upcoming','Completed'];
  const selected=params().view??labels[0];
  const rows=await api('queue');
  return heading('Follow-ups','Review assigned and completed follow-ups.')+stack(`<div class="tabs">${labels.map(x=>link(x,'/queue?view='+encodeURIComponent(x),x===selected?'primary':'')).join('')}</div>`,
    queueTable(queueItems(rows,selected)));
}
function wonPrice(row){
  if(row.restricted || row.stage!=='Won')return '';
  const value=row.agreed_price;
  return value==null || value==='' || !Number.isFinite(Number(value)) ? 'Price unavailable' :
    'Agreed price: ₹'+Number(value).toLocaleString('en-IN',{maximumFractionDigits:2});
}
const leadCards=rows=>`<div class="lead-cards">${rows.map(row=>{
  if(row.restricted)return `<article class="lead-card"><strong>Restricted match</strong><small>${esc(row.assignee||'Owned by another intern')}</small></article>`;
  const id=Number(row.lead??row.id),num=String(row.whatsapp||row.phone||'').replace(/\D/g,''),intl=num.length===10?'91'+num:num;
  const late=row.next_due&&String(row.next_due).slice(0,10)<today();
  return `<article class="lead-card${late?' late':''}"><div class="lead-card-top">${leadLink(row)}${interestBadge(row.interest||row.stage)}</div>`+
    `<small>${esc([row.area,row.city].filter(Boolean).join(', ')||'No location')} · ${esc(row.stage)}</small>${wonPrice(row)?'<strong>'+wonPrice(row)+'</strong>':''}`+
    `<small>${row.next_due?(late?'Overdue · ':'Next · ')+esc(date(row.next_due)):'No follow-up set'}</small>`+
    `<div class="actions">${intl?`<a class="button small" href="tel:+${esc(intl)}">Call</a>`:''}<a class="button small primary" data-route href="${esc(appUrl('/leads/'+id))}">Open</a></div></article>`;}).join('')}</div>`;
function leadTable(rows){
  const tbl=table(['Business','Location','Stage','Interest or last outreach','Assignee','First contact','Next follow-up'],rows.map(row=>row.restricted?
    ['Restricted match','—',pill(row.stage),esc(date(row.lastContact)),esc(row.assignee||'—'),'—',esc(date(row.nextFollowup))]:
    [leadLink(row),esc([row.area,row.city].filter(Boolean).join(', ')),pill(row.stage)+(wonPrice(row)?'<br><small>'+wonPrice(row)+'</small>':''),interestBadge(row.interest),esc(row.assigned_name||'Unassigned'),row.first_contact?esc(date(row.first_contact)):'Not contacted',esc(date(row.next_due))]),'No matching lead.');
  return rows.length?'<div class="lead-list">'+tbl+leadCards(rows)+'</div>':tbl;
}
async function leadList(shared=false){
  const values=params();
  const admin=user.role==='admin';
  const people=admin?(await api('approvals')).people:[];
  const route=shared?'/search':'/leads';
  const lostOnly=values.stage==='Lost';
  const request=new URLSearchParams(values);
  request.set('page',values.page||'1');request.set('pageSize','50');
  const result=await api((shared?'search':'leads')+'?'+request);
  const rows=Array.isArray(result)?result:result.rows;
  const total=result.total??rows.length,page=result.page??1,pages=result.pages??1,pageSize=result.pageSize??50;
  const filter=(key,label,options={})=>field(key,label,{value:values[key],...options});
  const filtering=form(filter('q','Search',{placeholder:'Business, owner, phone or location'})+
    details('More filters',fields(filter('stage','Stage',{choices:[['','All stages'],...stages]}),filter('interest','Interest',{choices:[['','Any'],...interests]}),
    ...(admin?[filter('assignee','Assignee',{choices:peopleOptions(people)}),filter('website_state','Website',{choices:[['','Any'],'Yes','No','Unknown']}),
      filter('niche','Niche'),filter('location','Location'),filter('from','Created from',{type:'date'}),filter('to','Created through',{type:'date'})]:[])),Object.keys(values).some(key=>!['q','quick','page','pageSize'].includes(key))),
    next=>queryGo(route,{...next,quick:next.stage==='Lost'?'':values.quick}),shared?'Search':'Apply filters');
  const quickRoute=key=>{
    const query=new URLSearchParams(values);
    query.delete('page');query.delete('pageSize');
    if(key==='lost'){query.set('stage','Lost');query.delete('quick');}
    else {if(query.get('stage')==='Lost')query.delete('stage');if(key)query.set('quick',key);else query.delete('quick');}
    return route+(query.size?'?'+query:'');
  };
  const pageRoute=n=>{const q=new URLSearchParams(values);q.delete('pageSize');if(n===1)q.delete('page');else q.set('page',n);return route+(q.size?'?'+q:'');};
  const pagination=pages>1?'<nav class="actions" aria-label="Lead pagination">'+(page>1?link('First',pageRoute(1),'small')+link('Previous',pageRoute(page-1),'small'):'')+`<span class="muted">Page ${page} of ${pages}</span>`+(page<pages?link('Next',pageRoute(page+1),'small')+link('Last',pageRoute(pages),'small'):'')+'</nav>':'';
  const resultSummary='<p class="muted" role="status">'+total.toLocaleString('en-IN')+' matching lead'+(total===1?'':'s')+(total>pageSize?' · Showing '+((page-1)*pageSize+1).toLocaleString('en-IN')+'–'+((page-1)*pageSize+rows.length).toLocaleString('en-IN'):'')+'</p>';
  return heading(shared?'Search leads':lostOnly?'Lost leads':admin?'All leads':'My leads',shared?'Check which businesses have already been contacted.':lostOnly?'Review lost leads. Activity, points and target credit are preserved.':'Manage outreach and lead stages.',
    link('Add lead','/add','primary'))+stack('<nav class="tabs" aria-label="Lead filters">'+[['','All'],['due','Due today'],['overdue','Overdue'],['hot','Hot'],['won','Won'],...(admin?[['unassigned','Unassigned']]:[]),['lost','Lost']].map(([k,l])=>link(l,quickRoute(k),k===(lostOnly?'lost':values.quick||'')?'primary':'')).join('')+'</nav>','<section class="panel lead-filters" aria-label="Search and filters">'+filtering+(Object.keys(values).length?link('Clear filters',route,'small quiet'):'')+'</section>',shared&&!values.q?empty('Enter a search to find a business.'):resultSummary+pagination+leadTable(rows)+pagination);
}
async function leadForm(row){
  const data=row??{};
  const products=(await api('products')).map(x=>x.name);
  const pick=(key,label,options={})=>field(key,label,{value:data[key],...options});
  const people=!row&&user.role==='admin'?(await api('approvals')).people.filter(p=>p.status==='active'):[];
  const group=(label,...inputs)=>`<fieldset><legend>${esc(label)}</legend>${fields(...inputs)}</fieldset>`;
  return form(stack(group('Business',pick('brand','Business name',{required:true}),pick('niche','Niche'),
    pick('city','City'),pick('area','Area'),pick('owner','Owner or contact name'),pick('source','Source')),
    group('Contact',pick('phone','Phone',{type:'tel'}),pick('whatsapp','WhatsApp',{type:'tel'}),pick('alternate','Alternate number',{type:'tel'}),pick('email','Business email',{type:'email'}),pick('social','Social profile')),
    group('Website and opportunity',pick('product','Product of interest',{choices:[['','Choose later'],...products]}),pick('existing_state','Already uses a solution?',{choices:['Not sure','Yes','No']}),'<div data-existing '+(data.existing_state==='Yes'?'':'hidden')+'>'+pick('existing_name','Current solution name or URL')+'</div>',pick('website_state','Website availability',{choices:['Unknown','Yes','No']}),
      pick('website','Website URL',{type:'url'}),pick('interest','Interest',{choices:interests.includes(data.interest)?interests:[['','Choose interest…'],...interests]}),
      ...(!row&&user.role==='admin'?[pick('assignee','Assign to',{choices:peopleOptions(people,'Unassigned')})]:[]),
      pick('weaknesses','Brand weaknesses',{type:'textarea'}),pick('pitch','What to pitch',{type:'textarea'}))),
    async values=>{
      const response=await api(row?'leads/'+row.id+'/edit':'leads',{...values,version:data.version});
      notify(row?'Lead updated.':'Lead created.');
      await go('/leads/'+response.id);
    },row?'Save changes':'Create lead');
}
const chips=(name,list,value='',required=true)=>`<div class="chips" role="radiogroup" data-chips="${esc(name)}">${list.map((x,i)=>`<label class="chip"><input type="radio" name="${esc(name)}" value="${esc(x)}"${x===value?' checked':''}${required&&i===0?' required':''}><span>${esc(x)}</span></label>`).join('')}</div>`;
const presets='<div class="presets full"><span class="muted">Next follow-up:</span>'+[['Tomorrow',1],['In 3 days',3],['Next week',7]].map(([t,n])=>`<button type="button" class="button small" data-preset="${n}">${t}</button>`).join('')+'</div>';
const noConversation = new Set(['No answer','Switched off','Not reachable','Wrong number']);
function outreachValues(values){
  const result={...values,complete:['done','done-next'].includes(values.plan)};
  if(values.method==='Call' && noConversation.has(values.outcome)){
    delete result.interest; // The API keeps existing interest and applies its unanswered-call threshold.
    result.note=values.note?.trim() || 'Call: '+values.outcome+'.';
  }
  return result;
}
const nextAction={'Answered and spoke':'Follow up on our conversation','No answer':'Call again','Switched off':'Call again','Not reachable':'Try WhatsApp','Callback requested':'Call back as requested','Wrong number':'Find the correct number'};
function quickForm(){
  const blank={niche:'',area:'',owner:'',alternate:'',email:'',social:'',product:'',existing_state:'Not sure',existing_name:'',website_state:'Unknown',website:'',interest:'Not yet known',weaknesses:'',pitch:''};
  return form(fields(field('brand','Business name',{required:true}),field('phone','Phone number',{type:'tel',required:true,autocomplete:'off'}))+
    '<div class="dup-hint" data-dup hidden></div>'+
    '<p class="muted">Only the business name and phone number are required. The other details are optional. Log a successful conversation to earn target credit.</p>'+fields(field('niche','Business niche'),field('city','City'),field('area','Area'),field('website_state','Website availability',{choices:['Unknown','No','Yes']}),field('website','Website URL (if available)',{type:'url'}),field('source','Where did you find them?',{placeholder:'Google Maps, Instagram, walk-in…'})),
    async values=>{
      const response=await api('leads',{...blank,...values,whatsapp:values.phone});
      notify('Lead saved. Log a successful conversation for target credit.');
      await go('/leads/'+response.id+'?tab=contact');
    },'Save & open lead');
}
function pointReason(row){
  const names={qualified:'Qualified lead',interested:'Interested lead',demo:'Demo',meeting:'Meeting',won:'Deal won',miss:'Missed daily target',followup_miss:'Missed follow-up'};
  const label=Object.hasOwn(names,row.kind)?names[row.kind]:String(row.kind||'Adjustment');
  return row.reversal?'Reversal · '+label:label;
}
async function pointHistory(route){
  const embedded=route==='/profile' && user.role==='intern';
  const admin=user.role==='admin';
  if(!admin && user.role!=='intern')return heading('Access unavailable');
  const now=today(), requested=params().end;
  const shift=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
  const end=/^20\d\d-\d\d-\d\d$/.test(requested)&&requested<=now&&Number.isFinite(Date.parse(requested))&&shift(requested,0)===requested?requested:now;
  const start=shift(end,-6);
  let picker='',person='',owner='Your';
  if(admin){
    const {people}=await api('approvals');
    const selected=people.find(p=>String(p.id)===String(params().person));
    if(!people.length)return heading('Point History')+empty('No intern profiles found.');
    picker=form(fields(field('person','Intern',{choices:peopleOptions(people,'Choose an intern'),required:true,value:selected?.id??''}),
      field('end','Through (IST)',{type:'date',required:true,value:end})),values=>queryGo('/points',values),'View history');
    if(!selected)return heading('Point History','Choose an intern to see seven days of point changes.')+panel('Filter history',picker);
    person='&person='+encodeURIComponent(selected.id);
    owner=selected.name+' ·';
  }
  const {ledger}=await api('performance?from='+start+'&to='+end+person);
  let credit=0,debit=0;
  const rows=ledger.map(row=>{
    const amount=Number(row.amount);
    if(amount>0)credit+=amount;else debit-=amount;
    return [esc(date(row.day)),esc(pointReason(row)),esc((amount>0?'+':'')+amount)];
  });
  const week=(label,d)=>link(label,(embedded?'/profile':'/points')+'?end='+d+person,'small');
  return (embedded?'<h2>My Point History</h2>':heading('Point History',owner+' credits, deductions and reversals by activity date (IST).'))+
    (admin?panel('Filter history',picker):'')+
    stack('<div class="actions">'+week('Previous 7 days',shift(end,-7))+(end<now?week('Next 7 days',shift(end,7)>now?now:shift(end,7))+week('Latest',now):'')+'</div>',
    metrics(['Added',credit],['Deducted',debit],['Net change',credit-debit]),
    panel(date(start)+' – '+date(end),table(['Date','Reason','Points'],rows,'No point changes in these seven days.')+'<p class="muted">Net change includes reversals and can be negative. The performance total has a minimum of zero.</p>'));
}
async function meView(){
  const day=await api('today');
  return heading('Me',user.name)+stack(metrics(['Points today',day.points],['Leads added today',await dailyCount(day)??'—'],['Open follow-ups',day.items.filter(x=>x.status==='open').length]),
    '<div class="menu-list">'+[['Document generator','/documents'],['Follow-ups','/queue'],['My performance dashboard','/performance'],['Point History','/points'],['Leaderboard','/leaderboard'],['My profile','/profile'],['Account settings','/account']].map(([l,u])=>link(l,u)).join('')+'</div>');
}
const next=(required=true)=>presets+fields(field('day','Next follow-up date (IST)',{type:'date',required}),field('time','Time (optional, IST)',{type:'time'}),field('action','Next action',{required}));
const evidence=()=>field('file','Private evidence',{type:'file',accept:'image/png,image/jpeg,image/webp,application/pdf'});
const convertEvidence=async values=>({...values,file:await fileData(values.file)});
function showLostAnimation(){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate)return;
  for(const [index,left] of [12,27,41,58,72,87].entries()){
    const emoji=document.createElement('span');
    emoji.textContent=index%2===0?'😔':'😢';
    emoji.setAttribute('aria-hidden','true');
    Object.assign(emoji.style,{position:'fixed',top:'-3rem',left:`${left}%`,fontSize:'2rem',pointerEvents:'none',zIndex:'1100'});
    document.body.append(emoji);
    const fall=emoji.animate([
      {transform:'translateY(0)',opacity:0},
      {opacity:0.9,offset:0.15},
      {opacity:0.9,offset:0.65},
      {transform:`translateY(${Math.min(window.innerHeight*0.95,1100)+48}px) rotate(${index%2===0?-18:18}deg)`,opacity:0}
    ],{duration:1900,delay:index*65,easing:'ease-in'});
    fall.finished.then(()=>emoji.remove(),()=>emoji.remove());
  }
}
function actionForm(lead,type,label,inputs,transform=x=>x){
  return form(inputs,async (values,element)=>{
    const requestKey=element.dataset.requestKey ||= crypto.randomUUID();
    const result=await api('leads/'+lead.id+'/action',{...await transform(values),type,requestKey});
    const closing = type === 'lost' || (type === 'outreach' && values.interest === 'Not interested');
    const stage = result?.stage ?? result?.lead?.stage;
    const lost = lead.stage !== 'Lost' && (stage === 'Lost' || (!stage && closing));
    notify(lost ? 'Lead marked as lost.' : 'Lead activity saved.');
    if (lost) showLostAnimation();
    if(type==='outreach')return go('/leads/'+lead.id+'?tab=results',true);
    await reload();
  },label);
}
function savedResults(activities,current,id){
  const logs=activities.filter(a=>a.kind==='outreach')
    .sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)||Number(b.id)-Number(a.id));
  if(!logs.length)return '';
  const stamp=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
  const scheduled=current?[date(current.due_day),current.due_time?current.due_time+' IST':'',current.action].filter(Boolean).join(' · '):'None scheduled';
  return panel('Saved results','<p><strong>Current follow-up</strong> '+esc(scheduled)+'</p>'+
    logs.map((entry,index)=>{
      const d=entry.details||{};
      const when=Number.isFinite(Date.parse(entry.occurred_at))?stamp.format(new Date(entry.occurred_at))+' IST':'Time unavailable';
      const body='<p>'+esc([d.method,d.outcome].filter(Boolean).join(' · '))+'</p>'+
        '<p>Interest: '+esc(d.interest||'Not recorded')+'</p>'+
        '<p style="white-space:pre-wrap">'+esc(d.note||'No note recorded')+'</p>'+
        (d.nextDate||d.nextAction?'<p>Plan at the time: '+esc([d.nextDate?date(d.nextDate):'',d.nextAction].filter(Boolean).join(' · '))+'</p>':'');
      return index?details(when+' · '+(d.outcome||'Result'),body):'<h3>Latest result · '+esc(when)+'</h3>'+body;
    }).join('')+link('View history','/leads/'+id+'?tab=history','quiet'));
}
async function detailView(id){
  const {lead,activities,followups,proofs,milestones,assignments,missing:qualificationMissing}=await api('leads/'+id);
  const current=followups.find(row=>row.status==='open');
  const products=(await api('products')).map(x=>x.name);
  const first=activities.filter(a=>a.kind==='outreach').sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at))[0];
  const fieldsDisplay=[['Product',esc(lead.product)],['Current solution',esc(lead.existing_name||lead.existing_state)],['Location',esc([lead.area,lead.city].filter(Boolean).join(', '))],['Niche',esc(lead.niche)],['Owner',esc(lead.owner)],['Phone',esc(lead.phone)],
    ['WhatsApp',esc(lead.whatsapp)],['Alternate phone',esc(lead.alternate)],['Business email',esc(lead.email)],['Website',lead.website?safeWeb(lead.website):esc(lead.website_state)],
    ['Social profile',safeWeb(lead.social)],['Source',esc(lead.source)],['Weaknesses',esc(lead.weaknesses)],['Pitch',esc(lead.pitch)]];
  const digits=(lead.whatsapp||lead.phone||lead.alternate||'').replace(/\D/g,'');
  const phone=digits.length===10?'91'+digits:digits;
  const shortcuts=phone?`<a class="button" href="tel:+${esc(phone)}">Call</a><a class="button" href="https://wa.me/${esc(phone)}?text=${encodeURIComponent('Hello '+lead.brand+', ')}" target="_blank" rel="noreferrer">Chat on WhatsApp</a>`:'';
  const outreach=actionForm(lead,'outreach','Save result',
    '<p class="step-title">1. What happened?</p>'+chips('outcome',outcomes.Call)+
    '<fieldset data-conversation hidden disabled><legend>Conversation</legend><p class="step-title">How interested are they?</p>'+chips('interest',interests,lead.interest)+
    field('note','What did they say?',{type:'textarea',required:true,full:true})+'</fieldset>'+
    '<div data-attempt hidden><p role="status" data-attempt-text></p><button type="button" class="button small" data-retry-tomorrow>Retry tomorrow</button></div>'+
    '<input type="hidden" name="occurred" value="">'+
    details('Used WhatsApp, email or met in person? Change method','<label class="field">Method<select name="method">'+select(Object.keys(outcomes),'Call')+'</select></label>')+
    `<p class="muted" data-lost-note role="status"${lead.interest==='Not interested'?'':' hidden'}>Saving marks this lead as Lost${current?' and cancels the open follow-up':''}.</p>`+
    `<fieldset data-followup-plan${lead.interest==='Not interested'?' hidden disabled':''}><legend>Follow-up (optional)</legend>`+
    field('plan','Follow-up plan',{choices:current?[
      ['keep','Keep the scheduled follow-up'],['done','Mark done'],['done-next','Mark done and schedule another'],['move','Reschedule']
    ]:[['keep','No follow-up'],['new','Schedule a follow-up']],'value':'keep'})+
    '<fieldset data-plan-fields hidden disabled><legend>Next follow-up</legend>'+next()+'</fieldset></fieldset>',
    outreachValues);
  const invoice=activities.find(a=>a.kind==='invoice status' && ['Yes','No'].includes(a.details?.sent));
  const invoiceLabel='Invoice sent?'+(invoice?' '+invoice.details.sent:'');
  const invoiceAction=details(invoiceLabel,actionForm(lead,'invoice-status','Save invoice status',
    '<fieldset><legend>Invoice sent?</legend>'+chips('sent',['Yes','No'],invoice?.details.sent??'')+'</fieldset>'));
  const operations=['Won','Lost'].includes(lead.stage)?
    details('Reopen lead',actionForm(lead,'reopen','Reopen lead',next()+field('reason','Reopening reason',{required:true}))):
    details(activities.some(a=>a.kind==='outreach')?'Log new call':'Log result',outreach)+
    details(current?'Reschedule follow-up':'Schedule follow-up',actionForm(lead,'schedule','Save follow-up',next()+field('reason','Reason',{required:Boolean(current)})))+
    details('Send demo',actionForm(lead,'demo','Save demo',fields(field('link','Demo URL',{type:'url',required:true}),field('occurred','Sent time (IST)',{type:'datetime-local'}),
      field('note','Client response',{choices:[['','Awaiting response'],'Viewed','Liked','Wants changes','No reply']}),
      ...(current?[field('followupChoice','Follow-up plan',{choices:[['replace','Use demo follow-up date'],['keep','Keep current follow-up']]})]:[]))+
      '<p class="muted">The default follow-up is two calendar days after sending.</p>'+next(false),convertEvidence))+
    details('Book meeting',actionForm(lead,'meeting','Save meeting',fields(field('meetingDay','Meeting date',{type:'date',required:true}),
      field('meetingTime','Meeting time (IST)',{type:'time',required:true}),field('mode','Mode',{choices:['Online','In person','Phone']}),
      field('place','Meeting link or venue'),field('note','Booking or reschedule notes',{type:'textarea'}))+details('Schedule a follow-up',next(false)),convertEvidence))+
    details('Mark as won',actionForm(lead,'won','Record win',fields('<fieldset><legend>Products sold</legend>'+products.map((n,i)=>'<label class="check"><input type="checkbox" name="sold'+i+'" '+(lead.product===n?'checked':'')+'>'+esc(n)+'</label>').join('')+'</fieldset>',field('price','Agreed price (INR)',{required:true}),field('closed','Close date',{type:'date',value:today(),required:true}),field('amc','Annual maintenance (INR, optional)'),field('note','Outcome notes',{type:'textarea'})),v=>({...v,products:products.filter((_,i)=>v['sold'+i]==='on')})))+
    details('Mark as lost',actionForm(lead,'lost','Close lead',field('note','Closure details',{type:'textarea',required:true})));
  let admin='';
  if(user.role==='admin'){
    const people=(await api('approvals')).people.filter(p=>p.status==='active');
    const merge=form(fields(field('survivor','Surviving lead ID',{type:'number',required:true}),field('reason','Merge reason',{required:true})),async(values,element)=>{
      const target=await api('leads/'+Number(values.survivor));
      const open=target.followups.find(row=>row.status==='open');
      const preview=document.createElement('div');
      preview.dataset.merge='true';
      preview.innerHTML=info([
        ['Source',esc(lead.brand+' · '+lead.phone)],['Survivor',esc(target.lead.brand+' · '+target.lead.phone)],
        ['Source follow-up',esc(current?.due_day)],['Survivor follow-up',esc(open?.due_day)],
        ['Source credit',esc(milestones.map(x=>x.kind+' '+x.status).join(', '))],['Survivor credit',esc(target.milestones.map(x=>x.kind+' '+x.status).join(', '))]
      ])+'<button type="button" class="button primary">Confirm merge</button>';
      preview.querySelector('button').onclick=async event=>{
        event.target.disabled=true;
        try{
          await api('leads/'+id+'/merge',values);
          notify('Duplicate merged.');
          await go('/leads/'+Number(values.survivor));
        }catch(error){notify(error.message);event.target.disabled=false;}
      };
      element.parentElement.querySelector('[data-merge]')?.remove();
      element.after(preview);
    },'Preview merge');
    const remove=form(
      field('reason','Why are you removing this lead?',{required:true,full:true})+
      '<p class="muted">The lead is hidden from all lists. It stays in the database so it can be restored.</p>',
      async values=>{
        if(!confirm('Remove "'+lead.brand+'"? Interns will no longer see it.'))return;
        await api('leads/'+id+'/delete',values);
        notify('Lead removed.');
        await go('/leads',true);
      },'Delete lead');
    admin=details('Assign or reassign',actionForm(lead,'assign','Save assignment',fields(
      field('assignee','Intern',{choices:peopleOptions(people,'Choose an intern'),required:true}),field('reason','Assignment reason',{required:true}))))+
      details('Preview duplicate merge',merge)+details('Review milestones',milestones.length?milestones.map(item=>details(item.kind,
        '<p>'+pill(item.status)+'</p>'+form(fields(field('status','Decision',{choices:['approved','rejected']}),field('reason','Rejection or reversal reason')),post('milestone/'+item.id),'Save decision'))).join(''):empty('No milestone records.'))+details('Delete lead',remove);
  }
  const verify=table(['Milestone','Date','Status','Reason'],milestones.map(x=>[esc(x.kind),esc(date(x.business_day)),pill(x.status==='pending'?'Waiting for admin check':x.status),esc(x.reason)]));
  const proofLinks=proofs.map(x=>`<a class="button small" href="#" data-download="media/${x.id}" target="_blank" rel="noreferrer">${esc(x.label||x.purpose)}</a>`).join(' ');
  const visibleActivities=activities.filter(x=>x.kind!=='follow-up plan saved'||!activities.some(other=>other.occurred_at===x.occurred_at && other.actor_name===x.actor_name && ['follow-up scheduled','follow-up rescheduled'].includes(other.kind)));
  const timeline=`<ul class="timeline">${visibleActivities.map(x=>`<li><span class="muted">${esc(date(x.occurred_at))}</span><div><strong>${esc(x.kind)}</strong> <small>${esc(x.actor_name)}</small><p>${
    esc(Object.entries(x.details).filter(([key,value])=>value&&!['proof','followup'].includes(key)).map(([key,value])=>key.replace(/([A-Z])/g,' $1')+' · '+value).join(' · '))
  }</p></div></li>`).join('')}</ul>`;
  const saved=savedResults(activities,current,id);
  const tabs=[['summary','Summary'],['contact','Contact & pitch'],['history','History']];
  if(saved)tabs.splice(1,0,['results','Saved results']);
  if(user.role==='admin')tabs.push(['manage','Manage']);
  const active=saved && params().action==='outreach'?'results':tabs.some(([key])=>key===params().tab)?params().tab:'summary';
  const tabNav='<nav class="record-tabs" aria-label="Lead sections">'+tabs.map(([key,label])=>`<a class="button ${key===active?'primary':'quiet'}" data-route href="${esc(appUrl('/leads/'+id+'?tab='+key))}"${key===active?' aria-current="page"':''}>${esc(label)}</a>`).join('')+'</nav>';
  const lastMeeting=activities.find(x=>x.kind==='meeting');
  const lastDemo=activities.find(x=>x.kind==='demo');
  const appointment=lastMeeting?panel('Latest meeting',esc(date(lastMeeting.details.date)+' · '+lastMeeting.details.time+' IST · '+lastMeeting.details.mode)+(lastMeeting.details.place?'<p>'+safeWeb(lastMeeting.details.place)+'</p>':'')):'';
  const demoLink=lastDemo?panel('Latest demo',safeWeb(lastDemo.details.link)):'';
  const actionPicker='<section class="panel lead-actions"><h2>Update this lead</h2>'+invoiceAction+operations+'</section>';
  const history=panel('Activity',timeline)+(milestones.length||proofs.length?panel('Verification',verify+proofLinks):'')+
    details('Assignment history',table(['Intern','Date','Reason'],assignments.map(x=>[esc(x.name||'Unassigned'),esc(date(x.created_at)),esc(x.reason)])));

  const flow=stages.filter(s=>s!=='Lost'),at=flow.indexOf(lead.stage);
  const progressBar=lead.stage==='Lost'?'':'<ol class="steps" aria-label="Lead progress">'+flow.map((s,i)=>`<li${i<at?' class="done"':i===at?' class="now" aria-current="step"':''}>${esc(s)}</li>`).join('')+'</ol>';
  const checks=[['Owner name',lead.owner],['Phone',lead.phone||lead.whatsapp],['City',lead.city],['Niche',lead.niche],['Source',lead.source],['Product of interest',lead.product],['Website status',lead.website_state&&lead.website_state!=='Unknown'?lead.website_state:lead.website]];
  const missing=checks.filter(([,x])=>!x).map(([n])=>n);
  const blockers=qualificationMissing??(lead.complete?[]:missing);
  const checklist=panel('Qualification',lead.review_state!=='clear'?'<p>Duplicate review must be resolved before qualification.</p>': '<p>A successful conversation with a valid contact earns target credit once per lead. Optional details can be added later.</p>'+(blockers.length?'<small class="muted">Details to add when available: '+blockers.map(esc).join(', ')+'</small>'+link('Edit lead details','/leads/'+id+'?tab=contact','small'):''));
  const nextStep=!['Won','Lost'].includes(lead.stage)?panel('Next step',(current?`<strong class="next-action">${esc(current.action)}</strong><p>${esc(date(current.due_day))} ${esc(current.due_time)} IST</p>`:'<p>No follow-up scheduled.</p>')+'<div class="actions">'+shortcuts+(active==='results'?'':link(saved?'View saved results':'Log result','/leads/'+id+'?action=outreach','primary'))+'</div>'):'';
  const content={
    results:saved+(!['Won','Lost'].includes(lead.stage)?link('Log new call','/leads/'+id+'?action=new-call','quiet'):''),
    summary:stack(metrics(['First contact',first?date(first.business_day):'Not contacted'],['Product',lead.product||'Undecided'],...(lead.stage==='Won'&&activities.find(x=>x.kind==='won')?.details.price?[['Agreed price','₹'+activities.find(x=>x.kind==='won').details.price]]:[])),actionPicker,appointment,demoLink,checklist,
      link('Generate documents','/documents?lead='+Number(id),'small')),
    contact:stack(panel('Contact & pitch',info(fieldsDisplay.filter(([,value])=>value))),details('Edit lead details',await leadForm(lead),!lead.complete)),
    history:stack(history),
    manage:stack(admin)
  };
  const status='<div class="actions record-status">'+pill(lead.stage,true)+interestBadge(lead.interest)+(invoice?pill(invoiceLabel):'')+(lead.complete?'':pill('Details missing'))+(lead.review_state==='clear'?'':pill('Possible duplicate'))+(user.role==='admin'?'<button type="button" class="button danger" data-delete-lead="'+Number(id)+'" data-brand="'+esc(lead.brand)+'">Delete lead</button>':'')+'</div>';
  return heading(lead.brand,[lead.niche,lead.city].filter(Boolean).join(' · '))+stack(status,progressBar,nextStep,tabNav,content[active]);

}
export const perfScore=({qualified=0,total=0,done=0,due=0,overdue=0})=>{
  const target=total?Math.min(1,qualified/total):.5,follow=due?Math.min(1,done/due):1;
  return Math.max(0,Math.min(100,Math.round(target*60+follow*40-overdue*3)));
};
const grade=s=>s>=85?['Excellent','good']:s>=65?['On track','ok']:s>=40?['Needs focus','warn']:['Behind','bad'];
async function performanceView(){
  const values=params();
  // The admin queue spans multiple people. Only use the personal queue for interns.
  const personal=user.role==='intern' && (!values.person || String(values.person)===String(user.id));
  const model=await api('performance'+routeSearch());
  const live=Number.isInteger(model.overdueNow);
  const queue=!live && personal ? await api('queue').catch(()=>null) : null;
  const unavailable=!live && !Array.isArray(queue);
  const filters=form(fields(field('from','From (IST)',{type:'date',value:values.from??model.days[0]?.day}),
    field('to','Through (IST)',{type:'date',value:values.to??model.days.at(-1)?.day})),x=>queryGo('/performance',{...x,person:values.person}),'Apply dates');
  const sum=k=>model.activity.reduce((n,x)=>n+Number(x[k]||0),0);
  const due=sum('due'),done=sum('done'),overdue=live ? model.overdueNow : (unavailable ? null : queueItems(queue,'Overdue').length),attempts=sum('attempts');
  const generated=await leadDays(model,model.days[0]?.day??today(),model.days.at(-1)?.day??today(),values.person??user.id).catch(()=>null);
  const days = model.days.map(row => ({...row, added: generated?.get(row.day) ?? (generated ? 0 : '—')}));
  const credit = model.targetCredit ?? days.reduce((sum,row)=>sum+Math.min(row.qualified,row.target??0),0);
  const score=perfScore({qualified:credit,total:model.total,done,due,overdue}),[label,tone]=grade(score);
  const counted=days.filter(x=>x.target!==null);
  let streak=0;for(const x of [...counted].reverse()){if(x.qualified>=x.target)streak++;else break;}
  const left=Math.max(0,model.total-(credit));
  const tip=unavailable?'Current follow-ups unavailable. Reload to retry.':!model.total?'No targets assigned for this period.':overdue?`Clear your ${overdue} overdue follow-up${overdue>1?'s':''} first. It is the fastest way to raise your score.`:
    left?`${left} more qualified lead${left>1?'s':''} needed for this period.`:'Target met. Keep your streak going.';
  const bars=counted.slice(-14).map(x=>{const pctDay=x.target?Math.min(100,Math.round(x.qualified/x.target*100)):100;
    return `<div class="bar ${x.qualified>=x.target?'met':x.missed&&!x.waiver?'missed':''}" title="${esc(date(x.day)+': '+x.qualified+' of '+x.target+' qualified')}"><i style="height:${Math.max(4,pctDay)}%"></i><small>${esc(date(x.day).split(' ')[0])}</small></div>`;}).join('');
  const ring=unavailable?'<strong>Score unavailable</strong>':`<div class="score-ring ${tone}"><svg viewBox="0 0 120 120" role="img" aria-label="Performance score ${score} out of 100"><circle cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52" style="--len:${(score*3.267).toFixed(1)}"/></svg><div><strong class="count">${score}</strong><small>out of 100</small></div></div>`;
  return heading(values.person?'Intern performance':'My performance','Your score combines target completion (60%) and follow-up discipline (40%).',link('Leaderboard','/leaderboard'))+stack(
    `<section class="perf-hero panel">${ring}<div><h2>${unavailable?"Follow-ups unavailable":esc(label)}</h2><p>${esc(tip)}</p></div></section>`,
    metrics(['Target completion',pct(credit,model.total)],['Follow-ups done',pct(done,due)],['Net points',model.points],['Day streak',streak+(streak===1?' day':' days')]),
    metrics(['Qualifying leads',model.qualified],['Outreach attempts',attempts],['Overdue now',overdue??'—'],['Missed days',days.filter(x=>x.missed&&!x.waiver).length]),
    panel('Last 14 target days',bars?`<div class="bars">${bars}</div><p class="muted">Green = target met · Red = missed · Height = share of daily target.</p>`:empty('No target days in this period.')),
    details('Change reporting dates',filters),
    details('Daily targets',table(['Day','Leads added','Qualified','Target','Result'],days.map(x=>[esc(date(x.day)),esc(x.added),esc(x.qualified),esc(x.target??'—'),
      x.target===null?'—':pill(x.waiver?'Waived':x.missed?'Missed':x.qualified>=x.target?'Met':'In progress',x.missed&&!x.waiver)]))),
    details('Points ledger','<p class="muted">Credits and reversals use the activity date. Displayed points have a minimum of zero.</p>'+table(['Day','Event','Points','Recorded'],model.ledger.map(x=>[esc(date(x.day)),esc(({miss:'Missed target',followup_miss:'Missed follow-up'}[x.kind]||x.kind)+(x.reversal?' reversal':'')),esc(x.amount),esc(date(x.created_at))]))),
    details('Pending and rejected milestones',table(['Day','Milestone','Status','Reason'],model.pending.map(x=>[esc(date(x.day)),esc(x.kind),pill(x.status),esc(x.reason)]))),
    details('Daily activity',table(['Day','Attempts','Due','Done','Overdue'],model.activity.map(x=>[esc(date(x.day)),esc(x.attempts),esc(x.due),esc(x.done),esc(x.overdue)]))));
}
function leaderboardTable(rows, compact=false){
  if(!rows)return empty('Rankings could not be loaded.');
  return table(compact?['Rank','Intern','Points']:['Rank','Intern','Points','Stars','Badges'],rows.map(row=>[
    esc(row.rank),esc(row.name),esc(row.points),...(compact?[]:[esc(row.stars?'★'.repeat(row.stars)+' ('+row.stars+')':'-'),esc(row.badges.join(', ')||'-')])
  ]),'No rankings for this period.');
}
const newYear = Date.parse('2027-01-01T00:00:00+05:30');
function clockDigits(ms){
  const s=Math.ceil(ms/1000);
  return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0'));
}
function newYearBanner(){
  const left=newYear-Date.now();
  if(left<=0)return '';
  const digits=clockDigits(left);
  return '<section id="ny27"><div><strong>Countdown to 2027</strong><p>The top two interns on the leaderboard will each receive a New Year gift from Vcretix Technology.</p></div>'+
    '<div role="timer" aria-label="Time until 1 January 2027, midnight IST">'+['Days','Hours','Min','Sec'].map((label,i)=>'<span><b>'+digits[i]+'</b>'+label+'</span>').join('')+'</div></section>';
}
if(Date.now()<newYear){
  const tick=setInterval(()=>{
    const banner=document.getElementById('ny27');
    const left=newYear-Date.now();
    if(left<=0){clearInterval(tick);banner?.remove();return;}
    if(!banner)return;
    const digits=clockDigits(left);
    banner.querySelectorAll('b').forEach((el,i)=>{if(el.textContent!==digits[i])el.textContent=digits[i];});
  },1000);
}
async function leaderboardView(){
  const choices=[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['all','All time']];
  const period=params().period||'weekly';
  const rows=await api('leaderboard?period='+encodeURIComponent(period));
  return heading('Leaderboard','Rankings use period net points. Stars use the current week.')+stack(
    `<div class="tabs">${choices.map(([key,name])=>link(name,'/leaderboard?period='+key,key===period?'primary':'')).join('')}</div>`,
    newYearBanner(),leaderboardTable(rows));
}
async function profileView(){
  const [day,historyBlock]=await Promise.all([
    api('today').catch(()=>null),
    user.role==='intern'?pointHistory('/profile').catch(()=>panel('My Point History','History unavailable. '+link('Retry','/profile','small'))):''
  ]);
  const initials=user.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('');
  return heading('My profile')+stack(
    `<section class="profile-hero"><div class="portrait" aria-label="Profile photo">${esc(initials)}${user.profile.photo?`<img data-portrait="${Number(user.profile.photo)}" alt="Your profile photo" hidden>`:''}</div><div><h2>${esc(user.name)}</h2><p>${esc(user.profile.position||'Business Development Intern')} · ${esc(user.email)}</p>${pill(user.status)}</div></section>`,
    historyBlock,
    panel('Personal details',info(['phone','city','college','course','year','languages'].filter(k=>user.profile[k]).map(k=>[profileFields[k],esc(user.profile[k])]))),
    day?metrics(['Points today',day.points],['Leads added today',await dailyCount(day)??'—'],['Open follow-ups',day.items.filter(x=>x.status==='open').length]):'Today’s totals unavailable.',link('Account settings','/account'));
}
async function accountView(){
  const requests=await api('my-requests');
  const initials=user.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('');
  const portrait=`<div class="account-identity"><div class="portrait account-portrait" aria-label="Current profile photo">${esc(initials)}${user.profile.photo?`<img data-portrait="${Number(user.profile.photo)}" alt="Your current profile photo" hidden>`:''}</div><div><h2>${esc(user.name)}</h2><p>${esc(user.profile.position||'Business Development Intern')}</p><small>${esc(user.email)}</small></div></div>`;
  return heading('Account settings')+stack(panel('Edit profile',portrait+form(fields(field('phone','Mobile number',{type:'tel',value:user.profile.phone}),
      field('photo','Change profile photo',{type:'file',accept:'image/png,image/jpeg,image/webp'}))+'<p class="muted">Choose a picture, crop it, then save your changes. Your current photo stays until you save a replacement.</p>',async values=>{
        await api('profile',{phone:values.phone,photo:await fileData(values.photo)});
        notify('Profile saved.');
        await refreshSession();
      },'Save profile')),
    details('My change requests',table(['Requested fields','Status'],requests.map(x=>[esc(Object.keys(JSON.parse(x.changes)).join(', ')),pill(x.status)]))),
    details('Request a profile change',form(fields(...Object.entries(profileFields).filter(([key])=>key!=='phone').map(([key,name])=>field(key,name,{value:user[key]??user.profile[key]}))),
      post('profile',values=>({request:values}),'Profile change submitted.'),'Request review')),
    details('Change password',form(fields(field('currentPassword','Current password',{type:'password',required:true,autocomplete:'current-password'}),
      field('newPassword','New password',{type:'password',required:true,autocomplete:'new-password'})),async values=>{
        await api('profile',values);notify('Password updated. Sign in again.');await refreshSession();
      },'Update password')));
}
document.addEventListener('change',event=>{
  if(event.target.name==='interest'){
    const plan=event.target.form?.querySelector('[data-followup-plan]');
    if(plan){
      const lost=event.target.value==='Not interested';
      plan.hidden=plan.disabled=lost;
      event.target.form.querySelector('[data-lost-note]').hidden=!lost;
    }
  }
  if(event.target.name==='mode'){const place=event.target.form.elements.place;place.closest('label').hidden=event.target.value==='Phone';place.required=event.target.value!=='Phone';place.placeholder=event.target.value==='Online'?'https://':'Venue or address';}
  if(event.target.name==='existing_state'){event.target.form.querySelector('[data-existing]').hidden=event.target.value!=='Yes';}
  if(event.target.name==='plan'){
    const fields=event.target.form.querySelector('[data-plan-fields]');
    fields.hidden=fields.disabled=!['new','move','done-next'].includes(event.target.value);
  }
  if(['method','outcome'].includes(event.target.name)){
    const form=event.target.form;
    const conversation=form?.querySelector('[data-conversation]');
    if(conversation){
      const selected=event.target.name==='outcome';
      const quick=selected && form.elements.method.value==='Call' && noConversation.has(event.target.value);
      conversation.hidden=conversation.disabled=!selected || quick;
      form.querySelector('[data-attempt]').hidden=!quick;
      form.querySelector('[data-attempt-text]').textContent=quick?'Result note: Call: '+event.target.value+'.':'';
      form.querySelector('[data-retry-tomorrow]').hidden=event.target.value==='Wrong number';
      const lost=!conversation.disabled && form.querySelector('[name=interest]:checked')?.value==='Not interested';
      const plan=form.querySelector('[data-followup-plan]');
      plan.hidden=plan.disabled=lost;
      form.querySelector('[data-lost-note]').hidden=!lost;
      if(!selected && Object.values(nextAction).includes(form.elements.action.value))form.elements.action.value='';
    }
  }
  if(event.target.name==='outcome'&&event.target.type==='radio'){
    const act=event.target.form.elements.action;
    if(act&&(!act.value||Object.values(nextAction).includes(act.value)))act.value=nextAction[event.target.value]||'Follow up';
  }
  if(event.target.name==='phone'&&event.target.closest('[data-form]')&&!event.target.form.elements.brand?.closest('.fields')?.querySelector('[name=version]'))checkDuplicate(event.target);
  if(event.target.name!=='method'||event.target.tagName!=='SELECT')return;
  const box=event.target.form?.querySelector('[data-chips=outcome]');
  if(box)box.innerHTML=outcomes[event.target.value].map((x,i)=>`<label class="chip"><input type="radio" name="outcome" value="${esc(x)}"${i===0?' required':''}><span>${esc(x)}</span></label>`).join('');
});
async function checkDuplicate(input){
  const hint=input.form.querySelector('[data-dup]'),digits=input.value.replace(/\D/g,'').slice(-10);
  if(!hint||digits.length<10){if(hint)hint.hidden=true;return;}
  try{
    const rows=await api('search?q='+digits);
    hint.hidden=!rows.length;
    hint.innerHTML=rows.length?'⚠ This number may already be in LeadTrack: '+rows.slice(0,2).map(r=>r.restricted?'a lead owned by '+esc(r.assignee||'another intern'):leadLink(r)).join(', ')+'. Check before adding.':'';
  }catch{hint.hidden=true;}
}
document.addEventListener('click',event=>{
  const retry=event.target.closest('[data-retry-tomorrow]');
  if(retry){
    const form=retry.form,plan=form.elements.plan;
    plan.value=plan.querySelector('option[value="move"]')?'move':'new';
    plan.dispatchEvent(new Event('change',{bubbles:true}));
    form.elements.time.value='';
    form.querySelector('[data-preset="1"]').click();
    return;
  }
  const b=event.target.closest('[data-preset]');
  if(!b)return;
  const input=b.closest('form').elements.day;
  const day=new Date(Date.parse(today()+'T12:00:00Z')+Number(b.dataset.preset)*86400000).toISOString().slice(0,10);
  input.value=day;input.dispatchEvent(new Event('change',{bubbles:true}));
  const shown=input.nextElementSibling;
  if(shown)shown.textContent=new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))+' · Any time';
});
async function salesView(demos){
  const records=(await api('sales-feed')).filter(x=>x.kind===(demos?'demo':'won'));
  const v=params(),route=demos?'/demos':'/sales';
  const filtered=records.filter(x=>(!v.intern||x.intern===v.intern)&&(!v.product||(x.details.products||[x.details.product]).includes(v.product))&&(!v.status||x.status===v.status)&&(!v.from||(x.details.closed||x.business_day)>=v.from)&&(!v.to||(x.details.closed||x.business_day)<=v.to));
  const names=await api('products');
  const filters=form(fields(field('intern','Intern',{choices:[['','Everyone'],...new Set(records.map(x=>x.intern).filter(Boolean))],value:v.intern}),field('product','Product',{choices:[['','All products'],...names.map(x=>x.name)],value:v.product}),field('status','Review',{choices:[['','All'], 'pending','approved','rejected'],value:v.status}),field('from','From',{type:'date',value:v.from}),field('to','Through',{type:'date',value:v.to})),x=>queryGo(route,x),'Apply');
  return heading(demos?'Shared demos':'Sales & products')+stack(details('Filter records',filters),demos?'':metrics(['Deals won',filtered.length],['Booked value','₹'+filtered.reduce((n,x)=>n+Number(x.details.price||0),0).toLocaleString('en-IN')]),
  table(['Lead','Intern','Product','Date',...(demos?['Demo','Response','Review']:['Price','Annual maintenance'])],filtered.map(x=>[leadLink(x),esc(x.intern),esc(x.details.products?.join(', ')||x.details.product||'—'),date(x.details.closed||x.business_day),...(demos?[safeWeb(x.details.link).replace(/>[^<]+<\/a>$/, '>Open demo</a>'),esc(x.details.note||'Awaiting response'),x.status==='pending'?form(field('status','Decision',{choices:['approved','rejected']})+field('reason','Reason'),post('milestone/'+x.milestone),'Review'):pill(x.status||'Recorded')]:[esc(x.details.price??'Unrecorded'),esc(x.details.amc??'—')])])),
  demos?'':details('Product catalog',names.map(x=>pill(x.name)).join(' ')+form(field('name','New product',{required:true}),post('product'),'Add product')));
}
async function notifications(){
  const admin=user.role==='admin';
  const [board,queue,inbox]=await Promise.all([api('target-board'),api('queue'),api('inbox')]);
  const tomorrow=new Date(Date.parse(board.day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Kolkata'}).format(new Date()));
  const mine=admin?null:board.people.find(person=>String(person.id)===String(user.id));
  return heading('Notifications')+stack(panel("Today's target",table(['Intern','Leads added','Qualified','Target','Points'],board.people.map(x=>[esc(x.name),esc(x.generated??'—'),esc(x.qualified),esc(x.target??(x.exact_day?x.configured_target:'Holiday or unassigned')),esc(x.points)]))+(mine?.target!=null?'<p>'+esc(mine.qualified>=mine.target?'Target met':(mine.target-mine.qualified)+' more qualified leads to reach your target')+'</p>':'')),
    panel('Due now',queueTable(queue.filter(x=>['Overdue','Due Today'].includes(x.queue)))),
    hour>=17?panel('Tomorrow’s follow-ups',queueTable(queue.filter(x=>x.queue==='Upcoming'&&x.due_day===tomorrow))):'',
    inbox.assignments.length?panel('Assigned to you',table(['Lead','Assigned'],inbox.assignments.map(x=>[leadLink(x),date(x.created_at)]))):'',
    inbox.meetings.length?panel('Upcoming meetings',table(['Lead','Date','Time (IST)'],inbox.meetings.map(x=>[leadLink(x),date(x.day),esc(x.time)]))):'',
    inbox.milestones.length?panel('Milestones',table(['Lead','Milestone','Review'],inbox.milestones.map(x=>[leadLink(x),esc(x.kind),esc(x.status)]))):'',
    inbox.targetChanges.length?details('Target updates',table(['Effective','Target','Schedule'],inbox.targetChanges.map(x=>[date(x.day),esc(x.amount??'Exempt'),x.exact?'One day':'Weekdays']))):'',
    admin?link('Pending approvals','/approvals'):link('My points and reviews','/performance'));
}
async function documentsView() {
  const id = params().lead;
  const {lead, activities} = /^\d+$/.test(id || '')
    ? await api('leads/' + id)
    : {lead: {}, activities: []};
  return heading('Document generator', lead.brand || 'Enter the brand and phone number to create a PDF.', (id ? link('Start blank', '/documents') : '')+(user.role==='admin'?link('Document library','/document-library'):'')) +
    documentPanel({lead, activities, api, today, panel, details, fields, field, form, notify, downloadApi});
}

async function documentLibraryView(){
  const p=params(),route='/document-library';
  const result=await api('document-library'+routeSearch());
  const filters=form(fields(field('q','Search documents',{value:p.q,placeholder:'Client, reference, project or intern'}),field('kind','Document type',{choices:[['','All documents'],['invoice','Invoices'],['agreement','Agreements']],value:p.kind}),field('from','Created from',{type:'date',value:p.from}),field('to','Created through',{type:'date',value:p.to})),x=>queryGo(route,x),'Apply filters');
  const pageLink=n=>{const q=new URLSearchParams(p);q.set('page',n);return route+'?'+q;};
  const pager=result.pages>1?'<div class="actions">'+(result.page>1?link('Previous',pageLink(result.page-1),'small'):'')+'<span class="muted">Page '+result.page+' of '+result.pages+'</span>'+(result.page<result.pages?link('Next',pageLink(result.page+1),'small'):'')+'</div>':'';
  const rows=result.rows.map(r=>[pill(r.kind==='invoice'?'Invoice':'Agreement'),esc(r.reference),esc(r.brand),esc(r.project||'—'),esc(r.creator||'—'),esc(date(r.created_at)),r.amount_paise==null?'—':esc('₹'+(Number(r.amount_paise)/100).toLocaleString('en-IN',{maximumFractionDigits:2})),`<a class="button small" href="#" data-download="generated-document/${Number(r.id)}">Download PDF</a>`]);
  return heading('Document library','Invoices and agreements generated by your team.',link('Generate document','/documents','primary'))+stack(panel('Find documents',filters+link('Clear filters',route,'small quiet')),panel(result.total+' saved document'+(result.total===1?'':'s'),pager+table(['Type','Reference','Client','Project','Created by','Created','Value','PDF'],rows,'No saved documents match these filters.')+pager),result.legacy?panel('Earlier invoice references','<p class="muted">'+esc(result.legacy)+' invoice number reservations have no stored PDF. Documents generated before the archive was introduced were downloaded locally; older agreements were not recorded.</p>'):'');
}
export const views={
  documents: documentsView,
  'document-library':documentLibraryView,
   ...adminViews,demos:()=>salesView(true),sales:()=>salesView(false),account:accountView,notifications,today:todayView,queue:queueView,add:async()=>user.role==='admin'?heading('Add lead','Enter the business and at least one usable number.')+panel('Lead details',await leadForm()):heading('Add lead','Enter the business name and phone number. Save to open the lead dashboard.')+panel('New lead',quickForm()),me:meView,
  leads:route=>/^\/leads\/\d+$/.test(route)?detailView(Number(route.split('/')[2])):leadList(),
  search:()=>leadList(true),performance:performanceView,points:pointHistory,leaderboard:leaderboardView,profile:profileView
};
