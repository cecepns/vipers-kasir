import DatePicker, { registerLocale } from "react-datepicker";
import { id as idLocale } from "date-fns/locale";
import { Calendar } from "lucide-react";

registerLocale("id", idLocale);

/**
 * Reusable date picker component powered by react-datepicker.
 */
export default function DatePickerInput({
  label,
  selected,
  onChange,
  placeholder = "Pilih tanggal",
  showTimeSelect = false,
  dateFormat = "dd MMM yyyy",
  isClearable = false,
  minDate,
  maxDate,
  className = "",
}) {
  const parsedDate = selected
    ? selected instanceof Date
      ? selected
      : new Date(selected)
    : null;

  const validDate =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <DatePicker
          selected={validDate}
          onChange={onChange}
          locale="id"
          showTimeSelect={showTimeSelect}
          timeFormat="HH:mm"
          dateFormat={showTimeSelect ? "dd MMM yyyy HH:mm" : dateFormat}
          placeholderText={placeholder}
          isClearable={isClearable}
          minDate={minDate}
          maxDate={maxDate}
          className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332] focus:ring-2 focus:ring-[#1B4332]/15 transition"
          popperPlacement="bottom-start"
          portalId="root"
        />
      </div>
    </div>
  );
}
