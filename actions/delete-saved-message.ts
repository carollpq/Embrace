"use server";

import { z } from "zod";
import { connect } from "@/utils/config/dbConfig";
import { SavedMessageModel } from "@/utils/models/SavedMessage";
import { verifyRequest } from "@/utils/auth/verifyRequest";

const deleteSavedMessageSchema = z.object({
    id: z.string().regex(/^[a-f\d]{24}$/i),
});

type DeleteSavedMessageInput = z.infer<typeof deleteSavedMessageSchema>;

export async function deleteSavedMessage(input: DeleteSavedMessageInput): Promise<void> {
    const session = await verifyRequest();
    if (!session) throw new Error("Unauthorized");

    const parsed = deleteSavedMessageSchema.safeParse(input);
    if (!parsed.success) throw new Error("Invalid id");
    const { id } = parsed.data;

    await connect();

    const deleted = await SavedMessageModel.findOneAndDelete({
        _id: id,
        userId: session.id,
    });

    if (!deleted) throw new Error("Message not found or not authorized");
}
