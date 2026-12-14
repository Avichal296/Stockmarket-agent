import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Northstar | Investment OS", description: "A transparent, risk-aware investment operating system." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
