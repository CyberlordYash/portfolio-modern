import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import PageLoader from "@/components/PageLoader";
import SmoothScroll from "@/components/SmoothScroll";

/* Inter Tight carries everything you read: light at display sizes, with
   its true italic answering on the second line of a heading. Space Mono
   handles captions, labels and small print. */
// Files live in the repo, so a build never depends on reaching Google Fonts.
const display = localFont({
  src: [
    { path: "./fonts/InterTight.woff2", weight: "300 500", style: "normal" },
    { path: "./fonts/InterTight-Italic.woff2", weight: "300 500", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
});
const mono = localFont({
  src: [
    { path: "./fonts/SpaceMono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/SpaceMono-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  adjustFontFallback: false,
});

// 1. Dynamic Viewport Configuration
// One theme, so one chrome colour — this used to be a light/dark pair
// fixed up at runtime by the solar provider.
export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

// 2. SEO Metadata
export const metadata: Metadata = {
  title: {
    default: "Yash Sachan | Software Engineer",
    template: "%s | Yash Sachan", // Allows sub-pages to look like "Projects | Yash Sachan"
  },
  description:
    "Software Engineer specializing in High-Performance Backend Systems, Golang, and HFT Infrastructure. Building scalable distributed systems at Zanskar Research.",
  keywords: [
    "Yash Sachan",
    "Backend Engineer",
    "Software Engineer",
    "Golang Developer",
    "HFT Engineer",
    "Spring Boot",
    "Distributed Systems",

    "High Frequency Trading",
    "HFT",
    "API Development",
    "IIIT Sonepat",
    "Zanskar Research",
    "Java Spring Boot",
  ],
  authors: [{ name: "Yash Sachan", url: "https://www.yashsachan.com" }],
  creator: "Yash Sachan",
  metadataBase: new URL("https://www.yashsachan.com"),

  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Yash Sachan | Backend & Systems Engineer",
    description: "Specializing in Golang, HFT, and Low-Latency Infrastructure.",
    url: "https://www.yashsachan.com",
    siteName: "Yash Sachan Portfolio",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Yash Sachan | Software Engineer",
    description: "Backend Developer specializing in Golang and HFT Systems.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    /* No `dark` class and no solar pre-paint script. The palette is a
       constant now, so there is nothing to resolve before first paint —
       which also removes the blocking inline script that used to sit
       ahead of the body. */
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${display.variable} ${mono.variable} font-sans antialiased`}
      >
        <a href="#home" className="skip-link">
          Skip to content
        </a>
        <PageLoader />
        <SmoothScroll>
          <main className="relative z-10">{children}</main>
        </SmoothScroll>

        {/* Structured Data: Professional Person Schema */}
        <Script
          id="structured-data"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Person",
              name: "Yash Sachan",
              url: "https://www.yashsachan.com",
              jobTitle: "Software Engineer",
              worksFor: {
                "@type": "Organization",
                name: "Zanskar Research",
              },
              alumniOf: {
                "@type": "CollegeOrUniversity",
                name: "IIIT Sonepat",
              },
              description:
                "Software Engineer focused on Backend, HFT, and distributed systems.",
              sameAs: [
                "https://github.com/cyberlordyash",
                "https://www.linkedin.com/in/yashsachan321/",
                "https://leetcode.com/u/yashsachan/",
              ],
            }),
          }}
        />

        {/* Google Analytics */}
        <Script
          strategy="afterInteractive"
          src={`https://www.googletagmanager.com/gtag/js?id=G-KNCPRRLQFR`}
        />
        <Script
          id="ga-init"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-KNCPRRLQFR');
            `,
          }}
        />
      </body>
    </html>
  );
}
