const SECRET = "probe-2f7a91";
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (url.searchParams.get("k") !== SECRET) return new Response("no", { status: 403 });
  const token = Deno.env.get("ADVBOX_API_TOKEN")!;
  const res = await fetch("https://app.advbox.com.br/api/v1/settings", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "Mozilla/5.0" },
  });
  const j = await res.json();
  const users = (j.users || []).map((u: any) => ({ id: u.id ?? u.user_id, name: u.name, email: u.email, keys: Object.keys(u).join(",") }));
  return new Response(JSON.stringify({ count: users.length, users, topKeys: Object.keys(j) }, null, 1), { headers: { "Content-Type": "application/json" } });
});
