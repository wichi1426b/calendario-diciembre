import './globals.css';
import Preconnect from './Preconnect';

export const metadata = {
  title: 'Nuestro Diciembre 💌',
  description: 'Un calendario solo para ti',
  robots: { index: false, follow: false },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2b0f1a',
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <Preconnect />
        {children}
      </body>
    </html>
  );
}
