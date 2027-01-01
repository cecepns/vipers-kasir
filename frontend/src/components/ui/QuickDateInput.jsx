import { ChevronLeft, ChevronRight } from "lucide-react";
import DatePickerInput from "./DatePickerInput";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/**
 * Quick tap Day / Year / Month date picker (matching client reference)
 * paired with react-datepicker calendar input.
 */
export default function QuickDateInput({ label = "Tanggal", value, onChange }) {
  const dateObj = value ? new Date(value) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;

  const day = validDate.getDate();
  const month = validDate.getMonth();
  const year = validDate.getFullYear();

  const updateDate = (nextYear, nextMonth, nextDay) => {
    const maxDays = new Date(nextYear, nextMonth + 1, 0).getDate();
    const clampedDay = Math.min(Math.max(1, nextDay), maxDays);
    const updated = new Date(validDate);
    updated.setFullYear(nextYear, nextMonth, clampedDay);
    onChange(updated);
  };

  return (
    <div className="space-y-2.5">
      {label && <label className="block text-xs font-semibold text-slate-600">{label}</label>}

      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={31}
          value={day}
          onChange={(e) => updateDate(year, month, parseInt(e.target.value, 10) || 1)}
          className="w-24 sm:w-32 px-3 py-2.5 text-center text-base font-bold bg-slate-100/80 border border-slate-200 rounded-2xl focus:outline-none focus:border-[#1B4332]"
        />

        <div className="flex items-center gap-1.5 flex-1 justify-center">
          <button
            type="button"
            onClick={() => updateDate(year - 1, month, day)}
            className="p-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[54px] text-center text-sm font-bold text-slate-800">{year}</span>
          <button
            type="button"
            onClick={() => updateDate(year + 1, month, day)}
            className="p-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="w-36 hidden sm:block">
          <DatePickerInput selected={validDate} onChange={(d) => d && onChange(d)} />
        </div>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
        {MONTHS.map((mLabel, idx) => {
          const active = idx === month;
          return (
            <button
              key={mLabel}
              type="button"
              onClick={() => updateDate(year, idx, day)}
              className={`py-2 rounded-full text-xs font-semibold transition ${
                active
                  ? "bg-[#1B4332] text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {mLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
