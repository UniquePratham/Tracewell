import { MotionProvider } from "@/components/motion/motion-provider";
import { ActionFeedback } from "@/components/feedback/action-feedback";
import type { Metadata } from "next";
import { Chivo_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const chivoMono = Chivo_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-chivo-mono",
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TRACEWELL — Digital Evidence Twin & Sample Traceability",
  description:
    "Universal chain-of-custody, accidental error prevention, and Sethu-backed decentralised verification platform.",
  applicationName: "TRACEWELL",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/brand/tracewell-tab-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/tracewell-tab-64.png", sizes: "64x64", type: "image/png" },
    ],
    apple: [{ url: "/brand/tracewell-tab-180.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "TRACEWELL — Digital Evidence Twin",
    description:
      "Chain-of-custody, accidental error prevention, and Sethu-backed decentralised verification.",
    images: ["/brand/tracewell-mark.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${chivoMono.variable} ${ibmPlexSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved theme before first paint so dark mode does not flash light. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("tracewell-theme");if(t==="dark"||t==="night")document.documentElement.dataset.theme="night"}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
        <MotionProvider>{children}</MotionProvider>
        <ActionFeedback />
      </body>
    </html>
  );
}
