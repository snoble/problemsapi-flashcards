import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import 'flashcards-core/flashcards.css';
import '@/app/addition.css';

export const metadata: Metadata = {
  title: 'Little addition flashcards',
  description: 'Multiple-choice picture addition flashcards for 4-year-olds on the Problems API.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
