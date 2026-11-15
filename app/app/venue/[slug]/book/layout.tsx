// The book flow is never indexable: dates and swim state stay out of search results.
export const metadata = { robots: { index: false, follow: false } };
export default function L({ children }: { children: React.ReactNode }) { return children; }
