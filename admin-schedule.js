(() => {
 const ready=window.supabase&&window.DEZA_SUPABASE_URL&&window.DEZA_SUPABASE_ANON_KEY;
 const db=ready?window.supabase.createClient(window.DEZA_SUPABASE_URL,window.DEZA_SUPABASE_ANON_KEY):null;
 const $=id=>document.getElementById(id);
 const days=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
 let currentMaster="";
 function say(id,text){const el=$(id);if(el)el.textContent=text}
 async function syncMasters(){
  const {data:content,error}=await db.from("site_content").select("value").eq("id","masters").maybeSingle();
  if(error)throw error;
  const list=Array.isArray(content?.value)?content.value:[];
  const rows=list.filter(x=>String(x.name||"").trim()).map(x=>({name:String(x.name).trim(),specialty:x.specialty||"",active:true}));
  if(rows.length){const {error:upsertError}=await db.from("deza_booking_masters").upsert(rows,{onConflict:"name"});if(upsertError)throw upsertError}
 }
 async function loadMasterList(){
  const select=$("scheduleMaster");if(!select)return;
  const {data,error}=await db.from("deza_booking_masters").select("id,name").eq("active",true).order("name");
  if(error)throw error;
  const previous=select.value;
  select.replaceChildren(new Option(data?.length?"Выбери мастера":"Сначала добавь мастеров в разделе «Мастера»",""));
  (data||[]).forEach(m=>select.add(new Option(m.name,m.id)));
  if((data||[]).some(m=>m.id===previous))select.value=previous;
  if(select.value)await loadMasterSettings();else{$("weeklySchedule").replaceChildren();$("timeOffList").replaceChildren()}
 }
 function renderWeek(rows){
  const root=$("weeklySchedule");root.replaceChildren();
  const map=new Map((rows||[]).map(r=>[Number(r.weekday),r]));
  days.forEach((name,weekday)=>{
   const r=map.get(weekday)||{is_working:weekday!==0,start_time:"09:00:00",end_time:"20:00:00",break_start:null,break_end:null};
   const row=document.createElement("div");row.className="admin-schedule-day";row.dataset.weekday=weekday;
   const title=document.createElement("strong");title.className="day-name";title.textContent=name;
   const enabled=document.createElement("input");enabled.type="checkbox";enabled.checked=!!r.is_working;enabled.setAttribute("aria-label","Рабочий день");
   const fields=[["Начало","start",r.start_time||"09:00"],["Конец","end",r.end_time||"20:00"],["Перерыв с","breakStart",r.break_start||""],["Перерыв до","breakEnd",r.break_end||""]];
   row.append(title,enabled);
   fields.forEach(([label,key,value])=>{const wrap=document.createElement("label");wrap.textContent=label;const input=document.createElement("input");input.type="time";input.dataset.field=key;input.value=String(value).slice(0,5);wrap.append(input);row.append(wrap)});
   root.append(row);
  });
 }
 async function loadServices(){
  const {data,error}=await db.from("deza_booking_services").select("name,duration_minutes").eq("active",true).order("name");
  if(error)throw error;
  const root=$("bookingServiceDurations");root.replaceChildren();
  (data||[]).forEach(s=>{const row=document.createElement("label");row.className="admin-duration-row";const name=document.createElement("span");name.textContent=s.name;const input=document.createElement("input");input.type="number";input.min="15";input.max="600";input.step="15";input.value=s.duration_minutes;input.dataset.service=s.name;row.append(name,input);root.append(row)});
  if(!data?.length)root.textContent="Услуги не найдены.";
 }
 async function loadTimeOff(){
  const root=$("timeOffList");root.replaceChildren();
  if(!currentMaster)return;
  const {data,error}=await db.from("deza_master_time_off").select("*").eq("master_id",currentMaster).gte("off_date",new Date().toISOString().slice(0,10)).order("off_date");
  if(error)throw error;
  if(!data?.length){root.textContent="Исключений пока нет.";return}
  data.forEach(item=>{
   const row=document.createElement("div");row.className="admin-timeoff-item";
   const label=document.createElement("span");label.textContent=item.off_date+" · "+(item.start_time?String(item.start_time).slice(0,5)+"–"+String(item.end_time).slice(0,5):"весь день")+(item.note?" · "+item.note:"");
   const del=document.createElement("button");del.type="button";del.className="button";del.textContent="Удалить";
   del.onclick=async()=>{del.disabled=true;const {error}=await db.from("deza_master_time_off").delete().eq("id",item.id);if(error){say("timeOffMessage",error.message);del.disabled=false}else{say("timeOffMessage","Исключение удалено.");loadTimeOff()}};
   row.append(label,del);root.append(row);
  });
 }
 async function loadMasterSettings(){
  currentMaster=$("scheduleMaster").value;
  if(!currentMaster)return;
  const {data,error}=await db.from("deza_master_working_hours").select("*").eq("master_id",currentMaster).order("weekday");
  if(error)throw error;
  renderWeek(data);
  await loadTimeOff();
 }
 async function saveWeek(){
  if(!currentMaster)throw new Error("Сначала выбери мастера.");
  const rows=[...$("weeklySchedule").querySelectorAll(".admin-schedule-day")].map(row=>{
   const val=key=>row.querySelector('[data-field="'+key+'"]').value||null;
   return {master_id:currentMaster,weekday:Number(row.dataset.weekday),is_working:row.querySelector('input[type="checkbox"]').checked,start_time:val("start"),end_time:val("end"),break_start:val("breakStart"),break_end:val("breakEnd")};
  });
  for(const r of rows){
   if(r.is_working&&(!r.start_time||!r.end_time||r.end_time<=r.start_time))throw new Error("Проверь время начала и окончания рабочего дня.");
   if((r.break_start&&!r.break_end)||(!r.break_start&&r.break_end)||(r.break_start&&r.break_end&&r.break_end<=r.break_start))throw new Error("Проверь время перерыва.");
  }
  const {error}=await db.from("deza_master_working_hours").upsert(rows,{onConflict:"master_id,weekday"});
  if(error)throw error;
 }
 async function saveDurations(){
  const rows=[...$("bookingServiceDurations").querySelectorAll("input[data-service]")].map(input=>({name:input.dataset.service,duration_minutes:Number(input.value),active:true}));
  if(rows.some(r=>!Number.isInteger(r.duration_minutes)||r.duration_minutes<15||r.duration_minutes>600))throw new Error("Длительность должна быть от 15 до 600 минут.");
  const {error}=await db.from("deza_booking_services").upsert(rows,{onConflict:"name"});
  if(error)throw error;
 }
 async function addTimeOff(){
  if(!currentMaster)throw new Error("Сначала выбери мастера.");
  const date=$("timeOffDate").value,start=$("timeOffStart").value||null,end=$("timeOffEnd").value||null;
  if(!date)throw new Error("Выбери дату.");
  if((start&&!end)||(!start&&end)||(start&&end&&end<=start))throw new Error("Укажи корректный интервал или оставь оба поля пустыми для целого выходного.");
  const {error}=await db.from("deza_master_time_off").insert({master_id:currentMaster,off_date:date,start_time:start,end_time:end,note:$("timeOffNote").value.trim()});
  if(error)throw error;
  $("timeOffDate").value="";$("timeOffStart").value="";$("timeOffEnd").value="";$("timeOffNote").value="";
  say("timeOffMessage","Исключение добавлено.");await loadTimeOff();
 }
 window.loadBookingScheduleAdmin=async()=>{
  if(!db)return;
  try{await syncMasters();await loadMasterList();await loadServices()}
  catch(err){say("scheduleMessage","Не удалось загрузить расписание: "+err.message)}
 };
 $("scheduleMaster")?.addEventListener("change",()=>loadMasterSettings().catch(e=>say("scheduleMessage",e.message)));
 $("saveWeeklySchedule")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;say("scheduleMessage","Сохранение графика...");try{await saveWeek();say("scheduleMessage","График сохранён.")}catch(err){say("scheduleMessage","Ошибка: "+err.message)}finally{b.disabled=false}});
 $("saveServiceDurations")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;say("serviceDurationMessage","Сохранение...");try{await saveDurations();say("serviceDurationMessage","Длительность услуг сохранена.")}catch(err){say("serviceDurationMessage","Ошибка: "+err.message)}finally{b.disabled=false}});
 $("addTimeOff")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;try{await addTimeOff()}catch(err){say("timeOffMessage","Ошибка: "+err.message)}finally{b.disabled=false}});
 })();