import { useState } from "react";
import Button from "../common/Button";
import PhoneInput, {
  isValidPhoneNumber,
} from "react-phone-number-input";
import englishLabels from "react-phone-number-input/locale/en";
import "react-phone-number-input/style.css";
import CountrySelectDropdown from "../common/CountrySelectDropdown";

const countryLabels = englishLabels;

export default function StepUserDetails({
  prev,
  formData,
  setFormData,
  handleConfirm,
  isSubmitting = false,
  submitDisabled = false,
  error = "",
}) {
  const [phoneTouched, setPhoneTouched] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <section className="booking-card">
      <h2 className="booking-card__title">Your details</h2>
      <p className="booking-card__text">
        Please provide your contact information:
      </p>
      <div className="form-grid">
        <label className="field">
          <span className="field__label">Full name</span>
          <input
            className="field__input"
            name="name"
            onChange={handleChange}
            placeholder="Your full name"
            value={formData.name || ""}
          />
        </label>
        <label className="field">
          <span className="field__label">Email address</span>
          <input
            className="field__input"
            name="email"
            onChange={handleChange}
            placeholder="you@example.com"
            type="email"
            value={formData.email || ""}
          />
        </label>
        <div className="field">
          <label className="field__label" htmlFor="booking-phone">
            Phone number
          </label>
          <PhoneInput
            className="international-phone"
            countryCallingCodeEditable={false}
            countrySelectComponent={CountrySelectDropdown}
            id="booking-phone"
            international
            labels={countryLabels}
            limitMaxLength
            onBlur={() => setPhoneTouched(true)}
            onCountryChange={(country) =>
              setFormData((current) => ({
                ...current,
                phone: "",
                phoneCountry: country || "",
              }))
            }
            onChange={(phone) => {
              setPhoneTouched(false);
              setFormData((current) => ({
                ...current,
                phone: phone || "",
              }));
            }}
            placeholder="Phone number"
            value={formData.phone || ""}
          />
          {phoneTouched && !formData.phoneCountry ? (
            <span className="field__hint field__hint--error">
              Choose a country before entering the phone number.
            </span>
          ) : null}
          {phoneTouched &&
          formData.phoneCountry &&
          formData.phone &&
          !isValidPhoneNumber(formData.phone) ? (
            <span className="field__hint field__hint--error">
              Check the phone number and selected country code.
            </span>
          ) : null}
        </div>
      </div>
      {error ? <p className="form-status form-status--error">{error}</p> : null}

      <div className="button-row">
        <Button onClick={prev} variant="secondary">
          Back
        </Button>
        <Button
          disabled={submitDisabled || isSubmitting}
          onClick={handleConfirm}
          variant="dark"
        >
          {isSubmitting ? "Processing..." : "Confirm"}
        </Button>
      </div>
    </section>
  );
}
