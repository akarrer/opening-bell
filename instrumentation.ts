/** Refuse to start in production without the encryption key, instead of failing on each request. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { runtime } = await import("@/lib/server/runtime");
    await runtime();
  }
}
