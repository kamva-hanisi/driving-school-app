import app from "../src/app.js";
import { prepareProduction } from "../src/config/prepareProduction.js";

export default async function handler(req, res) {
  try {
    await prepareProduction();
  } catch (error) {
    console.error("DriveEasy production setup failed:", error.code || error.name);
    if (req.url?.split("?")[0] === "/api/health") {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ status: "error", setup: error.code || "configuration" }));
      return;
    }
  }
  return app(req, res);
}
