import express, { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import bcrypt from "bcryptjs";
import { generateToken, isAuth } from "../utils";
import { sendWelcomeEmail } from "../utils/awsSes";
import passport from "../config/passport";
import {
  findUserByEmail,
  findUserById,
  createUser,
} from "../db/queries/userQueries";

export const userRouter = express.Router();

// POST /api/users/signin
userRouter.post(
  "/signin",
  asyncHandler(async (req: Request, res: Response) => {
    const user = await findUserByEmail(req.body.email);
    if (user) {
      if (user.auth_provider === "google" && !user.password) {
        res.status(401).json({ message: "Please sign in with Google" });
        return;
      }
      if (
        user.password &&
        bcrypt.compareSync(req.body.password, user.password)
      ) {
        const { password, ...userExceptPassword } = user;
        res.json({
          user: userExceptPassword,
          token: generateToken({
            _id: user.id,
            name: user.name,
            email: user.email,
          }),
        });
        return;
      }
    }
    res.status(401).json({ message: "Invalid email or password" });
  }),
);

// POST /api/users/signup
userRouter.post(
  "/signup",
  asyncHandler(async (req: Request, res: Response) => {
    const existing = await findUserByEmail(req.body.email);
    if (existing) {
      res.status(400).json({ message: "User already exists with this email" });
      return;
    }

    const user = await createUser({
      name: req.body.name,
      email: req.body.email,
      password: bcrypt.hashSync(req.body.password),
      profileImage: req.body.image,
      authProvider: "local",
    });

    const { password, ...userExceptPassword } = user;
    const emailSent = await sendWelcomeEmail(user.email, user.name);

    res.json({
      user: userExceptPassword,
      token: generateToken({
        _id: user.id,
        name: user.name,
        email: user.email,
      }),
      emailSent,
    });
  }),
);

// GET /api/users — get user by name
userRouter.get(
  "/",
  isAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).user._id;
    const user = await findUserById(userId);
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }
    const { password, ...userExceptPassword } = user;
    res.json(userExceptPassword);
  }),
);

// Google OAuth routes
userRouter.get(
  "/auth/google",
  passport.authenticate("google", { scope: ["profile", "email"] }),
);

userRouter.get(
  "/auth/google/callback",
  passport.authenticate("google", { session: false }),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    if (user) {
      const { password, ...userExceptPassword } = user;
      const token = generateToken({
        _id: user.id,
        name: user.name,
        email: user.email,
      });
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
      res.redirect(
        `${frontendUrl}/auth/callback?token=${token}&user=${encodeURIComponent(
          JSON.stringify(userExceptPassword),
        )}`,
      );
    } else {
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
      res.redirect(`${frontendUrl}/login?error=authentication_failed`);
    }
  }),
);
