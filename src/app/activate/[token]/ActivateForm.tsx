"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowLeft, CheckCircle2, Clock3, LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { passwordProblems } from "@/lib/password-rules";
import {
  AuthFrame,
  AuthInput,
  AuthNotice,
  PasswordChecklist,
  PasswordInput,
  describeProblems,
} from "@/components/auth/AuthFrame";
import { completeActivation, type LinkState } from "@/server/account";

export function ActivateForm({ token, link }: { token: string; link: LinkState }) {
  const { tt } = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<LinkState["state"] | "done">(link.state);
  const [busy, setBusy] = useState(false);

  if (state !== "valid" && state !== "done") {
    return <DeadLink state={state} />;
  }
  const valid = link.state === "valid" ? link : null;
  const isReset = valid?.purpose === "RESET";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !valid) return;
    const problems = passwordProblems(password);
    if (problems.length) return setError(describeProblems(problems, tt));
    if (password !== confirm) {
      return setError(tt("The two passwords do not match.", "รหัสผ่านทั้งสองช่องไม่ตรงกัน"));
    }
    setBusy(true);
    setError(null);
    const res = await completeActivation({ token, password, confirm });
    if (!res.ok) {
      setBusy(false);
      if (res.reason === "weak") return setError(describeProblems(res.problems, tt));
      if (res.reason === "mismatch") {
        return setError(tt("The two passwords do not match.", "รหัสผ่านทั้งสองช่องไม่ตรงกัน"));
      }
      setState(res.reason);
      return;
    }
    setState("done");
    // straight in — no second trip through the login form
    const signedIn = await signIn("company", {
      loginId: res.loginId,
      password,
      redirect: false,
    });
    if (signedIn?.ok && !signedIn.error) {
      router.replace("/");
      router.refresh();
    } else {
      router.replace("/login?notice=activated");
    }
  }

  return (
    <AuthFrame>
      <h1 className="text-center text-3xl font-medium text-ink">
        {isReset
          ? tt("Set a new password", "ตั้งรหัสผ่านใหม่")
          : tt("Activate your account", "เปิดใช้งานบัญชี")}
      </h1>
      <p className="mt-2 text-center text-sm text-muted">
        {isReset
          ? tt(
              "Choose a new password. Other devices will be signed out.",
              "ตั้งรหัสผ่านใหม่ เครื่องอื่นที่ใช้บัญชีนี้อยู่จะออกจากระบบ",
            )
          : tt(
              `Welcome, ${valid?.name}. Set the password you will use to sign in.`,
              `ยินดีต้อนรับ ${valid?.name} ตั้งรหัสผ่านสำหรับเข้าสู่ระบบ`,
            )}
      </p>

      {error ? <AuthNotice>{error}</AuthNotice> : null}
      {state === "done" ? (
        <AuthNotice tone="success">
          {tt("Password saved. Signing you in…", "บันทึกรหัสผ่านแล้ว กำลังเข้าสู่ระบบ…")}
        </AuthNotice>
      ) : null}

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {/* the username field lets password managers save the pair correctly */}
        <AuthInput
          label={tt("Your login ID", "ไอดีเข้าสู่ระบบของคุณ")}
          name="username"
          autoComplete="username"
          value={valid?.loginId ?? ""}
          readOnly
          disabled
        />
        <div>
          <PasswordInput
            label={tt("New password", "รหัสผ่านใหม่")}
            name="new-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            autoFocus
          />
          <PasswordChecklist password={password} />
        </div>
        <PasswordInput
          label={tt("Type it again", "พิมพ์รหัสผ่านอีกครั้ง")}
          name="confirm-password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={busy}
        />
        <button
          type="submit"
          disabled={busy}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand text-sm font-semibold text-white shadow-sm",
            "transition-all hover:bg-brand-dark active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-60",
          )}
        >
          <CheckCircle2 size={16} />
          {busy
            ? tt("Saving…", "กำลังบันทึก…")
            : isReset
              ? tt("Save and sign in", "บันทึกและเข้าสู่ระบบ")
              : tt("Activate and sign in", "เปิดใช้งานและเข้าสู่ระบบ")}
        </button>
      </form>
    </AuthFrame>
  );
}

function DeadLink({ state }: { state: "invalid" | "expired" | "used" }) {
  const { tt } = useT();
  const copy = {
    expired: {
      icon: <Clock3 size={22} />,
      title: tt("This link has expired", "ลิงก์นี้หมดอายุแล้ว"),
      body: tt(
        "Links work for a limited time. Ask HR to send you a new one.",
        "ลิงก์ใช้ได้ในเวลาจำกัด ขอลิงก์ใหม่ได้ที่ฝ่าย HR",
      ),
    },
    used: {
      icon: <CheckCircle2 size={22} />,
      title: tt("This link has already been used", "ลิงก์นี้ใช้ไปแล้ว"),
      body: tt(
        "If you set your password with it, just sign in. If that was not you, tell HR straight away.",
        "ถ้าคุณตั้งรหัสผ่านจากลิงก์นี้แล้ว เข้าสู่ระบบได้เลย ถ้าไม่ใช่คุณ แจ้งฝ่าย HR ทันที",
      ),
    },
    invalid: {
      icon: <LinkIcon size={22} />,
      title: tt("This link is not valid", "ลิงก์นี้ใช้ไม่ได้"),
      body: tt(
        "Check that the whole link was copied, or ask HR for a new one. A newer link replaces any older one.",
        "ดูว่าคัดลอกลิงก์มาครบไหม หรือขอลิงก์ใหม่จากฝ่าย HR ถ้ามีลิงก์ใหม่แล้ว ลิงก์เดิมจะใช้ไม่ได้",
      ),
    },
  }[state];

  return (
    <AuthFrame>
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-tint text-brand">
          {copy.icon}
        </span>
        <h1 className="mt-4 text-2xl font-medium text-ink">{copy.title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{copy.body}</p>
        <Link
          href="/login"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-sm font-medium text-ink transition-colors hover:bg-surface"
        >
          <ArrowLeft size={15} />
          {tt("Go to sign in", "ไปหน้าเข้าสู่ระบบ")}
        </Link>
      </div>
    </AuthFrame>
  );
}
