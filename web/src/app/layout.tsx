import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zuihitsu",
  description: "Graded Japanese essay-writing practice",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
        <footer>
          <Link href="/about">About</Link>
        </footer>
      </body>
    </html>
  );
}
