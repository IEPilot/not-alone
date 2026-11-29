// Type declarations for pdfkit 0.21 additions that @types/pdfkit does not describe yet.
declare module "pdfkit/standard-fonts/Helvetica" {
  const font: { name: string; [key: string]: unknown };
  export default font;
}

declare module "pdfkit" {
  export function registerStdFonts(...fonts: Array<{ name: string; [key: string]: unknown }>): void;
}
