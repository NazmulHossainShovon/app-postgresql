import { Router, Request, Response } from "express";
import { Paddle } from "@paddle/paddle-node-sdk";
import {
  findUserById,
  setChartsLimitUnlimited,
  setDpsLimitUnlimited,
  addSecondsLeft,
} from "../db/queries/userQueries";

interface PaddleRequest extends Request {
  rawBody?: string;
}

const router = Router();

const paddle = new Paddle(process.env.PADDLE_API_KEY || "");

// Separate webhook handler to be used directly in the main server file
export const handlePaddleWebhook = async (
  req: PaddleRequest,
  res: Response,
) => {
  try {
    // The raw body is already available as a string in req.body when using express.raw
    // However, we need to ensure we're working with the string representation
    let rawBody: string;

    if (typeof req.body === "string") {
      rawBody = req.body;
    } else if (Buffer.isBuffer(req.body)) {
      rawBody = req.body.toString("utf-8");
    } else {
      rawBody = JSON.stringify(req.body);
    }

    const signature = req.headers["paddle-signature"]?.toString() || "";
    const secret = process.env.PADDLE_WEBHOOK_SECRET;

    if (!secret) {
      console.error("PADDLE_WEBHOOK_SECRET is not set");
      return res.status(400).send("Webhook secret not configured");
    }

    // Verify the webhook signature using Paddle SDK
    const eventData = await paddle.webhooks.unmarshal(
      rawBody,
      secret,
      signature,
    );

    console.log(
      `Received Paddle event: ${eventData.eventType} at ${eventData.occurredAt}`,
    );

    // Process the event asynchronously (without blocking the response)
    // We'll process the event in the background after responding with 200
    processPaddleEvent(eventData).catch((err) => {
      console.error("Error processing Paddle event:", err);
    });

    // Respond quickly with 200 OK to acknowledge receipt
    res.status(200).send("OK");
  } catch (err) {
    console.error("Webhook verification failed", err);
    res.status(400).send("Invalid signature");
  }
};

// Paddle webhook endpoint - this path should match the one configured in the main server
// This route is maintained in case it's needed, but the actual webhook endpoint is handled separately
router.post("/paddle/webhook", handlePaddleWebhook);

// Function to process Paddle events asynchronously
async function processPaddleEvent(eventData: any) {
  try {
    const eventType = eventData.eventType;

    switch (eventType) {
      case "subscription.activated":
      case "subscription.updated":
        // Handle subscription activation or update
        await handleSubscriptionUpdate(eventData);
        break;

      case "subscription.cancelled":
        // Handle subscription cancellation
        await handleSubscriptionCancellation(eventData);
        break;

      case "payment.succeeded":
        // Handle successful payment
        await handlePaymentSuccess(eventData);
        break;

      case "payment.failed":
        // Handle failed payment
        await handlePaymentFailure(eventData);
        break;
      case "transaction.completed":
        // Handle transaction completion
        await handlePaymentSuccess(eventData);
        break;

      default:
        console.log(`Unhandled event type: ${eventType}`);
        break;
    }
  } catch (error) {
    console.error(`Error processing ${eventData.eventType} event:`, error);
    // Consider implementing retry logic or dead letter queue here
  }
}

// Handler for subscription updates (activation or updates)
async function handleSubscriptionUpdate(eventData: any) {
  const subscriptionId = eventData.data.id;
  const status = eventData.data.status;
  console.log(`Subscription ${subscriptionId} status: ${status}`);
}

// Handler for subscription cancellations
async function handleSubscriptionCancellation(eventData: any) {
  const subscriptionId = eventData.data.id;
  console.log(`Subscription cancelled: ${subscriptionId}`);
}

// Handler for successful payments
async function handlePaymentSuccess(eventData: any) {
  const customData = eventData.data.customData;
  const appName = customData?.appName;
  const userId = customData?.userId;

  const user = await findUserById(userId);

  if (user) {
    if (appName === "chart") {
      await setChartsLimitUnlimited(user.id);
      console.log(
        `Set remaining charts limit to unlimited for user ${user.id}`,
      );
    } else if (appName === "dps-comparator") {
      await setDpsLimitUnlimited(user.id);
      console.log(
        `Set remaining DPS calculation limit to unlimited for user ${user.id}`,
      );
    } else if (appName === "dub") {
      await addSecondsLeft(user.id, 15 * 60);
      console.log(`Added 15 minutes to user ${user.id}`);
    } else {
      console.warn(`Unknown app name: ${appName} for user ${userId}`);
    }
  } else {
    console.warn(`User not found for ID: ${userId}`);
  }
}

// Handler for failed payments
async function handlePaymentFailure(eventData: any) {
  const transactionId = eventData.data.id;
  const customerId = eventData.data.customerId;
  console.log(
    `Payment failed, transaction: ${transactionId}, customer: ${customerId}`,
  );
}

export default router;
