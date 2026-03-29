import dotenv from "dotenv";
dotenv.config();
import cors from "cors";
import express from "express";
import { userRouter } from "./routers/userRouter";
import s3Router from "./routers/s3Router";
import { dubRouter } from "./routers/dubRouter";
import paymentRouter from "./routers/paymentRouter";
import { geminiRouter } from "./routers/geminiRouter";
import timeOffRouter from "./routers/timeOffRouter";
import { chartRouter } from "./routers/chartRouter";
import { dpsRouter } from "./routers/dpsRouter";
import { createServer } from "http";
import { Server } from "socket.io";
import passport from "./config/passport";
import { isAuth } from "./utils";
import pool from "./db/pool";

export const userSocketMap = new Map<string, string>();

pool
  .query("SELECT 1")
  .then(() => console.log("pg pool ready"))
  .catch(() => console.log("pg pool error"));

const app = express();
const httpServer = createServer(app);
export const io = new Server(httpServer, {
  cors: {
    origin: [
      "http://localhost:3000",
      "https://facebook-clone-vooq.onrender.com",
      "https://www.appq.online",
    ],
    methods: ["GET", "POST"],
  },
});
app.use(
  cors({
    credentials: true,
    origin: [
      "http://localhost:3000",
      "https://facebook-clone-vooq.onrender.com",
      "https://www.appq.online",
      "https://dub-app-eight.vercel.app",
    ],
  }),
);

// Use raw body parser specifically for Paddle webhooks before the JSON parser
app.use("/paddle/webhook", express.raw({ type: "application/json" }));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize passport
app.use(passport.initialize());

app.get("/", (req, res) => {
  res.send("Hello from the server!");
});

app.use("/api/users", userRouter);
app.use("/api/s3", s3Router);
app.use("/api/dub", dubRouter);
app.use("/api", paymentRouter);
app.use("/api/gemini", geminiRouter);
app.use("/api/time-off", isAuth, timeOffRouter);
app.use("/api/charts", chartRouter);
app.use("/api/dps", dpsRouter);

// Separate route for Paddle webhook to avoid JSON parsing interference
import { handlePaddleWebhook } from "./routers/paymentRouter";
app.post("/paddle/webhook", handlePaddleWebhook);

const PORT: number = parseInt((process.env.PORT || "4000") as string, 10);

io.on("connection", (socket) => {
  socket.on("storeUser", (userName: string) => {
    userSocketMap.set(userName, socket.id);
  });

  socket.on("disconnect", () => {});
});

httpServer.listen(PORT, () => {
  console.log(`server started at http://localhost:${PORT}`);
});
