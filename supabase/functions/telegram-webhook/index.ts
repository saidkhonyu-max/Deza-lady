const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-telegram-bot-api-secret-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type TelegramUpdate = {
  message?: {
    chat?: { id?: number };
    from?: { first_name?: string; username?: string };
    text?: string;
  };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  const expectedSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  const receivedSecret = req.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!expectedSecret || receivedSecret !== expectedSecret) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  try {
    const update = (await req.json()) as TelegramUpdate;
    const message = update.message;
    const chatId = message?.chat?.id;
    const command = message?.text?.trim().split(/\\s+/)[0];

    if (!chatId || !command) return new Response("ok", { headers: corsHeaders });

    if (command === "/start" || command === "/id") {
      const firstName = (message?.from?.first_name || "").replace(/[<>]/g, "");
      const text = [
        "DEZA LADY: бот активен ✓",
        firstName ? "Здравствуйте, " + firstName + "!" : "Здравствуйте!",
        "",
        "Ваш Telegram chat_id: " + chatId,
        "",
        "Для подключения уведомлений передайте этот ID администратору салона.",
      ].join("\n");

      const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
      if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN");

      const sent = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      const result = await sent.json();
      if (!sent.ok || !result.ok) throw new Error("Telegram sendMessage failed");
    }

    return new Response("ok", { headers: corsHeaders });
  } catch (error) {
    console.error("telegram-webhook error:", error);
    return new Response("Webhook error", { status: 500, headers: corsHeaders });
  }
});
