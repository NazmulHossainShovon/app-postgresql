import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { findUserById, decrementDpsLimit } from "../db/queries/userQueries";

export const checkDpsLimit = asyncHandler(
  async (req: Request, res: Response) => {
    // Get user ID from the authenticated user (assuming isAuth middleware is used)
    const userId = (req as any).user._id;

    const user = await findUserById(userId);

    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (user.remaining_dps_calc_limit !== 0) {
      res.status(200).json({
        canCalculate: true,
        remainingDpsCalcLimit: user.remaining_dps_calc_limit,
      });
    } else {
      res.status(200).json({
        canCalculate: false,
        remainingDpsCalcLimit: 0,
        message:
          "DPS calculation limit reached. Please upgrade your account to perform more calculations.",
      });
    }
  },
);

export const useDpsLimit = asyncHandler(async (req: Request, res: Response) => {
  // Get user ID from the authenticated user (assuming isAuth middleware is used)
  const userId = (req as any).user._id;

  const updatedUser = await decrementDpsLimit(userId);

  if (!updatedUser) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.status(200).json({
    success: true,
    remainingDpsCalcLimit: updatedUser.remaining_dps_calc_limit,
  });
});
