import express from "express";
import cors from "cors";
import { db, testDatabaseConnection } from "./db";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    message: "MSWDO backend is running",
  });
});

app.get("/api/test-db", async (req, res) => {
  try {
    const result = await db.query("SELECT NOW()");

    res.json({
      success: true,
      message: "PostgreSQL connected successfully!",
      databaseTime: result.rows[0].now,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "PostgreSQL connection failed",
    });
  }
});

const PORT = 5000;

app.listen(PORT, async () => {
  console.log(`🚀 Backend running on http://localhost:${PORT}`);

  await testDatabaseConnection();
});
