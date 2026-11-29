const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;

export async function verifyTurnstile(token?: string): Promise<boolean> {
  if (!TURNSTILE_SECRET_KEY) return true; // disabled
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `secret=${TURNSTILE_SECRET_KEY}&response=${token}`,
    });
    const data: any = await res.json();
    return !!data.success;
  } catch (err) {
    console.error("[Turnstile] verification failed", err);
    return false;
  }
}
