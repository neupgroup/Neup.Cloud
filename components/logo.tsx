'use client';

import Image from 'next/image';
import { cn } from "@neup/core/utils";
import Link from "next/link";
import NProgress from 'nprogress';
import { usePathname } from 'next/navigation';
import { getApplicationBranding } from '@/services/core/application-brand';

// Prefix local public assets with the Next.js base path while preserving external URLs.
function getLogoSource(source: string, basePath: string) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(source) || !basePath) {
    return source;
  }

  if (source === basePath || source.startsWith(`${basePath}/`)) {
    return source;
  }

  return `${basePath}${source.startsWith('/') ? source : `/${source}`}`;
}

export function Logo({ className }: { className?: string }) {
  const branding = getApplicationBranding();
  const pathname = usePathname();
  const basePath = process.env.NEXT_PUBLIC_APP_BASEPATH ?? '';
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname !== '/home') {
      NProgress.start();
    }
  };

  return (
    <Link href="/home" onClick={handleClick} className={cn("flex items-center gap-2 text-foreground", className)}>
      <Image
        src={getLogoSource(branding.mainLogo, basePath)}
        alt={`${branding.appName} logo`}
        width={32}
        height={25}
        priority
        className="h-7 w-8 object-contain"
      />
      <span className="font-headline text-lg font-bold">{branding.appName}</span>
    </Link>
  );
}
