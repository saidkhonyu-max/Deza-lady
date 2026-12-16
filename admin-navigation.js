(function(){
 const dashboard=document.getElementById("adminDashboard");
 if(!dashboard)return;
 const style=document.createElement("style");
 style.textContent=`
 .admin-section-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:22px 0 18px}
 .admin-section-nav button{min-height:62px;padding:12px 14px;border:1px solid #eadbd5;border-radius:14px;background:#fff;color:#493c38;text-align:left;font:700 13px "DM Sans",sans-serif;cursor:pointer;box-shadow:0 3px 12px #412b2408}
 .admin-section-nav button span{display:block;margin-top:4px;font:11px "DM Sans",sans-serif;color:#9a8580}
 .admin-section-nav button.active{background:#493c38;color:#fff;border-color:#493c38}
 .admin-section-nav button.active span{color:#f0deda}
 .admin-section-panel[hidden]{display:none!important}
 .admin-section-panel{display:grid;gap:16px;min-width:0}
 .admin-section-panel>.admin-editor-card,.admin-section-panel>#bookingScheduleAdmin{margin:0}
 @media(max-width:600px){.admin-section-nav{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.admin-section-nav button{min-height:58px;padding:10px;font-size:12px}}
 `;
 document.head.append(style);
 const stats=document.getElementById("adminStats");
 const schedule=document.getElementById("bookingScheduleAdmin");
 const editor=dashboard.querySelector(".admin-editor");
 const master=editor&&editor.children[0];
 const banner=editor&&editor.children[1];
 const accounts=dashboard.querySelector(".account-directory");
 const reviews=document.getElementById("adminReviews")?.closest(".admin-editor-card");
 const gifts=document.getElementById("adminGiftRequests")?.closest(".admin-editor-card");
 const bookings=document.getElementById("adminBookings");
 const bookingHeading=Array.from(dashboard.querySelectorAll(".admin-toolbar h2")).find(h=>h.textContent.trim()==="Заявки на запись")?.parentElement;
 const items=[
  ["overview","Обзор","Статистика", [stats]],
  ["bookings","Заявки","Записи клиентов",[bookingHeading,bookings]],
  ["masters","Мастера","Карточки и фото",[master]],
  ["schedule","График","Часы и выходные",[schedule]],
  ["database","База клиентов","Аккаунты и поиск",[accounts]],
  ["reviews","Отзывы","Проверка публикаций",[reviews]],
  ["gifts","Сертификаты","Запросы и выпуск",[gifts]],
  ["banner","Баннер","Главное изображение",[banner]]
 ];
 const nav=document.createElement("nav");nav.className="admin-section-nav";nav.setAttribute("aria-label","Разделы панели администратора");
 const panels=document.createElement("div");panels.className="admin-section-panels";
 items.forEach((item,index)=>{
  const [id,label,sub,nodes]=item;
  const panel=document.createElement("section");panel.className="admin-section-panel";panel.dataset.section=id;panel.hidden=index!==0;
  nodes.filter(Boolean).forEach(node=>panel.append(node));
  panels.append(panel);
  const button=document.createElement("button");button.type="button";button.innerHTML=label+"<span>"+sub+"</span>";button.className=index===0?"active":"";
  button.addEventListener("click",()=>{
   panels.querySelectorAll(".admin-section-panel").forEach(p=>p.hidden=p.dataset.section!==id);
   nav.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b===button));
  });
  nav.append(button);
 });
 if(editor)editor.remove();
 if(bookingHeading&&bookings&&bookings.parentElement!==panels){} 
 const anchor=dashboard.querySelector(".admin-toolbar");
 if(!anchor){console.error("Admin navigation anchor not found");return;}
 anchor.insertAdjacentElement("afterend",nav);
 nav.insertAdjacentElement("afterend",panels);
})();
