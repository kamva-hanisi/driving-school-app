import db from "../config/db.js";

export async function assignOwnSchoolIfMissing(user, client = db) {
  if (user.role === "super_admin") return user;

  if (!user.school_id) {
    await client.query("UPDATE users SET school_id = id WHERE id = $1", [user.id]);
  }
  if (user.role === "admin" && Number(user.school_id || user.id) === Number(user.id)) {
    await client.query("UPDATE users SET role = 'owner' WHERE id = $1", [user.id]);
  }
  const { rows } = await client.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [user.id]);
  return rows[0] || user;
}
