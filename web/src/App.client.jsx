import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import {
  Booking,
  BookingReview,
  BookingStatus,
  Home,
  TrackBooking,
} from "./pages";
import { Footer, Navbar } from "./components/layout";
import useSchoolLink from "./hooks/useSchoolLink";
import Contact from "./pages/Contact";
import Services from "./pages/Services";
import Policy from "./pages/Policy";
import SchoolProvider from "./context/SchoolProvider.jsx";

function ClientFallback() {
  const { withSchoolId } = useSchoolLink();
  return <Navigate replace to={withSchoolId("/")} />;
}

function ClientApp() {
  return (
    <div className="app-shell">
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/services" element={<Services />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/privacy" element={<Policy kind="privacy" />} />
        <Route path="/terms" element={<Policy kind="terms" />} />
        <Route path="/booking" element={<Booking />} />
        <Route path="/booking/review/:reference" element={<BookingReview />} />
        <Route path="/booking/status/:reference" element={<BookingStatus />} />
        <Route path="/track-booking" element={<TrackBooking />} />
        <Route path="*" element={<ClientFallback />} />
      </Routes>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SchoolProvider><ClientApp /></SchoolProvider>
    </BrowserRouter>
  );
}
