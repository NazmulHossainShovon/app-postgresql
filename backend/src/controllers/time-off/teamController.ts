import { Request, Response } from "express";
import { getJson, setJson, delKey } from "../../utils/redis";
import {
  createTeam as dbCreateTeam,
  findTeamsByUser,
  findTeamByTeamIdAndUser,
  teamExistsByTeamIdAndUser,
} from "../../db/queries/teamQueries";

export const createTeam = async (req: Request, res: Response) => {
  try {
    const { teamId } = req.body;
    const userId = (req as any).user?._id;

    if (!teamId) {
      return res.status(400).json({ msg: "Team ID is required" });
    }
    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const exists = await teamExistsByTeamIdAndUser(teamId, userId);
    if (exists) {
      return res
        .status(409)
        .json({ msg: "Team with this ID already exists for your account" });
    }

    const newTeam = await dbCreateTeam(teamId, userId);

    try {
      await delKey(`timeoff:teams:${userId}`);
    } catch (err) {
      console.error("Redis del error after createTeam:", err);
    }

    res.status(201).json({
      msg: "Team created successfully",
      team: {
        _id: newTeam.id,
        teamId: newTeam.team_id,
        userId: newTeam.user_id,
      },
    });
  } catch (error) {
    console.error("Error creating team:", error);
    res.status(500).json({ msg: "Server error" });
  }
};

export const getAllTeams = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?._id;
    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const cacheKey = `timeoff:teams:${userId}`;
    try {
      const cached = await getJson(cacheKey);
      if (cached) return res.json(cached);
    } catch (err) {
      console.error("Redis get error for getAllTeams:", err);
    }

    const teams = await findTeamsByUser(userId);
    const shaped = teams.map((t) => ({ _id: t.id, teamId: t.team_id }));

    try {
      await setJson(cacheKey, shaped, 300);
    } catch (err) {
      console.error("Redis set error for getAllTeams:", err);
    }

    res.json(shaped);
  } catch (error) {
    console.error("Error fetching teams:", error);
    res.status(500).json({ msg: "Server error" });
  }
};

export const getTeamById = async (req: Request, res: Response) => {
  try {
    const { teamId } = req.params;
    const userId = (req as any).user?._id;

    if (!teamId) {
      return res.status(400).json({ msg: "Team ID is required" });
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

    res.json(team);
  } catch (error) {
    console.error("Error fetching team:", error);
    res.status(500).json({ msg: "Server error" });
  }
};
