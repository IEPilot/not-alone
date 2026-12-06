import type { Metadata } from "next";
import Link from "next/link";
import JournalApp from "@/components/JournalApp";

export const metadata: Metadata = {
  title: "Journal",
  description:
    "A private place to put the night down: what is loudest in your head, the feeling underneath, what set it off, and one small thing that might help. It stays on your device.",
};

export default function JournalPage() {
  return (
    <>
      <section className="narrow page-head">
        <p className="eyebrow">Journal</p>
        <h1>Put the night down on paper</h1>
        <p className="lede">
          Four small questions for the hours when your thoughts will not settle. No one reads this but you.
        </p>
        <p className="form-note">
          What you write stays in this browser, on this device. It is never sent to the site, and I never see it. If you
          would rather leave a note for others to read, there is <Link href="/notes">Notes</Link>.
        </p>
      </section>

      <section className="narrow journal-wrap" aria-label="Your journal">
        <JournalApp />
      </section>
    </>
  );
}
