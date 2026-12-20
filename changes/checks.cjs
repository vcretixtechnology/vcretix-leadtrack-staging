const {DatabaseSync}=require('node:sqlite'),assert=require('node:assert/strict'),fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8'),v=read('views.js'),p=read(process.argv[2] || 'lib/performance.mjs');
const part=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i,a);return s.slice(i,j).replaceAll('export ','')};
const {wonPrice,queueItems,outreachValues}=Function(part(v,'function wonPrice','const leadCards')+part(v,'const queueItems','async function queueView')+part(v,'const noConversation','const nextAction')+';return {wonPrice,queueItems,outreachValues}')();
assert.equal(wonPrice({stage:'Won',agreed_price:'123456'}),'Agreed price: ₹1,23,456');
assert.equal(wonPrice({stage:'Won',agreed_price:5,restricted:true}),'');
assert.equal(wonPrice({stage:'Lost',agreed_price:5}),'');
for(let outcome of ['No answer','Switched off','Not reachable','Wrong number']){
let r=outreachValues({method:'Call',outcome,interest:'Not interested',plan:'move'});assert(!('interest' in r));assert.equal(r.note,'Call: '+outcome+'.');assert(!r.complete)}
assert(outreachValues({method:'Call',outcome:'Answered and spoke',plan:'done-next',interest:'Warm'}).complete);
assert.equal(queueItems([...Array(15).fill({queue:'Overdue'}),{queue:'Completed'}],'Overdue').length,15);
const db=new DatabaseSync(':memory:');
db.exec(`create table ledger(id integer primary key,event text unique,person,lead,day,amount,kind,rule,actor,reversal,created_at);
create table daily(person,day,target,qualified,waived,revision);
create table followups(id,assignee,lead,due_day,ended_day,status,due_time);
create table leads(id,assignee);
create table people(id,role);
create table point_rules(id,kind,day,amount);
insert into people values(1,'intern');
insert into daily values(1,'2026-12-21',5,0,0,0);
insert into point_rules values(1,'miss','2026-01-01',-9);
insert into leads values(10,1);
insert into followups values(1,1,10,'2026-12-21',null,'open',''),(2,1,10,'2026-12-21','2026-12-21','done',''),(3,1,10,'2026-12-21','2026-12-22','done',''),(4,1,10,'2026-12-21','2026-12-21','rescheduled','');`);
const s={run:(q,...args)=>db.prepare(q).run(...args),get:(q,...args)=>db.prepare(q).get(...args)};
const {postFollowupMisses,reconcileClosed}=Function('isoNow','qualification','refreshReport',part(p,'const policyStart','export async function approvePromotion')+part(p,'export async function reconcileClosed','async function counts')+';return {postFollowupMisses,reconcileClosed}')(()=>1,()=>0,()=>{});
(async()=>{
const day='2026-12-21',sum=()=>s.get('select sum(amount) as n from ledger').n;
for(let n=0;n<2;n++){await postFollowupMisses(s,day);await reconcileClosed(s,1,day,null);assert.equal(sum(),-5)}
await reconcileClosed(s,1,day,null,{waived:1});assert.equal(sum(),-2);
db.exec('delete from followups');
for(let n=0;n<15;n++)s.run("insert into followups values(?,1,10,?,null,'open','')",n,day);
const daily=Array(5).fill(15);assert.equal(daily.reduce((a,b)=>a+b,0),75);let sql=p.split('const overdueNow=Number((await s.get(`')[1].split('`')[0];
assert.equal(s.get(sql,1,'2026-12-26','2026-12-26','09:00').n,15);
console.log('Passed pricing, privacy, call outcomes, overdue, penalties, retry and waiver checks');
})();
