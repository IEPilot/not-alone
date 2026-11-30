import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { markPurchaseEmailed, recordPurchase } from "@/lib/store";
import { sendBookDelivery } from "@/lib/email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TOLERANCE_SECONDS = 300;

// Checks Stripe's signature on the raw request body, so only Stripe can trigger a delivery.
function validSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex");
  const a = Buffer.from(expected);
  return signatures.some((sig) => {
    const b = Buffer.from(sig);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new NextResponse("Webhook is not configured.", { status: 500 });

  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("stripe-signature"), secret)) {
    return new NextResponse("Invalid signature.", { status: 400 });
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad payload.", { status: 400 });
  }

  if (event.type !== "checkout.session.completed") return NextResponse.json({ received: true });

  const session = event.data?.object;
  // This Stripe account also sells other products, so only act on this book's checkouts.
  if (!session || session.metadata?.site !== "not-alone-at-midnight") return NextResponse.json({ received: true });
  // "no_payment_required" covers 100%-off codes (gifts, review copies, tests).
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    return NextResponse.json({ received: true });
  }

  const email: string | undefined = session.customer_details?.email || session.customer_email || undefined;
  if (!email) {
    console.error("Book purchase without an email address:", session.id);
    return NextResponse.json({ received: true });
  }

  try {
    const purchase = await recordPurchase(session.id, email);
    if (!purchase.emailed_at) {
      const sent = await sendBookDelivery(purchase.email, purchase.token);
      if (!sent) return new NextResponse("Email not sent, please retry.", { status: 500 });
      await markPurchaseEmailed(session.id);
    }
  } catch (err) {
    console.error("Book delivery failed:", err);
    return new NextResponse("Delivery failed, please retry.", { status: 500 });
  }
  return NextResponse.json({ received: true });
}
