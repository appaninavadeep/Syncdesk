export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed. Use GET." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({
      product: "SyncDesk",
      version: "1.0.0-dev",
      source: "fallback",
      platforms: [
        {
          platform: "windows",
          version: "1.0.0-dev",
          format: "Electron Source / Setup",
          status: "available-in-repo",
          download_url: "https://github.com/appaninavadeep/Syncdesk",
          notes: "Windows Desktop client (run via source or packaged installer)."
        },
        {
          platform: "android",
          version: "1.0.0-dev",
          format: "Kotlin Compose Project",
          status: "available-in-repo",
          download_url: "https://github.com/appaninavadeep/Syncdesk",
          notes: "Android companion app (build APK in Android Studio)."
        }
      ]
    });
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/app_releases?select=platform,version,format,status,download_url,notes&is_latest=eq.true&order=id.asc`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Supabase error (${response.status})`);
    }

    const platforms = await response.json();
    return res.status(200).json({
      product: "SyncDesk",
      version: platforms[0]?.version || "1.0.0-dev",
      source: "supabase",
      platforms
    });
  } catch (err) {
    return res.status(502).json({ error: err.message || "Failed to load releases." });
  }
}
