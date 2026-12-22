// Which site the test scripts may use. They make and delete accounts, so they stay on this computer
// unless PRACTICE_SITE names the exact address of a practice copy. Never point it at the real one.
export function siteToTest(address = "http://localhost:3010") {
  const { origin, hostname } = new URL(address);
  if (!["localhost", "127.0.0.1"].includes(hostname) && origin !== process.env.PRACTICE_SITE) {
    throw new Error(`Local servers only. If ${origin} is a practice copy with made-up students, set PRACTICE_SITE=${origin}`);
  }
  return origin;
}
/** Needed where the server has TEACHER_INVITE_CODE set, which is every production build. */
export const inviteCode = process.env.TEACHER_INVITE_CODE || undefined;
