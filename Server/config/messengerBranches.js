
const BRANCHES = [
  {
    id: "corporate-head-office",
    name: "Corporate Head Office",
    city: "Kotturpuram, Chennai",
    address:
      "No. 10/17, East Ellaiamman Koil Street, Kotturpuram, Chennai – 600 085",
  },
  {
    id: "arumbakkam",
    name: "Arumbakkam Branch",
    city: "Chennai",
    address:
      "No. 21, 1st Floor, 1st Main Road, Jai Nagar, Arumbakkam, Chennai – 600 106",
  },
  {
    id: "gopalapuram",
    name: "Gopalapuram Branch",
    city: "Chennai",
    address:
      'Door No. 4G, 4th Floor, "Prince Arcade", Cathedral Road, Gopalapuram, Chennai – 600 086',
  },
  {
    id: "porur",
    name: "Porur Branch",
    city: "Chennai",
    address:
      "No. F2, Vin Virtusa Homes, 84, 5th Street, Rajas Garden, Vanagaram, Chennai – 600 095",
  },
  {
    id: "coimbatore-peelamedu",
    name: "Coimbatore Branch 1",
    city: "Peelamedu, Coimbatore",
    address:
      'No. 437, "Premm Towers", 2nd Floor, Avinashi Road, Peelamedu, Coimbatore – 641 004',
  },
  {
    id: "coimbatore-singanallur",
    name: "Coimbatore Branch 2",
    city: "Singanallur, Coimbatore",
    address:
      "No. 450/1, Trichy Road, Opp. Vasantha Mill, Singanallur, Coimbatore – 641 005",
  },
  {
    id: "salem",
    name: "Salem Branch",
    city: "Vellakkalpatti, Salem",
    address:
      "PR Residency, No. 6/111-7, 3rd Floor, Bharathi Nagar 4th Cross, Vellakkalpatti, Salem – 636 012",
  },
  {
    id: "madurai",
    name: "Madurai Branch",
    city: "KK Nagar, Madurai",
    address:
      "No. 330 & 331, New LIG Colony, K K Nagar, Madurai – 625 020",
  },
  {
    id: "tirunelveli",
    name: "Tirunelveli Branch",
    city: "Vannarpettai, Tirunelveli",
    address:
      "Sri Krishna Complex, No. 98/2, Salai Street, Vannarpettai, Tirunelveli – 627 005",
  },
  {
    id: "tindivanam",
    name: "Tindivanam Branch",
    city: "MGR Nagar, Tindivanam",
    address:
      "No. 150, Gingee Road, MGR Nagar, Tindivanam – 604 001",
  },
  {
    id: "trichy",
    name: "Trichy Branch",
    city: "Thillai Nagar, Trichy",
    address:
      "No. C-145, NVV Castle, 2nd Floor, 6th Cross, Thillai Nagar, Trichy – 620 018",
  },
  {
    id: "vellore",
    name: "Vellore Branch",
    city: "Katpadi, Vellore",
    address:
      "No. 19, 1st Floor, 4th Street, Gopalapuram, Katpadi, Vellore – 632 006",
  },
  {
    id: "dharmapuri",
    name: "Dharmapuri Branch",
    city: "Ottapatti, Dharmapuri",
    address:
      "Door #2/60, N.G.G.O. Colony, Ottapatti, Dharmapuri – 636 705",
  },
  {
    id: "cochin",
    name: "Cochin Branch",
    city: "Vennala, Kerala",
    address:
      "SRA-63, Sreekala Byline Road, Near EMC, Vennala P.O., Cochin – 682 028",
  },
  {
    id: "kollam",
    name: "Kollam Branch",
    city: "Ayathil, Kerala",
    address:
      "KMC 29/1857, Opposite Indialayappan Temple, Ayathil P.O., Kollam – 691 021",
  },
  {
    id: "bengaluru",
    name: "Bengaluru Branch",
    city: "Malleshwaram, Karnataka",
    address:
      "Makam Plaza, 2nd Floor, 3rd Main Road, 18th Cross Road, Malleshwaram, Bengaluru – 560 055",
  },
  {
    id: "shivamogga",
    name: "Shivamogga Branch",
    city: "Basaveshwar Nagar, Karnataka",
    address:
      "Renuka Complex, 1st Floor, Near Bharat Petroleum, Basavveshwar Nagar, Shivamogga – 577 204",
  },
  {
    id: "hyderabad",
    name: "Hyderabad Branch",
    city: "Erragadda, Telangana",
    address:
      "Flat No. F1, Srivijaya Laxmi Classic, Erragadda, Hyderabad – 500 038",
  },
  {
    id: "vijayawada",
    name: "Vijayawada Branch",
    city: "Benz Circle, Andhra Pradesh",
    address:
      '"Jasmine Residency", Flat No. 302, Nearby Benz Circle, Vijayawada – 520 008',
  },
  {
    id: "puducherry",
    name: "Puducherry Branch",
    city: "Lawspet, Puducherry",
    address:
      "Old Door No. 446, New Door No. 152, 1st Floor, Bharathiyar Salai, Lawspet – 605 008",
  },
];

const ALL_BRANCH_IDS = BRANCHES.map((branch) => branch.id);

function normalizeRole(role) {
  return String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

// Admin, Owner, IT, Audit Lead and Team Leaders can use Messenger.
function canUseMessenger(user) {
  const role = normalizeRole(user?.role);

  return [
    "admin",
    "owner",
    "it",
    "audit_lead",
    "tl",
    "team_leader",
    "teamleader",
  ].includes(role);
}

// Branch assignments are controlled by backend .env configuration.
let branchAccessConfig = {};

try {
  branchAccessConfig = JSON.parse(
    process.env.MESSENGER_BRANCH_ACCESS || "{}"
  );

  if (
    !branchAccessConfig ||
    typeof branchAccessConfig !== "object" ||
    Array.isArray(branchAccessConfig)
  ) {
    throw new Error("Branch access configuration must be a JSON object.");
  }
} catch (error) {
  console.error(
    "MESSENGER_BRANCH_ACCESS is invalid. Assigned branch access will be denied:",
    error.message
  );

  branchAccessConfig = {};
}

function getAllowedBranchIds(user) {
  if (!canUseMessenger(user)) {
    return [];
  }

  const role = normalizeRole(user?.role);

  // Admin and Owner can access all branches.
  if (role === "admin" || role === "owner") {
    return [...ALL_BRANCH_IDS];
  }

  // IT, Audit Lead and Team Leaders can access assigned branches.
  const email = String(user?.email || "")
    .trim()
    .toLowerCase();

  if (!email) {
    return [];
  }

  const configured = branchAccessConfig[email];

  if (!Array.isArray(configured)) {
    return [];
  }

  return [...new Set(configured.map(String))].filter((id) =>
    ALL_BRANCH_IDS.includes(id)
  );
}

function canAccessBranch(user, branchId) {
  return getAllowedBranchIds(user).includes(String(branchId));
}

function getAccessibleBranches(user) {
  const allowed = new Set(getAllowedBranchIds(user));

  return BRANCHES.filter((branch) => allowed.has(branch.id));
}

function getBranchRoom(branchId) {
  return `messenger:branch:${branchId}`;
}

module.exports = {
  BRANCHES,
  ALL_BRANCH_IDS,
  normalizeRole,
  canUseMessenger,
  getAllowedBranchIds,
  canAccessBranch,
  getAccessibleBranches,
  getBranchRoom,
};
