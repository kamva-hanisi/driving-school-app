import { useEffect, useMemo, useState } from "react";
import Button from "../components/common/Button";
import API from "../services/api";
import { useSchool } from "../context/schoolContext";

const CONTACT_DRAFT_KEY = "driveeasy_contact_draft";
const initialForm = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

const validators = {
  name: (value) =>
    value.trim().length >= 2 ? "" : "Enter your full name.",
  email: (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
      ? ""
      : "Enter a valid email address.",
  subject: (value) =>
    value.trim().length >= 3 ? "" : "Enter a short subject.",
  message: (value) =>
    value.trim().length >= 12 ? "" : "Write at least 12 characters.",
};

export default function Contact() {
  const { profile, name, directions, loading, error } = useSchool();
  const [form, setForm] = useState(initialForm);
  const [touched, setTouched] = useState({});
  const [status, setStatus] = useState({ type: "", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    localStorage.removeItem(CONTACT_DRAFT_KEY);
  }, []);

  const errors = useMemo(
    () =>
      Object.entries(validators).reduce((currentErrors, [key, validate]) => {
        const error = validate(form[key]);
        return error ? { ...currentErrors, [key]: error } : currentErrors;
      }, {}),
    [form],
  );
  const hasErrors = Object.keys(errors).length > 0;
  const messageCharacters = form.message.trim().length;

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm({
      ...form,
      [name]: value,
    });
    setStatus({ type: "", message: "" });
  };

  const handleBlur = (e) => {
    setTouched((current) => ({
      ...current,
      [e.target.name]: true,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      name: true,
      email: true,
      subject: true,
      message: true,
    });

    if (hasErrors) {
      setStatus({
        type: "error",
        message: "Please fix the highlighted fields before sending.",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      setStatus({ type: "", message: "" });

      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
        school_id: profile?.schoolId,
      };
      const response = await API.post("/contact", payload);

      setStatus({
        type: "success",
        message:
          response.data.message || "Your message has been sent successfully.",
      });

      setForm(initialForm);
      setTouched({});
    } catch (error) {
      console.error("Contact form error:", error);
      setStatus({
        type: "error",
        message:
          error.response?.data?.message ||
          "Failed to send message. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="contact-page">
      <div className="contact-page__header">
        <h1>Contact {name}</h1>
        <p>
          Need help with your booking or driving lessons? Send us a message and
          we will get back to you.
        </p>
      </div>
      {loading ? <p role="status">Loading school details…</p> : null}
      {error ? <p role="alert">{error}</p> : null}

      <div className="contact-page__grid">
        <div className="contact-info">
          <h2>Get in touch</h2>

          {profile?.phone ? <div className="contact-info__card">
            <h3>Phone</h3>
            <a href={`tel:${profile.phone}`}>{profile.phone}</a>
          </div> : null}

          {profile?.email ? <div className="contact-info__card">
            <h3>Email</h3>
            <a href={`mailto:${profile.email}`}>{profile.email}</a>
          </div> : null}

          {profile?.address || directions ? <div className="contact-info__card">
            <h3>Location</h3>
            {profile.address ? <p>{profile.address}</p> : null}
            {directions ? <a href={directions}>Get directions</a> : null}
          </div> : null}

          {profile?.hours ? <div className="contact-info__card">
            <h3>Office Hours</h3>
            <p className="business-copy">{profile.hours}</p>
          </div> : null}

          {profile?.whatsapp ? <a
            className="whatsapp-btn"
            href={`https://wa.me/${profile.whatsapp.slice(1)}?text=${encodeURIComponent("Hi, I have a question about a driving lesson or booking.")}`}
            rel="noreferrer"
            target="_blank"
          >
            Chat on WhatsApp
          </a> : null}
        </div>

        <form className="contact-form" onSubmit={handleSubmit}>
          <h2>Send a Message</h2>

          {status.message ? (
            <p
              className={`form-status ${
                status.type === "error"
                  ? "form-status--error"
                  : "form-status--success"
              }`}
            >
              {status.message}
            </p>
          ) : null}

          <input
            aria-invalid={Boolean(touched.name && errors.name)}
            type="text"
            aria-label="Full name"
            maxLength={150}
            name="name"
            placeholder="Full Name"
            value={form.name}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {touched.name && errors.name ? (
            <span className="field-error">{errors.name}</span>
          ) : null}

          <input
            aria-invalid={Boolean(touched.email && errors.email)}
            type="email"
            aria-label="Email address"
            maxLength={254}
            name="email"
            placeholder="Email Address"
            value={form.email}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {touched.email && errors.email ? (
            <span className="field-error">{errors.email}</span>
          ) : null}

          <input
            type="text"
            name="phone"
            aria-label="Phone number"
            maxLength={40}
            placeholder="Phone Number"
            value={form.phone}
            onChange={handleChange}
          />

          <input
            aria-invalid={Boolean(touched.subject && errors.subject)}
            type="text"
            name="subject"
            aria-label="Subject"
            maxLength={150}
            placeholder="Subject"
            value={form.subject}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {touched.subject && errors.subject ? (
            <span className="field-error">{errors.subject}</span>
          ) : null}

          <textarea
            aria-invalid={Boolean(touched.message && errors.message)}
            name="message"
            aria-label="Message"
            maxLength={5000}
            rows="6"
            placeholder="Write your message..."
            value={form.message}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          <div className="contact-form__meta">
            {touched.message && errors.message ? (
              <span className="field-error">{errors.message}</span>
            ) : null}
            <span>{messageCharacters} characters</span>
          </div>

          <Button disabled={isSubmitting || hasErrors || !profile?.schoolId} type="submit">
            {isSubmitting ? "Sending..." : "Send Message"}
          </Button>
        </form>
      </div>
    </section>
  );
}
