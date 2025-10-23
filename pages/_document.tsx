import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="id">
      <Head>
        {/* Favicon */}
        <link rel="icon" href="/Logo.png" />
        <link rel="apple-touch-icon" href="/Logo.png" />
        
        {/* Meta tags */}
        <meta name="description" content="TYPETIPES - Modern typing test application with ranked mode, custom texts, and real-time leaderboard" />
        <meta name="keywords" content="typing test, typing speed, wpm, words per minute, typing practice" />
        <meta name="author" content="TypeTipes" />
        
        {/* Open Graph / Facebook */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content="⚡ TYPETIPES - Typing Test" />
        <meta property="og:description" content="Test your typing speed and compete on the global leaderboard!" />
        <meta property="og:image" content="/Logo.png" />
        
        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="⚡ TYPETIPES - Typing Test" />
        <meta name="twitter:description" content="Test your typing speed and compete on the global leaderboard!" />
        <meta name="twitter:image" content="/Logo.png" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
