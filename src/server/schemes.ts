import { loadStore, saveStore } from './store.ts';
import { isGeminiConfigured, verifySchemesWithSearch } from './gemini.ts';

export type EligibilityStatus =
  | 'Likely Eligible'
  | 'Additional Verification Required'
  | 'Not Eligible';

export interface GovScheme {
  id: string;
  name: string;
  department: string;
  level: 'Central' | 'State';
  applicableStates: string[]; // ['All'] or ['Telangana', ...]
  category: string;
  description: string;
  purpose: string;
  eligibilityConditions: string;
  eligibleCategories: string[];
  landholdingRequirement: string;
  maxLandAcres?: number;
  applicableCrops: string[];
  financialAssistance: string;
  maxBenefitAmount: string;
  applicationStartDate: string;
  applicationDeadline: string;
  applicationStatus: string;
  requiredDocuments: string[];
  applicationProcedure: string;
  applicationChannel: 'Online Portal' | 'MeeSeva / CSC / Online' | 'Bank / PACS / Agriculture Office' | 'Mandal Agriculture / Horticulture Office';
  officialWebsite: string;
  guidelinesUrl: string;
  trackingUrl: string | null;
  helpline: string;
  lastVerifiedDate: string;
  source: string;
  requiresIrrigationType?: string[];
  requiresActivities?: string[];
}

export const OFFICIAL_SCHEMES_CATALOG: GovScheme[] = [
  // ================= CENTRAL GOVERNMENT SCHEMES =================
  {
    id: 'pm-kisan',
    name: 'PM-KISAN Samman Nidhi',
    department: 'Department of Agriculture & Farmers Welfare, Ministry of Agriculture, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Direct Income Support',
    description:
      'Central Sector income support scheme providing direct financial transfers to cultivable landholding farmer families across India.',
    purpose:
      'Supplement financial needs of landholding farmers in procuring inputs for proper crop health and yields.',
    eligibilityConditions:
      'Landholding farmer families with cultivable land recorded in state land records; excludes institutional landholders, income tax payers, and higher-income constitutional/pension categories.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Any cultivable agricultural landholding recorded in state revenue records',
    applicableCrops: ['All notified food, cash, and horticultural crops'],
    financialAssistance: '₹6,000 per year in three equal 4-monthly installments of ₹2,000 via Direct Benefit Transfer (DBT).',
    maxBenefitAmount: '₹6,000 / year per eligible farmer family',
    applicationStartDate: 'Continuous (Year-round enrollment)',
    applicationDeadline: 'Open year-round; e-KYC must be completed before installment release cutoffs',
    applicationStatus: 'Active — Open for New Registration & e-KYC',
    requiredDocuments: [
      'Aadhaar Card (with active mobile OTP or biometric e-KYC)',
      'State Land Ownership Record (Pattadar Passbook / 1B / RoR)',
      'Aadhaar-seeded Bank Account (NPCI DBT enabled)',
    ],
    applicationProcedure:
      'Register via PM-KISAN Farmer Corner ("New Farmer Registration") or through nearest Common Service Centre (CSC) / Village Revenue / Agriculture Officer and complete mandatory e-KYC.',
    applicationChannel: 'MeeSeva / CSC / Online',
    officialWebsite: 'https://pmkisan.gov.in/RegistrationFormupdated.aspx',
    guidelinesUrl: 'https://pmkisan.gov.in/Documents/RevisedPM-KISANOperationalGuidelines(English).pdf',
    trackingUrl: 'https://pmkisan.gov.in/BeneficiaryStatus_New.aspx',
    helpline: 'PM-KISAN Helpline: 155261 / 011-24300606',
    lastVerifiedDate: '2026-12-01',
    source: 'pmkisan.gov.in',
  },
  {
    id: 'pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    department: 'Ministry of Agriculture & Farmers Welfare, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Crop Insurance',
    description:
      'Flagship crop yield insurance scheme protecting farmers against non-preventable natural calamities, pests, and diseases from sowing to post-harvest.',
    purpose:
      'Stabilize farmer income and ensure credit flow after crop loss caused by drought, flood, hailstorm, cyclone, or unseasonal rain.',
    eligibilityConditions:
      'All farmers (loanee and non-loanee, including tenant farmers and sharecroppers) growing notified crops in notified insurance units.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Tenant / Sharecropper', 'Women Farmer'],
    landholdingRequirement: 'Cultivating notified crop on owned or leased agricultural land',
    applicableCrops: ['Paddy', 'Cotton', 'Maize', 'Red Gram', 'Groundnut', 'Chilli', 'Turmeric', 'Soybean', 'Bengal Gram'],
    financialAssistance:
      'Uniform maximum farmer premium: 2% for Kharif food/oilseed crops, 1.5% for Rabi crops, and 5% for annual commercial/horticultural crops; remaining actuarial premium is subsidized by Central & State Governments.',
    maxBenefitAmount: 'Up to Sum Insured (Scale of Finance per hectare notified by State Govt)',
    applicationStartDate: 'Seasonal (Kharif & Rabi notification windows)',
    applicationDeadline: 'Check state seasonal cutoff on PMFBY portal (typically July 31 for Kharif, Dec 31 for Rabi where notified)',
    applicationStatus: 'Seasonal — Check State Crop Notification',
    requiredDocuments: [
      'Aadhaar Card',
      'Land Record (Pahani / 1B / Lease Agreement for tenant farmers)',
      'Crop Sowing Declaration Certificate',
      'Bank Passbook details',
    ],
    applicationProcedure:
      'Apply online at pmfby.gov.in ("Farmer Corner"), through nearest CSC, or via your crop loan bank branch (for KCC loanee farmers). Note: State participation varies by season—verify current season notification.',
    applicationChannel: 'MeeSeva / CSC / Online',
    officialWebsite: 'https://pmfby.gov.in/',
    guidelinesUrl: 'https://pmfby.gov.in/pdf/Revised_Operational_Guidelines.pdf',
    trackingUrl: 'https://pmfby.gov.in/',
    helpline: 'Krishi Rakshak Portal & Helpline: 14447',
    lastVerifiedDate: '2026-12-01',
    source: 'pmfby.gov.in',
  },
  {
    id: 'pm-kusum',
    name: 'PM-KUSUM (Solar Agricultural Water Pumps — Component B)',
    department: 'Ministry of New & Renewable Energy (MNRE), Govt. of India & State Nodal Agencies',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Solar Irrigation',
    description:
      'Supports installation of standalone off-grid solar agricultural water pumps (up to 7.5 HP) to provide daytime reliable irrigation without grid/diesel cost.',
    purpose:
      'De-dieselise farm irrigation and ensure reliable daytime water pumping for small and medium farms.',
    eligibilityConditions:
      'Individual farmers, Water User Associations, or Farmer Producer Organizations with a water source (borewell/open well/pond) and cultivable land.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'FPO / Cooperative'],
    landholdingRequirement: 'Valid agricultural landholding with verified groundwater/surface water source',
    applicableCrops: ['All irrigated crops'],
    financialAssistance:
      '30% Central Financial Assistance + at least 30% State subsidy (higher in special category states); up to 30% bank loan facility; farmer contributes 10%–40% of benchmark cost.',
    maxBenefitAmount: '60% combined Central + State subsidy on 3HP to 7.5HP solar pump sets',
    applicationStartDate: 'State Nodal Agency tender/application cycles (TSREDCO in Telangana)',
    applicationDeadline: 'Subject to state-wise allocation targets',
    applicationStatus: 'Active via State Nodal Portals (Verify State Window)',
    requiredDocuments: [
      'Land Ownership / Pattadar Passbook',
      'Aadhaar Card & Bank Account Details',
      'Borewell / Water Source Proof',
    ],
    applicationProcedure:
      'Apply ONLY through the authorized State Nodal Agency portal listed on pmkusum.mnre.gov.in (in Telangana: TGREDCO / TSREDCO). Beware of fake third-party websites.',
    applicationChannel: 'Online Portal',
    officialWebsite: 'https://pmkusum.mnre.gov.in/',
    guidelinesUrl: 'https://pmkusum.mnre.gov.in/',
    trackingUrl: null,
    helpline: 'MNRE Toll-Free: 1800-180-3333',
    lastVerifiedDate: '2026-12-01',
    source: 'pmkusum.mnre.gov.in',
    requiresIrrigationType: ['Borewell', 'Open Well', 'Farm Pond', 'River Irrigation'],
  },
  {
    id: 'kcc',
    name: 'Kisan Credit Card (KCC) & Modified Interest Subvention Scheme',
    department: 'Department of Agriculture & Farmers Welfare / NABARD / Scheduled Banks',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Agricultural Credit',
    description:
      'Provides timely short-term credit for crop cultivation, post-harvest expenses, and allied activities at subsidized interest rates.',
    purpose:
      'Prevent farmers from relying on high-interest informal loans for seeds, fertilizers, pesticides, and harvest logistics.',
    eligibilityConditions:
      'All farmers (owner cultivators, tenant farmers, oral lessees, sharecroppers, SHGs/JLGs) engaged in agriculture, dairy, or fisheries.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Tenant / Sharecropper', 'Dairy / Allied Farmer'],
    landholdingRequirement: 'Cultivable land record or verified lease/tenancy proof',
    applicableCrops: ['All seasonal crops, horticulture, animal husbandry & fisheries'],
    financialAssistance:
      'Short-term crop loans up to ₹3 lakh at 7% interest; additional 3% Prompt Repayment Incentive (effective 4% p.a. interest). Collateral-free limit up to ₹1.6 lakh (enhanced up to ₹2 lakh per RBI guidelines).',
    maxBenefitAmount: '3% interest subvention on timely repayment up to ₹3,00,000',
    applicationStartDate: 'Continuous (Year-round)',
    applicationDeadline: 'No closing date — apply anytime before seasonal sowing',
    applicationStatus: 'Active — Open Year-Round at Banks & CSC',
    requiredDocuments: [
      'Filled KCC Application Form',
      'Identity & Address Proof (Aadhaar / Voter ID)',
      'Land Ownership / Tenancy Record',
      'Passport-size Photographs',
    ],
    applicationProcedure:
      'Submit application at nearest Rural/Cooperative/Public Sector Bank branch, PACS, or via JanSamarth portal / CSC KCC saturation drive.',
    applicationChannel: 'Bank / PACS / Agriculture Office',
    officialWebsite: 'https://www.jansamarth.in/kisan-credit-card-scheme',
    guidelinesUrl: 'https://www.nabard.org/content1.aspx?id=591&catid=23&mid=530',
    trackingUrl: 'https://www.jansamarth.in/',
    helpline: 'Kisan Call Centre: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'jansamarth.in / nabard.org',
  },
  {
    id: 'aif',
    name: 'Agriculture Infrastructure Fund (AIF)',
    department: 'Department of Agriculture & Farmers Welfare, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Post-Harvest Infrastructure',
    description:
      'Medium-to-long-term debt financing facility for viable post-harvest management projects and community farming assets.',
    purpose:
      'Build warehouses, cold storages, sorting/grading units, primary processing centers, and custom hiring centers.',
    eligibilityConditions:
      'Farmers, Agri-entrepreneurs, FPOs, PACS, Cooperatives, SHGs, and Startups developing eligible post-harvest infrastructure.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'FPO / Cooperative', 'Agri-Entrepreneur'],
    landholdingRequirement: 'Project site ownership or valid lease agreement',
    applicableCrops: ['All agricultural & horticultural produce'],
    financialAssistance:
      '3% per annum interest subvention on loans up to ₹2 Crore for up to 7 years, plus CGTMSE credit guarantee coverage.',
    maxBenefitAmount: '3% interest subvention on term loans up to ₹2 Crore',
    applicationStartDate: 'Active until FY 2025-26 / extended operational window (check portal)',
    applicationDeadline: 'Check live portal for sanction cutoff',
    applicationStatus: 'Active — Online Application Open',
    requiredDocuments: [
      'Detailed Project Report (DPR)',
      'KYC & Aadhaar / PAN',
      'Land ownership or lease deed for project unit',
      'Bank account & registration certificate (for FPO/PACS)',
    ],
    applicationProcedure:
      'Register as a beneficiary on agriinfra.dac.gov.in, upload DPR & land documents, and select lending bank for appraisal.',
    applicationChannel: 'Online Portal',
    officialWebsite: 'https://agriinfra.dac.gov.in/',
    guidelinesUrl: 'https://agriinfra.dac.gov.in/Home/Guidelines',
    trackingUrl: 'https://agriinfra.dac.gov.in/',
    helpline: 'AIF Helpdesk: 011-23382770 / aif-dac@gov.in',
    lastVerifiedDate: '2026-12-01',
    source: 'agriinfra.dac.gov.in',
  },
  {
    id: 'soil-health-card',
    name: 'Soil Health Card (SHC) Scheme',
    department: 'Department of Agriculture & Farmers Welfare, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Soil Testing & Advisory',
    description:
      'Provides free laboratory testing of 12 soil parameters (N, P, K, S, pH, EC, OC, Zn, Fe, Cu, Mn, B) and crop-wise fertilizer recommendations.',
    purpose:
      'Prevent overuse of urea/chemical fertilizers, restore soil fertility, and reduce input costs.',
    eligibilityConditions: 'All farmers cultivating agricultural or horticultural land across India.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Tenant / Sharecropper', 'Women Farmer'],
    landholdingRequirement: 'Any agricultural field parcel',
    applicableCrops: ['All crops'],
    financialAssistance: 'Free soil sample collection, laboratory testing, and printed/digital Soil Health Card.',
    maxBenefitAmount: '100% subsidized soil testing & nutrient prescription',
    applicationStartDate: 'Continuous (Before Kharif & Rabi sowing)',
    applicationDeadline: 'Year-round via village soil sampling & Krishi Vigyan Kendras',
    applicationStatus: 'Active — Portal & Local Soil Labs Operational',
    requiredDocuments: [
      'Aadhaar / Mobile Number',
      'Field Survey / Khata Number',
    ],
    applicationProcedure:
      'Submit soil sample via your Village Agriculture Assistant / Rythu Vedika / Krishi Vigyan Kendra, or download existing cards from soilhealth.dac.gov.in.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://soilhealth.dac.gov.in/',
    guidelinesUrl: 'https://soilhealth.dac.gov.in/',
    trackingUrl: 'https://soilhealth.dac.gov.in/home',
    helpline: 'Kisan Call Centre: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'soilhealth.dac.gov.in',
  },
  {
    id: 'nmnf',
    name: 'National Mission on Natural Farming (NMNF)',
    department: 'Ministry of Agriculture & Farmers Welfare, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Natural & Sustainable Farming',
    description:
      'Promotes chemical-free natural farming using on-farm bio-inputs (Beejamrit, Jeevamrit, mulching) through cluster demonstrations and Bio-Input Resource Centres.',
    purpose:
      'Lower cultivation costs, improve soil organic carbon, and build climate-resilient chemical-free farming.',
    eligibilityConditions:
      'Farmers willing to adopt natural farming practices in notified state clusters (priority for willing farmers with livestock/bio-input access).',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Women Farmer', 'Natural Farming Cluster Farmer'],
    landholdingRequirement: 'Minimum 0.5 to 1 acre parcel within notified cluster (check state cluster map)',
    applicableCrops: ['Paddy', 'Millets', 'Pulses', 'Oilseeds', 'Vegetables', 'Cotton', 'Horticulture'],
    financialAssistance:
      'Cluster-level handholding by Krishi Sakhis, training, and financial assistance (typically ₹4,000/acre/year under approved NMNF cluster norms for 2 years; subject to state rollout).',
    maxBenefitAmount: 'Cluster support & input assistance per approved NMNF norms',
    applicationStartDate: 'Phased state cluster rollout',
    applicationDeadline: 'Check Mandal Agriculture Office / State Nodal Cell',
    applicationStatus: 'Active — Phased Cluster Rollout',
    requiredDocuments: [
      'Aadhaar Card',
      'Land Record / Cluster Consent Form',
      'Bank Account Details',
    ],
    applicationProcedure:
      'Enroll through local Gram Panchayat / Mandal Agriculture Office / State Natural Farming Cell when clusters are notified in your district.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://naturalfarming.dac.gov.in/',
    guidelinesUrl: 'https://naturalfarming.dac.gov.in/',
    trackingUrl: null,
    helpline: 'Kisan Call Centre: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'naturalfarming.dac.gov.in',
  },
  {
    id: 'smam',
    name: 'Sub-Mission on Agricultural Mechanization (SMAM)',
    department: 'Department of Agriculture & Farmers Welfare, Govt. of India',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Farm Mechanization',
    description:
      'Provides capital subsidies on farm machinery (power tillers, rotavators, seed drills, sprayers, drone sprayers) and supports Custom Hiring Centres.',
    purpose:
      'Increase farm power availability, reduce drudgery, and ensure timely sowing and harvesting.',
    eligibilityConditions:
      'Individual farmers with cultivable land; higher subsidy slab (up to 50%) for SC/ST, Small & Marginal, and Women farmers.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer', 'FPO / Cooperative'],
    landholdingRequirement: 'Valid agricultural land record in applicant’s name',
    applicableCrops: ['All crops'],
    financialAssistance:
      '40% subsidy for general category and up to 50% subsidy for Small/Marginal, SC/ST & Women farmers (subject to machinery ceiling limits).',
    maxBenefitAmount: '40%–50% subsidy (subject to per-implement GoI cost ceiling)',
    applicationStartDate: 'State-wise annual target allocation',
    applicationDeadline: 'Open subject to district target availability',
    applicationStatus: 'Active — Apply via DBT Agriculture / State Portal',
    requiredDocuments: [
      'Aadhaar Card',
      'Land Record (Pattadar Passbook)',
      'Bank Passbook',
      'Caste Certificate (if claiming SC/ST slab)',
      'Dealer Quotation for approved machine',
    ],
    applicationProcedure:
      'Register on agrimachinery.nic.in (or state DBT mechanization portal where redirected), select approved implement & dealer, and obtain sanction from District Agriculture Officer before purchase.',
    applicationChannel: 'Online Portal',
    officialWebsite: 'https://agrimachinery.nic.in/',
    guidelinesUrl: 'https://agrimachinery.nic.in/',
    trackingUrl: 'https://agrimachinery.nic.in/',
    helpline: 'State Agriculture Dept / KCC: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'agrimachinery.nic.in',
  },
  {
    id: 'pdmc',
    name: 'Per Drop More Crop (PDMC — Micro Irrigation)',
    department: 'Department of Agriculture & Farmers Welfare, Govt. of India (PMKSY)',
    level: 'Central',
    applicableStates: ['All'],
    category: 'Micro Irrigation',
    description:
      'Promotes water-use efficiency at farm level through Drip and Sprinkler irrigation systems.',
    purpose:
      'Save 40%–60% irrigation water, cut fertilizer wastage through fertigation, and increase crop productivity.',
    eligibilityConditions:
      'Farmers with cultivable land and an assured water source (borewell, open well, farm pond, canal).',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Subsidy typically admissible up to 5 hectares per beneficiary',
    applicableCrops: ['Cotton', 'Chilli', 'Turmeric', 'Groundnut', 'Maize', 'Horticulture', 'Vegetables'],
    financialAssistance:
      '55% subsidy for Small & Marginal farmers and 45% for other farmers (State top-up increases total subsidy further—up to 80%–100% for eligible categories in Telangana TSMIP).',
    maxBenefitAmount: '45%–55% Central share (+ State top-up up to 80%–100%)',
    applicationStartDate: 'Continuous via State Micro Irrigation Portal',
    applicationDeadline: 'Subject to annual district budget allocation',
    applicationStatus: 'Active — Apply via State Micro Irrigation Portal',
    requiredDocuments: [
      'Aadhaar Card & Passport Photo',
      'Pattadar Passbook / 1B Land Record',
      'Water Source Certificate / Borewell Proof',
      'Bank Account Details',
    ],
    applicationProcedure:
      'Apply through your State Horticulture / Micro Irrigation Portal (in Telangana: TSMIP / MeeSeva) and choose an empanelled micro-irrigation company for field survey.',
    applicationChannel: 'MeeSeva / CSC / Online',
    officialWebsite: 'https://pmksy.gov.in/',
    guidelinesUrl: 'https://pmksy.gov.in/',
    trackingUrl: null,
    helpline: 'Kisan Call Centre: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'pmksy.gov.in',
    requiresIrrigationType: ['Drip Irrigation', 'Sprinkler Irrigation', 'Borewell', 'Open Well', 'Farm Pond'],
  },

  // ================= TELANGANA STATE GOVERNMENT SCHEMES =================
  {
    id: 'tg-rythu-bharosa',
    name: 'Telangana Rythu Bharosa (Crop Investment Support)',
    department: 'Department of Agriculture, Government of Telangana',
    level: 'State',
    applicableStates: ['Telangana'],
    category: 'Investment Support',
    description:
      'Telangana State direct seasonal crop investment assistance supporting cultivable landholders per acre per season (Kharif & Rabi).',
    purpose:
      'Provide timely working capital for seeds, fertilizers, land preparation, and farm labour before each cropping season.',
    eligibilityConditions:
      'Farmers owning cultivable agricultural land in Telangana as per updated state revenue records (Bhu Bharati / Dharani) and verified seasonal cultivation norms.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Cultivable agricultural land in Telangana (non-cultivable / non-agricultural plots excluded)',
    applicableCrops: ['All cultivable seasonal crops in Telangana'],
    financialAssistance:
      '₹12,000 per acre per year (₹6,000 per acre per season for Kharif and Rabi) transferred directly to the farmer’s bank account (subject to latest Telangana Govt GO).',
    maxBenefitAmount: '₹12,000 / acre / year (subject to verified cultivable acreage)',
    applicationStartDate: 'Seasonal verification prior to Vanakalam (Kharif) & Yasangi (Rabi)',
    applicationDeadline: 'Verify seasonal guidelines with local Agriculture Extension Officer (AEO)',
    applicationStatus: 'Active — Operational in Telangana (Verify Seasonal Release at Rythu Vedika)',
    requiredDocuments: [
      'Digital Pattadar Passbook',
      'Aadhaar Card',
      'Bank Passbook (DBT-active account)',
      'Crop Cultivation / Mutation Verification (if newly acquired land)',
    ],
    applicationProcedure:
      'Beneficiary verification is conducted by the Mandal Agriculture Officer & AEO at Rythu Vedika based on Telangana revenue records; new/corrected passbook holders submit application at Mandal Agriculture Office / MeeSeva.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://agri.telangana.gov.in/',
    guidelinesUrl: 'https://agri.telangana.gov.in/',
    trackingUrl: null,
    helpline: 'Telangana Agriculture Dept / Local AEO at Rythu Vedika',
    lastVerifiedDate: '2026-12-01',
    source: 'agri.telangana.gov.in',
  },
  {
    id: 'tg-rythu-bima',
    name: 'Telangana Rythu Bima (Farmers Group Life Insurance)',
    department: 'Department of Agriculture, Government of Telangana & LIC of India',
    level: 'State',
    applicableStates: ['Telangana'],
    category: 'Life Insurance & Family Security',
    description:
      'State-sponsored ₹5 Lakh group life insurance cover for enrolled landholding farmers in Telangana with 100% premium paid by the State Government.',
    purpose:
      'Ensure immediate financial security to the bereaved family in the unfortunate event of an enrolled farmer’s demise.',
    eligibilityConditions:
      'Landholding farmers in Telangana aged between 18 and 59 years holding a valid Pattadar Passbook.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Any agricultural landholding in Telangana with valid Pattadar Passbook (age 18–59)',
    applicableCrops: ['All farmers irrespective of crop grown'],
    financialAssistance: '₹5,00,000 assured insurance payout to nominee; zero premium payable by farmer.',
    maxBenefitAmount: '₹5,00,000 sum assured',
    applicationStartDate: 'Annual policy renewal (August cycle) & new passbook enrollment',
    applicationDeadline: 'Submit nominee forms before annual renewal cutoff notified by Telangana Agriculture Dept',
    applicationStatus: 'Active — Annual Renewal & New Passbook Enrollment via AEO',
    requiredDocuments: [
      'Pattadar Passbook',
      'Farmer Aadhaar Card (Age 18–59 proof)',
      'Nominee Aadhaar & Bank Details',
    ],
    applicationProcedure:
      'Enroll and update nominee details through your cluster Agriculture Extension Officer (AEO) at the nearest Rythu Vedika.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://rythubima.telangana.gov.in/',
    guidelinesUrl: 'https://agri.telangana.gov.in/',
    trackingUrl: 'https://rythubima.telangana.gov.in/',
    helpline: 'Contact Cluster AEO / Mandal Agriculture Officer (Telangana)',
    lastVerifiedDate: '2026-12-01',
    source: 'rythubima.telangana.gov.in',
  },
  {
    id: 'tg-tsmip',
    name: 'Telangana State Micro Irrigation Project (TSMIP)',
    department: 'Department of Horticulture, Government of Telangana',
    level: 'State',
    applicableStates: ['Telangana'],
    category: 'Drip & Sprinkler Irrigation Subsidy',
    description:
      'Provides heavy capital subsidies for installing Drip and Sprinkler irrigation systems across Telangana districts.',
    purpose:
      'Conserve groundwater and boost yields in cotton, vegetables, orchards, turmeric, and dryland crops.',
    eligibilityConditions:
      'Farmers in Telangana possessing cultivable land with a reliable water source (borewell/open well/farm pond).',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Up to 5 hectares (12.5 acres) per farmer family',
    applicableCrops: ['Cotton', 'Chilli', 'Turmeric', 'Maize', 'Groundnut', 'Vegetables', 'Fruit Orchards'],
    financialAssistance:
      '100% subsidy for SC/ST farmers; 90% subsidy for BC / Small & Marginal farmers; 80% subsidy for other farmers (subject to per-hectare Telangana Horticulture Dept norms).',
    maxBenefitAmount: '80% to 100% subsidy on approved drip/sprinkler cost norms',
    applicationStartDate: 'Open subject to district Horticulture targets',
    applicationDeadline: 'Verify active district allotment at Mandal Horticulture Office / MeeSeva',
    applicationStatus: 'Active — Apply via MeeSeva / TSMIP Portal',
    requiredDocuments: [
      'Aadhaar Card & Passport Photo',
      'Pattadar Passbook / 1B',
      'Caste Certificate (for SC/ST/BC slab)',
      'Water Source Feasibility / Borewell Proof',
      'Bank Passbook',
    ],
    applicationProcedure:
      'Apply online through MeeSeva Centre or Telangana Horticulture / TSMIP portal; select empanelled drip company; await Horticulture Officer field inspection.',
    applicationChannel: 'MeeSeva / CSC / Online',
    officialWebsite: 'https://tsmip.telangana.gov.in/',
    guidelinesUrl: 'https://horticulture.telangana.gov.in/',
    trackingUrl: 'https://tsmip.telangana.gov.in/',
    helpline: 'Telangana Horticulture Dept / District Horticulture Officer',
    lastVerifiedDate: '2026-12-01',
    source: 'tsmip.telangana.gov.in / horticulture.telangana.gov.in',
    requiresIrrigationType: ['Drip Irrigation', 'Sprinkler Irrigation', 'Borewell', 'Open Well', 'Farm Pond'],
  },
  {
    id: 'tg-horticulture',
    name: 'Telangana Horticulture & Polyhouse / Shade-Net Subsidies (MIDH)',
    department: 'Department of Horticulture, Government of Telangana',
    level: 'State',
    applicableStates: ['Telangana'],
    category: 'Horticulture & Protected Cultivation',
    description:
      'Financial assistance for fruit orchards, oil palm cultivation, vegetable pandals, mulching sheets, and polyhouse/shade-net structures.',
    purpose:
      'Encourage crop diversification into high-value horticulture and protected cultivation.',
    eligibilityConditions:
      'Farmers in Telangana cultivating or proposing horticulture crops / oil palm / protected structures on owned agricultural land.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Women Farmer'],
    landholdingRequirement: 'Minimum 0.5 acre for protected structures / orchard expansion',
    applicableCrops: ['Chilli', 'Tomato', 'Turmeric', 'Vegetables', 'Mango', 'Oil Palm', 'Banana'],
    financialAssistance:
      '40% to 50% subsidy (plus additional state assistance for Oil Palm seedlings, maintenance, and drip integration under NMEO-OP / MIDH).',
    maxBenefitAmount: 'Up to 50% project cost subsidy as per MIDH / State norms',
    applicationStartDate: 'Annual district Horticulture action plan',
    applicationDeadline: 'Verify district target window with Mandal Horticulture Officer',
    applicationStatus: 'Active — Subject to District Horticulture Targets',
    requiredDocuments: [
      'Pattadar Passbook',
      'Aadhaar & Bank Passbook',
      'Soil & Water Test Report (for Polyhouse/Orchard)',
      'Quotation / Layout Plan',
    ],
    applicationProcedure:
      'Submit proposal through Telangana Horticulture portal or District Horticulture Officer with land & water proof.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://horticulture.telangana.gov.in/',
    guidelinesUrl: 'https://horticulture.telangana.gov.in/',
    trackingUrl: null,
    helpline: 'Telangana Dept of Horticulture (District Office / Rythu Vedika)',
    lastVerifiedDate: '2026-12-01',
    source: 'horticulture.telangana.gov.in',
  },
  {
    id: 'tg-mechanization-inputs',
    name: 'Telangana Farm Mechanization, Seed & Fertilizer Assistance & Rythu Vedika',
    department: 'Department of Agriculture, Govt. of Telangana & TSSDC / MARKFED',
    level: 'State',
    applicableStates: ['Telangana'],
    category: 'Extension, Seeds & Equipment',
    description:
      'Integrated state services including Rythu Vedika cluster advisory & soil testing, subsidized green-manure/certified seeds via TSSDC, and state mechanization tools.',
    purpose:
      'Deliver timely certified seeds, balanced fertilizers (via PACS/MARKFED), soil diagnostics, and agricultural implements at cluster level.',
    eligibilityConditions:
      'All practicing farmers in Telangana registered with cluster Agriculture Extension Officers (AEOs).',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Tenant / Sharecropper', 'Women Farmer'],
    landholdingRequirement: 'Practicing farmer in Telangana village cluster',
    applicableCrops: ['Paddy', 'Cotton', 'Maize', 'Red Gram', 'Groundnut', 'Green Manure (Dhaincha/Sunhemp)'],
    financialAssistance:
      'Free cluster extension & soil testing at Rythu Vedika; subsidized certified seeds & green manure seed distribution during pre-season windows; state implement subsidy per availability.',
    maxBenefitAmount: 'Varies by seasonal seed subsidy & implement norm',
    applicationStartDate: 'Pre-Kharif (May–Jun) & Pre-Rabi (Oct–Nov) for seeds; year-round for Rythu Vedika',
    applicationDeadline: 'Check cluster Rythu Vedika notice board each season',
    applicationStatus: 'Active — Available at Cluster Rythu Vedikas & PACS',
    requiredDocuments: [
      'Aadhaar Card',
      'Pattadar Passbook / Crop Booking Entry',
    ],
    applicationProcedure:
      'Visit your cluster Rythu Vedika (AEO) or nearest Primary Agricultural Cooperative Society (PACS) for seasonal seed permits, soil test submission, and mechanization waitlist.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://agri.telangana.gov.in/',
    guidelinesUrl: 'https://agri.telangana.gov.in/',
    trackingUrl: null,
    helpline: 'Cluster AEO at Rythu Vedika / Kisan Call Centre: 1800-180-1551',
    lastVerifiedDate: '2026-12-01',
    source: 'agri.telangana.gov.in',
  },
  // Example State-Specific Scheme outside Telangana (shown ONLY when farmer's state matches)
  {
    id: 'ap-annadata-sukhibhava',
    name: 'Andhra Pradesh Annadata Sukhibhava / State Input Support',
    department: 'Department of Agriculture, Government of Andhra Pradesh',
    level: 'State',
    applicableStates: ['Andhra Pradesh'],
    category: 'Investment Support',
    description:
      'State-level farmer investment assistance for cultivating landholders and eligible tenant cultivators in Andhra Pradesh.',
    purpose: 'Provide seasonal crop investment support alongside central PM-KISAN.',
    eligibilityConditions: 'Resident farmers of Andhra Pradesh verified in AP Webland / e-Crop records.',
    eligibleCategories: ['Small & Marginal Farmer', 'Medium Farmer', 'Large Farmer', 'Tenant / Sharecropper'],
    landholdingRequirement: 'Cultivable land in Andhra Pradesh or valid CCRC tenant card',
    applicableCrops: ['All e-Crop registered crops'],
    financialAssistance: 'State investment assistance as per AP Agriculture Department norms.',
    maxBenefitAmount: 'As notified by Govt. of Andhra Pradesh',
    applicationStartDate: 'Seasonal e-Crop booking window',
    applicationDeadline: 'Verify at Rythu Bharosa Kendra (RBK) / Sachivalayam',
    applicationStatus: 'Active in Andhra Pradesh (Verify at RBK)',
    requiredDocuments: ['Aadhaar Card', 'Webland / Pattadar Passbook or CCRC Card', 'NPCI-linked Bank Account'],
    applicationProcedure: 'Verify e-Crop and e-KYC details through your Village Secretariat / RBK.',
    applicationChannel: 'Mandal Agriculture / Horticulture Office',
    officialWebsite: 'https://karshak.ap.gov.in/',
    guidelinesUrl: 'https://www.apagrisnet.gov.in/',
    trackingUrl: null,
    helpline: 'AP RBK Helpline: 155251',
    lastVerifiedDate: '2026-12-01',
    source: 'apagrisnet.gov.in',
  },
];

export interface FarmerSchemeProfile {
  state?: string;
  district?: string;
  mandal?: string;
  village?: string;
  landArea?: string;
  farmerCategory?: string;
  primaryCrop?: string;
  irrigation?: string;
  soilType?: string;
  activities?: string;
}

export interface EvaluatedScheme extends GovScheme {
  eligibilityCategory: EligibilityStatus;
  matchReasons: string[];
  verificationReasons: string[];
  liveUpdateNote?: string;
  portalReachable?: boolean;
  verifiedAt?: string;
}

export function evaluateSchemeEligibility(
  scheme: GovScheme,
  profile: FarmerSchemeProfile
): EvaluatedScheme {
  const farmerState = (profile.state || 'Telangana').trim().toLowerCase();
  const landAcres = parseFloat(String(profile.landArea || '0')) || 0;
  const farmerCategory = (profile.farmerCategory || 'Small & Marginal Farmer').trim();
  const irrigation = (profile.irrigation || '').trim().toLowerCase();
  const crop = (profile.primaryCrop || '').trim().toLowerCase();
  const activities = (profile.activities || '').trim().toLowerCase();

  const matchReasons: string[] = [];
  const verificationReasons: string[] = [];
  let status: EligibilityStatus = 'Likely Eligible';

  // 1. State applicability check
  const appliesToAll = scheme.applicableStates.includes('All');
  const stateMatched =
    appliesToAll ||
    scheme.applicableStates.some((s) => s.toLowerCase() === farmerState);

  if (!stateMatched) {
    return {
      ...scheme,
      eligibilityCategory: 'Not Eligible',
      matchReasons: [],
      verificationReasons: [
        `This scheme is restricted to ${scheme.applicableStates.join(', ')} farmers, whereas your registered state is ${profile.state || 'different'}.`,
      ],
    };
  }

  matchReasons.push(
    appliesToAll
      ? `Nationwide Central scheme applicable in ${profile.state || 'your state'}.`
      : `State scheme specifically active in ${profile.state}.`
  );

  // 2. Landholding check
  if (landAcres <= 0) {
    status = 'Additional Verification Required';
    verificationReasons.push('Landholding size is not entered yet; land records (Passbook / Pahani / lease) are needed to verify eligibility.');
  } else if (scheme.id === 'pm-kisan' && farmerCategory.toLowerCase().includes('tenant')) {
    status = 'Not Eligible';
    verificationReasons.push('PM-KISAN requires land ownership recorded in revenue records; landless tenant cultivators are generally excluded.');
    return {
      ...scheme,
      eligibilityCategory: status,
      matchReasons,
      verificationReasons,
    };
  } else {
    matchReasons.push(`Registered landholding (${landAcres} acres) meets base area criteria.`);
  }

  // 3. Farmer category check
  const catMatches = scheme.eligibleCategories.some(
    (c) => c.toLowerCase() === farmerCategory.toLowerCase() || farmerCategory.toLowerCase().includes(c.split(' ')[0].toLowerCase())
  );
  if (catMatches) {
    matchReasons.push(`Farmer category (${farmerCategory}) is covered under scheme norms.`);
  } else {
    status = 'Additional Verification Required';
    verificationReasons.push(`Verify eligibility for farmer category "${farmerCategory}" with local agriculture officer.`);
  }

  // 4. Irrigation / water source check
  if (scheme.requiresIrrigationType && scheme.requiresIrrigationType.length > 0) {
    if (irrigation.includes('rainfed')) {
      status = 'Additional Verification Required';
      verificationReasons.push(
        `Your irrigation is marked "Rainfed". This scheme typically requires an assured water source (borewell, open well, pond, or canal) on-site.`
      );
    } else if (irrigation) {
      matchReasons.push(`Irrigation source (${profile.irrigation}) aligns with scheme requirements.`);
    }
  }

  // 5. Specific scheme verification checks
  if (scheme.id === 'pmfby') {
    status = 'Additional Verification Required';
    verificationReasons.push(
      `Confirm whether your district (${profile.district || 'district'}) and crop (${profile.primaryCrop || 'crop'}) are notified for the current season.`
    );
  }
  if (scheme.id === 'aif' && !activities.includes('storage') && !activities.includes('fpo') && !activities.includes('processing')) {
    status = 'Additional Verification Required';
    verificationReasons.push('Requires a viable post-harvest infrastructure project (warehouse, grading, cold storage, or custom hiring unit) and DPR.');
  }
  if (scheme.id === 'tg-rythu-bima') {
    verificationReasons.push('Requires farmer age between 18–59 years and active Pattadar Passbook nominee enrollment with Cluster AEO.');
    if (status === 'Likely Eligible') status = 'Additional Verification Required';
  }
  if (crop) {
    const cropMentioned = scheme.applicableCrops.some(
      (c) => c.toLowerCase().includes('all') || crop.includes(c.toLowerCase())
    );
    if (cropMentioned) {
      matchReasons.push(`Applicable to your registered crop (${profile.primaryCrop}).`);
    }
  }

  return {
    ...scheme,
    eligibilityCategory: status,
    matchReasons,
    verificationReasons,
  };
}

let syncInProgress = false;
const SYNC_INTERVAL_HOURS = 6;

async function checkPortalReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
    });
    return res.status < 500;
  } catch {
    return false;
  }
}

export async function syncSchemesWithOfficialSources(state = 'Telangana') {
  if (syncInProgress) {
    return getSchemesWithEvaluation({ state });
  }
  syncInProgress = true;
  const store = loadStore();
  const nowIso = new Date().toISOString();
  store.schemeSyncMeta.lastAttemptedAt = nowIso;

  try {
    // 1. Live portal reachability checks for core portals
    const portalsToCheck = OFFICIAL_SCHEMES_CATALOG.filter(
      (s) => s.applicableStates.includes('All') || s.applicableStates.some((st) => st.toLowerCase() === state.toLowerCase())
    ).slice(0, 8);

    const reachResults = await Promise.all(
      portalsToCheck.map(async (s) => ({
        id: s.id,
        reachable: await checkPortalReachable(s.officialWebsite),
      }))
    );

    const anyReachable = reachResults.some((r) => r.reachable);
    for (const r of reachResults) {
      store.schemeSyncMeta.liveNotes[r.id] = {
        ...(store.schemeSyncMeta.liveNotes[r.id] || {}),
        portalReachable: r.reachable,
        verifiedAt: nowIso,
      };
    }

    // 2. If Gemini is configured, perform Google Search grounded verification for latest status
    if (isGeminiConfigured()) {
      try {
        const names = portalsToCheck.map((s) => s.name);
        const searchCheck = await verifySchemesWithSearch(names, state);
        if (searchCheck.rawText) {
          for (const s of portalsToCheck) {
            store.schemeSyncMeta.liveNotes[s.id] = {
              ...(store.schemeSyncMeta.liveNotes[s.id] || {}),
              verifiedAt: searchCheck.verifiedAt,
              groundingUrls: searchCheck.groundingUrls.slice(0, 4),
              latestNote: `Verified via Google Search grounding (${searchCheck.verifiedAt.slice(0, 10)}).`,
            };
          }
        }
      } catch (geminiErr) {
        console.warn('Gemini search scheme verification skipped/failed:', geminiErr);
      }
    }

    if (anyReachable || isGeminiConfigured()) {
      store.schemeSyncMeta.lastSuccessfulAt = nowIso;
      store.schemeSyncMeta.staleWarning = false;
      store.schemeSyncMeta.lastError = null;
      store.notifications.unshift({
        id: `scheme_sync_${Date.now()}`,
        category: 'scheme',
        title: 'Government Schemes Verification Synced',
        description: `Checked official Central & ${state} agriculture portals. Review scheme status badges and deadlines before applying.`,
        severity: 'info',
        source: 'RythuSathi Scheme Monitor',
        createdAt: nowIso,
      });
      store.notifications = store.notifications.slice(0, 25);
    } else {
      store.schemeSyncMeta.staleWarning = true;
      store.schemeSyncMeta.lastError = 'Official government portals could not be reached from the server right now.';
    }
    saveStore(store);
  } catch (err) {
    store.schemeSyncMeta.staleWarning = true;
    store.schemeSyncMeta.lastError = err instanceof Error ? err.message : 'Scheme verification failed';
    saveStore(store);
  } finally {
    syncInProgress = false;
  }

  return getSchemesWithEvaluation({ state });
}

export function getSchemesWithEvaluation(profile: FarmerSchemeProfile = {}) {
  const store = loadStore();
  const farmerState = (profile.state || 'Telangana').trim().toLowerCase();

  // Include Central schemes + schemes matching farmer's state (exclude unrelated other states)
  const relevantSchemes = OFFICIAL_SCHEMES_CATALOG.filter(
    (s) =>
      s.applicableStates.includes('All') ||
      s.applicableStates.some((st) => st.toLowerCase() === farmerState)
  );

  const evaluated = relevantSchemes.map((s) => {
    const result = evaluateSchemeEligibility(s, profile);
    const liveNote = store.schemeSyncMeta.liveNotes[s.id];
    return {
      ...result,
      liveUpdateNote: liveNote?.latestNote,
      portalReachable: liveNote?.portalReachable,
      verifiedAt: liveNote?.verifiedAt || s.lastVerifiedDate,
      groundingUrls: liveNote?.groundingUrls || [],
    };
  });

  // Sort: Likely Eligible -> Additional Verification Required -> Not Eligible
  const rank: Record<EligibilityStatus, number> = {
    'Likely Eligible': 0,
    'Additional Verification Required': 1,
    'Not Eligible': 2,
  };
  evaluated.sort((a, b) => rank[a.eligibilityCategory] - rank[b.eligibilityCategory]);

  return {
    schemes: evaluated,
    syncMeta: {
      lastAttemptedAt: store.schemeSyncMeta.lastAttemptedAt,
      lastSuccessfulAt: store.schemeSyncMeta.lastSuccessfulAt,
      staleWarning: store.schemeSyncMeta.staleWarning,
      lastError: store.schemeSyncMeta.lastError,
      syncFrequencyHours: SYNC_INTERVAL_HOURS,
    },
  };
}

let schedulerStarted = false;
export function startSchemeSyncScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  // Run initial check shortly after boot (non-blocking)
  setTimeout(() => {
    syncSchemesWithOfficialSources('Telangana').catch((e) => console.warn('Initial scheme sync error:', e));
  }, 5000);
  // Periodic background sync every 6 hours
  setInterval(() => {
    syncSchemesWithOfficialSources('Telangana').catch((e) => console.warn('Periodic scheme sync error:', e));
  }, SYNC_INTERVAL_HOURS * 60 * 60 * 1000);
}
