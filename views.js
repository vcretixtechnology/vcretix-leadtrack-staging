import { routeSearch, downloadApi,api,base,user,params,esc,leadLink,link,date,pct,heading,panel,stack,details,pill,metrics,table,empty,info,fields,field,select,check,
  form,post,fileData,notify,go,queryGo,reload,refreshSession,profileFields} from './app.js';
import {adminViews} from './admin.js';

export const stages=['New','Contacted','Interested','Demo Sent','Meeting Booked','Won','Lost'];
const interests=['Not yet known','Hot','Warm','Cold','Not interested'];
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
async function todayView(){
  const model=await api('today');
  const reportRoute='/performance?from='+model.day+'&to='+model.day;
  const target=model.target;
  const remaining=target===null?null:Math.max(0,target-model.qualified);
  const targetNote=target===null?(model.holiday?(model.weekend?'Weekend holiday':'Company holiday'):'No target assigned today'):
    remaining===0?'Daily target met':remaining+' more to reach your target';
  const progress=target>0?`<progress aria-label="Daily qualifying lead target" max="${Number(target)}" value="${Math.min(model.qualified,target)}"></progress>`:'';
  const pointCard=panel("Today's points",`<strong class="stat-value">${esc(model.points??'Unavailable')}</strong><p>Net points earned today</p>`+link('View points history',reportRoute,'small'));
  const targetCard=panel("Daily lead target",`<strong class="stat-value">${target===null && model.scheduledGoal==null?'No target due':esc(model.qualified)+' / '+esc(target??model.scheduledGoal)}</strong>${progress}<p>${esc(targetNote)}${model.holiday && model.scheduledGoal!=null?' · Scheduled goal, no missed-target deduction':''}</p>`+
    (target===null?`<small>Weekday target · ${esc(model.weekdayTarget??'Unassigned')} &nbsp; | &nbsp; Qualified today · ${esc(model.qualified)}</small>`:''));
  const tasks=model.items.filter(x=>x.queue==='Overdue'||x.queue==='Due Today');
  const list=tasks.slice(0,5).map(row=>`<li><div>${leadLink(row)}<small>${esc(row.action)}</small></div><div>${pill(row.queue,row.queue==='Overdue')}<small>${esc(date(row.due_day))} ${esc(row.due_time)}</small></div></li>`).join('');
  const reminders=model.alerts.map(row=>`<div class="actions">${pill(row.kind)}${leadLink(row)}<button type="button" class="button small" data-alert="${Number(row.id)}">Dismiss</button></div>`).join('');
  return heading('Today',date(model.day)+' (IST)',link('Add lead','/add','primary'))+stack(
    '<div class="daily-progress">'+pointCard+targetCard+'</div>',
    panel('Next follow-ups',list?'<ul class="task-list">'+list+'</ul>'+link('All follow-ups','/queue'):empty('You’re caught up. Open a lead to record outreach.')+link('My leads','/leads')),
    details('How do I earn credit?', '<p>Complete the lead details and log a call where you spoke, a client reply, or an in-person conversation. The first qualifying conversation counts toward the original lead owner’s target once the lead clears duplicate review.</p><p>Approved milestones appear in your points history. Open a lead to check its verification status.</p>'),
    reminders?details('Reminders ('+model.alerts.length+')',reminders):'');
}
async function queueView(){
  const labels=['Due Today','Overdue','Upcoming','Completed'];
  const selected=params().view??labels[0];
  const rows=await api('queue');
  return heading('Follow-ups','Review assigned and completed follow-ups.')+stack(`<div class="tabs">${labels.map(x=>link(x,'/queue?view='+encodeURIComponent(x),x===selected?'primary':'')).join('')}</div>`,
    queueTable(rows.filter(x=>x.queue===selected)));
}
function leadTable(rows){
  return table(['Business','Location','Stage','Interest or last outreach','Assignee','Next follow-up'],rows.map(row=>row.restricted?
    ['Restricted match','—',pill(row.stage),esc(date(row.lastContact)),esc(row.assignee||'—'),esc(date(row.nextFollowup))]:
    [leadLink(row),esc([row.area,row.city].filter(Boolean).join(', ')),pill(row.stage),pill(row.interest),esc(row.assigned_name||'Unassigned'),esc(date(row.next_due))]),'No matching lead.');
}
async function leadList(shared=false){
  const values=params();
  const admin=user.role==='admin';
  const people=admin?(await api('approvals')).people:[];
  const route=shared?'/search':'/leads';
  const rows=await api((values.q&&user.role==='intern'?'search':'leads')+routeSearch());
  const filter=(key,label,options={})=>field(key,label,{value:values[key],...options});
  const filtering=form(fields(filter('q','Search',{placeholder:'Business, owner, phone or location'}),
    filter('stage','Stage',{choices:[['','All stages'],...stages]}),filter('interest','Interest',{choices:[['','Any'],...interests]}),
    ...(admin?[filter('assignee','Assignee',{choices:peopleOptions(people)}),filter('website_state','Website',{choices:[['','Any'],'Yes','No','Unknown']}),
      filter('niche','Niche'),filter('location','Location'),filter('from','Created from',{type:'date'}),filter('to','Created through',{type:'date'})]:[])),
    next=>queryGo(route,next),shared?'Search':'Apply filters');
  return heading(shared?'Search leads':admin?'All leads':'My leads',shared?'Check which businesses have already been contacted.':'Manage outreach and lead stages.',
    link('Add lead','/add','primary'))+stack(panel(shared?'Find a business':'Filter leads',filtering),shared&&!values.q?empty('Enter a search to find a business.'):leadTable(rows));
}
async function leadForm(row){
  const data=row??{};
  const pick=(key,label,options={})=>field(key,label,{value:data[key],...options});
  const people=!row&&user.role==='admin'?(await api('approvals')).people.filter(p=>p.status==='active'):[];
  const group=(label,...inputs)=>`<fieldset><legend>${esc(label)}</legend>${fields(...inputs)}</fieldset>`;
  return form(stack(group('Business',pick('brand','Business name',{required:true}),pick('niche','Niche',{required:true}),
    pick('city','City',{required:true}),pick('area','Area',{required:true}),pick('owner','Owner or contact name'),pick('source','Source')),
    group('Contact',pick('phone','Phone',{type:'tel'}),pick('whatsapp','WhatsApp',{type:'tel'}),pick('alternate','Alternate number',{type:'tel'}),pick('email','Business email',{type:'email'}),pick('social','Social profile')),
    group('Website and opportunity',pick('website_state','Website availability',{required:true,choices:[['','Choose'],'Yes','No']}),
      pick('website','Website URL',{type:'url'}),pick('interest','Interest',{choices:interests}),
      ...(!row&&user.role==='admin'?[pick('assignee','Assign to',{choices:peopleOptions(people,'Unassigned')})]:[]),
      pick('weaknesses','Brand weaknesses',{type:'textarea'}),pick('pitch','What to pitch',{type:'textarea'}))),
    async values=>{
      const response=await api(row?'leads/'+row.id+'/edit':'leads',{...values,version:data.version});
      notify(row?'Lead updated.':'Lead created.');
      await go('/leads/'+response.id);
    },row?'Save changes':'Create lead');
}
const next=(required=true)=>fields(field('day','Next follow-up date (IST)',{type:'date',required}),field('time','Time (optional, IST)',{type:'time'}),field('action','Next action',{required}));
const evidence=()=>field('file','Private evidence',{type:'file',accept:'image/png,image/jpeg,image/webp,application/pdf'});
const convertEvidence=async values=>({...values,file:await fileData(values.file)});
function actionForm(lead,type,label,inputs,transform=x=>x){
  return form(inputs,async (values,element)=>{
    const requestKey=element.dataset.requestKey ||= crypto.randomUUID();
    await api('leads/'+lead.id+'/action',{...await transform(values),type,requestKey});
    notify('Lead activity saved.');
    await reload();
  },label);
}
async function detailView(id){
  const {lead,activities,followups,proofs,milestones,assignments}=await api('leads/'+id);
  const current=followups.find(row=>row.status==='open');
  const fieldsDisplay=[['Location',esc([lead.area,lead.city].join(', '))],['Niche',esc(lead.niche)],['Owner',esc(lead.owner)],['Phone',esc(lead.phone)],
    ['WhatsApp',esc(lead.whatsapp)],['Alternate phone',esc(lead.alternate)],['Business email',esc(lead.email)],['Website',lead.website?safeWeb(lead.website):esc(lead.website_state)],
    ['Social profile',safeWeb(lead.social)],['Source',esc(lead.source)],['Weaknesses',esc(lead.weaknesses)],['Pitch',esc(lead.pitch)]];
  const digits=(lead.whatsapp||lead.phone||lead.alternate).replace(/\D/g,'');
  const phone=digits.length===10?'91'+digits:digits;
  const shortcuts=phone?`<a class="button" href="tel:+${esc(phone)}">Call</a><a class="button" href="https://wa.me/${esc(phone)}" target="_blank" rel="noreferrer">Open WhatsApp</a>`:'';
  const outreach=actionForm(lead,'outreach','Save outreach',fields(field('method','Method',{choices:Object.keys(outcomes)}),field('outcome','Result',{choices:outcomes.Call}),
    field('occurred','Contact time (IST)',{type:'datetime-local'}),field('interest','Interest',{choices:interests,value:lead.interest}),
    field('note','Result note',{type:'textarea',required:true,full:true} ))+(current?field('plan','Follow-up',{choices:[['keep','Keep scheduled follow-up'],['done','Complete and schedule next'],['move','Reschedule']]})+
        '<fieldset data-plan-fields hidden disabled><legend>Next follow-up</legend>'+next()+field('reason','Reason (optional)')+'</fieldset>':next()),
    values=>({...values,complete:values.plan==='done'}));
  const operations=['Won','Lost'].includes(lead.stage)?
    details('Reopen lead',actionForm(lead,'reopen','Reopen lead',next()+field('reason','Reopening reason',{required:true}))):
    details('Record outreach',outreach)+
    details(current?'Reschedule follow-up':'Schedule follow-up',actionForm(lead,'schedule','Save follow-up',next()+field('reason','Reason',{required:Boolean(current)})))+
    details('Record demo sent',actionForm(lead,'demo','Save demo',fields(field('link','Demo URL',{type:'url',required:true}),field('occurred','Sent time (IST)',{type:'datetime-local'}),
      evidence(),field('note','Client response',{choices:[['','Awaiting response'],'Viewed','Liked','Wants changes','No reply']}),
      ...(current?[field('followupChoice','Follow-up plan',{choices:[['replace','Use demo follow-up date'],['keep','Keep current follow-up']]})]:[]))+
      '<p class="muted">The default follow-up is two calendar days after sending.</p>'+next(false),convertEvidence))+
    details('Record meeting',actionForm(lead,'meeting','Save meeting',fields(field('meetingDay','Meeting date',{type:'date',required:true}),
      field('meetingTime','Meeting time (IST)',{type:'time',required:true}),field('mode','Mode',{choices:['Online','In person','Phone']}),
      field('place','Meeting link or venue'),evidence(),field('note','Booking or reschedule notes',{type:'textarea'}))+next(!current),convertEvidence))+
    details('Close deal as won',actionForm(lead,'won','Record win',fields(field('note','Outcome details',{type:'textarea'}),evidence()),convertEvidence))+
    details('Close lead as lost',actionForm(lead,'lost','Close lead',field('note','Closure details',{type:'textarea',required:true})));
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
    admin=details('Assign or reassign',actionForm(lead,'assign','Save assignment',fields(
      field('assignee','Intern',{choices:peopleOptions(people,'Choose an intern'),required:true}),field('reason','Assignment reason',{required:true}))))+
      details('Preview duplicate merge',merge)+details('Review milestones',milestones.length?milestones.map(item=>details(item.kind+' · '+item.status,
        form(fields(field('status','Decision',{choices:['approved','rejected']}),field('reason','Rejection or reversal reason')),post('milestone/'+item.id),'Save decision'))).join(''):empty('No milestone records.'));
  }
  const verify=table(['Milestone','Date','Status','Reason'],milestones.map(x=>[esc(x.kind),esc(date(x.business_day)),pill(x.status==='pending'?'Awaiting verification':x.status),esc(x.reason)]));
  const proofLinks=proofs.map(x=>`<a class="button small" href="#" data-download="media/${x.id}" target="_blank" rel="noreferrer">${esc(x.label||x.purpose)}</a>`).join(' ');
  const visibleActivities=activities.filter(x=>x.kind!=='follow-up plan saved'||!activities.some(other=>other.occurred_at===x.occurred_at && other.actor_name===x.actor_name && ['follow-up scheduled','follow-up rescheduled'].includes(other.kind)));
  const timeline=`<ul class="timeline">${visibleActivities.map(x=>`<li><span class="muted">${esc(date(x.occurred_at))}</span><div><strong>${esc(x.kind)}</strong> <small>${esc(x.actor_name)}</small><p>${
    esc(Object.entries(x.details).filter(([key,value])=>value&&!['proof','followup'].includes(key)).map(([key,value])=>key.replace(/([A-Z])/g,' $1')+' · '+value).join(' · '))
  }</p></div></li>`).join('')}</ul>`;
  const tabs=[['summary','Summary'],['contact','Contact & pitch'],['history','History']];
  if(user.role==='admin')tabs.push(['manage','Manage']);
  const active=tabs.some(([key])=>key===params().tab)?params().tab:'summary';
  const tabNav='<nav class="record-tabs" aria-label="Lead sections">'+tabs.map(([key,label])=>link(label,'/leads/'+id+'?tab='+key,key===active?'primary':'quiet')).join('')+'</nav>';
  const followup=panel('Next follow-up',current?`<strong class="next-action">${esc(current.action)}</strong><p>${esc(date(current.due_day))} ${esc(current.due_time)} IST</p>`:empty('No follow-up scheduled.'));
  const actionPicker='<section class="panel lead-actions"><h2>Update this lead</h2>'+operations+'</section>';
  const history=panel('Activity',timeline)+(milestones.length||proofs.length?panel('Verification',verify+proofLinks):'')+
    details('Assignment history',table(['Intern','Date','Reason'],assignments.map(x=>[esc(x.name||'Unassigned'),esc(date(x.created_at)),esc(x.reason)])));
  const content={summary:followup+actionPicker,contact:panel('Contact & pitch',info(fieldsDisplay.filter(([,v])=>v)))+details('Edit lead details',await leadForm(lead)),history,manage:admin};
  return heading(lead.brand,[lead.niche,lead.city].filter(Boolean).join(' · '),shortcuts)+stack(
    '<div class="actions">'+pill(lead.stage,true)+pill(lead.interest)+(lead.complete?'':pill('Incomplete'))+(lead.review_state==='clear'?'':pill('Duplicate review'))+'</div>',tabNav,content[active]);

}
async function performanceView(){
  const model=await api('performance'+routeSearch());
  const values=params();
  const filters=form(fields(field('from','From (IST)',{type:'date',value:values.from??model.days[0]?.day}),
    field('to','Through (IST)',{type:'date',value:values.to??model.days.at(-1)?.day})),x=>queryGo('/performance',{...x,person:values.person}),'Apply dates');
  return heading(values.person?'Intern performance':'My performance','Review targets, qualifications and verification.',link('Leaderboard','/leaderboard'))+stack(
    metrics(['Target completion',pct(model.qualified,model.total)],['Target-day credits',model.qualified],['Net points',model.points],
      ['Missed days',model.days.filter(x=>x.missed&&!x.waiver).length]),
    details('Change reporting dates',filters),panel('Daily targets',table(['Day','Qualifying','Target','Result'],model.days.map(x=>[esc(date(x.day)),esc(x.qualified),esc(x.target??'—'),
      x.target===null?'—':pill(x.waiver?'Waived':x.missed?'Missed':x.qualified>=x.target?'Met':'In progress',x.missed&&!x.waiver)]))),
    panel('Points ledger',table(['Day','Event','Points','Recorded'],model.ledger.map(x=>[esc(date(x.day)),esc(x.kind+(x.reversal?' reversal':'')),esc(x.amount),esc(date(x.created_at))]))),
    panel('Verification',table(['Day','Milestone','Status','Reason'],model.pending.map(x=>[esc(date(x.day)),esc(x.kind),pill(x.status),esc(x.reason)]))),
    panel('Activity',table(['Day','Attempts','Due','Done','Overdue'],model.activity.map(x=>[esc(date(x.day)),esc(x.attempts),esc(x.due),esc(x.done),esc(x.overdue)]))));
}
async function leaderboardView(){
  const choices=[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['all','All time']];
  const period=params().period||'weekly';
  const rows=await api('leaderboard?period='+encodeURIComponent(period));
  return heading('Leaderboard','Rankings use period net points. Stars use the current week.')+stack(
    `<div class="tabs">${choices.map(([key,name])=>link(name,'/leaderboard?period='+key,key===period?'primary':'')).join('')}</div>`,
    table(['Rank','Intern','Points','Stars','Badges'],rows.map(x=>[esc(x.rank),esc(x.name),esc(x.points),esc(x.stars?'★'.repeat(x.stars)+' ('+x.stars+')':'—'),esc(x.badges.join(', ')||'—')])));
}
function profileView(){
  const initials=user.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('');
  return heading('My profile')+stack(
    `<section class="profile-hero"><div class="portrait" aria-label="Profile photo">${esc(initials)}${user.profile.photo?`<img data-portrait="${Number(user.profile.photo)}" alt="Your profile photo" hidden>`:''}</div><div><h2>${esc(user.name)}</h2><p>${esc(user.email)}</p>${pill(user.status)}</div></section>`,
    panel('Personal details',info(['phone','city','college','course','year','languages'].filter(k=>user.profile[k]).map(k=>[profileFields[k],esc(user.profile[k])]))),
    details('Edit contact & photo',form(fields(field('phone','Mobile number',{type:'tel',value:user.profile.phone}),
      field('photo','Profile photo',{type:'file',accept:'image/png,image/jpeg,image/webp'})),async values=>{
        await api('profile',{phone:values.phone,photo:await fileData(values.photo)});
        notify('Profile saved.');
        await refreshSession();
      })),
    details('Request a profile change',form(fields(...Object.entries(profileFields).filter(([key])=>key!=='phone').map(([key,name])=>field(key,name,{value:user[key]??user.profile[key]}))),
      post('profile',values=>({request:values}),'Profile change submitted.'),'Request review')),
    details('Change password',form(fields(field('currentPassword','Current password',{type:'password',required:true,autocomplete:'current-password'}),
      field('newPassword','New password',{type:'password',required:true,autocomplete:'new-password'})),async values=>{
        await api('profile',values);notify('Password updated. Sign in again.');await refreshSession();
      },'Update password')));
}
document.addEventListener('change',event=>{
  if(event.target.name==='plan'){
    const fields=event.target.form.querySelector('[data-plan-fields]');
    fields.hidden=fields.disabled=event.target.value==='keep';
  }
  if(event.target.name!=='method')return;
  const selectBox=event.target.form?.elements.outcome;
  if(selectBox)selectBox.innerHTML=select(outcomes[event.target.value]);
});
export const views={
  ...adminViews,today:todayView,queue:queueView,add:async()=>heading('Add lead','Enter the business and at least one usable number.')+panel('Lead details',await leadForm()),
  leads:route=>/^\/leads\/\d+$/.test(route)?detailView(Number(route.split('/')[2])):leadList(),
  search:()=>leadList(true),performance:performanceView,leaderboard:leaderboardView,profile:profileView
};
