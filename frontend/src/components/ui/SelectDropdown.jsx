import Select from "react-select";

const customStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: "42px",
    borderRadius: "0.75rem",
    borderColor: state.isFocused ? "#1B4332" : "#E2E8F0",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(27, 67, 50, 0.15)" : "none",
    backgroundColor: state.isDisabled ? "#F8FAFC" : "#FFFFFF",
    "&:hover": {
      borderColor: "#1B4332",
    },
    fontSize: "0.875rem",
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? "#1B4332"
      : state.isFocused
      ? "#E8F5E9"
      : "#FFFFFF",
    color: state.isSelected ? "#FFFFFF" : "#1E293B",
    fontSize: "0.875rem",
    cursor: "pointer",
  }),
  menu: (base) => ({
    ...base,
    borderRadius: "0.75rem",
    overflow: "hidden",
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.12)",
    zIndex: 60,
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),
  placeholder: (base) => ({
    ...base,
    color: "#94A3B8",
  }),
};

/**
 * Reusable dropdown component powered by react-select.
 */
export default function SelectDropdown({
  label,
  options = [],
  value,
  onChange,
  placeholder = "Pilih...",
  isClearable = false,
  isSearchable = true,
  isDisabled = false,
  error,
  className = "",
}) {
  const selectedOption =
    options.find((opt) => opt.value === value) ||
    (value && typeof value === "object" ? value : null);

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label}
        </label>
      )}
      <Select
        options={options}
        value={selectedOption}
        onChange={(opt) => onChange(opt ? opt.value : null, opt)}
        placeholder={placeholder}
        isClearable={isClearable}
        isSearchable={isSearchable}
        isDisabled={isDisabled}
        styles={customStyles}
        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
        noOptionsMessage={() => "Tidak ada pilihan"}
      />
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
