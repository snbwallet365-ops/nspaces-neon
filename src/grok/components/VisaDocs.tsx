import { useState } from "react";
import { FileText, Loader2, Download, FolderPlus, ShieldCheck, Sparkles } from "lucide-react";
import { createDoc } from "../lib/drive";
import { Group, inputCls } from "./ui";

/**
 * Visa document pack.
 *
 * Everything here is derived from the passport details the applicant supplies.
 * Nothing official is ever invented: any item the applicant or an issuer must
 * provide is written as "REQUIRED — CLIENT/ISSUER MUST PROVIDE".
 */

const REQUIRED = "REQUIRED — CLIENT/ISSUER MUST PROVIDE";

type Fields = {
  fullName: string;
  passportNo: string;
  nationality: string;
  dob: string;
  passportExpiry: string;
  destination: string;
  purpose: string;
  travelFrom: string;
  travelTo: string;
  employer: string;
  funds: string;
  email: string;
  phone: string;
  address: string;
};

const empty: Fields = {
  fullName: "",
  passportNo: "",
  nationality: "Bangladeshi",
  dob: "",
  passportExpiry: "",
  destination: "",
  purpose: "Tourism",
  travelFrom: "",
  travelTo: "",
  employer: "",
  funds: "",
  email: "",
  phone: "",
  address: "",
};

function buildPack(f: Fields) {
  const v = (x: string, fallback = REQUIRED) => (x.trim() ? x.trim() : fallback);
  const dates = f.travelFrom || f.travelTo ? `${v(f.travelFrom, "TBC")} to ${v(f.travelTo, "TBC")}` : "TBC";

  const cover = [
    `Subject: Application for ${v(f.purpose, "Tourism")} visa — ${v(f.destination, "destination to confirm")}`,
    ``,
    `Dear Sir or Madam,`,
    ``,
    `I, ${v(f.fullName)}, a ${v(f.nationality)} national holding passport number ${v(f.passportNo)}, wish to apply for a ${v(f.purpose, "Tourism")} visa for ${v(f.destination, "the destination country")} for the period ${dates}.`,
    ``,
    `The purpose of my visit is ${v(f.purpose, "Tourism").toLowerCase()}. I intend to return to my country of residence before the expiry of my authorised stay and I will comply with all conditions of entry.`,
    ``,
    `My passport is valid until ${v(f.passportExpiry)}. I am employed as ${v(f.employer, REQUIRED)} and I have set aside ${v(f.funds, REQUIRED)} to cover the cost of this trip, including accommodation, transport and daily expenses.`,
    ``,
    `I can be reached at ${v(f.email)} / ${v(f.phone)} and my residential address is ${v(f.address)}.`,
    ``,
    `Thank you for considering my application.`,
    ``,
    `Yours faithfully,`,
    ``,
    `${v(f.fullName)}`,
    `Signature: ${REQUIRED}`,
  ];

  const checklist = [
    `Passport bio page (photo, MRZ clearly readable) — ${REQUIRED}`,
    `Passport validity of at least six months beyond the intended stay — verified from the passport page`,
    `Completed application form, signed by the applicant — ${REQUIRED}`,
    `Two recent photographs to the mission's specification — ${REQUIRED}`,
    `Bank statement of the last three to six months — ${REQUIRED}`,
    `Employment or business proof — ${REQUIRED}`,
    `Confirmed flight reservation — ${REQUIRED}`,
    `Accommodation booking covering the whole stay — ${REQUIRED}`,
    `Travel medical insurance covering ${v(f.destination, "the destination")} — ${REQUIRED}`,
    `Visa fee payment receipt — ${REQUIRED}`,
    `Cover letter (generated in this pack, applicant signs it)`,
    `Photocopy of previous visas and entry stamps, if any — ${REQUIRED}`,
  ];

  const itinerary = [
    `Traveller: ${v(f.fullName)} — passport ${v(f.passportNo)}`,
    `Destination: ${v(f.destination)}`,
    `Travel window: ${dates}`,
    `Purpose: ${v(f.purpose, "Tourism")}`,
    `Day 1 — Arrival, immigration clearance, transfer to accommodation (${REQUIRED} for the booking reference)`,
    `Days 2–4 — Scheduled activities for the declared purpose, keeping receipts and boarding passes`,
    `Final day — Check-out and return flight, keeping the exit stamp page for the record`,
    `Emergency contact: ${v(f.phone)} / ${v(f.email)}`,
  ];

  const summary = [
    `Applicant: ${v(f.fullName)}`,
    `Passport: ${v(f.passportNo)} (${v(f.nationality)}), expires ${v(f.passportExpiry)}`,
    `Date of birth: ${v(f.dob)}`,
    `Address: ${v(f.address)}`,
    `Contact: ${v(f.phone)} / ${v(f.email)}`,
    `Employer: ${v(f.employer)}`,
    `Declared funds: ${v(f.funds)}`,
    `Application: ${v(f.purpose, "Tourism")} visa for ${v(f.destination)}, ${dates}`,
    `Not provided by the applicant: any field marked ${REQUIRED}`,
  ];

  return { cover, checklist, itinerary, summary };
}

export default function VisaDocs() {
  const [f, setF] = useState<Fields>(empty);
  const [busy, setBusy] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [msg, setMsg] = useState("");
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function makePdf() {
    setBusy("pdf");
    setMsg("");
    try {
      const p = buildPack(f);
      const r = await fetch("/api/pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: `Visa document pack — ${f.fullName || "Applicant"}`,
          subtitle: `${f.purpose || "Tourism"} · ${f.destination || "Destination TBC"}`,
          sections: [
            { heading: "Cover letter", lines: p.cover },
            { heading: "Document checklist", lines: p.checklist },
            { heading: "Itinerary", lines: p.itinerary },
            { heading: "Application summary", lines: p.summary },
          ],
          footer: "Generated by Nspaces. Official originals must come from the client or the issuing authority.",
        }),
      });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || `PDF failed (${r.status})`);
      setPdfUrl(j.url || j.dataUrl || "");
      setMsg("Pack ready — preview below.");
    } catch (e: any) {
      setMsg(String(e?.message).slice(0, 110));
    } finally {
      setBusy("");
    }
  }

  async function saveDoc() {
    setBusy("doc");
    setMsg("");
    try {
      const p = buildPack(f);
      const text = [
        `VISA DOCUMENT PACK`,
        `${f.fullName || "Applicant"} — ${f.purpose || "Tourism"} · ${f.destination || "Destination TBC"}`,
        ``,
        `COVER LETTER`,
        ...p.cover,
        ``,
        `DOCUMENT CHECKLIST`,
        ...p.checklist.map((l, i) => `${i + 1}. ${l}`),
        ``,
        `ITINERARY`,
        ...p.itinerary,
        ``,
        `APPLICATION SUMMARY`,
        ...p.summary,
      ].join("\n");
      const r = await createDoc(`Visa pack — ${f.fullName || "Applicant"}`, text);
      setMsg(`Saved to Drive: ${r.url}`);
    } catch (e: any) {
      setMsg(String(e?.message).slice(0, 110));
    } finally {
      setBusy("");
    }
  }

  const fields: [keyof Fields, string, string?][] = [
    ["fullName", "Full name (as on passport)"],
    ["passportNo", "Passport number"],
    ["nationality", "Nationality"],
    ["dob", "Date of birth (YYYY-MM-DD)"],
    ["passportExpiry", "Passport expiry (YYYY-MM-DD)"],
    ["destination", "Destination country"],
    ["purpose", "Purpose of stay"],
    ["travelFrom", "Travel from (YYYY-MM-DD)"],
    ["travelTo", "Travel to (YYYY-MM-DD)"],
    ["employer", "Employer / occupation"],
    ["funds", "Declared funds"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["address", "Residential address"],
  ];

  return (
    <Group header="Visa document pack" className="mx-4 md:mx-7" footer="Enter the passport details once. The pack, checklist and PDF are generated from them, and anything official stays marked as required.">
      <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <input key={k} value={f[k]} onChange={set(k)} placeholder={label} inputMode={k === "email" ? "email" : k === "phone" ? "tel" : "text"} className={inputCls} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
        <button onClick={() => void makePdf()} disabled={busy === "pdf"} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-3.5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-50">
          {busy === "pdf" ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Generate PDF pack
        </button>
        <button onClick={() => void saveDoc()} disabled={busy === "doc"} className="press flex items-center gap-1.5 rounded-full bg-fill px-3.5 py-2 text-[13.5px] font-semibold disabled:opacity-50">
          {busy === "doc" ? <Loader2 size={14} className="animate-spin" /> : <FolderPlus size={14} />} Save as Google Doc
        </button>
        <span className="flex items-center gap-1 text-[12px] text-label2"><ShieldCheck size={13} /> No stamps or signatures are ever generated</span>
      </div>
      {msg && <div className="break-words px-3 pb-2 text-[12.5px] text-label2">{msg}</div>}
      {pdfUrl && (
        <div className="px-3 pb-3">
          <div className="overflow-hidden rounded-[14px] border border-sep bg-white">
            <iframe title="Visa pack preview" src={pdfUrl} className="h-[420px] w-full" />
          </div>
          <a href={pdfUrl} download="visa-document-pack.pdf" className="press mt-2 inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold">
            <Download size={13} /> Download PDF
          </a>
        </div>
      )}
      <div className="flex items-start gap-1.5 px-3 pb-3 text-[11.5px] leading-snug text-label2">
        <Sparkles size={12} className="mt-0.5 shrink-0" /> Fields left blank are written into the pack as required items, so nothing is filled in on the client's behalf.
      </div>
    </Group>
  );
}
