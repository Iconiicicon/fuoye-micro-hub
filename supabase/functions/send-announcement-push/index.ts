import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("VAPID_SUBJECT");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Supabase server configuration is incomplete." }, 500);
    }
    if (!publicKey || !privateKey || !subject) {
      return json({ error: "Phone notifications are not configured yet. Add the VAPID secrets to Supabase." }, 503);
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization) return json({ error: "Sign in is required." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user) return json({ error: "Your session could not be verified." }, 401);

    const { data: profile, error: profileError } = await userClient
      .from("fuoye_profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profileError || profile?.role !== "department_admin") {
      return json({ error: "Only a department administrator can send announcement alerts." }, 403);
    }

    const body = await request.json().catch(() => ({}));
    const announcementId = typeof body.announcementId === "string" ? body.announcementId : "";
    if (!announcementId) return json({ error: "An announcement ID is required." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: announcement, error: announcementError } = await admin
      .from("fuoye_announcements")
      .select("id,title,body,is_published,created_by")
      .eq("id", announcementId)
      .maybeSingle();

    if (announcementError) throw announcementError;
    if (!announcement || !announcement.is_published || announcement.created_by !== user.id) {
      return json({ error: "This published announcement could not be verified." }, 404);
    }

    const { data: subscriptions, error: subscriptionsError } = await admin
      .from("fuoye_push_subscriptions")
      .select("id,subscription,profile:fuoye_profiles!inner(role)")
      .eq("profile.role", "student");

    if (subscriptionsError) throw subscriptionsError;

    const results = await Promise.all((subscriptions || []).map(async (row) => {
      try {
        await webpush.sendNotification(
          row.subscription,
          JSON.stringify({
            title: announcement.title,
            body: String(announcement.body || '').slice(0, 180),
            url: "/?section=Announcements",
            tag: "fuoye-announcement-" + announcement.id,
          }),
          {
            TTL: 86400,
            urgency: "high",
            vapidDetails: { subject, publicKey, privateKey },
          },
        );
        return { id: row.id, kind: "sent" };
      } catch (error) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) return { id: row.id, kind: "gone" };
        return { id: row.id, kind: "failed" };
      }
    }));

    const goneIds = results.filter((item) => item.kind === "gone").map((item) => item.id);
    if (goneIds.length) {
      await admin.from("fuoye_push_subscriptions").delete().in("id", goneIds);
    }

    const sent = results.filter((item) => item.kind === "sent").length;
    const failed = results.filter((item) => item.kind === "failed").length;
    return json({ success: true, sent, failed, removedExpired: goneIds.length, subscribedStudents: results.length });
  } catch (error) {
    console.error("send-announcement-push failed:", error);
    return json({ error: error instanceof Error ? error.message : "Could not send phone notifications." }, 500);
  }
});
