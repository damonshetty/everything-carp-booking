import './globals.css';
import Tabs from './tabs';
export const metadata = { title: { default: 'Everything Carp booking (TEST)', template: '%s · Everything Carp' }, description: 'Find carp fishing venues and book a swim. TEST copy with fake venues and no real payments.', robots: { index: false, follow: false } };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB"><body>
    <div className="banner" data-testid="test-banner">TEST VERSION: fake venues, no real payments</div>
    {children}<Tabs /></body></html>;
}
