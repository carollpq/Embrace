import { NextResponse } from "next/server";
import { verifyRequest } from "@/utils/auth/verifyRequest";

export async function GET() {
  const user = await verifyRequest();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
