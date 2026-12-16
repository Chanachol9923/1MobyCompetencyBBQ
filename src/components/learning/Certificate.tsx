"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Maximize2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import {
  SHEET,
  downloadCertificate,
  drawCertificate,
  type CertificateData,
} from "@/components/learning/certificate-art";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

/** The sheet itself, sharp at whatever width it is given. */
export function CertificateSheet({
  data,
  seal = true,
  className,
}: {
  data: CertificateData;
  seal?: boolean;
  className?: string;
}) {
  const { tt } = useT();
  const ref = useRef<HTMLCanvasElement>(null);
  const { recipient, subject, kind, code, issuedAt, score, lang } = data;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let drawn = 0;
    const draw = () => {
      // layout width, not the width a running animation shows
      const width = el.offsetWidth;
      if (!width || Math.abs(width - drawn) < 2) return;
      drawn = width;
      const scale = (width * Math.min(3, window.devicePixelRatio || 1)) / SHEET.w;
      void drawCertificate(el, { recipient, subject, kind, code, issuedAt, score, lang }, scale, { seal });
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(el);
    return () => watch.disconnect();
  }, [recipient, subject, kind, code, issuedAt, score, lang, seal]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={tt(`Certificate: ${subject}, ${recipient}`, `ใบรับรอง ${subject} ของ ${recipient}`)}
      style={{ aspectRatio: `${SHEET.w} / ${SHEET.h}` }}
      className={cn("block w-full rounded-lg bg-white", className)}
    />
  );
}

/** Downloads one certificate as a PDF. */
export function DownloadCertificate({
  data,
  size = "md",
  variant = "primary",
  className,
}: {
  data: CertificateData;
  size?: "sm" | "md";
  variant?: "primary" | "outline";
  className?: string;
}) {
  const { tt } = useT();
  const { notify } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadCertificate(data);
        } catch {
          notify(tt("The certificate could not be made. Please try again.", "สร้างไฟล์ใบรับรองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"), "error");
        }
        setBusy(false);
      }}
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      {tt("Download", "ดาวน์โหลด")}
    </Button>
  );
}

/** The certificate at full size. */
export function CertificateViewer({
  data,
  open,
  onClose,
}: {
  data: CertificateData;
  open: boolean;
  onClose: () => void;
}) {
  const { tt } = useT();
  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-5xl"
      title={data.subject}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {tt("Close", "ปิด")}
          </Button>
          <DownloadCertificate data={data} />
        </>
      }
    >
      {/* never taller than the window: the whole sheet is seen at once */}
      <div className="mx-auto w-full max-w-[max(280px,calc((100dvh-18rem)*1.41))]">
        <CertificateSheet data={data} className="border border-line shadow-[0_10px_34px_rgba(16,24,40,.14)]" />
      </div>
    </Modal>
  );
}

/** A certificate on the shelf: press it to see it whole. */
export function Certificate({ data }: { data: CertificateData }) {
  const { tt } = useT();
  const [open, setOpen] = useState(false);
  return (
    <figure className="w-[280px] shrink-0 sm:w-[340px]">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tt(`View the certificate for ${data.subject}`, `ดูใบรับรอง ${data.subject} ขนาดเต็ม`)}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-lg shadow-[0_2px_10px_rgba(16,24,40,.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(16,24,40,.16)]"
      >
        <CertificateSheet data={data} />
        <span className="absolute bottom-2 right-2 grid size-8 place-items-center rounded-full bg-ink/70 text-white opacity-80 transition-opacity group-hover:opacity-100">
          <Maximize2 size={14} />
        </span>
      </button>
      <figcaption className="mt-2.5 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs font-medium text-ink">{data.subject}</span>
        <DownloadCertificate data={data} size="sm" variant="outline" className="shrink-0" />
      </figcaption>
      <CertificateViewer data={data} open={open} onClose={() => setOpen(false)} />
    </figure>
  );
}
