const ready=window.supabase&&window.DEZA_SUPABASE_URL&&window.DEZA_SUPABASE_ANON_KEY;const db=ready?window.supabase.createClient(window.DEZA_SUPABASE_URL,window.DEZA_SUPABASE_ANON_KEY):null;const adminId="fd0ade73-3c0e-4651-8172-8adc698b4b94";const login=document.getElementById("adminLogin"),dashboard=document.getElementById("adminDashboard"),message=document.getElementById("adminMessage"),list=document.getElementById("adminBookings");let masters=[];let banner={visible:false,image:""};
function openDashboard(){login.hidden=true;dashboard.hidden=false;loadBookings();loadSiteEditor();loadAdminExtras();loadAdminAccounts();if(window.loadBookingScheduleAdmin)window.loadBookingScheduleAdmin();if(window.loadMasterWorkloadAnalytics)window.loadMasterWorkloadAnalytics()}
async function loadBookings(){
 if(!db){list.textContent="Supabase не подключён.";return}
 list.textContent="Загрузка заявок...";
 const {data,error}=await db.from("bookings").select("*").order("booking_date",{ascending:true}).order("booking_time",{ascending:true});
 if(error){list.textContent="Не удалось загрузить заявки: "+error.message;return}
 const {data:payments,error:paymentsError}=await db.from("payments").select("id,booking_id,amount,method,status,created_at").not("booking_id","is",null).eq("status","paid");
 if(paymentsError){list.textContent="Заявки загружены, но не удалось загрузить оплаты: "+paymentsError.message+" Проверьте SQL-миграцию оплат.";return}
 const paidByBooking=new Map((payments||[]).map(p=>[p.booking_id,p]));
 list.replaceChildren();
 if(!data.length){list.textContent="Заявок пока нет.";return}
 data.forEach(item=>{
  const card=document.createElement("article");card.className="admin-booking";
  const info=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("p"),status=document.createElement("span");
  title.textContent=item.customer_name+" · "+item.service;
  detail.textContent=item.phone+" · "+item.booking_date+" · "+String(item.booking_time).slice(0,5);
  status.className="admin-status";
  status.textContent=item.status==="confirmed"?"Подтверждена":item.status==="cancelled"?"Отменена":"Ожидает подтверждения";
  info.append(title,detail,status);card.append(info);
  const paid=paidByBooking.get(item.id);
  const paymentStatus=document.createElement("p");
  paymentStatus.className="admin-payment-status";
  paymentStatus.textContent=paid?"Оплачено в салоне через Payme Business · "+Number(paid.amount).toLocaleString("ru-RU")+" сум":"Оплата не отмечена";
  card.append(paymentStatus);
  if(!paid&&item.status!=="cancelled"){
   const payBtn=document.createElement("button");payBtn.className="button button-dark";payBtn.type="button";payBtn.textContent="Зафиксировать оплату Payme";
   payBtn.onclick=async()=>{
    const raw=window.prompt("Введи фактически полученную сумму в сумах. Сначала проверь успешный платёж в Payme Business.");
    if(raw===null)return;
    const amount=Number(raw.replace(/\\s/g,"").replace(",","."));
    if(!Number.isSafeInteger(amount)||amount<=0){message.textContent="Укажи корректную сумму в целых сумах.";return}
    if(!window.confirm("Подтверждаешь, что оплата "+amount.toLocaleString("ru-RU")+" сум действительно поступила в Payme Business?"))return;
    payBtn.disabled=true;
    const result=await db.from("payments").insert({
     user_id:item.customer_id||null,
     booking_id:item.id,
     amount,
     description:"Оплата записи DEZA LADY · "+item.service+" · "+item.booking_date,
     status:"paid",
     method:"payme_at_salon",
     provider_reference:"Проверено администратором в Payme Business"
    });
    if(result.error){message.textContent="Не удалось сохранить оплату: "+result.error.message;payBtn.disabled=false;return}
    message.textContent="Оплата сохранена в истории записи.";
    await loadBookings();await loadAdminExtras();
   };
   card.append(payBtn);
  }
  if(item.status!=="confirmed"){
   const btn=document.createElement("button");btn.className="button";btn.textContent="Подтвердить";btn.type="button";
   btn.onclick=async()=>{btn.disabled=true;const r=await db.from("bookings").update({status:"confirmed"}).eq("id",item.id);if(r.error){message.textContent=r.error.message;btn.disabled=false}else loadBookings()};
   card.append(btn);
  }
  if(item.status!=="cancelled"){
   const btn=document.createElement("button");btn.className="button";btn.textContent="Отменить";btn.type="button";
   btn.onclick=async()=>{btn.disabled=true;const r=await db.from("bookings").update({status:"cancelled"}).eq("id",item.id);if(r.error){message.textContent=r.error.message;btn.disabled=false}else loadBookings()};
   card.append(btn);
  }
  list.append(card);
 });
}
async function loadAdminExtras(){
 const stats=document.getElementById("adminStats");
 try{
  const {data:rows,error}=await db.from("bookings").select("status");
  if(error)throw error;
  document.getElementById("statBookings").textContent=rows.length;
  document.getElementById("statPending").textContent=rows.filter(x=>x.status==="pending").length;
  document.getElementById("statConfirmed").textContent=rows.filter(x=>x.status==="confirmed").length;
  const {data:paid}=await db.from("payments").select("amount").eq("status","paid");
  document.getElementById("statRevenue").textContent=(paid||[]).reduce((sum,x)=>sum+Number(x.amount||0),0).toLocaleString("ru-RU")+" сум";
 }catch(err){if(stats)stats.querySelectorAll("strong").forEach(x=>x.textContent="—");console.warn("Analytics unavailable",err.message)}
 const reviewRoot=document.getElementById("adminReviews");
 if(reviewRoot){
  const {data,error}=await db.from("reviews").select("*").eq("published",false).order("created_at",{ascending:false});
  reviewRoot.replaceChildren();
  if(error){reviewRoot.textContent="Не удалось загрузить отзывы: "+error.message}
  else if(!data?.length){reviewRoot.textContent="Новых отзывов нет."}
  else data.forEach(r=>{
   const row=document.createElement("div");row.className="admin-review-row";
   const info=document.createElement("div");const title=document.createElement("strong");title.textContent=(r.customer_name||"Клиент")+" · "+"★".repeat(r.rating);
   const body=document.createElement("p");body.textContent=r.comment;info.append(title,body);
   const approve=document.createElement("button");approve.className="button button-dark";approve.textContent="Опубликовать";
   approve.onclick=async()=>{approve.disabled=true;const result=await db.from("reviews").update({published:true}).eq("id",r.id);if(result.error){message.textContent=result.error.message;approve.disabled=false}else loadAdminExtras()};
   row.append(info,approve);reviewRoot.append(row);
  });
 }
 const giftRoot=document.getElementById("adminGiftRequests");
 if(giftRoot){
  const {data,error}=await db.from("gift_certificate_requests").select("*").order("created_at",{ascending:false});
  giftRoot.replaceChildren();
  if(error){giftRoot.textContent="Не удалось загрузить запросы: "+error.message}
  else if(!data?.length){giftRoot.textContent="Запросов пока нет."}
  else data.forEach(g=>{
   const row=document.createElement("div");row.className="admin-review-row";
   const info=document.createElement("div");const title=document.createElement("strong");title.textContent=Number(g.amount).toLocaleString("ru-RU")+" сум · "+g.recipient_name;
   const detail=document.createElement("p");detail.textContent=(g.note||"Без пожеланий")+" · "+g.status;info.append(title,detail);
   const issue=document.createElement("button");issue.className="button button-dark";issue.textContent="Выпустить сертификат";issue.disabled=g.status==="processed";issue.onclick=async()=>{issue.disabled=true;let code=null;for(let attempt=0;attempt<12;attempt++){const bytes=new Uint8Array(4);crypto.getRandomValues(bytes);const candidate="DL-"+String(bytes[0]%100).padStart(2,"0")+String.fromCharCode(65+bytes[2]%26)+String.fromCharCode(65+bytes[3]%26);const {data:existing}=await db.from("gift_certificates").select("code").eq("code",candidate).maybeSingle();if(!existing){code=candidate;break}}if(!code){message.textContent="Не удалось создать уникальный код. Повторите попытку.";issue.disabled=false;return}const created=await db.from("gift_certificates").insert({code,buyer_id:g.buyer_id,recipient_name:g.recipient_name,amount:g.amount,balance:g.amount,status:"active"});if(created.error){message.textContent=created.error.message;issue.disabled=false;return}await db.from("gift_certificate_requests").update({status:"processed"}).eq("id",g.id);message.textContent="Сертификат выпущен: "+code;loadAdminExtras()};const done=document.createElement("button");done.className="button";done.textContent="Отметить обработанным";
   done.disabled=g.status==="processed";
   done.onclick=async()=>{done.disabled=true;const result=await db.from("gift_certificate_requests").update({status:"processed"}).eq("id",g.id);if(result.error){message.textContent=result.error.message;done.disabled=false}else loadAdminExtras()};
   row.append(info,issue,done);giftRoot.append(row);
  });
 }
}
async function saveContent(id,value){const {error}=await db.from("site_content").upsert({id,value,updated_at:new Date().toISOString()},{onConflict:"id"});if(error)throw error}
async function uploadImage(file,folder){if(!file)return null;if(!file.type.startsWith("image/"))throw new Error("Выбери файл изображения.");if(file.size>12*1024*1024)throw new Error("Размер фото должен быть не больше 12 МБ.");const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path=folder+"/"+crypto.randomUUID()+"."+ext;const {error}=await db.storage.from("site-media").upload(path,file,{upsert:true,contentType:file.type});if(error)throw error;return db.storage.from("site-media").getPublicUrl(path).data.publicUrl}
function drawMasterEditors(){const root=document.getElementById("masterEditors");root.replaceChildren();masters.forEach((m,i)=>{const wrap=document.createElement("div");wrap.className="admin-master-edit";const heading=document.createElement("strong");heading.textContent="Мастер "+(i+1);wrap.append(heading);[["Имя","name"],["Специализация","specialty"],["Описание","description"]].forEach(([label,key])=>{const l=document.createElement("label");l.className="admin-field";l.textContent=label;const input=key==="description"?document.createElement("textarea"):document.createElement("input");input.value=m[key]||"";input.addEventListener("input",()=>m[key]=input.value);l.append(input);wrap.append(l)});const photo=document.createElement("label");photo.className="admin-field";photo.textContent="Фото мастера";const file=document.createElement("input");file.type="file";file.accept="image/*";file.addEventListener("change",()=>m._file=file.files[0]||null);photo.append(file);wrap.append(photo);if(m.image){const preview=document.createElement("img");preview.src=m.image;preview.alt="Фото мастера";preview.style="width:100px;height:100px;object-fit:cover;border-radius:12px";wrap.append(preview)}const remove=document.createElement("button");remove.type="button";remove.className="button";remove.textContent="Удалить мастера";remove.addEventListener("click",()=>{masters.splice(i,1);drawMasterEditors()});wrap.append(remove);root.append(wrap)})}
async function loadSiteEditor(){const {data,error}=await db.from("site_content").select("id,value").in("id",["masters","salon_banner"]);if(error){document.getElementById("mastersMessage").textContent="Не удалось загрузить настройки: "+error.message;return}const values=Object.fromEntries((data||[]).map(r=>[r.id,r.value]));masters=Array.isArray(values.masters)?values.masters:[];banner=values.salon_banner||{visible:false,image:""};drawMasterEditors();document.getElementById("bannerVisible").checked=!!banner.visible;if(banner.image){const img=document.getElementById("bannerPreview");img.src=banner.image;img.hidden=false}}
document.getElementById("addMaster").addEventListener("click",()=>{masters.push({name:"",specialty:"",description:"",image:""});drawMasterEditors()});
document.getElementById("saveMasters").addEventListener("click",async e=>{const btn=e.currentTarget,msg=document.getElementById("mastersMessage");btn.disabled=true;msg.textContent="Сохранение...";try{for(const m of masters){if(m._file){m.image=await uploadImage(m._file,"masters");delete m._file}}await saveContent("masters",masters);msg.textContent="Список мастеров сохранён.";if(window.loadBookingScheduleAdmin)await window.loadBookingScheduleAdmin()}catch(err){msg.textContent="Ошибка: "+err.message}finally{btn.disabled=false}});
document.getElementById("bannerFile").addEventListener("change",e=>{const file=e.target.files[0];if(file){const img=document.getElementById("bannerPreview");img.src=URL.createObjectURL(file);img.hidden=false;document.getElementById("bannerVisible").checked=true}});
document.getElementById("saveBanner").addEventListener("click",async e=>{const btn=e.currentTarget,msg=document.getElementById("bannerMessage");btn.disabled=true;msg.textContent="Сохранение...";try{const file=document.getElementById("bannerFile").files[0];if(file)banner.image=await uploadImage(file,"banner");banner.visible=document.getElementById("bannerVisible").checked;if(banner.visible&&!banner.image)throw new Error("Сначала выбери фотографию салона.");await saveContent("salon_banner",banner);msg.textContent="Настройки баннера сохранены."}catch(err){msg.textContent="Ошибка: "+err.message}finally{btn.disabled=false}});
login.addEventListener("submit",async e=>{e.preventDefault();if(!db){message.textContent="Supabase не подключён.";return}const v=Object.fromEntries(new FormData(login).entries()),{data,error}=await db.auth.signInWithPassword({email:v.email,password:v.password});if(error){message.textContent="Не удалось войти. Проверьте email и пароль.";return}if(data.user.id!==adminId){await db.auth.signOut();message.textContent="У этой учётной записи нет прав администратора.";return}message.textContent="";openDashboard()});
document.getElementById("adminRefresh").addEventListener("click",loadBookings);document.getElementById("adminLogout").addEventListener("click",async()=>{await db.auth.signOut();dashboard.hidden=true;login.hidden=false;login.reset();message.textContent="Вы вышли из панели администратора."});
if(db)db.auth.getSession().then(({data})=>{if(data.session&&data.session.user.id===adminId)openDashboard()});

let adminAccounts=[];
async function loadAdminAccounts(){
 const root=document.getElementById("adminAccounts");if(!root)return;
 root.textContent="Загрузка аккаунтов...";
 const {data,error}=await db.from("profiles").select("id,email,full_name,phone,avatar_url,created_at").order("created_at",{ascending:false});
 if(error){root.textContent="Не удалось загрузить базу аккаунтов: "+error.message;return}
 adminAccounts=data||[];renderAdminAccounts();
}
function renderAdminAccounts(){
 const root=document.getElementById("adminAccounts");if(!root)return;
 const query=(document.getElementById("accountSearch")?.value||"").trim().toLowerCase();
 const rows=adminAccounts.filter(x=>[x.full_name,x.email,x.phone,x.id].some(v=>String(v||"").toLowerCase().includes(query)));
 root.replaceChildren();
 if(!rows.length){root.textContent=query?"Ничего не найдено.":"Пока нет зарегистрированных профилей.";return}
 rows.forEach(x=>{
  const card=document.createElement("article");card.className="admin-account-row";
  const img=document.createElement("img");img.className="admin-account-avatar";img.alt="Фото клиента";if(x.avatar_url)img.src=x.avatar_url;else img.src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' rx='40' fill='%23f1e5e0'/%3E%3Ctext x='40' y='49' font-size='30' text-anchor='middle' fill='%23a97973'%3E%E2%80%A2%3C/text%3E%3C/svg%3E";
  const info=document.createElement("div");info.className="admin-account-info";
  const name=document.createElement("strong");name.textContent=x.full_name||"Без имени";
  const contact=document.createElement("p");contact.textContent=[x.email||"Email не указан",x.phone||"Телефон не указан"].join(" · ");
  const id=document.createElement("p");id.className="admin-account-id";id.textContent="ID: "+x.id;
  const date=document.createElement("p");date.textContent=x.created_at?"Регистрация: "+new Date(x.created_at).toLocaleDateString("ru-RU"):"Дата регистрации не указана";
  const copy=document.createElement("button");copy.type="button";copy.className="button";copy.textContent="Копировать ID";copy.onclick=async()=>{try{await navigator.clipboard.writeText(x.id);copy.textContent="Скопировано"}catch(_){copy.textContent=x.id}};
  info.append(name,contact,id,date,copy);card.append(img,info);root.append(card);
 });
}
document.getElementById("accountSearch")?.addEventListener("input",renderAdminAccounts);
document.getElementById("accountsRefresh")?.addEventListener("click",loadAdminAccounts);
