import mongoose, { Schema, Document } from "mongoose";

export type AccountProvider = "credentials" | "google";

export interface Account extends Document {
  userId: mongoose.Types.ObjectId;
  provider: AccountProvider;
  providerAccountId: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: Date;
  createdAt: Date;
}

const AccountSchema = new Schema<Account>({
  userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
  provider: { type: String, enum: ["credentials", "google"], required: true },
  providerAccountId: { type: String, required: true },
  accessToken: { type: String },
  refreshToken: { type: String },
  expiresAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

AccountSchema.index({ provider: 1, providerAccountId: 1 }, { unique: true });

const AccountModel =
  mongoose.models.Account || mongoose.model<Account>("Account", AccountSchema);

export { AccountModel };
