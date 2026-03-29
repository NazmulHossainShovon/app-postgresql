import pool from "../pool";

export interface DbUser {
  id: string;
  name: string;
  email: string;
  password?: string;
  google_id?: string;
  auth_provider: string;
  profile_image?: string;
  is_admin: boolean;
  seconds_left: number;
  remaining_charts_limit: number;
  remaining_dps_calc_limit: number;
  time_off_app_tier: number;
  created_at: Date;
  updated_at: Date;
}

export async function findUserById(id: string): Promise<DbUser | null> {
  const { rows } = await pool.query<DbUser>(
    "SELECT * FROM users WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const { rows } = await pool.query<DbUser>(
    "SELECT * FROM users WHERE email = $1",
    [email],
  );
  return rows[0] ?? null;
}

export async function findUserByGoogleId(
  googleId: string,
): Promise<DbUser | null> {
  const { rows } = await pool.query<DbUser>(
    "SELECT * FROM users WHERE google_id = $1",
    [googleId],
  );
  return rows[0] ?? null;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  authProvider?: string;
  profileImage?: string;
}

export async function createUser(input: CreateUserInput): Promise<DbUser> {
  const { rows } = await pool.query<DbUser>(
    `INSERT INTO users (name, email, password, google_id, auth_provider, profile_image)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      input.name,
      input.email,
      input.password ?? null,
      input.googleId ?? null,
      input.authProvider ?? "local",
      input.profileImage ?? null,
    ],
  );
  return rows[0];
}

export async function linkGoogleAccount(
  userId: string,
  googleId: string,
  profileImage?: string,
): Promise<DbUser> {
  const { rows } = await pool.query<DbUser>(
    `UPDATE users
     SET google_id = $1,
         auth_provider = 'google',
         profile_image = COALESCE(NULLIF(profile_image, ''), $2),
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [googleId, profileImage ?? null, userId],
  );
  return rows[0];
}

export async function decrementChartsLimit(
  userId: string,
): Promise<DbUser | null> {
  const { rows } = await pool.query<DbUser>(
    `UPDATE users
     SET remaining_charts_limit = remaining_charts_limit - 1,
         updated_at = NOW()
     WHERE id = $1 AND remaining_charts_limit <> -1
     RETURNING *`,
    [userId],
  );
  // If no row updated (unlimited = -1 case), return current user
  if (rows.length === 0) return findUserById(userId);
  return rows[0];
}

export async function decrementDpsLimit(
  userId: string,
): Promise<DbUser | null> {
  const { rows } = await pool.query<DbUser>(
    `UPDATE users
     SET remaining_dps_calc_limit = remaining_dps_calc_limit - 1,
         updated_at = NOW()
     WHERE id = $1 AND remaining_dps_calc_limit <> -1
     RETURNING *`,
    [userId],
  );
  if (rows.length === 0) return findUserById(userId);
  return rows[0];
}

export async function setChartsLimitUnlimited(userId: string): Promise<void> {
  await pool.query(
    "UPDATE users SET remaining_charts_limit = -1, updated_at = NOW() WHERE id = $1",
    [userId],
  );
}

export async function setDpsLimitUnlimited(userId: string): Promise<void> {
  await pool.query(
    "UPDATE users SET remaining_dps_calc_limit = -1, updated_at = NOW() WHERE id = $1",
    [userId],
  );
}

export async function addSecondsLeft(
  userId: string,
  seconds: number,
): Promise<void> {
  await pool.query(
    "UPDATE users SET seconds_left = seconds_left + $1, updated_at = NOW() WHERE id = $2",
    [seconds, userId],
  );
}
