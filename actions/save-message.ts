"use server";

import { connect } from "@/utils/config/dbConfig";
import { SavedMessageModel } from "@/utils/models/SavedMessage";
import { verifyRequest } from "@/utils/auth/verifyRequest";

type SaveMessageInput = {
    messageId: string;
    content: string;
};

export async function saveMessage({ messageId, content }: SaveMessageInput): Promise<void> {
    const session = await verifyRequest();
    if (!session) throw new Error("Unauthorized");

    if (!messageId || !content) throw new Error("Missing messageId or content");

    await connect();

    const existing = await SavedMessageModel.findOne({
        messageId,
        userId: session.id,
        content,
    });
    if (existing) return;

    await SavedMessageModel.create({ messageId, userId: session.id, content });
}
