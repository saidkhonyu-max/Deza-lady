import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const tashkentDate = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const toAppointmentMs = (date: string, time: string) =>
  new Date(`${date}T${String(time).slice(0, 8)}+05:00`).getTime();

const normalizeUzPhone = (value: string) => {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9) digits = "998" + digits;
  return /^998\d{9}$/.test(digits) ? digits : null;
};

async function getEskizToken(email: string, password: string) {
  const body = new FormData();
  body.set("email", email);
  body.set("password", password);
  const response = await fetch("https://notify.eskiz.uz/api/auth/login", {
    method: "POST",
    body,
  });
  const result = await response.json();
  const token = result?.data?.token;
  if (!response.ok || !token) throw new Error("Eskiz authentication failed");
  return token as string;
}

async function sendEskizSms(token: string, from: string, phone: string, message: string) {
  const body = new FormData();
  body.set("mobile_phone", phone);
  body.set("message", message);
  body.set("from", from);
  const response = await fetch("https://notify.eskiz.uz/api/message/sms/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  const result = await response.json();
  if (!response.ok || result?.status === "error" || result?.error) {
    throw new Error("Eskiz rejected the SMS request");
  }
  return result;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expectedSecret = Deno.env.get("CRON_SECRET");
  if (!expectedSecret || req.headers.get("x-cron-secret") !== expectedSecret) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const eskizEmail = Deno.env.get("ESKIZ_EMAIL");
    const eskizPassword = Deno.env.get("ESKIZ_PASSWORD");
    const eskizFrom = Deno.env.get("ESKIZ_FROM") || "4546";

    if (!supabaseUrl || !serviceKey || !eskizEmail || !eskizPassword) {
      throw new Error("Missing server configuration");
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const today = tashkentDate();
    const tomorrow = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

    const { data: bookings, error } = await supabase
      .from("bookings")
      .select("id,customer_name,phone,service,booking_date,booking_time,sms_24h_sent_at,sms_2h_sent_at")
      .eq("status", "confirmed")
      .eq("sms_consent", true)
      .gte("booking_date", today)
      .lte("booking_date", tomorrow)
      .order("booking_date")
      .order("booking_time");

    if (error) throw error;
    const now = Date.now();
    const due: Array<{ booking: any; kind: "24h" | "2h"; column: "sms_24h_sent_at" | "sms_2h_sent_at" }> = [];

    for (const booking of bookings || []) {
      const appointmentMs = toAppointmentMs(booking.booking_date, booking.booking_time);
      const remaining = appointmentMs - now;
      if (!Number.isFinite(appointmentMs) || remaining <= 0) continue;

      if (!booking.sms_24h_sent_at && remaining <= 24.25 * 3600000 && remaining > 23.75 * 3600000) {
        due.push({ booking, kind: "24h", column: "sms_24h_sent_at" });
      } else if (!booking.sms_2h_sent_at && remaining <= 2.25 * 3600000 && remaining > 1.75 * 3600000) {
        due.push({ booking, kind: "2h", column: "sms_2h_sent_at" });
      }
    }

    if (!due.length) return json({ ok: true, sent: 0, checked: bookings?.length || 0 });

    const token = await getEskizToken(eskizEmail, eskizPassword);
    let sent = 0;
    let skipped = 0;

    for (const item of due) {
      const { booking, kind, column } = item;
      const { data: claimed, error: claimError } = await supabase
        .from("bookings")
        .update({ [column]: new Date().toISOString(), sms_last_error: null })
        .eq("id", booking.id)
        .eq("status", "confirmed")
        .eq("sms_consent", true)
        .is(column, null)
        .select("id");

      if (claimError) throw claimError;
      if (!claimed?.length) {
        skipped++;
        continue;
      }

      const phone = normalizeUzPhone(booking.phone);
      if (!phone) {
        await supabase.from("bookings").update({
          [column]: null,
          sms_last_error: "Неверный формат номера телефона",
        }).eq("id", booking.id);
        skipped++;
        continue;
      }

      const time = String(booking.booking_time).slice(0, 5);
      const lead = kind === "24h" ? "Завтра" : "Скоро";
      const message = `DEZA LADY: ${lead} у вас запись на ${booking.booking_date} в ${time}. Услуга: ${booking.service}. Если планы изменились, свяжитесь с салоном.`;

      try {
        await sendEskizSms(token, eskizFrom, phone, message);
        sent++;
      } catch (sendError) {
        // A provider/network timeout can have an unknown delivery outcome.
        // Keep the claim to avoid accidentally sending the same SMS twice.
        await supabase.from("bookings").update({
          sms_last_error: String(sendError).slice(0, 500),
        }).eq("id", booking.id);
        console.error("SMS provider request failed for booking", booking.id);
      }
    }

    return json({ ok: true, sent, skipped, checked: bookings?.length || 0 });
  } catch (error) {
    console.error("send-sms-reminders failed:", error);
    return json({ error: "Reminder job failed" }, 500);
  }
});
