import { appUrl, routeSearch, downloadApi,api,base,params,esc,leadLink,link,date,today,pct,heading,panel,stack,details,pill,metrics,table,empty,info,fields,field,check,
  form,post,fileData,notify,reload,queryGo,profileFields,tokenForm,logoBlock} from './app.js';
import {stages,peopleOptions,perfScore} from './views.js';

function bars(rows,label){
  const max=Math.max(1,...rows.map(x=>x.count));
  return rows.length?`<div class="chart" role="group" aria-label="${esc(label)}">${rows.slice(0,12).map(x=>
    `<div class="chart-row"><span>${esc(x.label)}</span><meter min="0" max="${max}" value="${x.count}" aria-label="${esc(x.label+' '+x.count)}"></meter><strong>${x.count}</strong></div>`).join('')}</div>`:empty('No data for this period.');
}
async function overview(){
  const data=await api('overview'+routeSearch());
  const carryover=await api('carryover').catch(()=>null);
  const credit = person => person.targetCredit ?? person.days.reduce((sum, day) =>
    sum + Math.min(day.qualified, day.target ?? 0), 0);
  const teamCredit = data.performance.reduce((sum, person) => sum + credit(person), 0);
  function teamScore(person,overdue) {
    const sum = key => person.activity.reduce((total, row) => total + Number(row[key] || 0), 0);
    return perfScore({qualified:credit(person), total:person.total, done:sum('done'), due:sum('due'), overdue});
  }
  const selected=params();
  const trend=new Map();
  for(const person of data.performance)for(const day of person.days)trend.set(day.day,(trend.get(day.day)??0)+day.qualified);
  const award=kind=>data.milestones.find(x=>x.kind===kind&&x.status==='approved')?.count??0;
  const sum=key=>data.performance.reduce((n,x)=>n+x[key],0);
  const filters=form(fields(field('from','From (IST)',{type:'date',value:data.from}),field('to','Through (IST)',{type:'date',value:data.to}),
    field('assignee','Assignee',{choices:peopleOptions(data.people),value:selected.assignee})),values=>queryGo('/overview',values),'Apply filters');
  const urgent=[...data.inactive.map(row=>[row,row.name+' is inactive']),...data.hot.map(row=>[row,'Hot lead due '+date(row.next_due)]),
    ...data.overdueForReview.map(row=>[row,'Overdue for reassignment review'])];
  const needs=`<div class="actions">${link('Pending reviews ('+data.tasks+')','/approvals')+link('Unassigned leads','/leads?quick=unassigned')+link('Overdue follow-ups','/queue?view=Overdue')}${link('Follow-up queue','/queue')}</div>`+
    (urgent.length?`<ul class="list">${urgent.map(([row,reason])=>`<li>${leadLink({...row,id:row.lead??row.id})} · ${esc(reason)}</li>`).join('')}</ul>`:'');
  const attendance = data.performance.filter(person=>Array.isArray(person.work));
  const attendancePanel = attendance.length ? panel('Intern attendance and lead generation',
    '<p class="muted">One attendance day per successful sign-in date (IST). Lead totals use the original creator. Earlier sign-ins were not recorded.</p>'+
    table(['Intern','Login days','Leads generated','Credit / target','Points'],attendance.map(person=>[
      esc(person.name),esc(person.loginDays),esc(person.leadsGenerated),esc((credit(person))+' / '+person.total),esc(person.points)
    ]))+
    attendance.map(person=>details(person.name+' · Daily breakdown',table(['Date (IST)','Sign-in','Leads generated','Qualified'],person.work.map(day=>[
      esc(date(day.day)),day.signed_in?pill('Signed in'):'—',esc(day.generated),esc(person.days.find(row=>row.day===day.day)?.qualified??0)
    ])))).join('')) : '';
  const carryRows=carryover?.people?.filter(p=>!selected.assignee||Number(selected.assignee)===p.id)??[];
  const negative=n=>'<strong class="carry-number '+(Number(n)>0?'is-negative':'is-clear')+'">'+(Number(n)>0?'−'+esc(n):'0')+'</strong>';
  const carryPanel=panel('Carried-forward lead targets',
    '<p class="muted">Live balance as of '+esc(date(carryover?.day??data.day))+' (IST). Separate from your regular targets and points. Missed closed-day leads carry forward; surplus qualifications reduce the old balance. Waived days add no shortfall.</p>'+
    (carryover?carryRows.length?'<div class="carry-grid"><div class="carry-stat"><span>Team carry-forward balance</span>'+negative(carryRows.reduce((n,p)=>n+p.carried,0))+'</div><div class="carry-stat"><span>Extra leads recovered today</span><strong>'+esc(carryRows.reduce((n,p)=>n+p.recovered,0))+'</strong></div><div class="carry-stat"><span>Combined leads remaining</span><strong>'+esc(carryRows.reduce((n,p)=>n+p.remaining,0))+'</strong></div></div>'+
    table(['Intern','Opening balance','Regular target today','Combined requirement','Qualified today','Old balance remaining','Remaining today'],carryRows.map(p=>[
      esc(p.name),negative(p.carried),esc(p.target??'No target'),esc(p.required),esc(p.qualified),negative(p.carryRemaining),esc(p.remaining)
    ])):empty('No active interns in this selection.'):empty('Carry-forward balance is temporarily unavailable. Reload to retry.'))+
    '<small class="muted">On no-target days, catching up is optional. Today’s shortfall is only carried to tomorrow when the day closes. No points are changed.</small>');
  return heading('Overview','Track your team, follow-ups and sales pipeline.',link('Team targets','/targets')+link('Review approvals','/approvals','primary'))+stack(
    '<div class="overview-period">'+details('Reporting period · '+date(data.from)+' to '+date(data.to),filters)+'</div>',
    panel('Performance snapshot','<p class="muted target-note">Target credit counts approved qualifications up to each day’s target.</p>'+metrics(['New leads',data.newLeads],['Qualifying leads',data.qualified],['Target progress',sum('total')?(teamCredit)+'/'+sum('total'):'—',pct(teamCredit,sum('total'))],
      ['Outreach attempts',data.attempts],['Approved demos',award('demo')],['Approved meetings',award('meeting')],['Verified wins',award('won')],['Pending reviews',data.tasks])),
    '<div class="carry-section">'+carryPanel+'</div>',
    '<div class="overview-priorities">'+panel('Needs action',needs)+panel('Team progress',table(['Intern','Score','Credit / target','Completion','Points','Overdue'],data.performance.map(x=>{const od=x.overdueNow??data.followup.filter(f=>f.assignee===x.id&&f.queue==='Overdue').length,s=teamScore(x,od);return [link(x.name,'/performance?person='+x.id+'&from='+data.from+'&to='+data.to,'quiet'),`<span class="scorebar" title="Score ${s}/100"><i style="width:${s}%"></i><b>${s}</b></span>`,esc((credit(x))+' / '+x.total),esc(pct(credit(x),x.total)),esc(x.points),esc(od)];})))+'</div>',
    panel('Pipeline and lead activity',`<div class="grid">${panel('Pipeline by stage',bars(data.stages,'Pipeline by stage'))}${panel('Daily qualifying leads',bars([...trend].slice(-12).map(([day,count])=>({label:date(day),count})),'Trend'))}${panel('By niche',bars(data.niches,'Leads by niche'))}${panel('By location',bars(data.locations,'Leads by location'))}</div>`),
    attendancePanel,
    details('More performance metrics',metrics(['Follow-ups due',data.followup.filter(x=>['Due Today','Overdue'].includes(x.queue)).length],['Completed follow-ups',data.followup.filter(x=>x.queue==='Completed').length],
      ['Overdue',data.followup.filter(x=>x.queue==='Overdue').length],['Lead completeness',pct(data.complete,data.leadCount)],['Hot or warm',pct(data.hotWarm,data.leadCount)],
      ['Qualifying to demo',pct(award('demo'),data.qualified)],['Demo to meeting',pct(award('meeting'),award('demo'))])),
    details('Outreach outcomes',table(['Outcome','Attempts'],data.efforts.map(x=>[esc(x.outcome),esc(x.count)]))));
}
function account(row){
  const actions={pending:[['active','Approve'],['rejected','Reject']],active:[['inactive','Deactivate']],inactive:[['active','Reactivate']]};
  const decisions=actions[row.status]?form(fields(field('status','Decision',{choices:actions[row.status]}),field('reason','Reason for rejection')),
    post('intern/'+row.id),'Save decision'):'';
  const reset=form('',async(values,element)=>{
    tokenForm(element,'/recover',await api('intern/'+row.id+'/recovery',values));
  },'Create reset link');
  const remove=details('Delete account permanently','<div class="account-danger"><p><strong>This cannot be undone.</strong> The intern’s personal profile, photos, credentials and access are erased. Existing leads and points stay under an anonymous historical record; reassign any open leads as needed.</p>'+form(field('confirmation','Type DELETE to confirm',{required:true,autocomplete:'off'}),async values=>{if(values.confirmation!=='DELETE')throw new Error('Type DELETE to confirm.');await api('intern/'+row.id+'/delete',values);notify('Intern profile permanently deleted.');await reload();},'Delete account permanently')+'</div>');
  return details(row.name+' · '+row.leads+' leads','<div class="actions">'+pill(row.status)+'</div>'+info(Object.entries(profileFields).map(([key,label])=>[label,esc(row[key]??row.profile[key])]))+
    (row.profile.photo?`<a class="button small" href="#" data-download="media/${Number(row.profile.photo)}" target="_blank" rel="noreferrer">Open photo</a>`:'')+
    (row.reason?`<p class="muted">${esc(row.reason)}</p>`:'')+decisions+reset+remove);
}
async function interns(){
  const model=await api('approvals');
  const invite=form(field('email','Company email',{type:'email',required:true,placeholder:'priyavcretix@gmail.com'})+
    field('position','Internship role',{value:'Business Development Intern',required:true})+check('exception','Approve an email exception'),async(values,element)=>{
      tokenForm(element,'/join',await api('invite',{...values,exception:values.exception==='on'}));
    },'Create invite');
  const rows=model.invites.map(x=>[esc(x.email),esc(date(x.expires)),form('',post('revoke-invite',()=>({email:x.email}),'Invite revoked.'),'Revoke')]);
  return heading('Interns','Manage invitations and account access.')+stack(panel('Invite an intern',invite),
    panel('Open invitations',table(['Email','Expiration','Action'],rows)),panel('Team',model.people.length?stack(...model.people.map(account)):empty('No intern accounts yet.')));
}
async function approvalsView(){
  const data=await api('approvals');
  const decision=(url,exception=false)=>form(fields(field('status','Decision',{choices:['approved','rejected']}),field('reason','Reason'))+
    (exception?check('exception','Approve a company-email exception'):''),post(url,x=>({...x,exception:x.exception==='on'})),'Save decision');
  const section=(title,rows,display)=>panel(title,rows.length?stack(...rows.map(display)):empty('No pending reviews.'));
  return heading('Approvals','Review new profiles, account changes, proof and possible duplicates.')+stack(
    section('New profiles',data.people.filter(x=>x.status==='pending'),account),
    section('Profile changes',data.changes,x=>details(x.name,info(Object.entries(x.changes).map(([key,value])=>[profileFields[key]??key,esc(value)]))+decision('profile-change/'+x.id,true))),
    section('Milestone proof',data.proofs,x=>details(x.brand+' · '+x.kind,leadLink({...x,id:x.lead})+decision('milestone/'+x.id))),
    section('Lead reviews',data.reviews,x=>details(x.brand+(x.related?' / '+x.related:'')+' · '+x.kind,leadLink({...x,id:x.lead})+
      (x.other?' · '+leadLink({id:x.other,brand:x.related}):'')+decision('branch/'+x.id))));
}
async function targets(){
  const [data,accounts,board]=await Promise.all([api('settings'),api('approvals'),api('target-board')]);
  const team=accounts.people.filter(x=>x.status==='active');
  const set=(type,transform=x=>x)=>post('settings',x=>({...transform(x),type}));
  const targetForm=form(fields(field('person','Intern',{choices:peopleOptions(team)}),field('day','Effective date (IST)',{type:'date',value:today(),required:true}),
    field('amount','Daily target (blank exempts)',{type:'number'}))+field('exact','Schedule',{choices:[['','Recurring weekdays'],['on','One day only']]})+'<p data-target-preview aria-live="polite"></p>',set('target',x=>({...x,exact:x.exact==='on'})),'Save target');
  const pointForm=form(fields(field('kind','Event',{choices:['qualified','interested','demo','meeting','won']}),
    field('day','Effective date (IST)',{type:'date',value:today(),required:true}),field('amount','Signed points',{type:'number',required:true})),set('point'),'Save point rule');
  const correction=form(fields(field('type','Correction',{choices:[['waiver','Waive missed target'],['target-correction','Correct closed target']]}),
    field('person','Intern',{required:true,choices:peopleOptions(accounts.people,'Choose an intern')}),field('day','Closed date (IST)',{type:'date',required:true}),
    field('amount','Corrected target (blank exempts)',{type:'number'}),field('reason','Audit reason',{required:true})),post('settings'),'Save correction');
  return heading('Targets & points','Configure weekday sales targets and prospective scoring rules.')+stack(
    panel("Today's targets",'<p class="muted">'+esc(date(board.day))+' · IST'+(board.makeupDay?' · Working day':'')+(board.holiday?' · '+(board.weekend?'Weekend holiday':'Company holiday'):'')+'</p>'+table(['Intern','Daily target',...(board.makeupDay?['Still due']:[]),'Leads added today','Qualified today','Points today','Weekday target'],board.people.map(x=>[esc(x.name),esc(x.target??(board.holiday && x.exact_day && x.configured_target!=null?x.configured_target+' · holiday goal':board.holiday?'Holiday':'Unassigned')),...(board.makeupDay?[x.target==null?'—':esc(Math.max(0,x.target-(x.qualified??0)))]:[]),esc(x.generated??'—'),esc(x.qualified??'—'),esc(x.points),esc(x.weekday_target??'Unassigned')]),'No active interns yet.')),
    details('Set a lead target',targetForm),details('Target rule history',table(['Effective date','Intern','Applies','Target'],data.targets.map(x=>[esc(date(x.day)),esc(x.name||'All interns'),esc(x.exact?'Exact day':'Standing'),esc(x.amount??'Exempt')]))),
    details('Change point values','<p>Daily deductions: 3 points per missed target and 1 per missed follow-up at day end (IST).</p>'+pointForm),details('Point rule history','<p class="muted">Effective 21 Dec 2026: Interested awards default to +1 (unless a later rule overrides it); older entries retain their original value. Missed daily targets deduct 3; missed follow-ups deduct 1.</p>'+table(['Event','Effective date','Points'],data.points.map(x=>[esc(x.kind),esc(x.day==='0001-01-01'?'Starting value':date(x.day)),esc(x.amount)]))),
    details('Correct a closed day',correction));
}
async function settings(){
  const data=await api('settings');
  const set=type=>post('settings',values=>({...values,type}));
  return heading('Settings','Manage company dates, review thresholds and jobs.')+stack(
    (document.documentElement.hasAttribute('data-christmas')?panel('Christmas greeting',form(field('message','Message from Vcretix management',{type:'textarea',value:data.settings.christmas_greeting??'Wishing the Vcretix family a joyful holiday season.',required:true})+'<p class="muted">Shown to the team on their holiday dashboard. Up to 320 characters.</p>',set('christmas-greeting'),'Save greeting')):''),
    panel('Company holidays',form(fields(field('day','Holiday date',{type:'date',required:true}),field('label','Holiday name',{required:true})),set('holiday'),'Save holiday')+
      table(['Date','Holiday'],data.holidays.map(x=>[esc(date(x.day)),esc(x.label)]))),
    panel('Weekly stars',form(field('basis','Star point basis',{choices:[['net','Weekly net points'],['earned','Weekly earned points excluding target deductions']],
      value:data.settings.star_basis??'net'}),set('stars'))),
    panel('Review thresholds',form(fields(field('unanswered','Unanswered calls before review',{type:'number',value:data.settings.unanswered_limit??5,required:true}),
      field('overdue','Overdue calendar days before reassignment review',{type:'number',value:data.settings.overdue_limit??7,required:true})),set('thresholds'))),
    panel('Company email convention',form(field('suffix','Approved email suffix',{value:data.settings.email_suffix??'vcretix@gmail.com',required:true}),set('email'))),
    panel('Background jobs',table(['Job','Last date','Last run','Status'],data.jobs.map(x=>[esc(x.job),esc(date(x.last_day)),esc(date(x.run_at)),esc(x.error||'OK')]))+
      form('',post('jobs',x=>x,'Jobs completed.'),'Run jobs now')));
}
async function reports(){
  const records=await api('reports');
  const chosen=params().day;
  const report=chosen?await api('report/'+encodeURIComponent(chosen)):null;
  const archive=panel('Report archive',table(['Business date','Generated','Status'],records.map(x=>[
    `<a data-route href="${appUrl('/reports?day='+encodeURIComponent(x.day))}">${esc(date(x.day))}</a>`,esc(date(x.generated_at)),pill(x.amended?'Amended':'Generated')
  ]),'Reports appear after the business date closes.'));
  const data=report?.payload;
  const reportTable=data?table(['Team member','Target','New (created)','Qualified','Attempts','Due','Done','Overdue','Deduction'],data.rows.map(x=>[
    esc(x.name),esc(x.target??'—'),esc(x.newLeads),esc(x.qualified),esc(x.attempts),esc(x.due),esc(x.done),esc(x.overdue),esc(x.waived?'Waived':x.deduction)
  ])):'';
  const notes=data?data.rows.map(x=>details(x.name,info([
    ['Outcomes',esc(x.outcomes.map(y=>y.outcome+' · '+y.count).join(', '))],
    ['Milestones',esc(x.milestones.map(y=>y.kind+' '+y.status+' · '+y.count).join(', '))],
    ['Key actions',esc(x.actions.map(y=>y.brand+' · '+y.action).join(', '))]
  ]))).join(''):'';
  return heading('End-of-day reports','Reporting dates use India Standard Time.',data?'<button class="button" type="button" data-print>Print report</button>':'')+
    stack(link('Sales by product and intern','/sales'),archive,data?panel(date(data.day),logoBlock()+reportTable+notes):'');
}
async function transfer(){
  const people=(await api('approvals')).people.filter(x=>x.status==='active');
  const mappingFields=['brand','niche','city','area','location','owner','source','phone','alternate','whatsapp','email','social','website','website_state','confirmed','weaknesses','pitch'];
  const importer=form(field('sheet','CSV or XLSX file',{type:'file',accept:'.csv,.xlsx',required:true}),async(values)=>{
    const data=await fileData(values.sheet);
    const result=await api('import-preview',data);
    const container=document.querySelector('#import-preview');
    const mapFields=mappingFields.map(key=>field(key,key.replaceAll('_',' '),{
      choices:[[-1,'Unmapped'],...result.headers.map((x,i)=>[i,x||'Column '+(i+1)])],value:result.indices[key]
    }));
    const preview=table(result.headers.slice(0,7),result.preview.map(row=>result.headers.slice(0,7).map((_,i)=>esc(row.values[i]))));
    const confirm=form(fields(...mapFields,field('defaultCity','Default city'),field('defaultNiche','Default niche'),
      field('assignee','Default assignee',{choices:peopleOptions(people,'Unassigned')})),async mapping=>{
        const saved=await api('import',{...data,mapping,fingerprint:result.fingerprint,city:mapping.defaultCity,niche:mapping.defaultNiche,assignee:mapping.assignee});
        notify(saved.repeated?'This file already has an import record.':'Import finished.');
        container.innerHTML=panel('Import results',`<a class="button" href="#" data-download="import-report/${Number(saved.id)}">Download row report</a>`+
          table(['Row','Status','Reason'],saved.rows.slice(0,30).map(x=>[esc(x.row_number),pill(x.status),esc(x.reason)])));
      },'Import leads');
    container.innerHTML=panel('Preview and field mapping',stack(`<p>${esc(result.count)} data rows. Formula rows will be skipped.</p>`,preview,confirm));
  },'Preview spreadsheet');
  const exporter=form(fields(field('assignee','Assignee',{choices:peopleOptions(people)}),field('stage','Stage',{choices:[['','All stages'],...stages]}),
    field('website_state','Website',{choices:[['','Any'],'Yes','No','Unknown']}),field('niche','Niche'),field('location','Location'),
    field('from','Created from',{type:'date'}),field('to','Created through',{type:'date'})),values=>{
      const query=new URLSearchParams(Object.entries(values).filter(([,x])=>x));
      return downloadApi('export?'+query);
    },'Download Excel');
  return heading('Import & export','Review imported data before saving and export filtered leads.')+
    stack(panel('Import leads',importer),'<div id="import-preview"></div>',panel('Export filtered leads',exporter));
}
export const adminViews={overview,interns,approvals:approvalsView,targets,settings,reports,transfer};
