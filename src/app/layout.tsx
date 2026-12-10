import type { Metadata } from 'next';
import { Open_Sans } from 'next/font/google';
import { Header } from '@/components/Header';
import './globals.css';

const openSans = Open_Sans({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-open-sans' });

export const metadata: Metadata = {
  title: 'ILMT Analyzer · Coverage check for IBM audits',
  description: 'Cross-check IBM ILMT data against vCenter, ServiceNow CMDB and Tanium to find coverage gaps before an IBM audit',
};

// Apply the saved theme before the page paints, to avoid a flash.
const themeScript = `try{var t=localStorage.getItem('tema');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={openSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Header />
        <main>{children}</main>
        <footer className="footer">
          <div className="container">
            Files are processed in your browser and are never uploaded to a server.
          </div>
        </footer>
      </body>
    </html>
  );
}
