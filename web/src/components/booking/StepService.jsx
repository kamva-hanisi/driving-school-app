import Button from "../common/Button";

const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });

export default function StepService({ next, prev, formData, setFormData, offers }) {
  const services = ["Driving Lesson", "Test Booking", "Car Hire"];

  const choices = services.flatMap((service) => {
    const options = offers.filter((offer) => offer.code === formData.selectedCode && offer.service === service);
    return options.length ? options : [{ service }];
  });
  const handleServiceSelect = (offer) => {
    setFormData({ ...formData, selectedService: offer.service, offer: offer.id ? offer : null, bookingTime: "" });
    next();
  };

  return (
    <section className="booking-card">
      <h2 className="booking-card__title">Select a service</h2>
      <p className="booking-card__text">
        Pick the service you want so we can tailor the rest of the booking flow.
      </p>
      <div className="option-list">
        {choices.map((offer) => (
          <Button
            key={offer.id || offer.service}
            onClick={() => handleServiceSelect(offer)}
            className="option-button"
            variant="option"
          >
            {offer.title || offer.service}{offer.price != null ? " · " + rand.format(offer.price) : ""}
          </Button>
        ))}
      </div>

      <div className="button-row">
        <Button onClick={prev} variant="secondary">
          Back
        </Button>
      </div>
    </section>
  );
}
