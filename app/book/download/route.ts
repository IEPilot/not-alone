import { NextRequest, NextResponse } from "next/server";
import { findPurchaseByToken, listBookChapters, noteDownload } from "@/lib/store";
import { buildBookPdf } from "@/lib/bookPdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Each buyer has their own private token (?t=), emailed to them after payment.
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t");
  const purchase = token ? await findPurchaseByToken(token) : null;
  if (!purchase) {
    return new NextResponse("This download link is not valid. If you bought the book, reply to your receipt email and I will send you a fresh link.", {
      status: 403,
    });
  }
  const chapters = await listBookChapters();
  if (chapters.length === 0) return new NextResponse("The book is not ready yet.", { status: 404 });
  const pdf = await buildBookPdf(chapters);
  await noteDownload(purchase).catch(() => {});
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Not-Alone-at-Midnight.pdf"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
