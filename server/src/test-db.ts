import db from "./config/database.js";

async function testConnection() {
    try {
        const connection = await db.getConnection();

        console.log("MySQL connected successfully!");

        const [rows] = await connection.query(
            "SELECT DATABASE() AS database_name"
        );

        console.log(rows);

        connection.release();
    } catch (error) {
        console.error("MySQL connection failed:", error);
    } finally {
        await db.end();
    }
}

testConnection();