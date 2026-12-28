import mongoose, { Schema } from "mongoose";

export interface RateLimit {
  _id: string;
  count: number;
  expiresAt: Date;
}

const RateLimitSchema = new Schema<RateLimit>({
  _id: { type: String, required: true },
  count: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true },
});

RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitModel =
  (mongoose.models.RateLimit as mongoose.Model<RateLimit>) ||
  mongoose.model<RateLimit>("RateLimit", RateLimitSchema);
