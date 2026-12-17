import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RoboVerse — Interactive Six-Axis Robot Arm Studio',
  description:
    'A clean studio exhibit with a six-axis robot arm you can jog, pick and place, steer with hand tracking, and inspect through forward and inverse kinematics.',
  openGraph: {
    title: 'RoboVerse — Interactive Six-Axis Robot Arm Studio',
    description:
      'Jog a six-axis 3D robot arm in any direction, steer it with hand gestures, or run an automatic pick-and-place sequence — all on-device in the browser.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RoboVerse — Interactive Six-Axis Robot Arm Studio',
    description:
      'Jog a six-axis 3D robot arm in any direction, steer it with hand gestures, and inspect the kinematics behind every move.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#08090c',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body
        className="min-h-[100dvh] overflow-x-hidden bg-[#08090c] font-sans text-white/90 antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
