import { Resend } from "resend";
import { requireResendConfig } from "@/lib/env";

/**
 * Creates a server-only Resend client on demand.
 * Refuses execution in browser runtimes and requires RESEND_API_KEY + RESEND_FROM_EMAIL.
 */
export function getResendClient() {
  if (typeof window !== "undefined") {
    throw new Error("Resend client cannot be initialized in a browser context.");
  }

  const { apiKey, fromEmail, ownerEmail } = requireResendConfig();
  return {
    client: new Resend(apiKey),
    fromEmail,
    ownerEmail,
  };
}
