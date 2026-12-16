(() => {
 const ready=window.supabase&&window.DEZA_SUPABASE_URL&&window.DEZA_SUPABASE_ANON_KEY;
 const db=ready?window.supabase.createClient(window.DEZA_SUPABASE_URL,window.DEZA_SUPABASE_ANON_KEY):null;
 const $=id=>document.getElementById(id);
 const root=$("masterAnalyticsList");if(!root)return;
 const pad=n=>String(n).padStart(2,"0");
 const localDate=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
 const parseTime=v=>{if(!v)return null;const p=String(v).slice(0,5).split(":").map(Number);return p[0]*60+p[1]};
 const fmtHours=m=>(m/60).toLocaleString("ru-RU",{maximumFractionDigits:1})+" ч";
 const money=n=>Number(n||0).toLocaleString("ru-RU")+" сум";
 function setMsg(t){$("analyticsMessage").textContent=t}
 function datesFor(period){
  const now=new Date(),from=new Date(now),to=new Date(now);
  if(period==="today"){}
  else if(period==="week"){const day=(now.getDay()+6)%7;from.setDate(now.getDate()-day);to.setDate(from.getDate()+6)}
  else if(period==="month"){from.setDate(1);to.setMonth(now.getMonth()+1,0)}
  return [localDate(from),localDate(to)];
 }
 function setRange(){
  const period=$("analyticsPeriod").value;
  if(period==="custom")return;
  const [from,to]=datesFor(period);$("analyticsFrom").value=from;$("analyticsTo").value=to;
 }
 function overlaps(a,b,c,d){return Math.max(0,Math.min(b,d)-Math.max(a,c))}
 async function load(){
  if(!db){setMsg("Supabase не подключён.");return}
  root.textContent="Рассчитываем загруженность...";
  setMsg("");
  const from=$("analyticsFrom").value,to=$("analyticsTo").value;
  if(!from||!to||from>to){setMsg("Проверь даты периода.");root.textContent="Укажи корректный период.";return}
  try{
   const [mastersRes,hoursRes,servicesRes,bookingsRes,timeoffRes]=await Promise.all([
    db.from("deza_booking_masters").select("id,name").eq("active",true).order("name"),
    db.from("deza_master_working_hours").select("*"),
    db.from("deza_booking_services").select("name,duration_minutes").eq("active",true),
    db.from("bookings").select("*").gte("booking_date",from).lte("booking_date",to),
    db.from("deza_master_time_off").select("*").gte("off_date",from).lte("off_date",to)
   ]);
   for(const r of [mastersRes,hoursRes,servicesRes,bookingsRes,timeoffRes])if(r.error)throw r.error;
   const masters=mastersRes.data||[],hours=hoursRes.data||[],services=new Map((servicesRes.data||[]).map(s=>[s.name,Number(s.duration_minutes)||60]));
   const bookings=bookingsRes.data||[],timeoffs=timeoffRes.data||[];
   const start=new Date(from+"T12:00:00"),end=new Date(to+"T12:00:00");
   const dates=[];for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1))dates.push(localDate(d));
   const results=masters.map(master=>{
    let available=0,booked=0,bookingCount=0,cancelled=0,completed=0;
    const byDay=[];
    dates.forEach(date=>{
     const d=new Date(date+"T12:00:00"),weekday=d.getDay(),schedule=hours.find(x=>x.master_id===master.id&&Number(x.weekday)===weekday);
     if(!schedule||!schedule.is_working)return;
     const dayStart=parseTime(schedule.start_time),dayEnd=parseTime(schedule.end_time);
     if(dayStart==null||dayEnd==null||dayEnd<=dayStart)return;
     let work=dayEnd-dayStart;
     if(schedule.break_start&&schedule.break_end)work-=overlaps(dayStart,dayEnd,parseTime(schedule.break_start),parseTime(schedule.break_end));
     timeoffs.filter(x=>x.master_id===master.id&&x.off_date===date).forEach(x=>{
      work-=x.start_time&&x.end_time?overlaps(dayStart,dayEnd,parseTime(x.start_time),parseTime(x.end_time)):dayEnd-dayStart;
     });
     work=Math.max(0,work);available+=work;
     const dayBookings=bookings.filter(b=>b.master_id===master.id&&b.booking_date===date);
     let dayBusy=0;
     dayBookings.forEach(b=>{
      if(b.status==="cancelled"){cancelled++;return}
      const duration=services.get(b.service)||60;
      dayBusy+=duration;bookingCount++;
      if(b.status==="completed")completed++;
     });
     booked+=Math.min(work,dayBusy);
     byDay.push({date,available:work,busy:Math.min(work,dayBusy)});
    });
    const busy=Math.min(available,booked),free=Math.max(0,available-busy),pct=available?Math.min(100,Math.round(busy/available*100)):0;
    return {master,available,busy,free,pct,bookingCount,cancelled,completed,byDay};
   });
   const totalAvailable=results.reduce((s,x)=>s+x.available,0),totalBusy=results.reduce((s,x)=>s+x.busy,0),totalBookings=results.reduce((s,x)=>s+x.bookingCount,0);
   $("analyticsUtilization").textContent=totalAvailable?Math.round(totalBusy/totalAvailable*100)+"%":"—";
   $("analyticsBookedHours").textContent=fmtHours(totalBusy);
   $("analyticsFreeHours").textContent=fmtHours(Math.max(0,totalAvailable-totalBusy));
   $("analyticsBookings").textContent=totalBookings;
   root.replaceChildren();
   if(!results.length){root.textContent="Активные мастера не найдены.";return}
   results.sort((a,b)=>b.pct-a.pct);
   results.forEach(x=>{
    const card=document.createElement("article");card.className="master-analytics-card";
    const head=document.createElement("div");head.className="master-analytics-head";
    const name=document.createElement("strong");name.textContent=x.master.name;
    const percent=document.createElement("b");percent.textContent=x.available?x.pct+"% загрузки":"Нет рабочего графика";
    head.append(name,percent);
    const meter=document.createElement("div");meter.className="analytics-meter";const fill=document.createElement("span");fill.style.width=x.pct+"%";meter.append(fill);
    const metrics=document.createElement("div");metrics.className="master-analytics-metrics";
    [["Занято",fmtHours(x.busy)],["Свободно",fmtHours(x.free)],["Записи",x.bookingCount],["Отмены",x.cancelled]].forEach(([label,value])=>{const box=document.createElement("div"),small=document.createElement("small"),strong=document.createElement("b");small.textContent=label;strong.textContent=value;box.append(small,strong);metrics.append(box)});
    const note=document.createElement("p");note.className="analytics-day-note";note.textContent="Рабочее время: "+fmtHours(x.available)+" · Завершённых: "+x.completed+" · Учтены неотменённые записи. Длительность берётся из настроек услуг.";
    card.append(head,meter,metrics,note);root.append(card);
   });
   setMsg("Обновлено: "+from+" — "+to+". Загрузка рассчитана по графикам, перерывам, длительности услуг и исключениям.");
  }catch(err){root.textContent="Не удалось загрузить аналитику.";setMsg("Ошибка: "+err.message)}
 }
 $("analyticsPeriod").addEventListener("change",()=>{if($("analyticsPeriod").value!=="custom")setRange();load()});
 $("analyticsFrom").addEventListener("change",()=>{$("analyticsPeriod").value="custom";load()});
 $("analyticsTo").addEventListener("change",()=>{$("analyticsPeriod").value="custom";load()});
 $("refreshMasterAnalytics").addEventListener("click",load);
 setRange();
 window.loadMasterWorkloadAnalytics=load;
})();