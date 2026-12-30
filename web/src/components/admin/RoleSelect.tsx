"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";

const ROLES: Role[] = ["CUSTOMER", "ESTIMATOR", "VENDOR", "QC_REVIEWER", "ADMIN"];

export function RoleSelect({
  userId,
  role,
  self,
  label,
}: {
  userId: string;
  role: Role;
  self: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState<Role>(role);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function change(next: Role) {
    const prev = value;
    if ((next === "ADMIN" || prev === "ADMIN") &&
        !confirm(`Change this user's role from ${prev} to ${next}? Admins can access everything.`)) {
      return;
    }
    setValue(next);
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: next }),
    });
    if (res.ok) {
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      setErr(d.error ?? "Failed.");
      setValue(prev);
    }
    setBusy(false);
  }

  return (
    <div className="rd-role-select">
      <select
        className="rd-role-dropdown"
        value={value}
        disabled={busy || self}
        aria-label={label ? `Role for ${label}` : "Account role"}
        onChange={(e) => change(e.target.value as Role)}
        title={self ? "You cannot remove your own admin role" : ""}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r === "QC_REVIEWER" ? "QC reviewer" : r === "ESTIMATOR" ? "Employee" : r.charAt(0) + r.slice(1).toLowerCase()}
          </option>
        ))}
      </select>
      {err && <span className="rd-role-err">{err}</span>}
    </div>
  );
}
