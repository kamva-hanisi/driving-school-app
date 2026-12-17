import { Link } from "react-router-dom";
import { useSchool } from "../context/schoolContext";
import useSchoolLink from "../hooks/useSchoolLink";

const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });
const codes = ["Code 8", "Code 10", "Code 14"];

export default function Services() {
  const { profile, name, loading, error } = useSchool();
  const { withSchoolId } = useSchoolLink();
  const items = profile?.services || [];

  return (
    <main className="business-page">
      <header>
        <h1>Services and pricing</h1>
        <p>Driving lessons, test bookings and car hire from {name}.</p>
        {profile?.serviceAreas ? <p><strong>Areas served</strong> {profile.serviceAreas}</p> : null}
      </header>
      {loading ? <p role="status">Loading services…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {profile?.paymentSandbox ? <p>Payfast checkout is in test mode.</p> : null}
      {codes.map((code) => {
        const offers = items.filter((item) => item.code === code);
        return (
          <section className="business-section" key={code}>
            <h2>{code}</h2>
            {!loading && !offers.length ? (
              <p><Link to={withSchoolId("/contact")}>Ask the school</Link> for current prices and packages.</p>
            ) : null}
            <div className="business-grid">
              {offers.map((offer) => (
                <article className="business-panel" key={offer.id || JSON.stringify(offer)}>
                  <h3>{offer.title || offer.service}</h3>
                  <p><strong>{offer.price == null ? "Ask for a quote" : rand.format(offer.price)}</strong>
                    {offer.duration ? ` · ${offer.duration} min` : ""}</p>
                  {offer.description ? <p>{offer.description}</p> : null}
                  {profile.onlinePayments && offer.deposit ? <p>Online deposit {rand.format(offer.deposit)}</p> : null}
                  <Link className="btn btn--secondary" to={withSchoolId("/booking?offer=" + encodeURIComponent(offer.id || ""))}>Book this service</Link>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {profile?.paymentInstructions ? (
        <section className="business-section"><h2>How to pay</h2><p className="business-copy">{profile.paymentInstructions}</p></section>
      ) : null}
      <Link className="btn btn--dark" to={withSchoolId("/booking")}>Book a lesson</Link>
    </main>
  );
}
