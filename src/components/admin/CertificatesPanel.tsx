"use client";

import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { Card, Pill, Select } from "@/components/ui";
import { IconAction, SearchInput, TableWrap, Td, Th, formatDate } from "@/components/admin/shared";
import type { AdminCertificateRow } from "@/components/admin/content-types";
import { CertificateViewer, DownloadCertificate } from "@/components/learning/Certificate";
import type { CertificateData } from "@/components/learning/certificate-art";
import { isoDateTz } from "@/lib/datetime";
import { useT } from "@/lib/i18n";

/** rows shown before "show more": the list only ever grows */
const PAGE = 50;

/**
 * Every certificate that has been issued, newest first. They are given by the
 * system when a course or a path is finished, so there is nothing to edit here:
 * find one, look at it, check its code, download it.
 */
export function CertificatesPanel({ certificates }: { certificates: AdminCertificateRow[] }) {
  const { t, tt, lang } = useT();
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [kind, setKind] = useState("all");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<AdminCertificateRow | null>(null);

  // a certificate is always in English (owner, 2026-12-19)
  const subject = (c: AdminCertificateRow) => c.titleEn;
  const sheet = (c: AdminCertificateRow): CertificateData => ({
    recipient: c.holderName,
    subject: subject(c),
    kind: c.kind,
    code: c.code,
    issuedAt: c.issuedAt,
    score: c.score,
    lang: "en",
  });

  const departments = useMemo(
    () => [...new Set(certificates.flatMap((c) => (c.departmentName ? [c.departmentName] : [])))].sort(),
    [certificates],
  );
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return certificates.filter(
      (c) =>
        (department === "all" || c.departmentName === department) &&
        (kind === "all" || c.kind === kind) &&
        (!q ||
          `${c.holderName} ${c.employeeCode} ${c.titleEn} ${c.titleTh ?? ""} ${c.code}`.toLowerCase().includes(q)),
    );
  }, [certificates, query, department, kind]);

  return (
    <Card className="mt-5 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 p-5">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={tt("Name, course or certificate code", "ชื่อ คอร์ส หรือรหัสใบรับรอง")}
          className="w-full sm:w-72"
        />
        <Select
          className="w-full sm:w-56"
          aria-label={t("label.department")}
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="all">{tt("All departments", "ทุกฝ่าย")}</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select
          className="w-full sm:w-48"
          aria-label={tt("Given for", "ได้จาก")}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="all">{tt("Courses and paths", "คอร์สและเส้นทาง")}</option>
          <option value="COURSE">{tt("Courses", "คอร์ส")}</option>
          <option value="PATH">{tt("Learning paths", "เส้นทางการเรียนรู้")}</option>
        </Select>
        <p role="status" className="text-sm tabular-nums text-muted sm:ml-auto">
          {tt(`${found.length} certificates`, `${found.length} ใบ`)}
        </p>
      </div>

      <TableWrap>
        <table className="w-full min-w-[820px] border-collapse xl:min-w-0">
          <thead>
            <tr className="border-y border-line/70 bg-surface/60">
              <Th>{t("label.employee")}</Th>
              <Th>{tt("Certificate", "ใบรับรอง")}</Th>
              <Th>{tt("Score", "คะแนนสอบ")}</Th>
              <Th>{tt("Issued", "วันที่ออก")}</Th>
              <Th>{tt("Code", "รหัส")}</Th>
              <Th className="text-right">{t("label.actions")}</Th>
            </tr>
          </thead>
          <tbody>
            {found.slice(0, limit).map((c) => (
              <tr key={c.id} className="border-b border-line/60 last:border-0">
                <Td>
                  <span className="block font-bold text-ink">{c.holderName}</span>
                  <span className="block text-xs text-muted">
                    {[c.employeeCode, c.departmentName].filter(Boolean).join(" · ")}
                  </span>
                </Td>
                <Td className="xl:max-w-[320px]">
                  <span className="line-clamp-2 text-ink">{subject(c)}</span>
                  {c.kind === "PATH" ? (
                    <Pill tone="brand" className="mt-1">
                      {tt("Learning path", "เส้นทางการเรียนรู้")}
                    </Pill>
                  ) : null}
                </Td>
                <Td className="tabular-nums text-muted">{c.score === null ? "–" : `${c.score}%`}</Td>
                <Td className="whitespace-nowrap text-muted">{formatDate(isoDateTz(c.issuedAt))}</Td>
                <Td className="whitespace-nowrap tabular-nums text-muted">{c.code}</Td>
                <Td>
                  <div className="flex items-center justify-end gap-2">
                    <IconAction
                      aria-label={tt(`Look at ${c.holderName}'s certificate`, `ดูใบรับรองของ ${c.holderName}`)}
                      title={tt("View certificate", "ดูใบรับรอง")}
                      onClick={() => setOpen(c)}
                    >
                      <Eye size={14} />
                    </IconAction>
                    <DownloadCertificate data={sheet(c)} size="sm" variant="outline" />
                  </div>
                </Td>
              </tr>
            ))}
            {found.length === 0 ? (
              <tr>
                <Td colSpan={6} className="py-12 text-center text-muted">
                  {certificates.length
                    ? t("admin.noMatch")
                    : tt(
                        "No certificates yet. One is issued when somebody passes a course's post-test.",
                        "ยังไม่มีใบรับรอง ระบบจะออกให้เมื่อมีคนสอบหลังเรียนผ่าน",
                      )}
                </Td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </TableWrap>
      {found.length > limit ? (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="h-12 w-full border-t border-line/70 text-sm font-medium text-brand hover:bg-surface"
        >
          {tt(`Show more (${found.length - limit} left)`, `แสดงเพิ่ม (เหลืออีก ${found.length - limit} ใบ)`)}
        </button>
      ) : null}

      {open ? <CertificateViewer open data={sheet(open)} onClose={() => setOpen(null)} /> : null}
    </Card>
  );
}
