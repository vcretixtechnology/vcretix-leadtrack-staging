const dateInputs='input[type=date],input[type=datetime-local]';
const istDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',dateStyle:'short'}).format(new Date());
const dayShift=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const formatDay=day=>new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
function button(text,fn){
  const b=document.createElement('button');b.type='button';b.className='button small';b.textContent=text;b.onclick=fn;return b;
}
export function calendars(root){
  for(const input of root.querySelectorAll?.(dateInputs)||[]){
    const pair={day:'time',meetingDay:'meetingTime'}[input.name];
    const time=pair?input.form?.elements[pair]:null;
    const withTime=!!time||input.type==='datetime-local';
    const display=button('',open);
    display.className='button calendar-trigger';
    const update=()=>{
      const day=input.value.slice(0,10),clock=time?.value||input.value.slice(11);
      display.textContent=day?formatDay(day)+(clock?' · '+clock+' IST':time?' · Any time':''):'Choose '+(withTime?'date & time':'date');
    };
    input.after(display);input.classList.add('picker-source');
    input.addEventListener('invalid',()=>{if(!document.querySelector('.calendar-dialog[open]'))open();});
    if(time){time.closest('label').hidden=true;time.addEventListener('invalid',open);}
    update();
    function open(){
      if(document.querySelector('.calendar-dialog[open]'))return;
      let chosen=input.value.slice(0,10)||istDay(),month=chosen.slice(0,7);
      const dialog=document.createElement('dialog');dialog.className='action-dialog calendar-dialog';
      dialog.setAttribute('aria-label','Choose date and time');
      dialog.innerHTML='<header><h2>Choose a date</h2></header><div class="calendar-shortcuts"></div><div class="month-nav"></div><div class="calendar-days"></div>';
      dialog.querySelector('header').append(button('Close',()=>dialog.close()));
      const clock=document.createElement('input');clock.type='time';clock.value=time?.value||input.value.slice(11)||'';
      const summary=document.createElement('p');
      const choose=day=>{chosen=day;month=day.slice(0,7);render();};
      const shortcuts=dialog.querySelector('.calendar-shortcuts');
      shortcuts.append(button('Today',()=>choose(istDay())),button('Tomorrow',()=>choose(dayShift(istDay(),1))));
      function render(){
        const start=new Date(month+'-01T12:00:00Z');
        const shift=n=>{start.setUTCMonth(start.getUTCMonth()+n);month=start.toISOString().slice(0,7);render();};
        const nav=dialog.querySelector('.month-nav');nav.replaceChildren(button('Previous',()=>shift(-1)),start.toLocaleString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}),button('Next',()=>shift(1)));
        const grid=dialog.querySelector('.calendar-days');grid.replaceChildren();
        for(const d of ['Mo','Tu','We','Th','Fr','Sa','Su']){const span=document.createElement('small');span.textContent=d;grid.append(span);}
        for(let i=0;i<(start.getUTCDay()+6)%7;i++)grid.append(document.createElement('span'));
        for(let i=1;i<=31;i++){const day=dayShift(month+'-01',i-1);if(!day.startsWith(month))break;const b=button(String(i),()=>choose(day));b.setAttribute('aria-label',formatDay(day));b.setAttribute('aria-pressed',String(day===chosen));grid.append(b);}
        summary.textContent=formatDay(chosen)+(withTime?' · '+(clock.value?clock.value+' IST':'Any time'):'');
      }
      if(withTime){
        const label=document.createElement('label');label.className='field';label.textContent='Time (IST)';label.append(clock);dialog.append(label);
        const chips=document.createElement('div');chips.className='calendar-shortcuts';
        for(const [text,v] of [['10 AM','10:00'],['2 PM','14:00'],['4:30 PM','16:30'],...(!time?.required&&input.type!=='datetime-local'?[['Any time','']]:[])])chips.append(button(text,()=>{clock.value=v;render();}));
        clock.oninput=render;dialog.append(chips);
      }
      const done=button('Confirm',()=>{
        if(withTime&&!clock.value&&(time?.required||input.type==='datetime-local')){clock.required=true;clock.reportValidity();return;}
        input.value=chosen+(input.type==='datetime-local'?'T'+clock.value:'');
        if(time)time.value=clock.value;input.dispatchEvent(new Event('change',{bubbles:true}));update();dialog.close();
      });done.classList.add('primary');
      dialog.append(summary,done);
      if(!input.required)dialog.append(button('Clear',()=>{input.value='';if(time)time.value='';update();dialog.close();}));
      document.body.append(dialog);render();dialog.onclose=()=>{dialog.remove();display.focus();};dialog.showModal();
    }
  }
}
