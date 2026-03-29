import { NextFunction, Request, Response } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import {
  FREE_TIER_TEAM_LIMIT,
  FREE_TIER_MEMBER_LIMIT,
} from "./constants/userConstants";
import { findUserById } from "./db/queries/userQueries";
import {
  countTeamsByUser,
  findTeamByTeamIdAndUser,
} from "./db/queries/teamQueries";

export const generateToken = (user: {
  _id: string;
  name: string;
  email: string;
}) => {
  const token = jwt.sign(
    {
      _id: user._id,
      name: user.name,
      email: user.email,
    },
    process.env.JWT_SECRET as string,
    {
      expiresIn: "30d",
    },
  );
  return token;
};

export const isAuth = (req: Request, res: Response, next: NextFunction) => {
  const { authorization } = req.headers;
  if (authorization) {
    const token = authorization.slice(7, authorization.length); // Bearer xxxxx
    const decode = jwt.verify(
      token,
      process.env.JWT_SECRET as string,
    ) as JwtPayload & {
      _id: string;
      name: string;
      email: string;
      isAdmin: boolean;
      token: string;
    };
    req.user = decode;
    next();
  } else {
    res.status(401).json({ message: "No Token" });
  }
};

export const checkTimeOffTeamLimit = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = (req as any).user?._id;
    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }

    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    if (user.time_off_app_tier === 0) {
      const teamCount = await countTeamsByUser(userId);
      if (teamCount >= FREE_TIER_TEAM_LIMIT) {
        return res.status(403).json({
          msg: `Free tier limit exceeded: Maximum ${FREE_TIER_TEAM_LIMIT} teams allowed. Upgrade to paid tier to create more teams.`,
        });
      }
    }

    next();
  } catch (error) {
    console.error("Error checking time-off team limit:", error);
    res.status(500).json({ msg: "Server error" });
  }
};

export const checkTimeOffMemberLimit = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = (req as any).user?._id;
    const { teamId } = req.params;

    if (!userId) {
      return res
        .status(401)
        .json({ msg: "Unauthorized: User not authenticated" });
    }
    if (!teamId) {
      return res.status(400).json({ msg: "Team ID is required" });
    }

    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    if (user.time_off_app_tier === 0) {
      const team = await findTeamByTeamIdAndUser(teamId, userId);
      if (!team) {
        return res
          .status(404)
          .json({ msg: "Team not found or not authorized" });
      }
      if (team.members.length >= FREE_TIER_MEMBER_LIMIT) {
        return res.status(403).json({
          msg: `Free tier limit exceeded: Maximum ${FREE_TIER_MEMBER_LIMIT} members per team allowed. Upgrade to paid tier to add more members.`,
        });
      }
    }

    next();
  } catch (error) {
    console.error("Error checking time-off member limit:", error);
    res.status(500).json({ msg: "Server error" });
  }
};
