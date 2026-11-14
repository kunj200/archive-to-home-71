// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
// Indian Rupee Currency Formatter
export function formatINR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 3,
  }).format(amount);
}

// Format numbers in Indian number format with commas (e.g., 1,50,000)
export function formatIndianNumber(qty: number | undefined | null): string {
  if (qty === undefined || qty === null || isNaN(qty)) return '0';
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: qty % 1 === 0 ? 0 : 3,
  }).format(qty);
}

// Convert YYYY-MM-DD or ISO timestamp into Indian DD-MM-YYYY format
export function formatDate(dateStr: string | undefined | null): string {
  if (!dateStr) return '-';
  try {
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    }
  } catch {
    // fallback
  }
  return dateStr;
}

// Get current date formatted as YYYY-MM-DD for HTML input[type="date"]
export function getTodayDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const UNIT_LABELS: Record<string, { en: string; hi: string }> = {
  KG: { en: 'Kg', hi: 'किलो' },
  SHEET: { en: 'Sheet', hi: 'शीट' },
  ROLL: { en: 'Roll', hi: 'रोल' },
  PCS: { en: 'Pcs', hi: 'पीस' },
  PACKET: { en: 'Packet', hi: 'पैकेट' },
  LTR: { en: 'Ltr', hi: 'लीटर' },
  METER: { en: 'Meter', hi: 'मीटर' },
  BUNDLE: { en: 'Bundle', hi: 'बंडल' },
};

export const MATERIAL_CATEGORIES: Record<string, { en: string; hi: string }> = {
  PATTI: { en: 'Patti / Border Rim', hi: 'पट्टी' },
  FOLDING: { en: 'Inner Folding', hi: 'फोल्डिंग' },
  BOTTOM: { en: 'Box Bottom', hi: 'पेंदा (बॉटम)' },
  BOARD: { en: 'Duplex / Kappa Board', hi: 'बोर्ड / गत्ता' },
  PAPER: { en: 'Art / Craft Paper', hi: 'आर्ट / क्राफ्ट पेपर' },
  GLUE: { en: 'Adhesive / Glue', hi: 'गोंद / फेविकोल' },
  FILM: { en: 'Lamination Film (BOPP/Thermal)', hi: 'लेमिनेशन फिल्म' },
  FOIL: { en: 'Hot Stamping Foil', hi: 'गोल्डन/सिल्वर फॉयल' },
  RIBBON: { en: 'Ribbon & Dori', hi: 'डोरी व रिबन' },
  ACCESSORIES: { en: 'Trays & Cavities', hi: 'प्लास्टिक ट्रे व जाली' },
  OTHER: { en: 'Other Material', hi: 'अन्य सामग्री' },
};

export const BOX_CATEGORIES: Record<string, { en: string; hi: string }> = {
  SWEET_BOX: { en: 'Standard Sweet Box', hi: 'मिठाई डिब्बा' },
  KAJU_KATLI: { en: 'Kaju Katli Box', hi: 'काजू कतली डिब्बा' },
  MITHAI_MIX: { en: 'Mix Mithai Regular Box', hi: 'मिक्स मिठाई डिब्बा' },
  LADOO: { en: 'Motichoor / Besan Ladoo Box', hi: 'लड्डू डिब्बा' },
  DRY_FRUIT: { en: 'Dry Fruit Partition Box', hi: 'ड्राई फ्रूट पार्टीशन डिब्बा' },
  WEDDING_GIFT: { en: 'Wedding Invitation / Gift Box', hi: 'शादी / गिफ्ट बॉक्स' },
  FANCY_RIGID: { en: 'Hard / Rigid Luxury Box', hi: 'कड़ा / रिजिड लग्जरी बॉक्स' },
  WINDOW_BOX: { en: 'Transparent Window Lid Box', hi: 'विंडो ढक्कन डिब्बा' },
  OTHER: { en: 'General Sweet Box', hi: 'अन्य डिब्बा' },
};

export const EXPENSE_CATEGORIES: Record<string, { en: string; hi: string }> = {
  RENT: { en: 'Factory Rent', hi: 'कारखाना किराया' },
  ELECTRICITY: { en: 'Electricity / Power', hi: 'बिजली का बिल' },
  TRANSPORT_TEMPO: { en: 'Tempo & Transport', hi: 'टेम्पो / ट्रांसपोर्ट भाड़ा' },
  MAINTENANCE: { en: 'Machine Repair & Spares', hi: 'मशीन रिपेयर व पार्ट्स' },
  TEA_SNACKS: { en: 'Worker Tea & Refreshment', hi: 'चाय-नाश्ता' },
  DIES_PRINTING: { en: 'Dies, Blocks & Screen', hi: 'डाई व स्क्रीन ब्लॉक' },
  PACKAGING_MATERIALS: { en: 'Corrugated Cartons / Tape', hi: 'कार्टन व टेप' },
  MISCELLANEOUS: { en: 'Miscellaneous', hi: 'अन्य खर्च' },
};

export const WORKER_ROLES: Record<string, { en: string; hi: string }> = {
  DIE_CUTTER: { en: 'Die-Cutting Master', hi: 'डाई कटिंग मास्टर' },
  PASTING_MASTER: { en: 'Pasting / Gumming Worker', hi: 'पेस्टिंग / चिपकाने वाला' },
  SCREEN_PRINTER: { en: 'Screen / Foil Printing Master', hi: 'स्क्रीन प्रिंटिंग मास्टर' },
  BOX_FOLDER: { en: 'Box Folding Karigar', hi: 'डिब्बा फोल्डिंग कारीगर' },
  PACKER: { en: 'Packing & Bundling', hi: 'पैकिंग व बंडलिंग' },
  SUPERVISOR: { en: 'Shopfloor Supervisor', hi: 'सुपरवाइजर' },
  HELPER: { en: 'General Helper', hi: 'हेल्पर' },
};

// Initial standard Patti configurations (Pieces per KG is NOT assumed; configured by user later)
export const DEFAULT_PATTI_CONFIGS: {
  key: string;
  name: string;
  nameHindi: string;
  defaultPiecesPerKg?: number;
  defaultRatePerKg: number;
}[] = [
  {
    key: '5_KG_PATTI',
    name: '5 KG Patti',
    nameHindi: '5 किलो पट्टी',
    defaultPiecesPerKg: undefined,
    defaultRatePerKg: 180,
  },
  {
    key: '2_KG_PATTI',
    name: '2 KG Patti',
    nameHindi: '2 किलो पट्टी',
    defaultPiecesPerKg: undefined,
    defaultRatePerKg: 180,
  },
  {
    key: '1_KG_PATTI',
    name: '1 KG Patti',
    nameHindi: '1 किलो पट्टी',
    defaultPiecesPerKg: undefined,
    defaultRatePerKg: 180,
  },
  {
    key: 'HALF_KG_PATTI',
    name: '1/2 KG Patti',
    nameHindi: '1/2 किलो पट्टी',
    defaultPiecesPerKg: undefined,
    defaultRatePerKg: 180,
  },
];
