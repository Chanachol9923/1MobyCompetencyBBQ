"use client";

import {
  Award,
  BookOpen,
  ClipboardCheck,
  Gift,
  LifeBuoy,
  Megaphone,
  Settings2,
  Target,
} from "lucide-react";
import type { NotificationRow } from "@/components/announcements/types";
import { BadgeMedal } from "@/components/profile/BadgeMedal";

const KIND_ICON = {
  ASSESSMENT: ClipboardCheck,
  IDP: Target,
  LMS: BookOpen,
  REWARD: Gift,
  ANNOUNCEMENT: Megaphone,
  SYSTEM: Settings2,
  PROBLEM: LifeBuoy,
} as const;

/**
 * What a notification is about: the badge itself, a certificate, or the sign of
 * its kind. The same in the list, on its card and in the corner.
 */
export function NotificationIcon({ n, size = 32 }: { n: NotificationRow; size?: number }) {
  if (n.badge) return <BadgeMedal badge={n.badge} size={size} className="shadow-sm" />;
  if (n.certificate) return <CertificateIcon size={size} />;
  const Icon = KIND_ICON[n.kind] ?? Award;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-brand-tint text-brand"
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.47)} />
    </span>
  );
}

/** A small certificate: the blue-framed sheet with its gold seal. */
function CertificateIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <rect x="2" y="4.5" width="28" height="20" rx="2.5" fill="#fff" stroke="#006bff" strokeWidth="2" />
      <rect x="5" y="7.5" width="22" height="14" rx="1" fill="#eaf2ff" />
      <path d="M8.5 11.5h11M8.5 14.8h7.5M8.5 18h5" stroke="#006bff" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M19.6 21.5 18.8 30l3.7-2.2 3.7 2.2-.8-8.5z" fill="#f08a00" />
      <circle cx="22.5" cy="19.5" r="5" fill="#ffc22e" stroke="#fff" strokeWidth="1.3" />
      <circle cx="22.5" cy="19.5" r="2.3" fill="#fff3cf" />
    </svg>
  );
}
