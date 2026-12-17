import mongoose from "mongoose";

/**
 * Zero-content-storage tracking record.
 * Stores ONLY source/destination IDs and migration status metadata —
 * never email bodies, subjects, attachments, contact details, or event details.
 */
const migrationItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MigrationJob",
      required: true,
    },
    sourceAccountId: {
      type: String,
      required: true,
    },
    destinationAccountId: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ["emails", "contacts", "events"],
      required: true,
    },
    sourceId: {
      type: String,
      required: true,
    },
    destinationId: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ["completed", "failed"],
      required: true,
    },
    errorCode: {
      type: String,
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Guarantees duplicate prevention per (user, sourceAccount, destinationAccount, workload, sourceId)
migrationItemSchema.index(
  {
    userId: 1,
    sourceAccountId: 1,
    destinationAccountId: 1,
    type: 1,
    sourceId: 1,
  },
  { unique: true }
);

// Fast lookup for failed items to retry & status summaries
migrationItemSchema.index({
  userId: 1,
  sourceAccountId: 1,
  destinationAccountId: 1,
  type: 1,
  status: 1,
});

export const MigrationItem = mongoose.model("MigrationItem", migrationItemSchema);
