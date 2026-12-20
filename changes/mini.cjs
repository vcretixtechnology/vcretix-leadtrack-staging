const assert=require('node:assert/strict'),read=f=>require('node:fs').readFileSync(f,'utf8');
const s=read('views.js'),a=read('app.js');
const helper=name=>a.split('\n').find(line=>line.startsWith('export const '+name+' =')).replace('export ','');
let sent,route;
const quick=Function('api','go','notify','form',[...['esc','fields','details'].map(helper),a.slice(a.indexOf('export function field('),a.indexOf('export const check')).replace('export ',''),s.slice(s.indexOf('function quickForm()'),s.indexOf('async function meView')), 'return quickForm()'].join('\n'))(async(path,v)=>{assert.equal(path,'leads');sent=v;return {id:34}},async url=>route=url,()=>{},(html,save,label)=>({html,save,label}));
const [visible,optional]=quick.html.split('<details>');
assert.equal(visible.match(/<input /g).length,2);
assert.equal(visible.match(/ required/g).length,2);
assert(visible.includes('data-dup'));
assert(optional.includes('name="city"')&&optional.includes('name="source"'));
(async()=>{for(const city of ['','Demo City']){
await quick.save({brand:'Fictional business',phone:'0000000000',city,source:''});
assert.equal(sent.city,city);assert.equal(sent.phone,sent.whatsapp);assert.equal(route,'/leads/34?tab=contact')}
console.log('Passed minimal form and post-save routing checks')})()
