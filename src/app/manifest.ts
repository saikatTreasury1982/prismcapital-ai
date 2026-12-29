import type { MetadataRoute } from 'next';

/** Name and icon used when the app is added to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Prism Capital',
    short_name: 'Prism',
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f7fb',
    theme_color: '#f6f7fb',
    icons: [
      { src: '/prism-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/prism-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/prism-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
