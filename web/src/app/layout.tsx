import type { Metadata } from "next";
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
      </body>
    </html>
  );
}
