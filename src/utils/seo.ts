import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE_ORIGIN = 'https://dropnote.tech';

interface RouteMeta {
  title: string;
  description: string;
  robots: string;
  canonicalPath: string;
}

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === '/') {
    return {
      title: 'DropNote | Ephemeral File Sharing (Up to 5 GB), Live Notes, Whiteboard & Screen Share',
      description:
        'DropNote (dropnote.tech) is an account-free ephemeral workspace built by Devil-008. Share files up to 5 GB with optional AES-256 E2EE & 6-digit codes, edit live notepads, draw on whiteboards, or stream P2P screen shares with room voice & 60-min browser recording.',
      robots: 'index, follow',
      canonicalPath: '/',
    };
  }

  if (pathname === '/share') {
    return {
      title: 'Encrypted Large File Sharing (Up to 5 GB) | DropNote',
      description:
        'Upload files up to 5 GB via zero-server-load direct cloud transfer or 5 MB chunked upload with optional client-side AES-256-GCM E2EE, live speed & ETA, QR code, and automatic 10-minute expiration.',
      robots: 'index, follow',
      canonicalPath: '/share',
    };
  }

  if (pathname === '/notes') {
    return {
      title: 'Live Collaborative Notepad | DropNote Real-Time Workspaces',
      description:
        'Create an instant 6-digit collaborative notepad room with slash commands, checklists, code blocks, Markdown/PDF export, optional passcode lock, and 30-minute post-close auto-expiry.',
      robots: 'index, follow',
      canonicalPath: '/notes',
    };
  }

  if (pathname === '/board') {
    return {
      title: 'Instant Collaborative Whiteboard & Sticky Notes | DropNote',
      description:
        'Draw shapes, arrows, sticky notes, freehand sketches, and editable text together in real time with live collaborator cursors and 1-click PNG or SVG export.',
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
      title: 'Live P2P Screen Share, Room Voice & 60m Recording | DropNote',
      description:
        'Share your screen peer-to-peer with a 6-digit code, collaborate with host-moderated room voice & paint annotations, and record up to 60 minutes free directly in your browser.',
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
