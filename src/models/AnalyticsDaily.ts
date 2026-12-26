import { Schema, model, models } from "mongoose"

const RETENTION_SECONDS = 400 * 24 * 60 * 60

const AnalyticsPageviewSchema = new Schema(
  {
    day: { type: String, required: true },
    path: { type: String, required: true },
    referrerGroup: { type: String, required: true },
    device: { type: String, required: true },
    views: { type: Number, default: 0 },
    visits: { type: Number, default: 0 },
  },
  { timestamps: true }
)
AnalyticsPageviewSchema.index({ day: 1, path: 1, referrerGroup: 1, device: 1 }, { unique: true })
AnalyticsPageviewSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS })

const AnalyticsClickSchema = new Schema(
  {
    day: { type: String, required: true },
    sourcePath: { type: String, required: true },
    targetPath: { type: String, default: "" },
    targetHost: { type: String, default: "" },
    kind: { type: String, required: true },
    clicks: { type: Number, default: 0 },
  },
  { timestamps: true }
)
AnalyticsClickSchema.index({ day: 1, sourcePath: 1, targetPath: 1, targetHost: 1, kind: 1 }, { unique: true })
AnalyticsClickSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS })

export const AnalyticsPageview =
  models.AnalyticsPageview || model("AnalyticsPageview", AnalyticsPageviewSchema)
export const AnalyticsClick = models.AnalyticsClick || model("AnalyticsClick", AnalyticsClickSchema)
