import { Request, Response } from "express";
import {
  findTeamByTeamIdAndUser,
  memberExistsByEmployeeId,
  addMember,
} from "../../db/queries/teamQueries";

export const addMemberToTeam = async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    const { employeeId, name, role } = req.body;
    const userId = (req as any).user?._id;

    if (!employeeId || !name || !role) {
      return res
        .status(400)
        .json({ msg: "Employee ID, name, and role are required" });
    }
    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const team = await findTeamByTeamIdAndUser(teamId, userId);
    if (!team) {
      return res.status(404).json({ msg: "Team not found or not authorized" });
    }

    const exists = await memberExistsByEmployeeId(team.id, employeeId);
    if (exists) {
      return res
        .status(409)
        .json({
          msg: "Member with this employee ID already exists in the team",
        });
    }

    const newMember = await addMember(team.id, employeeId, name, role);

    res.status(201).json({
      msg: "Team member added successfully",
      member: {
        employeeId: newMember.employee_id,
        name: newMember.name,
        role: newMember.role,
      },
    });
  } catch (error) {
    console.error("Error adding team member:", error);
    res.status(500).json({ msg: "Server error" });
  }
};
