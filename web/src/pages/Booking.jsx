import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API from "../services/api";
import StepSelectCode from "../components/booking/StepSelectCode";
import StepService from "../components/booking/StepService";
import StepDateTime from "../components/booking/StepDateTime";
import StepUserDetails from "../components/booking/StepUserDetails";
import useSchoolLink from "../hooks/useSchoolLink";
import { isValidPhoneNumber } from "react-phone-number-input";
import { useSchool } from "../context/schoolContext";
import { saveBookingAccess } from "../services/bookingAccess";

export default function Booking() {
  const navigate = useNavigate();
  const { withSchoolId } = useSchoolLink();
  const { profile, loading, error: schoolError, name } = useSchool();
  const schoolId = profile?.schoolId;
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const steps = ["Code", "Service", "Schedule", "Details"];

  // Moves the learner through the booking steps while preserving form state.
  const next = () => setStep(step + 1);
  const prev = () => setStep(step - 1);

  const handleConfirm = async () => {
    const requiredFields = [
      formData.name?.trim(),
      formData.phone?.trim(),
      formData.selectedCode,
      formData.selectedService,
      formData.bookingDate,
      formData.bookingTime,
    ];

    if (requiredFields.some((value) => !value)) {
      setError("Please complete every booking step before continuing.");
      return;
    }

    const bookingData = {
      name: formData.name.trim(),
      email: formData.email?.trim(),
      phone: formData.phone.trim(),
      selectedCode: formData.selectedCode,
      selectedService: formData.selectedService,
      offer_id: formData.offer?.id,
      bookingDate: formData.bookingDate,
      bookingTime: formData.bookingTime,
      school_id: schoolId,
    };

    try {
      setIsSubmitting(true);
      setError("");

      const bookingResponse = await API.post("/bookings", bookingData);
      const bookingReference = bookingResponse.data?.booking?.reference;

      if (!bookingReference) {
        throw new Error("Booking reference was not returned");
      }

      saveBookingAccess(bookingReference, bookingResponse.data.accessToken);
      navigate(withSchoolId(`/booking/review/${bookingReference}`), {
        state: {
          bookingMessage:
            bookingResponse.data?.message ||
            "Your booking was submitted successfully. We will contact you soon.",
        },
      });
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.message ||
          "We could not complete the booking right now. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDetailsStepIncomplete =
    !formData.name?.trim() ||
    !formData.phoneCountry ||
    !formData.phone?.trim() ||
    !isValidPhoneNumber(formData.phone) ||
    Boolean(profile?.onlinePayments && formData.offer?.deposit && !formData.email?.trim());

  return (
    <main className="booking-page">
      <div className="booking-card booking-card--intro">
        <h1 className="booking-card__title">Book with {name}</h1>
        <p className="booking-card__text">
          Choose a service and send a booking request to the school.
        </p>
        {error ? <p className="form-status form-status--error">{error}</p> : null}
        {schoolError ? <p role="alert">{schoolError}</p> : null}
        {loading ? <p role="status">Loading the school’s booking form…</p> : null}
        {schoolId ? <p><Link to={withSchoolId("/services")}>See services and prices</Link> · <Link to={withSchoolId("/terms")}>Booking terms</Link> · <Link to={withSchoolId("/privacy")}>Privacy policy</Link></p> : null}
        {step === 4 && profile?.onlinePayments && formData.offer?.deposit ? (
          <p>Enter your email to pay the R{formData.offer.deposit.toFixed(2)} deposit and receive a receipt.</p>
        ) : null}
      </div>

      {schoolId ? <>
      <div className="booking-progress" aria-label="Booking progress">
        {steps.map((label, index) => (
          <span
            className={`booking-progress__step${
              step === index + 1 ? " booking-progress__step--active" : ""
            }`}
            key={label}
          >
            {index + 1}. {label}
          </span>
        ))}
      </div>

      {step === 1 && (
        <StepSelectCode
          formData={formData}
          setFormData={setFormData}
          next={next}
        />
      )}
      {step === 2 && (
        <StepService
          offers={profile.services}
          formData={formData}
          setFormData={setFormData}
          next={next}
          prev={prev}
        />
      )}
      {step === 3 && (
          <StepDateTime
            formData={formData}
            schoolId={schoolId}
            setFormData={setFormData}
            next={next}
            prev={prev}
        />
      )}
      {step === 4 && (
        <StepUserDetails
          formData={formData}
          handleConfirm={handleConfirm}
          isSubmitting={isSubmitting}
          setFormData={setFormData}
          prev={prev}
          submitDisabled={isDetailsStepIncomplete}
        />
      )}
      </> : null}
    </main>
  );
}
