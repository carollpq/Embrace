import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

const MIN_SECRET_LENGTH = 32;

const tokenPayloadSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  name: z.string(),
});

export type TokenPayload = z.infer<typeof tokenPayloadSchema>;

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
  return new TextEncoder().encode(secret);
}

export async function generateToken(payload: TokenPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("3h")
    .sign(getSecretKey());
}

export async function verifyToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ["HS256"] });
  return tokenPayloadSchema.parse(payload);
}
