export function createSupabaseStore({ url, apiKey }) {
  if (!url || !apiKey) return null;
  const baseUrl = url.replace(/\/$/, "");

  const headers = {
    "Content-Type": "application/json",
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`
  };

  return {
    async insertContact({ fullName, email, subject, message }) {
      const response = await fetch(`${baseUrl}/rest/v1/contact_messages`, {
        method: "POST",
        headers: {
          ...headers,
          Prefer: "return=minimal"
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
        throw new Error(`Supabase insert failed (${response.status}): ${errText}`);
      }

      return {
        id: null,
        createdAt: new Date().toISOString(),
        storage: "supabase"
      };
    },

    async listReleases() {
      const response = await fetch(
        `${baseUrl}/rest/v1/app_releases?select=platform,version,format,status,download_url,notes&is_latest=eq.true&order=id.asc`,
        { headers }
      );
      if (!response.ok) {
        throw new Error(`Supabase releases fetch failed (${response.status})`);
      }
      return response.json();
    }
  };
}
