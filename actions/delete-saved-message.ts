"use server";

import { connect } from "@/utils/config/dbConfig";
import { SavedMessageModel } from "@/utils/models/SavedMessage";
import { verifyRequest } from "@/utils/auth/verifyRequest";

type DeleteSavedMessageInput = {
    id: string;
};

export async function deleteSavedMessage({ id }: DeleteSavedMessageInput): Promise<void> {
    const session = await verifyRequest();
    if (!session) throw new Error("Unauthorized");

    if (!id) throw new Error("Missing id");

    await connect();

    const deleted = await SavedMessageModel.findOneAndDelete({
        _id: id,
        userId: session.id,
    });

    if (!deleted) throw new Error("Message not found or not authorized");
}
