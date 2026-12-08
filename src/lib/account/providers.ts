/**
 * Email magic link is the sign-in method.
 * Set `google` to true after the Google provider is enabled in Supabase,
 * then the account dialog offers it through `signInWithProvider`.
 */
export const authProviders = {
  magicLink: true,
  google: false
} as const;

export type OAuthProviderName = 'google';
