(() => {
 const ready=window.supabase&&window.DEZA_SUPABASE_URL&&window.DEZA_SUPABASE_ANON_KEY;
 const db=ready?window.supabase.createClient(window.DEZA_SUPABASE_URL,window.DEZA_SUPABASE_ANON_KEY):null;
 const $=id=>document.getElementById(id),root=$("masterAnalyticsList");if(!root)return;
 const pad=n=>String(n).padStart(2,"0"),localDate=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
 const parseTime=v=>{if(!v)return null;const p=String(v).slice(0,5).split(":").map(Number);return p[0]*60+p[1]};
 const fmtHours=m=>(m/60).toLocaleString("ru-RU",{maximumFractionDigits:1})+" ч";
 function setMsg(t){$("analyticsMessage").textContent=t}
 function datesFor(period){const now=new Date(),from=new Date(now),to=new Date(now);if(period==="week"){const day=(now.getDay()+6)%7;from.setDate(now.getDate()-day);to.setTime(from.getTime());to.setDate(from.getDate()+6)}else if(period==="month"){from.setDate(1);to.setMonth(now.getMonth()+1,0)}return[localDate(from),localDate(to)]}
 function setRange(){const p=$("analyticsPeriod").value;if(p==="custom")return;const[a,b]=datesFor(p);$("analyticsFrom").value=a;$("analyticsTo").value=b}
 function overlaps(a,b,c,d){return Math.max(0,Math.min(b,d)-Math.max(a,c))}
 function addCell(row,value,tag){const el=document.createElement(tag||"td");el.textContent=value;row.append(el);return el}
 async function load(){
  if(!db){setMsg("Supabase не подключён.");root.textContent="Нет подключения к базе данных.";return}
  root.textContent="Загрузка аналитики...";setMsg("");
  const from=$("analyticsFrom").value,to=$("analyticsTo").value;if(!from||!to||from>to){setMsg("Проверь даты периода.");root.textContent="Укажи корректный период.";return}
  try{
   const [mr,hr,sr,br,tr]=await Promise.all([db.from("deza_booking_masters").select("id,name").eq("active",true).order("name"),db.from("deza_master_working_hours").select("*"),db.from("deza_booking_services").select("name,duration_minutes").eq("active",true),db.from("bookings").select("*").gte("booking_date",from).lte("booking_date",to),db.from("deza_master_time_off").select("*").gte("off_date",from).lte("off_date",to)]);
   for(const r of[mr,hr,sr,br,tr])if(r.error)throw r.error;
   const masters=mr.data||[],hours=hr.data||[],services=new Map((sr.data||[]).map(s=>[s.name,Number(s.duration_minutes)||60])),bookings=br.data||[],timeoffs=tr.data||[];
   const dates=[];for(let d=new Date(from+"T12:00:00");d<=new Date(to+"T12:00:00");d.setDate(d.getDate()+1))dates.push(localDate(d));
   const results=masters.map(master=>{let available=0,busy=0,count=0,cancelled=0,completed=0;dates.forEach(date=>{const weekday=new Date(date+"T12:00:00").getDay(),schedule=hours.find(x=>x.master_id===master.id&&Number(x.weekday)===weekday);if(!schedule||!schedule.is_working)return;const start=parseTime(schedule.start_time),end=parseTime(schedule.end_time);if(start==null||end==null||end<=start)return;let work=end-start;if(schedule.break_start&&schedule.break_end)work-=overlaps(start,end,parseTime(schedule.break_start),parseTime(schedule.break_end));timeoffs.filter(x=>x.master_id===master.id&&x.off_date===date).forEach(x=>{work-=x.start_time&&x.end_time?overlaps(start,end,parseTime(x.start_time),parseTime(x.end_time)):end-start});work=Math.max(0,work);available+=work;bookings.filter(b=>b.booking_date===date&&(b.master_id===master.id||(!b.master_id&&String(b.master||"").trim().toLowerCase()===master.name.trim().toLowerCase()))).forEach(b=>{if(b.status==="cancelled"){cancelled++;return}busy+=services.get(b.service)||60;count++;if(b.status==="completed")completed++})});const used=Math.min(available,busy);return{master,available,busy:used,free:Math.max(0,available-used),pct:available?Math.round(used/available*100):0,count,cancelled,completed}});
   const totalA=results.reduce((s,x)=>s+x.available,0),totalB=results.reduce((s,x)=>s+x.busy,0);
   $("analyticsUtilization").textContent=totalA?Math.round(totalB/totalA*100)+"%":"0%";$("analyticsBookedHours").textContent=fmtHours(totalB);$("analyticsFreeHours").textContent=fmtHours(Math.max(0,totalA-totalB));$("analyticsBookings").textContent=results.reduce((s,x)=>s+x.count,0);
   root.replaceChildren();if(!results.length){root.textContent="Активные мастера не найдены.";setMsg("Проверь список мастеров.");return}
   const wrap=document.createElement("div");wrap.style.cssText="overflow-x:auto;background:#fff;border:1px solid #eee3de;border-radius:14px";
   const table=document.createElement("table");table.style.cssText="width:100%;min-width:720px;border-collapse:collapse;font:13px 'DM Sans',sans-serif;text-align:left";
   const thead=document.createElement("thead"),head=document.createElement("tr");["Мастер","Загрузка","Занято","Свободно","Рабочее время","Записи","Отмены","Завершено"].forEach(v=>addCell(head,v,"th"));head.querySelectorAll("th").forEach(x=>x.style.cssText="padding:14px 12px;background:#faf5f2;color:#806f69;white-space:nowrap");thead.append(head);table.append(thead);
   const tbody=document.createElement("tbody");results.sort((a,b)=>b.pct-a.pct).forEach(x=>{const row=document.createElement("tr");[x.master.name,x.pct+"%",fmtHours(x.busy),fmtHours(x.free),fmtHours(x.available),String(x.count),String(x.cancelled),String(x.completed)].forEach(v=>addCell(row,v));row.querySelectorAll("td").forEach(td=>td.style.cssText="padding:14px 12px;border-top:1px solid #f0e8e4;white-space:nowrap;color:#493c38");row.children[1].style.fontWeight="700";tbody.append(row)});table.append(tbody);wrap.append(table);root.append(wrap);
   const note=document.createElement("p");note.className="analytics-day-note";note.textContent="Расчёт по рабочим графикам, перерывам, выходным и длительности услуг. Отменённые записи не занимают рабочее время.";root.append(note);setMsg("Период: "+from+" — "+to+". Данные обновлены.");
  }catch(err){root.textContent="Не удалось загрузить аналитику.";setMsg("Ошибка базы данных: "+(err.message||String(err)))}
 }
 $("analyticsPeriod").addEventListener("change",()=>{if($("analyticsPeriod").value!=="custom")setRange();load()});$("analyticsFrom").addEventListener("change",()=>{$("analyticsPeriod").value="custom";load()});$("analyticsTo").addEventListener("change",()=>{$("analyticsPeriod").value="custom";load()});$("refreshMasterAnalytics").addEventListener("click",load);setRange();window.loadMasterWorkloadAnalytics=load;
})();