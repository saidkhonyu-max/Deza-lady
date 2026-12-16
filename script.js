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
 const form=e.currentTarget, submit=form.querySelector('button[type="submit"]'), message=document.getElementById("formMessage");
 if(!bookingDb){message.textContent="Онлайн-запись пока не подключена. Администратор завершает настройку.";return;}
 const data=Object.fromEntries(new FormData(form).entries());
 const {data:{session}}=await bookingDb.auth.getSession();
 submit.disabled=true;submit.textContent="Отправка...";
 const {error}=await bookingDb.from("bookings").insert({
  customer_name:data.name.trim(), phone:data.phone.trim(), service:data.service,
  booking_date:data.date, booking_time:data.time, master:null, status:"pending", customer_id:session?.user?.id||null
 });
 submit.disabled=false;submit.textContent="Отправить заявку";
 if(error){message.textContent=error.code==="23505"?"Это время уже занято. Выбери другое.":"Не удалось отправить заявку. Попробуй позже.";return;}
 message.textContent="Заявка отправлена. Администратор свяжется с тобой для подтверждения.";
 form.reset();
});



// Editable salon content loaded from Supabase.
const contentDb = bookingDb;
const masterGrid = document.getElementById("masterGrid");
const salonBanner = document.getElementById("salonBanner");
const masterModal = document.getElementById("masterModal");
function closeMasterModal(){masterModal.hidden=true;document.body.classList.remove("modal-open")}
masterModal.querySelectorAll(".master-modal-close,.master-modal-backdrop").forEach(el=>el.addEventListener("click",closeMasterModal));
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMasterModal()});
function showMaster(master){
 document.getElementById("masterModalName").textContent=master.name||"Мастер DEZA LADY";
 document.getElementById("masterModalSpecialty").textContent=master.specialty||"";
 document.getElementById("masterModalDescription").textContent=master.description||"";
 const img=document.getElementById("masterModalImage");
 if(master.image){img.src=master.image;img.hidden=false}else{img.removeAttribute("src");img.hidden=true}
 masterModal.hidden=false;document.body.classList.add("modal-open");
}
function renderMasters(masters){
 masterGrid.replaceChildren();
 (masters||[]).forEach((master,i)=>{
  const card=document.createElement("button");card.type="button";card.className="master-card master-card-button";
  const photo=document.createElement("span");photo.className="master-photo";
  if(master.image)photo.style.backgroundImage='url("'+master.image.replace(/["\\]/g,"")+'")';else photo.classList.add("master-placeholder");
  const number=document.createElement("span");number.textContent=String(i+1).padStart(2,"0");photo.append(number);
  const name=document.createElement("strong");name.textContent=master.name||"Мастер";
  const specialty=document.createElement("small");specialty.textContent=master.specialty||"DEZA LADY";
  card.append(photo,name,specialty);card.addEventListener("click",()=>showMaster(master));masterGrid.append(card);
 });
 if(!masters||!masters.length){const note=document.createElement("p");note.className="price-note";note.textContent="Информация о мастерах скоро появится.";masterGrid.append(note)}
}
async function loadSalonContent(){
 if(!contentDb)return;
 const {data,error}=await contentDb.from("site_content").select("id,value").in("id",["masters","salon_banner"]);
 if(error){console.warn("Не удалось загрузить данные салона",error.message);return}
 const values=Object.fromEntries((data||[]).map(row=>[row.id,row.value]));
 renderMasters(values.masters||[]);
 const banner=values.salon_banner||{};
 if(banner.visible&&banner.image){const heroImage=document.querySelector(".hero-image");if(heroImage){heroImage.style.backgroundImage=`linear-gradient(90deg,rgba(250,247,244,.04),rgba(250,247,244,0)),url("${banner.image.replace(/["\\]/g,"")}")`;heroImage.classList.add("hero-image-managed")}}
}
loadSalonContent();


async function loadPublicReviews(){
 const root=document.getElementById("publicReviews");if(!root||!bookingDb)return;
 const {data,error}=await bookingDb.from("reviews").select("customer_name,rating,comment,created_at").eq("published",true).order("created_at",{ascending:false}).limit(6);
 if(error){root.innerHTML='<p class="price-note">Отзывы скоро появятся.</p>';return}
 root.replaceChildren();
 if(!data?.length){root.innerHTML='<p class="price-note">Пока нет опубликованных отзывов.</p>';return}
 data.forEach(r=>{const card=document.createElement("article");card.className="review-card";const stars=document.createElement("div");stars.className="review-stars";stars.textContent="★".repeat(Math.max(1,Math.min(5,Number(r.rating)||5)));const name=document.createElement("strong");name.textContent=r.customer_name||"Клиент DEZA LADY";const comment=document.createElement("p");comment.textContent=r.comment||"";card.append(stars,name,comment);root.append(card)})
}
loadPublicReviews();
