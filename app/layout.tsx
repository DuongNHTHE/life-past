import Providers from './providers';
import './globals.css';
export const metadata = {
  title: 'Our Story — Những điều đáng nhớ',
  description: 'Album kỷ niệm riêng tư của bạn.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
