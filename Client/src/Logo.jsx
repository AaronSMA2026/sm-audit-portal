
import "./Logo.css";

export default function Logo({
  size = 56,
  showText = false,
  className = "",
}) {
  return (
    <div className={`sm-brand ${className}`}>
      <img
        className="sm-brand-logo"
        src="/sm-logo.png"
        alt="S.M. Associates logo"
        style={{
          width: size,
          height: size * 1.25,
        }}
      />

      {showText && (
        <div className="sm-brand-text">
          <strong>S.M. Associates</strong>
          <span>Audit Management Portal</span>
        </div>
      )}
    </div>
  );
}