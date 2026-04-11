import { Session, User } from "@supabase/supabase-js";

export const MOCK_USER_ID = "00000000-0000-0000-0000-000000000000";
export const MOCK_USER_EMAIL = "mock@example.com";

export function isAuthBypassed() {
  return process.env.NEXT_PUBLIC_MOCK_USER === "true";
}

export function createMockUser(): User {
  return {
    id: MOCK_USER_ID,
    email: MOCK_USER_EMAIL,
    aud: "authenticated",
    role: "authenticated",
    created_at: new Date(0).toISOString(),
    app_metadata: {
      provider: "email",
      providers: ["email"],
    },
    user_metadata: {},
  } as User;
}

export function createMockSession(): Session {
  return {
    access_token: "dev-bypass-access-token",
    refresh_token: "dev-bypass-refresh-token",
    expires_in: 60 * 60 * 24 * 365,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
    token_type: "bearer",
    user: createMockUser(),
  } as Session;
}
