// Fills the Master & Configuration lists from the former hardcoded defaults and existing submissions.
// Safe to run more than once.
import "dotenv/config";
import mongoose from "mongoose";
import { dbConnect } from "../utils/db.js";
import { seedMasterData } from "../services/masterSeed.service.js";

async function seed() {
  try {
    await dbConnect();
    const { added, total } = await seedMasterData();
    console.log(`Master data entries checked: ${total}, newly added: ${added}`);
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch((error) => {
  console.error("Master data seed failed:", error.message);
  process.exitCode = 1;
});
