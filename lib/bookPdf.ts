// Builds the book PDF on request from the chapters stored in the database,
// so the full text never lives in the public code repository.
import "server-only";
import PDFDocument, { registerStdFonts } from "pdfkit";
// pdfkit opens every document with its built-in Helvetica font, which it normally loads from a file
// inside its own package folder. Vercel leaves that file out of the deployed function, so importing it
// here makes sure it ships with the site and the book download keeps working.
import Helvetica from "pdfkit/standard-fonts/Helvetica";
import path from "path";
import { book, site } from "@/lib/site";
import type { BookChapter } from "@/lib/store";

const F = (name: string) => path.join(process.cwd(), "assets", "fonts", name);
const INK = "#1d2126";
const SOFT = "#5b6570";
const AMBER = "#b97d1c"; // readable amber on white
const NIGHT = "#111316";
const GLOW = "#e5a850";
// Cool, quiet tints for the boxes (no warm or cream fills).
const MIST = "#eef2f6"; // reflection boxes
const MIST_EDGE = "#d5dde6";
const SAGE_BG = "#e8f1ec"; // practice boxes
const SAGE_EDGE = "#a9c4b4";
const SAGE_DARK = "#3f6b52";
const GHOST = "#d5dce4"; // large chapter numerals

type Run = { text: string; italic: boolean; bold: boolean };

// Inline Markdown the chapters use: **bold**, *italic*, and \_ for a literal underscore.
function runs(s: string): Run[] {
  const out: Run[] = [];
  const parts = s.replace(/\\_/g, "_").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  for (const p of parts) {
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) out.push({ text: p.slice(2, -2), italic: false, bold: true });
    else if (p.startsWith("*") && p.endsWith("*") && p.length > 2) out.push({ text: p.slice(1, -1), italic: true, bold: false });
    else out.push({ text: p, italic: false, bold: false });
  }
  return out;
}

const font = (r: Run) => (r.bold ? (r.italic ? "BoldItalic" : "Bold") : r.italic ? "BodyItalic" : "Body");

// The opening note ("chapter-00-...") is printed before the numbered chapters, without a number.
const isOpeningNote = (slug: string) => slug.startsWith("chapter-00-");

registerStdFonts(Helvetica);

export function buildBookPdf(chapters: BookChapter[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [432, 648], // 6 x 9 inches
      margins: { top: 64, bottom: 72, left: 56, right: 56 },
      bufferPages: true,
      info: { Title: book.title, Author: site.authorFullName, Subject: book.subtitle, Creator: site.publisher },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const W = doc.page.width;
    const H = doc.page.height;
    const contentW = W - 112;

    /* ------------------------------- helpers ----------------------------- */
    const registerFonts = (d: PDFKit.PDFDocument) => {
      d.registerFont("Body", F("nunito-latin-400-normal.woff"));
      d.registerFont("BodyItalic", F("nunito-latin-400-italic.woff"));
      d.registerFont("Bold", F("nunito-latin-800-normal.woff"));
      d.registerFont("BoldItalic", F("nunito-latin-800-italic.woff"));
      d.registerFont("Mono", F("nunito-latin-700-normal.woff"));
    };
    registerFonts(doc);

    // A tall, invisible page used to measure how tall a box's content will be before drawing the box.
    const scratch = new PDFDocument({ size: [432, 8000], margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    scratch.on("data", () => {});
    registerFonts(scratch);

    const PAGE_LIMIT = H - 80; // content never runs below this on a page
    const strip = (t: string) => t.replace(/\\_/g, "_").replace(/\*\*/g, "").replace(/\*/g, "");
    const isItalicOnly = (t: string) => /^\*[^*]+\*$/.test(t) && !t.includes("\n");
    const isList = (t: string) => t.split("\n").every((l) => /^(- |\d+\. )/.test(l));

    const paragraph = (d: PDFKit.PDFDocument, text: string, x: number, width: number, center = false) => {
      const flat = text.replace(/\n/g, " ");
      if (center) {
        const rs = runs(flat);
        const allItalic = rs.every((r) => r.italic);
        d.fillColor(INK).font(allItalic ? "BodyItalic" : "Body").fontSize(10.5).text(rs.map((r) => r.text).join(""), x, d.y, {
          width,
          align: "center",
          lineGap: 5,
        });
        return;
      }
      const rs = runs(flat);
      rs.forEach((r, idx) => {
        d.fillColor(INK).font(font(r)).fontSize(10.5);
        // Later runs are passed options only (no x/y); passing undefined x/y makes pdfkit start a new line
        // at every bold or italic change.
        const opts = { width, lineGap: 4.5, continued: idx < rs.length - 1 };
        if (idx === 0) d.text(r.text, x, d.y, opts);
        else d.text(r.text, opts);
      });
    };

    type DrawOpts = { paginate: boolean; circles?: boolean; center?: boolean };

    // Draws a run of blocks (paragraphs, lists, questions, quotes) starting at the current position.
    const drawBlocks = (d: PDFKit.PDFDocument, blocks: string[], x: number, w: number, o: DrawOpts) => {
      for (let i = 0; i < blocks.length; i++) {
        const t = blocks[i];
        if (t.startsWith(">")) {
          const m = t.replace(/^>\s?/gm, "").match(/^\*\*(.+?)\*\*\s*([\s\S]*)$/);
          const label = (m ? m[1] : "").replace(/\.$/, "").toUpperCase();
          const text = m ? m[2] : t.replace(/^>\s?/gm, "");
          const bx = x + 14;
          const bw = w - 14;
          d.font("Body").fontSize(10.5);
          const textH = d.heightOfString(text, { width: bw, lineGap: 4 }) + 24;
          if (o.paginate && d.y + textH > PAGE_LIMIT) d.addPage();
          const y0 = d.y;
          d.fillColor(AMBER).font("Mono").fontSize(7.5).text(label, bx, y0, { width: bw, characterSpacing: 1.4 });
          d.moveDown(0.4);
          d.fillColor(SOFT).font("BodyItalic").fontSize(10.5).text(text, bx, d.y, { width: bw, lineGap: 4 });
          d.moveTo(x, y0 - 1).lineTo(x, d.y).lineWidth(1.2).strokeColor(AMBER).stroke();
          d.x = x;
          d.moveDown(1.1);
        } else if (isItalicOnly(t) && !o.center) {
          // Questions the reader might ask themselves: set apart as a quiet pull-quote.
          const group = [t];
          while (i + 1 < blocks.length && isItalicOnly(blocks[i + 1])) group.push(blocks[++i]);
          const qx = x + 16;
          const qw = w - 16;
          d.font("BodyItalic").fontSize(11.5);
          const qh = group.reduce((sum, g) => sum + d.heightOfString(strip(g), { width: qw, lineGap: 4 }) + 5, 0);
          if (o.paginate && d.y + qh > PAGE_LIMIT) d.addPage();
          const y0 = d.y;
          for (const g of group) {
            d.fillColor(SOFT).font("BodyItalic").fontSize(11.5).text(strip(g), qx, d.y, { width: qw, lineGap: 4 });
            d.y += 5;
          }
          d.moveTo(x + 3, y0 + 1).lineTo(x + 3, d.y - 6).lineWidth(1.6).strokeColor(AMBER).stroke();
          d.x = x;
          d.moveDown(0.9);
        } else if (isList(t)) {
          for (const line of t.split("\n")) {
            const m = line.match(/^(- |(\d+)\. )(.*)$/)!;
            if (o.paginate && d.y > PAGE_LIMIT - 20) d.addPage();
            const y = d.y;
            if (m[2] && o.circles) {
              d.circle(x + 8, y + 7, 7.5).fill(SAGE_DARK);
              d.fillColor("#ffffff").font("Mono").fontSize(8).text(m[2], x + 1, y + 3.4, { width: 14, align: "center", lineBreak: false });
              d.y = y;
              paragraph(d, m[3], x + 26, w - 26);
            } else {
              if (m[2]) d.fillColor(AMBER).font("Mono").fontSize(10).text(`${m[2]}.`, x + 4, y, { width: 16, lineBreak: false });
              else d.circle(x + 8, y + 6.2, 2).fill(AMBER);
              d.y = y;
              paragraph(d, m[3], x + 22, w - 22);
            }
            d.x = x;
            d.moveDown(0.4);
          }
          d.moveDown(0.5);
        } else {
          paragraph(d, t, x, w, o.center);
          d.x = x;
          d.moveDown(o.center ? 0.8 : 0.9);
        }
      }
    };

    // Draws a shaded box around whatever `inner` writes. If it will not fit on the page, it starts on a new one.
    const box = (
      style: { bg: string; edge: string; bar?: string },
      inner: (d: PDFKit.PDFDocument, x: number, w: number) => void,
    ): boolean => {
      const padX = 16;
      const padY = 14;
      const ix = 56 + padX;
      const iw = contentW - padX * 2;
      scratch.y = 0;
      scratch.x = 0;
      inner(scratch, 0, iw);
      const innerH = scratch.y - 10; // the last paragraph leaves a little trailing space
      const boxH = innerH + padY * 2;
      if (doc.y + boxH > PAGE_LIMIT) {
        if (boxH > PAGE_LIMIT - 64) return false; // too tall for one page: caller draws it plainly
        doc.addPage();
      }
      const y0 = doc.y;
      doc.roundedRect(56, y0, contentW, boxH, 6).fillAndStroke(style.bg, style.edge);
      if (style.bar) doc.rect(56, y0 + 10, 3, boxH - 20).fill(style.bar);
      // Write the content with the x offset applied: measure used x=0, so shift by drawing at ix.
      doc.y = y0 + padY;
      inner(doc, ix, iw);
      doc.x = 56;
      doc.y = y0 + boxH + 16;
      return true;
    };

    /* ------------------------------- cover ------------------------------- */
    doc.rect(0, 0, W, H).fill(NIGHT);
    doc.image(path.join(process.cwd(), "public", "book-cover.jpg"), 0, 0, { cover: [W, H], align: "center", valign: "center" });
    doc.page.margins.bottom = 0;

    /* ----------------------------- front matter -------------------------- */
    doc.addPage();
    doc.page.margins.bottom = 0;
    doc.fillColor(INK).font("Mono").fontSize(8.5).text("ABOUT THIS BOOK", 56, 64, { characterSpacing: 1.5 });
    doc.moveDown(1.2);
    doc.font("Body").fontSize(10.5).fillColor(INK).text(
      "This book is not a program and it will not ask you to fix yourself before morning. Read a page, or a chapter, or just one line. Stop whenever you like. Each chapter ends with a small practice, and each has a question you can answer or ignore.",
      56,
      doc.y,
      { width: contentW, lineGap: 5 },
    );
    doc.moveDown(1);
    doc.text(
      "It offers companionship and reflection. It is not medical or mental health treatment, and it is not a substitute for care from a professional.",
      56,
      doc.y,
      { width: contentW, lineGap: 5 },
    );
    doc.moveDown(1.6);
    box({ bg: MIST, edge: MIST_EDGE, bar: AMBER }, (d, x, w) => {
      d.fillColor(AMBER).font("Mono").fontSize(8.5).text("IF TONIGHT IS HEAVY", x, d.y, { width: w, characterSpacing: 1.5 });
      d.moveDown(0.8);
      d.fillColor(INK).font("Body").fontSize(10.5).text(
        "If you might act on thoughts of ending your life, or you are in immediate danger, please reach out to someone right now.",
        x,
        d.y,
        { width: w, lineGap: 5 },
      );
      d.moveDown(0.7);
      d.font("Bold").text("Call or text 988", x, d.y, { width: w, continued: true }).font("Body").text("  (United States, free, 24 hours)");
      d.font("Bold").text("Text HOME to 741741", x, d.y, { width: w, continued: true }).font("Body").text("  (Crisis Text Line)");
      d.font("Bold").text("Call 911", x, d.y, { width: w, continued: true }).font("Body").text("  for an immediate emergency");
      d.moveDown(0.7);
      d.fillColor(SOFT).font("Body").fontSize(9.5).text("Outside the United States, findahelpline.com lists free, confidential helplines by country.", x, d.y, {
        width: w,
        lineGap: 4,
      });
      d.moveDown(0.8);
    });
    doc.fillColor(SOFT).font("Mono").fontSize(8).text(
      `© ${new Date().getFullYear()} ${site.authorFullName}. Published by ${site.publisher}. For your personal use. Please do not share or resell this file.`,
      56,
      H - 90,
      { width: contentW, lineGap: 3 },
    );

    /* ------------------------------- contents ---------------------------- */
    doc.addPage();
    const tocPage = doc.bufferedPageRange().count - 1;
    doc.fillColor(INK).font("Mono").fontSize(8.5).text("CONTENTS", 56, 64, { characterSpacing: 1.5 });
    doc.moveTo(56, doc.y + 6).lineTo(80, doc.y + 6).lineWidth(1.5).strokeColor(AMBER).stroke();
    doc.moveDown(1.6);
    const tocY: number[] = [];
    let tocNumber = 0;
    chapters.forEach((c) => {
      const y = doc.y;
      tocY.push(y);
      const num = isOpeningNote(c.slug) ? "" : String(++tocNumber).padStart(2, "0");
      doc.fillColor(AMBER).font("Mono").fontSize(8.5).text(num, 56, y + 1.5, { width: 28, lineBreak: false });
      doc.fillColor(INK).font("Body").fontSize(10.5).text(c.title, 90, y, { width: contentW - 34 - 30, lineGap: 2 });
      doc.moveDown(0.55);
    });

    /* ------------------------------- chapters ---------------------------- */
    type Section = { heading: string | null; blocks: string[] };
    const splitSections = (body: string): Section[] => {
      const out: Section[] = [{ heading: null, blocks: [] }];
      for (const block of body.split(/\n{2,}/)) {
        const t = block.trim();
        if (!t) continue;
        if (t.startsWith("## ")) {
          const [first, ...rest] = t.split("\n");
          out.push({ heading: first.slice(3).trim(), blocks: [] });
          const remainder = rest.join("\n").trim();
          if (remainder) out[out.length - 1].blocks.push(remainder);
        } else out[out.length - 1].blocks.push(t);
      }
      return out;
    };

    const chapterStart: number[] = [];
    let chapterNumber = 0;
    chapters.forEach((c) => {
      doc.addPage();
      chapterStart.push(doc.bufferedPageRange().count - 1);
      const opening = isOpeningNote(c.slug);
      if (opening) {
        doc.fillColor(AMBER).font("Mono").fontSize(8.5).text("BEFORE WE BEGIN", 56, 96, { characterSpacing: 2 });
        doc.moveDown(0.5);
      } else {
        const num = String(++chapterNumber).padStart(2, "0");
        doc.fillColor(GHOST).font("Bold").fontSize(58).text(num, 56, 74, { characterSpacing: 2, lineBreak: false });
        doc.fillColor(AMBER).font("Mono").fontSize(8.5).text(`CHAPTER ${num}`, 56, 138, { characterSpacing: 2 });
        doc.moveDown(0.5);
      }
      doc.fillColor(INK).font("Bold").fontSize(21).text(c.title, 56, doc.y, { width: contentW, lineGap: 4 });
      doc.moveTo(56, doc.y + 8).lineTo(88, doc.y + 8).lineWidth(1.5).strokeColor(AMBER).stroke();
      doc.moveDown(1.8);

      for (const sec of splitSections(c.body)) {
        const kind = !sec.heading
          ? "plain"
          : /reflect/i.test(sec.heading)
            ? "reflect"
            : /practice|handrail/i.test(sec.heading)
              ? "practice"
              : /before you turn the page/i.test(sec.heading)
                ? "closing"
                : "section";

        if (kind === "plain") {
          drawBlocks(doc, sec.blocks, 56, contentW, { paginate: true });
          continue;
        }

        if (kind === "reflect" || kind === "practice") {
          const heading = sec.heading!;
          const ok = box(
            kind === "reflect" ? { bg: MIST, edge: MIST_EDGE, bar: AMBER } : { bg: SAGE_BG, edge: SAGE_EDGE },
            (d, x, w) => {
              if (kind === "reflect") {
                d.fillColor(AMBER).font("Mono").fontSize(8.5).text(heading.toUpperCase(), x, d.y, { width: w, characterSpacing: 1.6 });
                d.moveDown(0.9);
              } else {
                d.fillColor(SAGE_DARK).font("Mono").fontSize(8).text("A SMALL PRACTICE", x, d.y, { width: w, characterSpacing: 1.6 });
                d.moveDown(0.5);
                d.fillColor(INK).font("Bold").fontSize(12.5).text(heading, x, d.y, { width: w, lineGap: 3 });
                d.moveDown(0.8);
              }
              drawBlocks(d, sec.blocks, x, w, { paginate: false, circles: kind === "practice" });
            },
          );
          if (ok) continue;
        }

        if (kind === "closing") {
          if (doc.y > H - 230) doc.addPage();
          else doc.moveDown(1);
          const cx = W / 2;
          [-9, 0, 9].forEach((dx) => doc.circle(cx + dx, doc.y + 3, 1.6).fill(AMBER));
          doc.y += 18;
          doc.fillColor(INK).font("Bold").fontSize(13).text(sec.heading!, 80, doc.y, { width: W - 160, align: "center", lineGap: 3 });
          doc.moveDown(0.9);
          drawBlocks(doc, sec.blocks, 80, W - 160, { paginate: true, center: true });
          continue;
        }

        // An ordinary section: a short amber rule, then the heading and its text.
        if (doc.y > H - 150) doc.addPage();
        else doc.moveDown(0.8);
        doc.moveTo(56, doc.y).lineTo(80, doc.y).lineWidth(1.5).strokeColor(AMBER).stroke();
        doc.y += 9;
        doc.fillColor(INK).font("Bold").fontSize(13).text(sec.heading!, 56, doc.y, { width: contentW, lineGap: 3 });
        doc.moveDown(0.7);
        drawBlocks(doc, sec.blocks, 56, contentW, { paginate: true });
      }
    });

    /* ------------------------------- closing ----------------------------- */
    doc.addPage();
    const closingPage = doc.bufferedPageRange().count - 1;
    doc.fillColor(AMBER).circle(W / 2, 200, 3).fill();
    doc.fillColor(INK).font("BodyItalic").fontSize(12).text(
      "If you are awake tonight, you are not the only one. Somewhere, a light is on in another window for the same reason.",
      72,
      230,
      { width: W - 144, align: "center", lineGap: 7 },
    );
    doc.moveDown(2);
    doc.fillColor(SOFT).font("Mono").fontSize(8.5).text(site.name.toUpperCase(), { align: "center", characterSpacing: 1.5 });

    /* --------------------- contents page numbers, headers ---------------- */
    doc.switchToPage(tocPage);
    doc.page.margins.bottom = 0;
    chapters.forEach((c, i) => {
      doc.fillColor(SOFT).font("Mono").fontSize(8.5).text(String(chapterStart[i] + 1), W - 56 - 26, tocY[i] + 1.5, {
        width: 26,
        align: "right",
        lineBreak: false,
      });
    });
    chapters.forEach((c, i) => {
      const last = (i + 1 < chapters.length ? chapterStart[i + 1] : closingPage) - 1;
      for (let p = chapterStart[i] + 1; p <= last; p++) {
        doc.switchToPage(p);
        doc.page.margins.bottom = 0;
        doc.fillColor(SOFT).font("Mono").fontSize(7).text(c.title.toUpperCase(), 56, 34, {
          width: contentW,
          align: "center",
          characterSpacing: 1.4,
          lineBreak: false,
        });
      }
    });

    /* ---------------------------- page numbers --------------------------- */
    const range = doc.bufferedPageRange();
    for (let i = 2; i < range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      doc.fillColor(SOFT).font("Mono").fontSize(8);
      doc.text(String(i + 1), 0, H - 44, { width: W, align: "center", lineBreak: false });
    }
    scratch.end();
    doc.end();
  });
}
