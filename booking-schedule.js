(() => {
  const ready=window.supabase&&window.DEZA_SUPABASE_URL&&window.DEZA_SUPABASE_ANON_KEY;
  const db=ready?window.supabase.createClient(window.DEZA_SUPABASE_URL,window.DEZA_SUPABASE_ANON_KEY):null;
  const form=document.getElementById("bookingForm");
  if(!form)return;
  const service=form.querySelector('[name="service"]');
  const date=form.querySelector('[name="date"]');
  const master=form.querySelector('[name="master"]');
  const time=form.querySelector('[name="time"]');
  const message=document.getElementById("formMessage");
  const submit=form.querySelector('[type="submit"]');
  const today=new Date();
  const localToday=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
  date.min=localToday;
  const setMessage=text=>{if(message)message.textContent=text};
  function resetTimes(label="Сначала выбери услугу и дату"){
    time.replaceChildren(new Option(label,""));
    time.disabled=true;
  }
  async function loadSlots(){
    resetTimes("Загрузка свободного времени...");
    if(!db){resetTimes("Запись временно недоступна");setMessage("Не удалось подключиться к системе записи.");return}
    if(!service.value||!date.value){resetTimes();return}
    if(date.value<localToday){resetTimes("Выбери будущую дату");return}
    setMessage("");
    const {data,error}=await db.rpc("deza_available_slots",{p_date:date.value,p_service:service.value,p_master_id:master.value||null});
    if(error){resetTimes("Не удалось загрузить время");setMessage("Система расписания ещё не настроена. Администратору нужно выполнить SQL-настройку в Supabase.");console.error(error);return}
    time.replaceChildren(new Option(data?.length?"Выбери свободное время":"Свободного времени нет",""));
    (data||[]).forEach(slot=>{
      const hhmm=String(slot.slot_time).slice(0,5);
      const option=new Option(hhmm+" · "+slot.master_name,hhmm+"|"+slot.master_id);
      option.dataset.masterId=slot.master_id;
      option.dataset.masterName=slot.master_name;
      time.add(option);
    });
    time.disabled=!(data&&data.length);
  }
  async function loadMasters(){
    if(!db||!master)return;
    const {data,error}=await db.from("deza_booking_masters").select("id,name").eq("active",true).order("name");
    if(error){console.warn("Masters list unavailable",error);return}
    master.replaceChildren(new Option("Любой свободный мастер",""));
    (data||[]).forEach(m=>master.add(new Option(m.name,m.id)));
  }
  service.addEventListener("change",loadSlots);
  date.addEventListener("change",loadSlots);
  master?.addEventListener("change",loadSlots);
  loadMasters();
  resetTimes();
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!db){setMessage("Онлайн-запись временно недоступна.");return}
    const chosen=time.selectedOptions[0];
    if(!chosen||!chosen.dataset.masterId){setMessage("Сначала выбери свободное время.");return}
    const values=Object.fromEntries(new FormData(form).entries());
    submit.disabled=true;submit.textContent="Отправка...";
    try{
      const {data:{session}}=await db.auth.getSession();
      const {data:bookingId,error}=await db.rpc("deza_create_booking",{
        p_customer_name:String(values.name||"").trim(),
        p_phone:String(values.phone||"").trim(),
        p_service:values.service,
        p_date:values.date,
        p_time:chosen.value.split("|")[0],
        p_master_id:chosen.dataset.masterId,
        p_customer_note:[values.note||"", "Способ оплаты: "+(values.payment_method==="payme"?"Payme онлайн":"оплата в салоне")].filter(Boolean).join("\\n"),
        p_sms_consent:values.sms_consent==="yes"
      });
      if(error)throw error;
      try{const notice=await db.functions.invoke("notify-admin",{body:{booking_id:bookingId}});if(notice.error)console.warn("Telegram notification failed:",notice.error.message)}catch(err){console.warn("Telegram notification failed",err)}
      setMessage("Заявка отправлена! Мастер: "+chosen.dataset.masterName+". Администратор свяжется с тобой для подтверждения.");
      form.reset();date.min=localToday;resetTimes();await loadMasters();
    }catch(err){
      setMessage(err.message?.includes("занято")?"Это время только что заняли. Выбери другое.":"Не удалось отправить заявку: "+(err.message||"попробуй позже."));
      await loadSlots();
    }finally{submit.disabled=false;submit.textContent="Отправить заявку"}
  });
})();