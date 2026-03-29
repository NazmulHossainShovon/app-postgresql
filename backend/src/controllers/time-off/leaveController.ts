import { Request, Response } from "express";
import {
  findTeamByTeamIdAndUser,
  findMemberByEmployeeId,
  addLeaveDates,
  getMembersWithLeaves,
} from "../../db/queries/teamQueries";

export const submitEmployeeLeave = async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    const { employeeId, startDate, endDate } = req.body;
    const userId = (req as any).user?._id;

    if (!employeeId || !startDate || !endDate) {
      return res
        .status(400)
        .json({
          msg: "Missing required fields: employeeId, startDate, endDate",
        });
    }
    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (start > end) {
      return res
        .status(400)
        .json({ msg: "Start date must be before end date" });
    }

    const team = await findTeamByTeamIdAndUser(teamId, userId);
    if (!team) {
      return res.status(404).json({ msg: "Team not found or not authorized" });
    }

    const member = await findMemberByEmployeeId(team.id, employeeId);
    if (!member) {
      return res.status(404).json({ msg: "Employee not found in team" });
    }

    // Build date list
    const dates: string[] = [];
    const cur = new Date(start);
    while (cur <= end) {
      dates.push(cur.toISOString().split("T")[0]);
      cur.setDate(cur.getDate() + 1);
    }

    await addLeaveDates(member.id, dates);

    res.json({ msg: "Leave dates added successfully" });
  } catch (error) {
    console.error("Error submitting employee leave:", error);
    res.status(500).json({ msg: "Server error" });
  }
};

export interface EmployeeStatus {
  employeeId: string;
  name: string;
  role: string;
  isAvailable: boolean;
}

export interface CoverageDayDetail {
  date: Date;
  availableCount: number;
  isGap: boolean;
  totalMembers: number;
  employees: EmployeeStatus[];
}

export const getTeamCoverage = async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    const userId = (req as any).user?._id;

    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const team = await findTeamByTeamIdAndUser(teamId, userId);
    if (!team) {
      return res.status(404).json({ msg: "Team not found or not authorized" });
    }

    const members = await getMembersWithLeaves(team.id);

    const coverage: CoverageDayDetail[] = [];
    const today = new Date();
    today.setDate(today.getDate() + 1); // start from tomorrow

    for (let i = 0; i < 10; i++) {
      const currentDate = new Date(today);
      currentDate.setDate(today.getDate() + i);
      const dateStr = currentDate.toISOString().split("T")[0];

      const employees: EmployeeStatus[] = members.map((m) => ({
        employeeId: m.employee_id,
        name: m.name,
        role: m.role,
        isAvailable: !m.leave_dates.includes(dateStr),
      }));

      const availableCount = employees.filter((e) => e.isAvailable).length;
      const totalMembers = members.length;

      coverage.push({
        date: currentDate,
        availableCount,
        isGap: availableCount < totalMembers * 0.5,
        totalMembers,
        employees,
      });
    }

    res.json({ coverage });
  } catch (error) {
    console.error("Error getting team coverage:", error);
    res.status(500).json({ msg: "Server error" });
  }
};
