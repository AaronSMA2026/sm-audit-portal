
const ORGANIZATION_LOGOS = {
  "AXIS Bank": "/logos/axis-bank.png",
  "ICICI Bank": "/logos/icici-bank.png",
  "HDFC Bank": "/logos/hdfc-bank.png",
  "RBL Bank": "/logos/rbl-bank.png",
  "Bandhan Bank": "/logos/bandhan-bank.png",
  "Yes Bank": "/logos/yes-bank.png",
  "Money View": "/logos/moneyview.png",
  PhonePe: "/logos/phonepe.png",
  Paytm: "/logos/paytm.png",
};

function normalizeName(name = "") {
  const value = String(name).trim().toLowerCase();

  if (value.includes("axis")) return "AXIS Bank";
  if (value.includes("icici")) return "ICICI Bank";
  if (value.includes("hdfc")) return "HDFC Bank";
  if (value.includes("rbl")) return "RBL Bank";
  if (value.includes("bandhan")) return "Bandhan Bank";
  if (value.includes("yes bank")) return "Yes Bank";
  if (value.includes("moneyview") || value.includes("money view")) {
    return "Money View";
  }
  if (value.includes("phonepe")) return "PhonePe";
  if (value.includes("paytm")) return "Paytm";

  return "";
}

export default function OrganizationLogo({
  name,
  size = "normal",
  className = "",
}) {
  const organization = normalizeName(name);
  const logoPath = ORGANIZATION_LOGOS[organization];
  const initials = organization
    ? organization
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .join("")
        .slice(0, 3)
        .toUpperCase()
    : String(name || "ORG").slice(0, 3).toUpperCase();

  return (
    <span
      className={`organization-logo organization-logo-${size} ${className}`}
      aria-label={`${organization || name || "Organization"} logo`}
    >
      {logoPath && (
        <img
          src={logoPath}
          alt={`${organization} logo`}
          onError={(event) => {
            event.currentTarget.style.display = "none";

            const fallback = event.currentTarget.nextElementSibling;
            if (fallback) fallback.style.display = "grid";
          }}
        />
      )}

      <span
        className="organization-logo-fallback"
        style={{ display: logoPath ? "none" : "grid" }}
      >
        {initials}
      </span>
    </span>
  );
}
