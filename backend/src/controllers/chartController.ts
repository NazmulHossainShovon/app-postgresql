import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { findUserById, decrementChartsLimit } from "../db/queries/userQueries";

export const checkChartLimit = asyncHandler(
  async (req: Request, res: Response) => {
    // Get user ID from the authenticated user (assuming isAuth middleware is used)
    const userId = (req as any).user._id;

    const user = await findUserById(userId);

    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (user.remaining_charts_limit !== 0) {
      res.status(200).json({
        canGenerate: true,
        remainingChartsLimit: user.remaining_charts_limit,
      });
    } else {
      res.status(200).json({
        canGenerate: false,
        remainingChartsLimit: 0,
        message:
          "Chart generation limit reached. Please upgrade your account to generate more charts.",
      });
    }
  },
);

export const useChartLimit = asyncHandler(
  async (req: Request, res: Response) => {
    // Get user ID from the authenticated user (assuming isAuth middleware is used)
    const userId = (req as any).user._id;

    const updatedUser = await decrementChartsLimit(userId);

    if (!updatedUser) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    res.status(200).json({
      success: true,
      remainingChartsLimit: updatedUser.remaining_charts_limit,
    });
  },
);
