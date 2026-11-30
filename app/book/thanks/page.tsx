import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findPurchaseBySession } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Thank you", robots: { index: false, follow: false } };

export default async function ThanksPage({ searchParams }: { searchParams: { k?: string; s?: string } }) {
  // New flow: Stripe sends the buyer here with their own checkout id. Old flow: the shared ?k= key.
  const legacyKey = process.env.BOOK_DOWNLOAD_KEY || "";
  const legacyOk = Boolean(legacyKey) && searchParams.k === legacyKey;
  const sessionId = searchParams.s || "";
  if (!legacyOk && !sessionId) notFound();

  const purchase = !legacyOk && sessionId ? await findPurchaseBySession(sessionId) : null;
  const downloadHref = legacyOk
    ? `/book/download?k=${encodeURIComponent(legacyKey)}`
    : purchase
      ? `/book/download?t=${encodeURIComponent(purchase.token)}`
      : null;
  if (!legacyOk && !purchase && !/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId)) notFound();

  return (
    <section className="section">
      <div className="narrow">
        <p className="eyebrow">Thank you</p>
        <h1>{downloadHref ? "Your copy is ready." : "Your copy is on its way."}</h1>
        <div className="prose">
          <p>
            Thank you for being here. I hope these pages keep you company on the long nights. Your receipt is on its way
            to your email from Stripe.
          </p>
          {downloadHref ? (
            <>
              <p>
                <a className="btn" href={downloadHref}>
                  Download the book (PDF)
                </a>
              </p>
              <p className="muted">
                I am also emailing you a private download link, so you can come back to it any time. If the email does
                not arrive, check your spam folder or reply to your Stripe receipt and I will send a fresh copy.
              </p>
            </>
          ) : (
            <p className="muted">
              I am sending your private download link to your email right now. It usually arrives within a minute. If
              you do not see it, check your spam folder, or refresh this page in a moment.
            </p>
          )}
          <p>
            If tonight is heavy, call or text <strong>988</strong> (United States), or see the{" "}
            <Link href="/resources">resources page</Link>.
          </p>
        </div>
      </div>
    </section>
  );
}
