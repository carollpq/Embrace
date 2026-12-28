"use server";

import { z } from "zod";
import { connect } from "@/utils/config/dbConfig";
import { SavedMessageModel } from "@/utils/models/SavedMessage";
import { verifyRequest } from "@/utils/auth/verifyRequest";

const saveMessageSchema = z.object({
    messageId: z.string().min(1).max(64),
    content: z.string().min(1).max(10_000),
});

type SaveMessageInput = z.infer<typeof saveMessageSchema>;

export async function saveMessage(input: SaveMessageInput): Promise<void> {
    const session = await verifyRequest();
    if (!session) throw new Error("Unauthorized");

    const parsed = saveMessageSchema.safeParse(input);
    if (!parsed.success) throw new Error("Invalid messageId or content");
    const { messageId, content } = parsed.data;

    await connect();

    const existing = await SavedMessageModel.findOne({
        messageId,
        userId: session.id,
        content,
    });
    if (existing) return;

    await SavedMessageModel.create({ messageId, userId: session.id, content });
}
