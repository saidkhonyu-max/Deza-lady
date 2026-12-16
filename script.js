const services = [
 {name:"Маникюр",cat:"nails",label:"НОГТИ",duration:"45 мин",price:100000},
 {name:"Маникюр + покрытие",cat:"nails",label:"НОГТИ",duration:"1 ч 30 мин",price:180000},
 {name:"Педикюр",cat:"nails",label:"НОГТИ",duration:"1 ч",price:180000},
 {name:"Стрижка",cat:"hair",label:"ВОЛОСЫ",duration:"1 ч",price:120000},
 {name:"Укладка волос",cat:"hair",label:"ВОЛОСЫ",duration:"1 ч",price:150000},
 {name:"Окрашивание волос",cat:"hair",label:"ВОЛОСЫ",duration:"от 2 ч",price:350000},
 {name:"Коррекция бровей",cat:"face",label:"ЛИЦО И БРОВИ",duration:"30 мин",price:80000},
 {name:"Ламинирование ресниц",cat:"face",label:"ЛИЦО И БРОВИ",duration:"1 ч",price:180000},
 {name:"Макияж",cat:"face",label:"ЛИЦО И БРОВИ",duration:"1 ч 15 мин",price:250000},
 {name:"Чистка лица",cat:"face",label:"ЛИЦО И БРОВИ",duration:"1 ч 30 мин",price:250000}
];
const fmt = n => new Intl.NumberFormat("ru-RU").format(n) + " сум";
const list = document.getElementById("serviceList");
const select = document.getElementById("bookingService");
function renderServices(category="all"){
  list.innerHTML="";
  services.filter(s=>category==="all"||s.cat===category).forEach(s=>{
    const row=document.createElement("div"); row.className="service-row";
    row.innerHTML=`<div><span class="service-name">${s.name}</span><span class="service-category">${s.label}</span></div><span class="service-duration">${s.duration}</span><span class="service-price">${s.price===350000?"от ":""}${fmt(s.price)}</span>`;
    list.appendChild(row);
  });
}
renderServices();
services.forEach(s=>{const o=document.createElement("option");o.value=s.name;o.textContent=`${s.name} — ${s.price===350000?"от ":""}${fmt(s.price)}`;select.appendChild(o)});
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));btn.classList.add("active");renderServices(btn.dataset.category);
}));
document.querySelector(".menu-toggle").addEventListener("click",()=>document.querySelector(".nav").classList.toggle("open"));
document.querySelectorAll(".nav a").forEach(a=>a.addEventListener("click",()=>document.querySelector(".nav").classList.remove("open")));
const dateInput=document.getElementById("bookingDate");
const today=new Date();dateInput.min=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
const supabaseReady = window.supabase && window.DEZA_SUPABASE_URL && window.DEZA_SUPABASE_ANON_KEY && !window.DEZA_SUPABASE_URL.startsWith("PASTE_") && !window.DEZA_SUPABASE_ANON_KEY.startsWith("PASTE_");
const bookingDb = supabaseReady ? window.supabase.createClient(window.DEZA_SUPABASE_URL, window.DEZA_SUPABASE_ANON_KEY) : null;
document.getElementById("bookingForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const form=e.currentTarget;
 const submit=form.querySelector('button[type="submit"]');
 const message=document.getElementById("formMessage");
 if(!bookingDb){message.textContent="Онлайн-запись пока не подключена. Администратор должен завершить настройку базы данных.";return;}
 const data=Object.fromEntries(new FormData(form).entries());
 submit.disabled=true;submit.textContent="Отправка...";
 const {error}=await bookingDb.from("deza_appointments").insert({
  customer_name:data.name.trim(),phone:data.phone.trim(),service:data.service,
  appointment_date:data.date,appointment_time:data.time,note:(data.note||"").trim(),status:"pending"
 });
 submit.disabled=false;submit.innerHTML='Отправить заявку';
 if(error){
  if(error.code==="23505") message.textContent="Это время уже занято. Выбери другое время.";
  else message.textContent="Не удалось отправить заявку. Попробуй позже или свяжись с салоном.";
  return;
 }
 message.textContent="Заявка отправлена. Администратор свяжется с тобой для подтверждения.";
 form.reset();
 dateInput.min=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
});
