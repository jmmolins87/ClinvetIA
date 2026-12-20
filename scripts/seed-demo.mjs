import mongoose from "mongoose"
import { randomBytes, pbkdf2Sync } from "crypto"

const uri = process.env.MONGODB_URI
if (!uri) {
  console.error("MONGODB_URI is not set")
  process.exit(1)
}

const demoPassword = process.env.SEED_DEMO_PASSWORD
if (!demoPassword) {
  console.error("SEED_DEMO_PASSWORD must be set; there is no default password")
  process.exit(1)
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex")
  const hash = pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex")
  return `${salt}:${hash}`
}

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    role: { type: String, enum: ["superadmin", "admin", "manager", "worker", "demo"], required: true },
    passwordHash: { type: String, required: true },
    status: { type: String, enum: ["active", "disabled"], default: "active" },
  },
  { timestamps: true },
)

const User = mongoose.models.User || mongoose.model("User", userSchema)

async function run() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 })

  const demoEmail = "demo@clinvetia.com"
  await User.updateOne(
    { email: demoEmail },
    {
      $set: {
        email: demoEmail,
        name: "Demo",
        role: "demo",
        passwordHash: hashPassword(demoPassword),
        status: "active",
      },
    },
    { upsert: true },
  )

  await mongoose.disconnect()
  console.log(`Demo user ready: ${demoEmail}`)
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
