import './globals.css';
import Tabs from './tabs';
export const metadata = { title: 'Everything Carp booking (TEST)' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB"><body>
    <div className="banner" data-testid="test-banner">TEST VERSION: fake venues, no real payments</div>
    {children}<Tabs /></body></html>;
}
