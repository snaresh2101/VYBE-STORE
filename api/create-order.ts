
import { createClient } from "@supabase/supabase-js";
import Razorpay from "razorpay";
import { randomBytes } from "crypto";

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
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Please log in first." });
    }

    const token = authorization.substring(7);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({ error: "Invalid customer session." });
    }

    const { items, address } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Your cart is empty." });
    }

    if (
      !address ||
      !address.fullName?.trim() ||
      !address.phone?.trim() ||
      !address.addressLine?.trim() ||
      !address.city?.trim() ||
      !address.state?.trim() ||
      !address.pincode?.trim()
    ) {
      return res.status(400).json({
        error: "Please provide all required delivery details.",
      });
    }

    // Combine duplicate variants and validate quantities.
    const quantities = new Map<string, number>();

    for (const item of items) {
      if (
        typeof item.variantId !== "string" ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 10
      ) {
        return res.status(400).json({
          error: "Invalid cart item or quantity.",
        });
      }

      const current = quantities.get(item.variantId) || 0;
      quantities.set(item.variantId, current + item.quantity);
    }

    if (quantities.size > 20) {
      return res.status(400).json({
        error: "Too many different products in your cart.",
      });
    }

    const variantIds = [...quantities.keys()];

    const { data: variants, error: variantError } = await supabase
      .from("vybe_product_variants")
      .select("id, product_id, size, color, stock_quantity, is_available")
      .in("id", variantIds);

    if (variantError || !variants || variants.length !== variantIds.length) {
      return res.status(400).json({
        error: "One or more products are no longer available.",
      });
    }

    const productIds = [...new Set(variants.map((v) => v.product_id))];

    const { data: products, error: productError } = await supabase
      .from("products")
      .select("id, name, price, is_active")
      .in("id", productIds);

    if (productError || !products) {
      return res.status(500).json({
        error: "Could not verify products.",
      });
    }

    let subtotal = 0;
    const orderItems = [];

    for (const variant of variants) {
      const quantity = quantities.get(variant.id)!;

      const product = products.find(
        (p) => p.id === variant.product_id
      );

      if (
        !product ||
        !product.is_active ||
        !variant.is_available ||
        variant.stock_quantity < quantity
      ) {
        return res.status(400).json({
          error: "A product is unavailable or has insufficient stock.",
        });
      }

      const unitPrice = Number(product.price);

      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return res.status(400).json({
          error: "Invalid product price.",
        });
      }

      subtotal += unitPrice * quantity;

      orderItems.push({
        product_id: product.id,
        variant_id: variant.id,
        product_name: product.name,
        size: variant.size,
        color: variant.color,
        quantity,
        unit_price: unitPrice,
      });
    }

    // Initial integration: free shipping.
    const shippingFee = 0;
    const total = Number((subtotal + shippingFee).toFixed(2));
    const amountInPaise = Math.round(total * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 100) {
      return res.status(400).json({
        error: "Order amount must be at least ₹1.",
      });
    }

    const orderNumber =
      "VYBE-" +
      Date.now().toString() +
      "-" +
      randomBytes(3).toString("hex").toUpperCase();

    // Create the pending database order.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        user_id: user.id,
        order_number: orderNumber,
        status: "pending",
        subtotal,
        shipping_fee: shippingFee,
        total,
        currency: "INR",
        shipping_address: address,
        payment_status: "created",
      })
      .select("id, order_number")
      .single();

    if (orderError || !order) {
      console.error("Supabase order creation:", orderError);
      return res.status(500).json({
        error: "Could not create your order.",
      });
    }

    // Create the Razorpay order using the server-calculated amount.
    let razorpayOrder;

    try {
      razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: orderNumber,
      });
    } catch (error) {
      console.error("Razorpay order creation:", error);

      await supabase
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", order.id);

      return res.status(502).json({
        error: "Payment gateway could not create the order. Please retry.",
      });
    }

    const { error: updateError } = await supabase
      .from("orders")
      .update({
        razorpay_order_id: razorpayOrder.id,
      })
      .eq("id", order.id);

    if (updateError) {
      console.error("Saving Razorpay order ID:", updateError);

      return res.status(500).json({
        error: "Could not save payment details. Please contact support.",
      });
    }

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(
        orderItems.map((item) => ({
          ...item,
          order_id: order.id,
        }))
      );

    if (itemsError) {
      console.error("Saving order items:", itemsError);

      return res.status(500).json({
        error: "Could not save order items. Please contact support.",
      });
    }

    return res.status(200).json({
      success: true,
      internalOrderId: order.id,
      orderNumber: order.order_number,
      razorpayOrderId: razorpayOrder.id,
      amount: amountInPaise,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error("Create order error:", error);

    return res.status(500).json({
      error: "Something went wrong while creating your order.",
    });
  }
}
