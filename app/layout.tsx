import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'The Ruggier Family',
  description: 'A private family history and genealogy website',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                document.documentElement.classList.toggle('dark', theme === 'dark');
              })();
            `,
          }}
        />
      </head>
      <body className="bg-stone-100 dark:bg-stone-900 text-stone-900 dark:text-stone-100 min-h-screen">
        {children}
      </body>
    </html>
  )
}
