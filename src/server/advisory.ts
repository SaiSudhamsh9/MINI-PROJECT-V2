export const SOIL_TYPES = [
  'Black Cotton Soil',
  'Deep Black Soil',
  'Medium Black Soil',
  'Shallow Black Soil',
  'Red Sandy Soil',
  'Red Loamy Soil',
  'Sandy Soil',
  'Sandy Loam',
  'Clay Soil',
  'Clay Loam',
  'Alluvial Soil',
  'Laterite Soil',
  'Loamy Soil',
  'Saline Soil',
  'Alkaline Soil',
  'Gravelly Soil',
  'Mixed Soil',
  'Other / Unknown',
] as const;

export const WATER_SOURCES = [
  'Canal Irrigation',
  'Borewell',
  'Open Well',
  'Rainfed / Monsoon Dependent',
  'Drip Irrigation',
  'Sprinkler Irrigation',
  'Tank Irrigation',
  'River Irrigation',
  'Farm Pond',
  'Community Irrigation',
  'Mixed Water Sources',
  'Limited Water Availability',
  'Seasonal Water Availability',
  'Other',
] as const;

export const WATER_PATTERNS = [
  'Water availability throughout the year',
  'Water availability during monsoon only',
  'Water shortage during summer',
  'Groundwater-dependent irrigation',
] as const;

export interface CropAdvisoryInput {
  soilType: string;
  season: string;
  waterAvailability: string;
  waterPattern?: string;
  irrigationFrequency?: string;
  soilMoisture?: string;
  previousCrop?: string;
  district?: string;
  state?: string;
  landArea?: string;
  soilPH?: number | null;
  soilEC?: number | null;
  soilN?: number | null;
  soilP?: number | null;
  soilK?: number | null;
  organicCarbon?: number | null;
  liveWeatherSummary?: {
    temperature?: number;
    rainProbability?: number;
    humidity?: number;
  } | null;
}

export function generateCropAdvisory(input: CropAdvisoryInput) {
  const soil = (input.soilType || 'Loamy Soil').toLowerCase();
  const season = (input.season || 'Kharif').toLowerCase();
  const water = (input.waterAvailability || 'Rainfed / Monsoon Dependent').toLowerCase();
  const pattern = (input.waterPattern || '').toLowerCase();
  const district = input.district || 'your district';

  const isLimitedWater =
    water.includes('rainfed') ||
    water.includes('limited') ||
    water.includes('seasonal') ||
    pattern.includes('monsoon only') ||
    pattern.includes('summer');
  const isAssuredWater =
    water.includes('canal') ||
    water.includes('river') ||
    water.includes('mixed') ||
    water.includes('borewell') ||
    water.includes('drip') ||
    pattern.includes('throughout the year');

  const isSalineOrAlkaline = soil.includes('saline') || soil.includes('alkaline') || (input.soilPH !== null && input.soilPH !== undefined && input.soilPH > 8.3);
  const isHeavyBlack = soil.includes('black') || soil.includes('clay');
  const isRedOrSandy = soil.includes('red') || soil.includes('sandy') || soil.includes('gravel') || soil.includes('laterite');

  let recommendedCrop = 'Paddy (MTU 1010 / Telangana Sona RNR-15048)';
  let suitableVarieties = ['Telangana Sona (RNR-15048)', 'MTU 1010', 'BPT-5204 (Samba Mahsuri)'];
  let waterRequirement = 'High (1,100 - 1,300 mm across season; critical at tillering & panicle initiation)';
  let growingDuration = '120 - 135 Days';
  let expectedYield = '26 - 32 Quintals / Acre (subject to management & weather)';
  let irrigationAdvice = 'Maintain shallow 2-3 cm water during vegetative growth and practice Alternate Wetting & Drying (AWD) to save up to 25% water.';
  let soilSuitabilityNote = `${input.soilType} offers strong moisture retention suited for puddle or direct-seeded cultivation.`;
  let reasons: string[] = [];
  let alternatives: Array<{ crop: string; note: string }> = [];

  if (isSalineOrAlkaline) {
    recommendedCrop = 'Salt-Tolerant Paddy (CSR-36 / CSR-27) or Barley / Dhaincha Green Manure';
    suitableVarieties = ['CSR-36', 'CSR-27', 'Jowar (CSV-15)', 'Mustard (CS-54 in Rabi)'];
    waterRequirement = 'Moderate to High with controlled leaching & drainage';
    growingDuration = '110 - 130 Days';
    expectedYield = '16 - 22 Quintals / Acre after soil reclamation';
    irrigationAdvice = 'Provide light frequent irrigations and ensure sub-surface drainage to flush excess salts away from the root zone.';
    soilSuitabilityNote = `${input.soilType} requires gypsum/organic matter amendment before sowing sensitive cash crops.`;
    reasons = [
      `Selected tolerant cultivars perform reliably in ${input.soilType} while avoiding severe salt burn.`,
      'Incorporating Dhaincha (green manure) + Gypsum per Soil Health Card improves infiltration and pH balance.',
    ];
    alternatives = [
      { crop: 'Sorghum (Jowar)', note: 'Moderate salinity tolerance and low water demand.' },
      { crop: 'Cotton (tolerant hybrids)', note: 'Viable in moderately alkaline black soils with good drainage.' },
    ];
  } else if (season.includes('rabi')) {
    if (isLimitedWater) {
      recommendedCrop = 'Bengal Gram (Chana - JG 11 / NBeG-49)';
      suitableVarieties = ['JG-11', 'NBeG-49 (Nandyal Gram)', 'JAKI-9218'];
      waterRequirement = 'Low (250 - 350 mm; thrives on residual soil moisture)';
      growingDuration = '95 - 105 Days';
      expectedYield = '8 - 11 Quintals / Acre';
      irrigationAdvice = 'Give 1-2 protective irrigations at branching (30-35 DAS) and pod development (60-65 DAS); avoid waterlogging.';
      soilSuitabilityNote = `${input.soilType} in Rabi supports pulse root nodulation if well-drained.`;
      reasons = [
        `Low water footprint matches ${input.waterAvailability} during the cooler Rabi season.`,
        'Fixes atmospheric nitrogen, lowering fertilizer cost for the following Kharif crop.',
      ];
      alternatives = [
        { crop: 'Safflower / Sunflower', note: 'Deep root system extracts residual subsoil moisture.' },
        { crop: 'Groundnut (Rabi)', note: 'Strong choice if light sandy/loamy soil and 4-5 irrigations are available.' },
      ];
    } else {
      recommendedCrop = 'Rabi Groundnut (K6 / Kadiri Lepakshi) or Rabi Maize';
      suitableVarieties = ['Kadiri-6 (K6)', 'Kadiri Lepakshi (K-1812)', 'DHM-117 (Maize)'];
      waterRequirement = 'Moderate (450 - 550 mm; ideal with Sprinkler / Drip)';
      growingDuration = '105 - 115 Days';
      expectedYield = '12 - 16 Quintals / Acre (Groundnut) or 25 - 30 Quintals / Acre (Maize)';
      irrigationAdvice = 'Irrigate every 8-10 days at pegging and pod-filling stages using sprinkler or furrow irrigation.';
      soilSuitabilityNote = `${input.soilType} combined with assured Rabi irrigation delivers clean pod development and low disease pressure.`;
      reasons = [
        `Cool, sunny Rabi weather reduces foliar fungal outbreaks while ${input.waterAvailability} supports pod filling.`,
        'High domestic oilseed & feed demand across Telangana and neighboring mandis.',
      ];
      alternatives = [
        { crop: 'Rabi Paddy (Telangana Sona)', note: 'Viable where borewell/canal discharge remains steady through March.' },
        { crop: 'Sesame (Til)', note: 'Short 85-day crop suited to late Rabi / early summer.' },
      ];
    }
  } else if (season.includes('zaid')) {
    recommendedCrop = 'Green Gram (Moong - WGG-42) or Sesame (Summer Til)';
    suitableVarieties = ['WGG-42', 'LGG-460', 'Swetha Til'];
    waterRequirement = 'Low to Moderate (250 - 350 mm)';
    growingDuration = '65 - 80 Days';
    expectedYield = '4 - 6 Quintals / Acre (plus green biomass incorporation)';
    irrigationAdvice = 'Irrigate lightly at flowering and pod initiation in early morning/evening to minimize summer evaporation.';
    soilSuitabilityNote = `${input.soilType} benefits from short-duration summer legumes that prevent soil cracking and add organic nitrogen.`;
    reasons = [
      'Short 65-80 day lifecycle completes before peak monsoon onset.',
      'Conserves summer water under limited groundwater availability.',
    ];
    alternatives = [
      { crop: 'Fodder Sorghum / Maize', note: 'Useful if livestock/dairy is part of farm activities.' },
      { crop: 'Watermelon / Muskmelon', note: 'Profitable if Drip Irrigation + sandy loam soil are available.' },
    ];
  } else if (isRedOrSandy || isLimitedWater) {
    recommendedCrop = isRedOrSandy
      ? 'Groundnut (Kadiri-6 / K-9) or Red Gram (Tur) Intercrop'
      : 'Cotton (Bt Hybrid) + Red Gram Border Intercrop';
    suitableVarieties = isRedOrSandy
      ? ['Kadiri-6', 'Kadiri Lepakshi', 'PRG-176 (Ujwala Red Gram)']
      : ['Regional Bollgard-II Hybrids', 'PRG-176 (Red Gram)'];
    waterRequirement = 'Low to Moderate (400 - 600 mm; rainfed-resilient)';
    growingDuration = isRedOrSandy ? '105 - 120 Days' : '150 - 165 Days';
    expectedYield = isRedOrSandy ? '10 - 14 Quintals / Acre' : '10 - 13 Quintals / Acre';
    irrigationAdvice = 'Adopt ridges-and-furrows or conservation furrows for rainwater harvesting; give critical life-saving irrigation during dry spells at flowering/podding.';
    soilSuitabilityNote = `${input.soilType} drains well and avoids waterlogging, making it ideal for deep-rooted oilseeds, pulses, or cotton.`;
    reasons = [
      `Well-matched to ${input.soilType} and ${input.waterAvailability} without risking crop failure from paddy water stress.`,
      'Intercropping with Red Gram (4:1 or 6:1) stabilizes income against monsoon breaks.',
    ];
    alternatives = [
      { crop: 'Maize + Cowpea Intercrop', note: 'Good option where mid-season rainfall is reliable.' },
      { crop: 'Foxtail Millet / Sorghum', note: 'Drought-hardy alternatives for shallow or gravelly soils.' },
    ];
  } else if (isHeavyBlack && isAssuredWater) {
    recommendedCrop = 'Paddy (Telangana Sona RNR-15048 / MTU 1010)';
    suitableVarieties = ['Telangana Sona (RNR-15048)', 'MTU 1010', 'KNM-118 (Kunaram Sannalu)'];
    waterRequirement = 'High (assured canal/borewell or tank supply required)';
    growingDuration = '120 - 130 Days';
    expectedYield = '28 - 32 Quintals / Acre';
    irrigationAdvice = 'Keep 2-3 cm water during tillering, drain for 2-3 days if excess algae/root rot appears, and stop irrigation 10 days before harvest.';
    soilSuitabilityNote = `${input.soilType} retains water efficiently for Kharif paddy cultivation.`;
    reasons = [
      `Clay-rich ${input.soilType} minimizes percolation losses under ${input.waterAvailability}.`,
      `Regional suitability in ${district} with short-duration fine grain demand (RNR-15048).`,
    ];
    alternatives = [
      { crop: 'Cotton (on well-drained medium black plots)', note: 'Reduces water extraction by ~50% compared to paddy.' },
      { crop: 'Maize / Soybean', note: 'Excellent rotation options where standing water can be drained.' },
    ];
  } else {
    recommendedCrop = 'Maize (DHM-117 / NK-6240) or Chilli (if Drip available)';
    suitableVarieties = ['DHM-117', 'P3396', 'Teja /LCA-625 (Chilli)'];
    waterRequirement = 'Moderate (450 - 600 mm)';
    growingDuration = '100 - 115 Days (Maize)';
    expectedYield = '24 - 28 Quintals / Acre';
    irrigationAdvice = 'Ensure good drainage—maize is sensitive to waterlogging during knee-high and tasseling stages.';
    soilSuitabilityNote = `${input.soilType} provides balanced drainage and aeration.`;
    reasons = [
      `Versatile match for ${input.soilType} with ${input.waterAvailability} in ${season.toUpperCase()} season.`,
    ];
    alternatives = [
      { crop: 'Red Gram (Tur)', note: 'Improves soil nitrogen and tolerates dry spells.' },
      { crop: 'Turmeric (with raised beds + drip)', note: 'High-value rhizome crop for well-drained loamy soils.' },
    ];
  }

  // Incorporate Soil Health Card lab observations if provided
  const labInsights: string[] = [];
  if (input.soilPH !== null && input.soilPH !== undefined && !Number.isNaN(input.soilPH)) {
    if (input.soilPH < 5.8) {
      labInsights.push(`Soil pH (${input.soilPH}) is acidic: apply agricultural lime as recommended by local soil lab before sowing.`);
    } else if (input.soilPH > 8.3) {
      labInsights.push(`Soil pH (${input.soilPH}) is alkaline: incorporate Gypsum + FYM/compost to improve micronutrient availability.`);
    } else {
      labInsights.push(`Soil pH (${input.soilPH}) is in the favorable neutral range for nutrient uptake.`);
    }
  }
  if (input.organicCarbon !== null && input.organicCarbon !== undefined && !Number.isNaN(input.organicCarbon)) {
    if (input.organicCarbon < 0.5) {
      labInsights.push(`Low Organic Carbon (${input.organicCarbon}%): apply 4–5 tonnes FYM/vermicompost per acre or grow green manure.`);
    } else {
      labInsights.push(`Organic Carbon (${input.organicCarbon}%) supports healthy microbial activity.`);
    }
  }
  if (input.previousCrop && recommendedCrop.toLowerCase().includes(input.previousCrop.toLowerCase().split(' ')[0])) {
    labInsights.push(`Crop rotation tip: You grew ${input.previousCrop} previously. Rotating with a pulse/legume breaks pest cycles and restores soil nitrogen.`);
  }
  if (input.liveWeatherSummary?.rainProbability && input.liveWeatherSummary.rainProbability >= 60) {
    labInsights.push(`Live weather note: High rain probability (${input.liveWeatherSummary.rainProbability}%) in ${district}—ensure field drainage channels are clear before sowing.`);
  }

  return {
    recommendedCrop,
    suitableVarieties,
    soilSuitabilityNote,
    waterRequirement,
    growingDuration,
    expectedYield,
    irrigationAdvice,
    reasons,
    labInsights,
    alternatives,
    soilTestDisclaimer:
      'Advisory Notice: Selecting a soil type from a dropdown provides preliminary guidance only and is NOT a substitute for a laboratory Soil Health Card test. Test your soil every 2 years at your nearest Rythu Vedika or KVK.',
  };
}

export function generateFertilizerAdvisory(params: {
  crop: string;
  growthStage: string;
  soilType?: string;
  soilN?: number | null;
  soilP?: number | null;
  soilK?: number | null;
  soilPH?: number | null;
}) {
  const crop = params.crop || 'Paddy';
  const stage = params.growthStage || 'Tillering';

  const nStatus = params.soilN == null ? 'Not Tested (Standard)' : params.soilN < 240 ? 'Low' : params.soilN > 480 ? 'High' : 'Medium';
  const pStatus = params.soilP == null ? 'Not Tested (Standard)' : params.soilP < 11 ? 'Low' : params.soilP > 25 ? 'High' : 'Medium';
  const kStatus = params.soilK == null ? 'Not Tested (Standard)' : params.soilK < 120 ? 'Low' : params.soilK > 280 ? 'High' : 'Medium';

  const nutrients: Array<{
    fertilizer: string;
    dosage: string;
    split: string;
    timing: string;
  }> = [];
  const bullets: string[] = [];

  if (stage.toLowerCase().includes('basal') || stage.toLowerCase().includes('sowing')) {
    const dapDose = pStatus === 'Low' ? '55 kg DAP / Acre' : pStatus === 'High' ? '30 kg DAP / Acre' : '45 - 50 kg DAP / Acre';
    nutrients.push({
      fertilizer: 'DAP (18-46-0) or SSP + Zinc',
      dosage: dapDose,
      split: 'Basal Dose (At Planting)',
      timing: `Incorporate into root zone during final ploughing for ${crop}. Phosphorus is immobile and must be placed near roots.`,
    });
    if (kStatus === 'Low' || crop === 'Chilli' || crop === 'Turmeric') {
      nutrients.push({
        fertilizer: 'Muriate of Potash (MOP - 60% K2O)',
        dosage: '20 - 25 kg / Acre',
        split: 'Basal Split',
        timing: 'Supports strong root establishment and early disease tolerance.',
      });
    }
    bullets.push('Apply 4–5 tonnes well-decomposed Farm Yard Manure (FYM) or compost 15 days before sowing.');
  } else if (stage.toLowerCase().includes('tillering') || stage.toLowerCase().includes('vegetative')) {
    const ureaDose = nStatus === 'Low' ? '35 - 40 kg / Acre' : nStatus === 'High' ? '20 kg / Acre' : '25 - 30 kg / Acre';
    nutrients.push({
      fertilizer: 'Neem-Coated Urea (46% N)',
      dosage: ureaDose,
      split: 'Active Vegetative Top-Dressing',
      timing: `Broadcast evenly on moist soil (not deep standing water) for ${crop}. Re-irrigate lightly after 24-48 hours.`,
    });
    if (crop === 'Paddy') {
      nutrients.push({
        fertilizer: 'Zinc Sulphate (21% Zn)',
        dosage: '10 kg / Acre (soil) or 2g/L foliar if deficiency seen',
        split: 'Micronutrient Correction',
        timing: 'Prevents Khaira (rusty brown spots) common in black & high-pH paddy soils.',
      });
    }
    bullets.push('Do not apply Urea when heavy rain is forecast within 24 hours to avoid runoff loss.');
  } else {
    nutrients.push({
      fertilizer: 'Muriate of Potash (MOP 60% K2O) / 13-0-45 Foliar',
      dosage: '15 - 20 kg MOP / Acre or 10g/L 13-0-45 spray',
      split: 'Reproductive / Grain-Filling Split',
      timing: `Boosts grain/boll/pod weight and reduces chaffy grains or flower drop in ${crop}.`,
    });
    bullets.push('Avoid heavy Nitrogen top-dressing during flowering/panicle stage—it increases susceptibility to blast, blight, and sucking pests.');
  }

  if (params.soilPH != null && params.soilPH > 8.2) {
    bullets.push(`High Soil pH (${params.soilPH}): Consider gypsum application and foliar micronutrient sprays (Zinc/Iron) as soil uptake is reduced.`);
  }

  return {
    crop,
    growthStage: stage,
    soilHealthStatus: {
      nitrogen: nStatus,
      phosphorus: pStatus,
      potassium: kStatus,
      ph: params.soilPH ?? 'Not tested',
    },
    recommendedNutrients: nutrients,
    advisoryBullets: bullets,
    disclaimer:
      'General guidance aligned with State Agricultural University (PJTSAU / ANGRAU / ICAR) packages of practices. Adjust exact bags using a laboratory Soil Health Card and consult your local Rythu Vedika AEO.',
  };
}
