import { ChevronLeft } from "lucide-react";

/**
 * Native iOS back control: a glass chevron row that returns to the previous
 * screen. Every section gets one so no page is a dead end.
 */
export default function BackBar({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <div className="flex shrink-0 items-center px-2 pt-2">
      <button
        onClick={onBack}
        aria-label={`Back to ${label}`}
        className="press flex h-8 items-center gap-0.5 rounded-full bg-[var(--surface)]/70 pl-1 pr-3 text-[14px] font-medium text-[#007aff] shadow-[0_1px_8px_rgba(0,0,0,.08)] backdrop-blur-xl"
      >
        <ChevronLeft size={19} strokeWidth={2.6} />
        <span className="max-w-[130px] truncate">{label}</span>
      </button>
    </div>
  );
}
