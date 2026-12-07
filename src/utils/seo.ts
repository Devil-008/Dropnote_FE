import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE_ORIGIN = 'https://dropnote.tech';

interface RouteMeta {
  title: string;
  description: string;
  keywords?: string;
  robots: string;
  canonicalPath: string;
}

const DEFAULT_KEYWORDS =
  'DropNote, free file sharing, temporary file sharing, share files without signup, free large file transfer 5 GB, free online notepad, free whiteboard, screen mirror, free screen share, free screen record, free screen recorder, P2P WebRTC screen sharing, AES-256 E2EE';

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === '/') {
    return {
      title: 'DropNote | Free File Sharing (5 GB), Screen Mirror, Free Whiteboard & Screen Recorder',
      description:
        'DropNote (dropnote.tech) is an account-free ephemeral workspace built by Devil-008. Free file sharing up to 5 GB with AES-256 E2EE, live collaborative notepads, free online whiteboard with PNG/SVG export, and free P2P screen mirror & 60-min screen recorder.',
      keywords: DEFAULT_KEYWORDS,
      robots: 'index, follow',
      canonicalPath: '/',
    };
  }

  if (pathname === '/share') {
    return {
      title: 'Free File Sharing & Encrypted Large Transfer (Up to 5 GB) | DropNote',
      description:
        'Free file sharing up to 5 GB with no signup. Upload via zero-VPS direct transfer or 5 MB chunks with optional AES-256-GCM E2EE, QR code, live speed & ETA, and automatic 10-minute expiration.',
      keywords:
        'free file sharing, send large files free, temporary file sharing, share files without login, 5 GB file transfer, AES-256 E2EE file sharing, 6 digit share code, QR file share',
      robots: 'index, follow',
      canonicalPath: '/share',
    };
  }

  if (pathname === '/notes') {
    return {
      title: 'Free Live Collaborative Notepad Online | DropNote',
      description:
        'Create an instant 6-digit collaborative notepad room for free with slash commands, checklists, code blocks, Markdown/PDF export, optional passcode lock, and 30-minute post-close auto-expiry.',
      keywords:
        'free online notepad, live collaborative notepad, real-time shared notes, no login notepad, markdown export notepad, ephemeral notes',
      robots: 'index, follow',
      canonicalPath: '/notes',
    };
  }

  if (pathname === '/board') {
    return {
      title: 'Free Online Whiteboard & Collaborative Sticky Notes | DropNote',
      description:
        'Free online whiteboard with zero login: draw shapes, arrows, sticky notes, freehand sketches, and editable text together in real time with live cursors and 1-click PNG or SVG export.',
      keywords:
        'free whiteboard, free online whiteboard, collaborative whiteboard no login, online sticky notes board, free drawing board PNG SVG export',
      robots: 'index, follow',
      canonicalPath: '/board',
    };
  }

  if (pathname.startsWith('/board/')) {
    return {
      title: 'Live Whiteboard | DropNote',
      description: 'Real-time collaborative whiteboard canvas on DropNote.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname === '/screen') {
    return {
      title: 'Free Screen Mirror, P2P Screen Share & 60m Screen Recorder | DropNote',
      description:
        'Free browser screen mirror and P2P screen share with a 6-digit code, host-moderated room voice, live paint annotations, and free 60-minute screen recording with zero watermark or login.',
      keywords:
        'screen mirror, free screen mirror online, free screen share, free screen record, free screen recorder online, browser screen recorder no watermark, 60 min free screen recording, P2P WebRTC screen sharing, annotated screen share',
      robots: 'index, follow',
      canonicalPath: '/screen',
    };
  }

  if (pathname.startsWith('/screen/')) {
    return {
      title: 'Live Screen Stream | DropNote',
      description: 'Watch a live peer-to-peer shared screen on DropNote.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname === '/remote') {
    return {
      title: 'QR Remote Desktop Control (Zero-VPS P2P) | DropNote',
      description:
        'Scan a zero-knowledge QR code from your phone or tablet to view and control your laptop or PC in real time with smooth mouse movement, scroll, left/right clicks, and explicit permission popups.',
      keywords:
        'QR remote desktop, control PC from phone, WebRTC P2P remote control, zero VPS remote desktop, mobile trackpad for PC',
      robots: 'index, follow',
      canonicalPath: '/remote',
    };
  }

  if (pathname.startsWith('/remote/')) {
    return {
      title: 'Remote Desktop Controller | DropNote',
      description: 'Connect and control a remote desktop session peer-to-peer on DropNote.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/s/')) {
    return {
      title: 'Shared File Download | DropNote',
      description: 'Inspect and download an encrypted ephemeral file share on DropNote.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/notes/')) {
    return {
      title: 'Collaborative Room | DropNote',
      description: 'Real-time collaborative notepad workspace on DropNote.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  if (pathname.startsWith('/admin')) {
    return {
      title: 'Console | DropNote',
      description: 'DropNote workspace management console.',
      robots: 'noindex, nofollow',
      canonicalPath: pathname,
    };
  }

  return {
    title: 'DropNote | Ephemeral File Sharing & Live Notes',
    description:
      'Instant ephemeral file sharing and real-time collaborative workspaces with zero accounts.',
    robots: 'index, follow',
    canonicalPath: pathname,
  };
}

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export const RouteSeo = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getRouteMeta(pathname);
    const canonicalUrl = `${SITE_ORIGIN}${meta.canonicalPath}`;

    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'keywords', meta.keywords || DEFAULT_KEYWORDS);
    upsertMeta('name', 'robots', meta.robots);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', canonicalUrl);

    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:url', canonicalUrl);
  }, [pathname]);

  return null;
};
