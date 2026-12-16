import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { booking_id } = await req.json();
    if (typeof booking_id !== "string" || !/^[0-9a-f-]{36}$/i.test(booking_id)) {
      return new Response(JSON.stringify({ error: "Invalid booking id" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
    const chatId = Deno.env.get("TELEGRAM_CHAT_ID")!;
    if (!serviceKey || !botToken || !chatId) throw new Error("Missing server secrets");

    const supabase = createClient(supabaseUrl, serviceKey);
    const recentLimit = new Date(Date.now() - 10 * 60 * 1000).toISOString();

    // Atomic claim: the same booking can trigger at most one notification.
    const { data: rows, error } = await supabase
      .from("bookings")
      .update({ admin_notified_at: new Date().toISOString() })
      .eq("id", booking_id)
      .eq("status", "pending")
      .is("admin_notified_at", null)
      .gte("created_at", recentLimit)
      .select("customer_name, phone, service, booking_date, booking_time");

    if (error) throw error;
    if (!rows?.length) {
      return new Response(JSON.stringify({ ok: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const b = rows[0];
    const safe = (value: unknown) => String(value ?? "—").replace(/[<>&]/g, "");
    const message = [
      "🆕 Новая заявка DEZA LADY",
      "",
      "Имя: " + safe(b.customer_name),
      "Телефон: " + safe(b.phone),
      "Услуга: " + safe(b.service),
      "Дата: " + safe(b.booking_date),
      "Время: " + safe(b.booking_time),
      "",
      "Откройте админ-панель для подтверждения.",
    ].join("\n");

    const telegram = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message }),
    });
    const result = await telegram.json();
    if (!telegram.ok || !result.ok) {
      await supabase.from("bookings").update({ admin_notified_at: null }).eq("id", booking_id);
      throw new Error("Telegram delivery failed");
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error(error);
    return new Response(JSON.stringify({ error: "Notification could not be sent" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
