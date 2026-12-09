"use server";

import { signIn } from "@/lib/auth";

/** Google sign-in for client components (the header uses an inline server action). */
export async function signInWithGoogle(redirectTo?: string) {
  await signIn("google", redirectTo ? { redirectTo } : undefined);
}
