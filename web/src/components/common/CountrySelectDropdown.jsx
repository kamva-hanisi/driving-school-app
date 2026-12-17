import { useEffect, useMemo, useRef, useState } from "react";
import { getCountryCallingCode } from "react-phone-number-input";

const flagUrl = (country) =>
  `https://purecatamphetamine.github.io/country-flag-icons/3x2/${country}.svg`;

export default function CountrySelectDropdown({
  value,
  options,
  onChange,
  disabled,
  readOnly,
  "aria-label": ariaLabel,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef(null);
  const countries = useMemo(
    () => options.filter((option) => option.value && !option.divider),
    [options],
  );
  const filteredCountries = countries.filter((option) => {
    const callingCode = getCountryCallingCode(option.value);
    const query = search.trim().toLowerCase();
    return (
      !query ||
      option.label.toLowerCase().includes(query) ||
      option.value.toLowerCase().includes(query) ||
      `+${callingCode}`.includes(query)
    );
  });

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setIsOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  const chooseCountry = (country) => {
    onChange(country);
    setSearch("");
    setIsOpen(false);
  };

  return (
    <div className="country-picker" ref={wrapperRef}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className="country-picker__trigger"
        disabled={disabled || readOnly}
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        {value ? (
          <img alt="" className="country-picker__flag" src={flagUrl(value)} />
        ) : null}
        <span>{value ? `+${getCountryCallingCode(value)}` : "Choose country"}</span>
        <span aria-hidden="true" className="country-picker__arrow">▾</span>
      </button>

      {isOpen ? (
        <div className="country-picker__menu">
          <input
            aria-label="Search countries"
            autoFocus
            className="country-picker__search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search country or code"
            value={search}
          />
          <div className="country-picker__options" role="listbox">
            {filteredCountries.map((option) => (
              <button
                aria-selected={option.value === value}
                className="country-picker__option"
                key={option.value}
                onClick={() => chooseCountry(option.value)}
                role="option"
                type="button"
              >
                <img
                  alt=""
                  className="country-picker__flag"
                  loading="lazy"
                  src={flagUrl(option.value)}
                />
                <span>{option.label}</span>
                <strong>+{getCountryCallingCode(option.value)}</strong>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
