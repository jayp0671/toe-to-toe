/** Plain words for Supabase sign-in errors; its own messages can name internals. */
export function authError(error: {
  code?: string | undefined;
  status?: number | undefined;
}): string {
  if (error.status === 429) return 'Too many tries. Wait a minute, then try again.';
  if (error.code === 'otp_expired')
    return 'That code is wrong or has expired. Check it, or send a new one.';
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed')
    return "That email address doesn't look right.";
  return 'Could not sign in. Check your connection and try again.';
}
