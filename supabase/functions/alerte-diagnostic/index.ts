import { createClient } from "npm:@supabase/supabase-js@2";

// Envoie une alerte e-mail pour une nouvelle ligne de public.diagnostics.
// L'appel ne contient que l'identifiant. Chaque ligne ne déclenche qu'un seul e-mail.
const DEST = "sebastien.chami@blackbygreen.fr";
const PIL = ["Supervision", "Contrôle", "Organisation", "Performance", "Évolution"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const rep = (status: number, msg: string) => new Response(JSON.stringify({ msg }), { status, headers: { "Content-Type": "application/json" } });
const net = (v: unknown, max = 200) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max) || "non renseigné";

Deno.serve(async (req) => {
  if (req.method !== "POST") return rep(405, "POST attendu");
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id !== "string" || !UUID.test(id)) return rep(400, "identifiant invalide");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) { console.error("RESEND_API_KEY absente"); return rep(500, "configuration incomplète"); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: d, error } = await db.from("diagnostics")
    .update({ alerte_envoyee_le: new Date().toISOString() })
    .eq("id", id).is("alerte_envoyee_le", null).select().maybeSingle();
  if (error) { console.error("lecture", error.message); return rep(500, "erreur base"); }
  if (!d) return rep(200, "rien à envoyer");

  const sc = Array.isArray(d.scores) ? d.scores.map(Number) : [];
  const piliers = PIL.map((n, i) => `- ${n} : ${Number.isFinite(sc[i]) ? sc[i] : "?"}/6`).join("\n");
  const text = `Nouveau diagnostic IA

Prénom : ${net(d.prenom)}
Entreprise : ${net(d.entreprise)}
Fonction : ${net(d.fonction)}
Taille : ${net(d.taille)}
E-mail : ${net(d.email)}
Téléphone : ${net(d.telephone)}

Note : ${d.note}/100 (${net(d.niveau)})
Agents IA autonomes : ${net(d.agents)}
Usages : ${net(Array.isArray(d.usages) ? d.usages.join(", ") : "", 400)}
Préoccupation : ${net(d.preoccupation)}

Situation décrite
${net(d.situation, 800)}

Piliers
${piliers}

Reçu le ${new Date(d.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}`;

  let statut = 0, detail = "";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `diagnostic-${id}` },
      body: JSON.stringify({
        from: "Diagnostic IA <onboarding@resend.dev>", to: [DEST],
        subject: `Nouveau diagnostic : ${net(d.entreprise, 60)}, ${d.note}/100`, text,
        ...(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(d.email) ? { reply_to: d.email } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
    statut = r.status;
    if (r.ok) return rep(200, "alerte envoyée");
    detail = (await r.text()).slice(0, 300);
  } catch (e) { detail = String(e); }
  console.error("Resend", statut, detail);
  await db.from("diagnostics").update({ alerte_envoyee_le: null }).eq("id", id);
  return rep(502, "envoi refusé");
});
