import { auth } from "@/auth";

const DEFAULT_ADMINS = "rdcahalane@gmail.com";

export function adminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? DEFAULT_ADMINS;
  return raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && adminEmails().includes(email.trim().toLowerCase());
}

/** Server-side boundary: true only for a signed-in session whose email is on the allowlist. */
export async function requireAdmin(): Promise<boolean> {
  try {
    const session = await auth();
    return isAdminEmail(session?.user?.email);
  } catch {
    return false;
  }
}
