import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PlatformCRM — Owner Outreach",
  description: "Group HUD multifamily properties by management contact and send email outreach.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
