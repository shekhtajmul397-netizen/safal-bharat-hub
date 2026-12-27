
const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
require("dotenv").config();
const mongoose = require("mongoose");

const app = express();
const PORT = process.env.PORT || 3000;

// Webhook के लिए raw body जरूरी है।
app.use("/api/webhook", express.raw({ type: "application/json" }));
app.use(express.json());

// Health check
app.get("/", (req, res) => {
  res.json({
    app: "Safal Bharat",
    status: "Backend running"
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

// Create a test order
app.post("/api/create-order", async (req, res) => {
  try {
    const amount = Number(req.body.amount);

    // Demo limit: ₹1 to ₹10 only.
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

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (error) {
    console.error("Order creation failed:", error.message);
    res.status(500).json({
      error: "Could not create test order"
    });
  }
});

// Verify checkout signature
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
      !razorpay_signature
    ) {
      return res.status(400).json({
        verified: false
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");

    const valid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature, "hex"),
      Buffer.from(razorpay_signature, "hex")
    );

    if (!valid) {
      return res.status(400).json({
        verified: false
      });
    }

    // Demo only: this does not activate a user account.
    res.json({
      verified: true,
      message: "Signature verified. Check payment status on the server before activation."
    });
  } catch (error) {
    console.error("Verification failed:", error.message);
    res.status(500).json({
      verified: false
    });
  }
});

// Webhook endpoint placeholder.
// Configure webhook signature verification before processing events.
app.post("/api/webhook", (req, res) => {
  res.status(501).json({
    message: "Webhook verification and processing are not configured yet."
  });
});

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 15000
    });

    console.log("Safal Bharat Database Connected");

    app.listen(PORT, () => {
      console.log(`Safal Bharat backend running on port ${PORT}`);
    });

  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
}

startServer();
