import type { Metadata } from 'next';
import { Open_Sans } from 'next/font/google';
import { Header } from '@/components/Header';
import './globals.css';

const openSans = Open_Sans({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-open-sans' });

export const metadata: Metadata = {
  title: 'ILMT Analyzer · Integridade e Totalidade',
  description: 'Análise de integridade e totalidade do ILMT contra o ambiente ativo do cliente',
};

// Aplica o tema salvo antes da página aparecer, para não piscar.
const themeScript = `try{var t=localStorage.getItem('tema');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={openSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Header />
        <main>{children}</main>
        <footer className="footer">
          <div className="container">
            Os arquivos são processados no seu navegador e não são enviados para servidores.
          </div>
        </footer>
      </body>
    </html>
  );
}
