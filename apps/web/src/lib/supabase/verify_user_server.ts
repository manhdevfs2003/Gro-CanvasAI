import { Session, User } from "@supabase/supabase-js";
import {
  createMockSession,
  createMockUser,
  isAuthBypassed,
} from "../dev-auth";
import { createClient } from "./server";

export async function verifyUserAuthenticated(): Promise<
  { user: User; session: Session } | undefined
> {
  if (isAuthBypassed()) {
    return {
      user: createMockUser(),
      session: createMockSession(),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!user || !session) {
    return undefined;
  }
  return { user, session };
}
