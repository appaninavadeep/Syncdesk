const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }
  }

  const fullName = String(body?.fullName ?? "").trim();
  const email = String(body?.email ?? "").trim();
  const subject = String(body?.subject ?? "").trim();
  const message = String(body?.message ?? "").trim();

  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({ error: "Full name must be between 2 and 100 characters." });
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    return res.status(400).json({ error: "Please provide a valid email address." });
  }
  if (subject.length < 3 || subject.length > 150) {
    return res.status(400).json({ error: "Subject must be between 3 and 150 characters." });
  }
  if (message.length < 10 || message.length > 2000) {
    return res.status(400).json({ error: "Message must be between 10 and 2000 characters." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({
      error: "Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
    });
  }

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/contact_messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        full_name: fullName,
        email,
        subject,
        message
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: `Supabase error (${response.status}): ${errText}` });
    }

    const rows = await response.json();
    const saved = Array.isArray(rows) ? rows[0] : rows;

    return res.status(201).json({
      message: "Contact message received.",
      data: {
        id: saved?.id ?? null,
        createdAt: saved?.created_at ?? new Date().toISOString()
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to connect to Supabase." });
  }
}
