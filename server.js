

const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const mongoose = require("mongoose");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

// Webhook raw body
app.use("/api/webhook", express.raw({ type: "application/json" }));

// JSON middleware
app.use(express.json());

// Health check
app.get("/", (req, res) => {
  res.status(200).json({
    app: "Safal Bharat",
    status: "Backend running"
  });
});

// Database status
app.get("/api/db-status", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    database: connected ? "Connected" : "Not connected"
  });
});

// Razorpay configuration
function getRazorpay() {
  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET
  ) {
    throw new Error("Razorpay credentials are not configured");
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

// Create test order
app.post("/api/create-order", async (req, res) => {
  try {
    const amount = Number(req.body.amount);

    // Demo limit: ₹1 to ₹10
    if (!Number.isInteger(amount) || amount < 1 || amount > 10) {
      return res.status(400).json({
        error: "Invalid demo amount"
      });
    }

    const razorpay = getRazorpay();

    const order = await razorpay.orders.create({
      amount: amount * 100,
      currency: "INR",
      receipt: "sb_demo_" + crypto.randomUUID()
    });

    return res.status(200).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });

  } catch (error) {
    console.error("Order creation failed:", error.message);

    return res.status(500).json({
      error: "Could not create test order"
    });
  }
});

// Verify payment signature
app.post("/api/verify-payment", (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body;

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature ||
      !process.env.RAZORPAY_KEY_SECRET
    ) {
      return res.status(400).json({
        verified: false,
        error: "Missing payment information"
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");

    const receivedSignature = Buffer.from(
      razorpay_signature,
      "hex"
    );

    const expectedBuffer = Buffer.from(
      expectedSignature,
      "hex"
    );

    if (
      receivedSignature.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedSignature)
    ) {
      return res.status(400).json({
        verified: false
      });
    }

    return res.status(200).json({
      verified: true,
      message: "Payment signature verified. Confirm payment status on the server before activation."
    });

  } catch (error) {
    console.error("Verification failed:", error.message);

    return res.status(500).json({
      verified: false,
      error: "Payment verification failed"
    });
  }
});

// Webhook placeholder
app.post("/api/webhook", (req, res) => {
  return res.status(501).json({
    message: "Webhook verification and processing are not configured yet."
  });
});

// Start server FIRST so Render can detect the port
app.listen(PORT, () => {
  console.log(`Safal Bharat backend running on port ${PORT}`);
});

// Connect MongoDB separately
if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is missing in environment variables");
} else {
  mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000
  })
  .then(() => {
    console.log("Safal Bharat Database Connected");
  })
  .catch((error) => {
    console.error("MongoDB Connection Failed:", error.message);
  });
}
