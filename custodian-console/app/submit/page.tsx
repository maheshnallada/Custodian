"use client";

import { useState } from "react";
import Link from "next/link";

type RunResult = {
  thread_id: string;
  state: {
    task_state: string;
    extraction?: { vendor?: string; total?: number };
    audit_trail?: { step: string }[];
  };
};

export default function SubmitPage() {
  const [file, setFile] = useState<File | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [vendorFirstSeen, setVendorFirstSeen] = useState(true);
  const [vendorPaymentCount, setVendorPaymentCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!file) {
      setError("choose an image file first");
      return;
    }
    const id = invoiceId.trim() || `upload-${Date.now()}`;
    setBusy(true);
    setError(null);
    setResult(null);

    const form = new FormData();
    form.set("file", file);
    form.set("invoice_id", id);
    form.set("vendor_first_seen", String(vendorFirstSeen));
    form.set("vendor_payment_count", String(vendorPaymentCount));

    const res = await fetch("/api/runs/upload", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "upload failed");
    } else {
      setResult(data);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Submit an invoice image</h1>
      <p className="text-sm text-neutral-400">
        Uploads a real image, runs it through the gVisor-sandboxed OCR worker, then feeds the
        extracted text into the real governed pipeline (extraction → risk scoring → approval →
        payment). Requires the sandbox&apos;s one-time gVisor setup step - see{" "}
        <code className="text-neutral-300">infra/scripts/setup-gvisor.sh</code>.
      </p>

      <div className="flex flex-col gap-3 rounded border border-neutral-800 p-4">
        <div>
          <label className="mb-1 block text-sm text-neutral-400">Invoice image</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-neutral-400">Invoice ID (optional, auto-generated if blank)</label>
          <input
            type="text"
            value={invoiceId}
            onChange={(e) => setInvoiceId(e.target.value)}
            placeholder="my-test-invoice-1"
            className="w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm"
          />
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            <input
              type="checkbox"
              checked={vendorFirstSeen}
              onChange={(e) => setVendorFirstSeen(e.target.checked)}
            />
            Vendor first seen
          </label>
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            Prior payments to this vendor
            <input
              type="number"
              min={0}
              value={vendorPaymentCount}
              onChange={(e) => setVendorPaymentCount(Number(e.target.value))}
              className="w-20 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm"
            />
          </label>
        </div>
        <button
          disabled={busy}
          onClick={submit}
          className="w-fit rounded bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
        >
          {busy ? "Running (real OCR + real LLM calls)..." : "Submit"}
        </button>
      </div>

      {error && <p className="rounded bg-red-950 px-3 py-2 text-sm text-red-300">{error}</p>}

      {result && (
        <div className="rounded border border-neutral-800 p-4 text-sm">
          <p className="mb-2">
            Run <span className="font-mono">{result.thread_id}</span> reached state{" "}
            <span className="font-medium">{result.state.task_state}</span>.
          </p>
          {result.state.extraction && (
            <p className="text-neutral-400">
              Extracted: {result.state.extraction.vendor ?? "-"}
              {result.state.extraction.total != null ? ` — $${result.state.extraction.total.toFixed(2)}` : ""}
            </p>
          )}
          <p className="mt-2">
            <Link href="/" className="text-neutral-300 underline">
              View it in the live pipeline
            </Link>
            {result.state.task_state === "pending_human" && (
              <>
                {" · "}
                <Link href="/approvals" className="text-neutral-300 underline">
                  It needs human approval
                </Link>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
