const PLACEHOLDER_EMAILS = new Set([
  "your-admin-email@gmail.com",
  "admin@example.com",
]);

/**
 * Parses configured admin emails from ADMIN_EMAILS / ADMIN_EMAIL in .env.
 * Supports comma-separated values and normalizes to lowercase.
 */
export function getConfiguredAdminEmails() {
  const raw = [process.env.ADMIN_EMAILS, process.env.ADMIN_EMAIL]
    .filter(Boolean)
    .join(",");

  return Array.from(
    new Set(
      raw
        .split(/[,;\s]+/)
        .map((email) => email.replace(/^['"]|['"]$/g, "").trim().toLowerCase())
        .filter((email) => email && !PLACEHOLDER_EMAILS.has(email))
    )
  );
}

export function isAdminEmail(email) {
  if (!email || typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  const adminEmails = getConfiguredAdminEmails();
  return adminEmails.includes(normalized);
}
