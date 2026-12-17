import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import API from "../services/api";
import useSchoolLink from "../hooks/useSchoolLink";
import { SchoolContext } from "./schoolContext.js";
import "../styles/_business.scss";

const pageNames = {
  "/services": "Services and pricing", "/contact": "Contact", "/booking": "Book a lesson",
  "/privacy": "Privacy policy", "/terms": "Booking terms", "/track-booking": "Track booking",
};

export default function SchoolProvider({ children }) {
  const { schoolId } = useSchoolLink();
  const { pathname } = useLocation();
  const [result, setResult] = useState(null);
  const current = result?.schoolId === schoolId ? result : null;
  const profile = current?.profile;
  const name = profile?.name || (schoolId ? "Driving school" : "DriveEasy");
  const address = profile?.address;
  const directions = profile?.directionsUrl || (address
    ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address) : "");

  useEffect(() => {
    const controller = new AbortController();
    API.get("/schools/public", { params: { school_id: schoolId }, signal: controller.signal })
      .then(({ data }) => setResult({ schoolId, profile: data }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({
          schoolId, error: error.response?.data?.message || "The school’s details are temporarily unavailable.",
        });
      });
    return () => controller.abort();
  }, [schoolId]);

  useEffect(() => {
    const page = pageNames[pathname];
    const privatePage = pathname.startsWith("/booking/") || pathname === "/track-booking";
    const description = profile?.serviceAreas
      ? `${name} offers Code 8, 10 and 14 driving school services in ${profile.serviceAreas}.`
      : `Explore driving lessons, test bookings and car hire with ${name}.`;
    const title = page ? `${page} | ${name}` : privatePage ? `Your booking | ${name}` : `${name} | Driving lessons and bookings`;
    document.title = title;
    document.querySelector('meta[name="description"]').content = description;
    document.querySelector('meta[name="robots"]').content = privatePage ? "noindex, nofollow" : "index, follow";
    document.querySelector('meta[property="og:title"]').content = title;
    document.querySelector('meta[property="og:description"]').content = description;
  }, [name, pathname, profile]);

  return (
    <SchoolContext.Provider value={{ profile, name, directions, loading: !current, error: current?.error }}>
      {pathname === "/" && profile?.name && address ? (
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org", "@type": "LocalBusiness", name, address,
            telephone: profile.phone || undefined, email: profile.email || undefined,
            areaServed: profile.serviceAreas || undefined, hasMap: directions || undefined,
            sameAs: profile.instagramUrl ? [profile.instagramUrl] : undefined,
          }).replaceAll("<", "\\u003c")}
        </script>
      ) : null}
      {children}
    </SchoolContext.Provider>
  );
}
