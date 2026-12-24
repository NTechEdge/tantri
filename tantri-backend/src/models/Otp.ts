import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const otpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    ip: { type: String, default: '', index: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    used: { type: Boolean, default: false },
  },
  { timestamps: true }
);

otpSchema.index({ email: 1, createdAt: -1 });
otpSchema.index({ ip: 1, createdAt: -1 });

export type IOtp = InferSchemaType<typeof otpSchema>;

export const Otp: Model<IOtp> =
  mongoose.models.Otp || mongoose.model<IOtp>('Otp', otpSchema);
