
import { createClient } from "@supabase/supabase-js";
import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed",
    });
  }

  try {
    // 1. Authenticate customer.
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Please log in first.",
      });
    }

    const token = authorization.substring(7);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({
        error: "Invalid customer session.",
      });
    }

    // 2. Read payment details.
    const {
      internalOrderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body || {};

    if (
      typeof internalOrderId !== "string" ||
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string"
    ) {
      return res.status(400).json({
        error: "Missing or invalid payment details.",
      });
    }

    // 3. Fetch the customer's order.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        "id, user_id, status, payment_status, total, currency, razorpay_order_id, razorpay_payment_id"
      )
      .eq("id", internalOrderId)
      .eq("user_id", user.id)
      .single();

    if (orderError || !order) {
      return res.status(404).json({
        error: "Order not found.",
      });
    }

    if (order.razorpay_order_id !== razorpay_order_id) {
      return res.status(400).json({
        error: "Payment order does not match.",
      });
    }

    // 4. Support safe retries without deducting stock twice.
    if (order.payment_status === "paid") {
      if (order.razorpay_payment_id === razorpay_payment_id) {
        return res.status(200).json({
          success: true,
          message: "Payment already verified.",
          orderId: order.id,
        });
      }

      return res.status(409).json({
        error: "This order has already been paid.",
      });
    }

    if (
      order.status !== "pending" ||
      order.payment_status !== "created"
    ) {
      return res.status(409).json({
        error: "This order cannot be paid.",
      });
    }

    // 5. Verify Razorpay signature using the server secret.
    const expectedSignature = createHmac(
      "sha256",
      process.env.RAZORPAY_KEY_SECRET!
    )
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const receivedBuffer = Buffer.from(
      razorpay_signature,
      "hex"
    );

    const expectedBuffer = Buffer.from(
      expectedSignature,
      "hex"
    );

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return res.status(400).json({
        error: "Payment signature verification failed.",
      });
    }

    // 6. Confirm payment directly with Razorpay.
    const payment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      payment.currency !== "INR" ||
      payment.amount !== Math.round(Number(order.total) * 100)
    ) {
      return res.status(400).json({
        error: "Payment is not captured or payment details do not match.",
      });
    }

    // 7. Complete payment and deduct stock atomically in Supabase.
    const { data: result, error: rpcError } = await supabase.rpc(
      "complete_vybe_payment",
      {
        p_order_id: internalOrderId,
        p_payment_id: razorpay_payment_id,
        p_signature: razorpay_signature,
      }
    );

    if (rpcError) {
      console.error("Payment completion RPC:", rpcError);

      return res.status(500).json({
        error: "Payment received, but order confirmation needs attention.",
      });
    }

    if (!result?.success) {
      console.error("Payment completion rejected:", result);

      return res.status(409).json({
        error: result?.message || "Could not complete this order.",
        paymentReceived: true,
        orderId: internalOrderId,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified and order confirmed!",
      orderId: internalOrderId,
    });

  } catch (error) {
    console.error("Payment verification error:", error);

    return res.status(500).json({
      error: "Payment verification failed. Please contact support if charged.",
    });
  }
}
