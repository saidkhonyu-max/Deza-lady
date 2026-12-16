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
document.getElementById("bookingForm").addEventListener("submit",e=>{
 e.preventDefault();
 const data=Object.fromEntries(new FormData(e.target).entries());
 const text=`Заявка DEZA LADY%0AИмя: ${encodeURIComponent(data.name)}%0AТелефон: ${encodeURIComponent(data.phone)}%0AУслуга: ${encodeURIComponent(data.service)}%0AДата: ${encodeURIComponent(data.date)}%0AВремя: ${encodeURIComponent(data.time)}%0AПожелания: ${encodeURIComponent(data.note||"нет")}`;
 document.getElementById("formMessage").textContent="Заявка подготовлена. Для реальной отправки подключите номер WhatsApp/Telegram администратора.";
 // Demo behavior: create a WhatsApp draft only after the salon's real number is configured.
 const adminPhone=""; 
 if(adminPhone){window.open(`https://wa.me/${adminPhone}?text=${text}`,"_blank");}
});
