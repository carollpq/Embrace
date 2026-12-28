import { cookies } from "next/headers";
import { verifyToken, type TokenPayload } from "@/utils/auth/jwt";

export async function verifyRequest(): Promise<TokenPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;
    if (!token) return null;

    return await verifyToken(token);
  } catch {
    return null;
  }
}
