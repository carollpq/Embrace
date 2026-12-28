import "server-only";

import { headers } from "next/headers";
import { connect } from "@/utils/config/dbConfig";
import { RateLimitModel } from "@/utils/models/RateLimit";

export type RateLimitRule = { key: string; limit: number; windowMs: number };

const MINUTE = 60_000;

export async function getClientIp(): Promise<string> {
  const headerStore = await headers();
  return (
    headerStore.get("x-real-ip") ??
    headerStore.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

export async function isRateLimited(rules: RateLimitRule[]): Promise<boolean> {
  await connect();

  const now = Date.now();
  const results = await Promise.all(
    rules.map(async ({ key, limit, windowMs }) => {
      const bucket = Math.floor(now / windowMs);
      const entry = await RateLimitModel.findOneAndUpdate(
        { _id: `${key}:${bucket}` },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: false }
      );
      return entry.count > limit;
    })
  );

  return results.some(Boolean);
}

export function signInRules(ip: string, email: string): RateLimitRule[] {
  return [
    { key: `sign-in:ip:${ip}`, limit: 20, windowMs: 15 * MINUTE },
    { key: `sign-in:email:${email.toLowerCase()}`, limit: 10, windowMs: 15 * MINUTE },
  ];
}

export function signUpRules(ip: string): RateLimitRule[] {
  return [{ key: `sign-up:ip:${ip}`, limit: 10, windowMs: 60 * MINUTE }];
}

export function chatRules(userId: string): RateLimitRule[] {
  return [
    { key: `chat:minute:${userId}`, limit: 20, windowMs: MINUTE },
    { key: `chat:day:${userId}`, limit: 500, windowMs: 24 * 60 * MINUTE },
  ];
}
