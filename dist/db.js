"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
exports.testDatabaseConnection = testDatabaseConnection;
const pg_1 = require("pg");
exports.db = new pg_1.Pool({
    host: "localhost",
    port: 5433,
    user: "postgres",
    password: "admin",
    database: "mswdo",
});
async function testDatabaseConnection() {
    try {
        const result = await exports.db.query("SELECT NOW()");
        console.log("✅ PostgreSQL connected!");
        console.log("Database time:", result.rows[0].now);
    }
    catch (error) {
        console.error("❌ PostgreSQL connection failed:");
        console.error(error);
    }
}
