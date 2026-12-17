import mongoose from "mongoose";

const migrationJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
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
    mode: {
      type: String,
      enum: ["full", "retry"],
      default: "full",
    },
    status: {
      type: String,
      enum: ["running", "stopping", "stopped", "completed", "failed"],
      default: "running",
      index: true,
    },
    totalCount: {
      type: Number,
      default: 0,
    },
    migratedCount: {
      type: Number,
      default: 0,
    },
    skippedCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    filters: {
      fromDate: { type: String, default: null },
      toDate: { type: String, default: null },
      folderIds: { type: [String], default: [] },
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

migrationJobSchema.index({ userId: 1, status: 1 });
migrationJobSchema.index({ userId: 1, type: 1, createdAt: -1 });

export const MigrationJob = mongoose.model("MigrationJob", migrationJobSchema);
