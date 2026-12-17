import { Link } from "react-router-dom";
import { useSchool } from "../../context/schoolContext";
import useSchoolLink from "../../hooks/useSchoolLink";

export function Footer() {
  const { withSchoolId } = useSchoolLink();
  const { profile, name, directions } = useSchool();

  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <p className="site-footer__name">{name}</p>
          {profile?.serviceAreas ? <p className="site-footer__text">{profile.serviceAreas}</p> : null}
        </div>
        <div className="site-footer__group">
          <h3 className="site-footer__heading">Driving school</h3>
          <Link to={withSchoolId("/services")}>Services and pricing</Link>
          <Link to={withSchoolId("/contact")}>Contact us</Link>
          <Link to={withSchoolId("/#faq")}>FAQs</Link>
        </div>
        <div className="site-footer__group">
          <h3 className="site-footer__heading">Contact</h3>
          {profile?.address && directions ? <a href={directions}>{profile.address}</a> : null}
          {profile?.address && !directions ? <p>{profile.address}</p> : null}
          {profile?.email ? <a href={"mailto:" + profile.email}>{profile.email}</a> : null}
          {profile?.phone ? <a href={"tel:" + profile.phone}>{profile.phone}</a> : null}
          {profile?.instagramUrl ? <a href={profile.instagramUrl}>Instagram</a> : null}
          {profile?.reviewsUrl ? <a href={profile.reviewsUrl}>Reviews</a> : null}
          {!profile?.email && !profile?.phone ? <Link to={withSchoolId("/contact")}>Send a message</Link> : null}
        </div>
        <div className="site-footer__group">
          {profile?.hours ? <><h3 className="site-footer__heading">Office hours</h3><p className="business-copy">{profile.hours}</p></> : null}
          <Link to={withSchoolId("/privacy")}>Privacy policy</Link>
          <Link to={withSchoolId("/terms")}>Booking terms</Link>
        </div>
      </div>
      <div className="site-footer__bottom">
        <p>© {new Date().getFullYear()} {name}</p>
      </div>
    </footer>
  );
}
