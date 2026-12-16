const cfgUrl=window.DEZA_SUPABASE_URL, cfgKey=window.DEZA_SUPABASE_ANON_KEY;
const root=document.getElementById("loginMessage");
let db=null;
if(window.supabase&&cfgUrl&&cfgKey&&!cfgUrl.startsWith("PASTE_")&&!cfgKey.startsWith("PASTE_")) db=window.supabase.createClient(cfgUrl,cfgKey);
const loginPanel=document.getElementById("loginPanel"), dashboard=document.getElementById("dashboard"), logout=document.getElementById("logout");
function message(s){root.textContent=s}
async function loadBookings(){
 const box=document.getElementById("appointments");box.textContent="Загрузка...";
 const {data,error}=await db.from("deza_appointments").select("*").order("appointment_date",{ascending:true}).order("appointment_time",{ascending:true});
 if(error){box.textContent="Не удалось загрузить записи: "+error.message;return}
 const rows=data||[];
 document.getElementById("countAll").textContent=rows.length;
 for(const [key,status] of [["countPending","pending"],["countConfirmed","confirmed"],["countCancelled","cancelled"]]) document.getElementById(key).textContent=rows.filter(x=>x.status===status).length;
 if(!rows.length){box.textContent="Пока нет заявок.";return}
 box.innerHTML="";
 rows.forEach(a=>{
  const item=document.createElement("article");item.className="booking-item";
  const info=document.createElement("div"), title=document.createElement("h3"), phone=document.createElement("p"), details=document.createElement("p"), note=document.createElement("p"), status=document.createElement("p");
  title.textContent=a.customer_name+" · "+a.service;phone.textContent="Телефон: "+a.phone;
  details.textContent=new Date(a.appointment_date+"T00:00:00").toLocaleDateString("ru-RU")+" · "+String(a.appointment_time).slice(0,5);
  note.textContent=a.note?"Пожелания: "+a.note:"";
  status.className="status "+a.status;status.textContent=({pending:"Ожидает подтверждения",confirmed:"Подтверждена",cancelled:"Отменена"})[a.status];
  [title,phone,details,note,status].forEach(n=>info.appendChild(n));
  const actions=document.createElement("div");actions.className="booking-actions";
  [["Подтвердить","confirmed"],["Отменить","cancelled"],["Вернуть в ожидание","pending"]].forEach(([label,value])=>{const b=document.createElement("button");b.textContent=label;b.disabled=a.status===value;b.addEventListener("click",()=>changeStatus(a.id,value));actions.appendChild(b)});
  item.append(info,actions);box.appendChild(item);
 });
}
async function changeStatus(id,status){const {error}=await db.from("deza_appointments").update({status}).eq("id",id);if(error){alert("Ошибка: "+error.message);return}loadBookings()}
async function syncSession(){
 if(!db){message("Сначала укажи URL и anon key проекта Supabase в supabase-config.js.");return}
 const {data}=await db.auth.getSession();
 const session=data.session;
 if(!session){loginPanel.classList.remove("hidden");dashboard.classList.add("hidden");logout.classList.add("hidden");return}
 const {data:allowed,error}=await db.from("deza_admins").select("user_id").eq("user_id",session.user.id).maybeSingle();
 if(error||!allowed){await db.auth.signOut();message("У этого аккаунта нет прав администратора.");return}
 loginPanel.classList.add("hidden");dashboard.classList.remove("hidden");logout.classList.remove("hidden");loadBookings();
}
document.getElementById("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!db){message("Сначала настрой Supabase.");return}const f=new FormData(e.target);const {error}=await db.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});if(error){message(error.message);return}await syncSession()});
logout.addEventListener("click",async()=>{await db.auth.signOut();await syncSession()});
document.getElementById("refresh").addEventListener("click",loadBookings);
syncSession();
