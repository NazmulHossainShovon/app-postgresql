import pool from "../pool";

export interface DbTeam {
  id: string;
  team_id: string;
  user_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface DbTeamMember {
  id: string;
  team_id: string;
  employee_id: string;
  name: string;
  role: string;
}

export interface DbTeamMemberWithLeaves extends DbTeamMember {
  leave_dates: string[]; // YYYY-MM-DD strings
}

export interface DbTeamWithMembers extends DbTeam {
  members: DbTeamMemberWithLeaves[];
}

export async function createTeam(
  teamId: string,
  userId: string,
): Promise<DbTeam> {
  const { rows } = await pool.query<DbTeam>(
    `INSERT INTO teams (team_id, user_id) VALUES ($1, $2) RETURNING *`,
    [teamId, userId],
  );
  return rows[0];
}

export async function findTeamsByUser(userId: string): Promise<DbTeam[]> {
  const { rows } = await pool.query<DbTeam>(
    "SELECT id, team_id, user_id, created_at, updated_at FROM teams WHERE user_id = $1 ORDER BY created_at DESC",
    [userId],
  );
  return rows;
}

export async function findTeamByTeamIdAndUser(
  teamId: string,
  userId: string,
): Promise<DbTeamWithMembers | null> {
  const { rows: teamRows } = await pool.query<DbTeam>(
    "SELECT * FROM teams WHERE team_id = $1 AND user_id = $2",
    [teamId, userId],
  );
  if (!teamRows[0]) return null;

  const team = teamRows[0];
  const members = await getMembersWithLeaves(team.id);
  return { ...team, members };
}

export async function teamExistsByTeamIdAndUser(
  teamId: string,
  userId: string,
): Promise<boolean> {
  const { rows } = await pool.query(
    "SELECT 1 FROM teams WHERE team_id = $1 AND user_id = $2",
    [teamId, userId],
  );
  return rows.length > 0;
}

export async function countTeamsByUser(userId: string): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    "SELECT COUNT(*) as count FROM teams WHERE user_id = $1",
    [userId],
  );
  return parseInt(rows[0].count, 10);
}

export async function addMember(
  teamDbId: string,
  employeeId: string,
  name: string,
  role: string,
): Promise<DbTeamMember> {
  const { rows } = await pool.query<DbTeamMember>(
    `INSERT INTO team_members (team_id, employee_id, name, role)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [teamDbId, employeeId, name, role],
  );
  return rows[0];
}

export async function memberExistsByEmployeeId(
  teamDbId: string,
  employeeId: string,
): Promise<boolean> {
  const { rows } = await pool.query(
    "SELECT 1 FROM team_members WHERE team_id = $1 AND employee_id = $2",
    [teamDbId, employeeId],
  );
  return rows.length > 0;
}

export async function countMembersByTeam(teamDbId: string): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    "SELECT COUNT(*) as count FROM team_members WHERE team_id = $1",
    [teamDbId],
  );
  return parseInt(rows[0].count, 10);
}

export async function getMembersWithLeaves(
  teamDbId: string,
): Promise<DbTeamMemberWithLeaves[]> {
  const { rows: members } = await pool.query<DbTeamMember>(
    "SELECT * FROM team_members WHERE team_id = $1",
    [teamDbId],
  );

  if (members.length === 0) return [];

  const memberIds = members.map((m) => m.id);
  const { rows: leaves } = await pool.query<{
    team_member_id: string;
    leave_date: string;
  }>(
    `SELECT team_member_id, TO_CHAR(leave_date, 'YYYY-MM-DD') AS leave_date
     FROM leave_dates
     WHERE team_member_id = ANY($1::uuid[])`,
    [memberIds],
  );

  const leaveMap = new Map<string, string[]>();
  for (const l of leaves) {
    if (!leaveMap.has(l.team_member_id)) leaveMap.set(l.team_member_id, []);
    leaveMap.get(l.team_member_id)!.push(l.leave_date);
  }

  return members.map((m) => ({
    ...m,
    leave_dates: leaveMap.get(m.id) ?? [],
  }));
}

export async function addLeaveDates(
  teamMemberId: string,
  dates: string[], // YYYY-MM-DD strings
): Promise<void> {
  if (dates.length === 0) return;
  // Insert all dates, ignore duplicates
  const placeholders = dates.map((_, i) => `($1, $${i + 2})`).join(", ");
  await pool.query(
    `INSERT INTO leave_dates (team_member_id, leave_date)
     VALUES ${placeholders}
     ON CONFLICT (team_member_id, leave_date) DO NOTHING`,
    [teamMemberId, ...dates],
  );
}

export async function findMemberByEmployeeId(
  teamDbId: string,
  employeeId: string,
): Promise<DbTeamMember | null> {
  const { rows } = await pool.query<DbTeamMember>(
    "SELECT * FROM team_members WHERE team_id = $1 AND employee_id = $2",
    [teamDbId, employeeId],
  );
  return rows[0] ?? null;
}
