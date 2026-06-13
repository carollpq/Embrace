"use server";

import { connect } from "@/utils/config/dbConfig";
import { SavedMessageModel } from "@/utils/models/SavedMessage";
import { verifyRequest } from "@/utils/auth/verifyRequest";

export type SavedMessageDto = {
    _id: string;
    messageId: string;
    content: string;
    savedAt: Date;
};

export async function getSavedMessages(): Promise<SavedMessageDto[]> {
    const session = await verifyRequest();
    if (!session) throw new Error("Unauthorized");

    await connect();

    const messages = await SavedMessageModel.find({ userId: session.id })
        .sort({ savedAt: -1 })
        .lean();

    return messages.map((m) => ({
        _id: String(m._id),
        messageId: m.messageId,
        content: m.content,
        savedAt: m.savedAt,
    }));
}
