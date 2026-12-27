export interface AndroidVersionInfo {
  version: string;
  codename: string;
  apiLevel: number;
  releaseDate: string;
  status: string;
  highlights: string[];
}

export const ANDROID_VERSIONS: AndroidVersionInfo[] = [
  {
    version: 'Android 16',
    codename: 'Baklava',
    apiLevel: 36,
    releaseDate: 'June 2025',
    status: 'Current',
    highlights: ['Live Updates notifications', 'Predictive back polish', 'Adaptive large-screen apps', 'Enhanced Privacy Sandbox'],
  },
  {
    version: 'Android 15',
    codename: 'Vanilla Ice Cream',
    apiLevel: 35,
    releaseDate: 'October 2024',
    status: 'Supported',
    highlights: ['Private Space vault', 'Edge-to-edge UI enforcement', 'Partial screen sharing', 'Satellite messaging hooks'],
  },
  {
    version: 'Android 14',
    codename: 'Upside Down Cake',
    apiLevel: 34,
    releaseDate: 'October 2023',
    status: 'Supported',
    highlights: ['Per-app language preferences', 'Selected photo access', 'Ultra HDR image support', 'Passkey credential manager'],
  },
  {
    version: 'Android 13',
    codename: 'Tiramisu',
    apiLevel: 33,
    releaseDate: 'August 2022',
    status: 'Security EOL Soon',
    highlights: ['Themed app icons', 'Runtime notification permission', 'Bluetooth LE Audio', 'Granular media permissions'],
  },
  {
    version: 'Android 12',
    codename: 'Snow Cone',
    apiLevel: 31,
    releaseDate: 'October 2021',
    status: 'Legacy',
    highlights: ['Material You dynamic color', 'Privacy Dashboard', 'Mic/Camera indicators', 'Scrolling screenshots'],
  },
  {
    version: 'Android 11',
    codename: 'Red Velvet Cake',
    apiLevel: 30,
    releaseDate: 'September 2020',
    status: 'Legacy',
    highlights: ['Scoped storage enforcement', 'One-time permissions', 'Chat bubbles', 'Built-in screen recorder'],
  },
  {
    version: 'Android 10',
    codename: 'Quince Tart',
    apiLevel: 29,
    releaseDate: 'September 2019',
    status: 'EOL',
    highlights: ['System-wide dark theme', 'Gesture navigation', 'Project Mainline updates', 'Live Caption'],
  },
  {
    version: 'Android 9',
    codename: 'Pie',
    apiLevel: 28,
    releaseDate: 'August 2018',
    status: 'EOL',
    highlights: ['Adaptive Battery & Brightness', 'Digital Wellbeing', 'Display cutout API', 'TLS 1.3 default'],
  },
];

export interface PhoneSpec {
  id: string;
  brand: string;
  model: string;
  year: number;
  display: string;
  chipset: string;
  ram: string;
  storage: string;
  camera: string;
  battery: string;
  os: string;
  connectivity: string;
}

export const PHONE_SPECS: PhoneSpec[] = [
  {
    id: 'pixel-9-pro',
    brand: 'Google',
    model: 'Pixel 9 Pro',
    year: 2024,
    display: '6.3" LTPO OLED, 120Hz, 2856×1280',
    chipset: 'Google Tensor G4',
    ram: '16 GB',
    storage: '128 / 256 / 512 GB / 1 TB',
    camera: '50 MP Main + 48 MP UW + 48 MP 5x Tele',
    battery: '4700 mAh, 27W wired',
    os: 'Android 14 (upgradeable to 16+)',
    connectivity: '5G, Wi-Fi 7, BT 5.3, UWB, NFC',
  },
  {
    id: 'galaxy-s25-ultra',
    brand: 'Samsung',
    model: 'Galaxy S25 Ultra',
    year: 2025,
    display: '6.9" Dynamic AMOLED 2X, 120Hz, QHD+',
    chipset: 'Snapdragon 8 Elite',
    ram: '12 GB',
    storage: '256 / 512 GB / 1 TB',
    camera: '200 MP Main + 50 MP UW + 50 MP 5x + 10 MP 3x',
    battery: '5000 mAh, 45W wired',
    os: 'Android 15 (One UI 7)',
    connectivity: '5G, Wi-Fi 7, BT 5.4, UWB, NFC',
  },
  {
    id: 'iphone-16-pro',
    brand: 'Apple',
    model: 'iPhone 16 Pro',
    year: 2024,
    display: '6.3" Super Retina XDR OLED, 120Hz',
    chipset: 'Apple A18 Pro',
    ram: '8 GB',
    storage: '128 / 256 / 512 GB / 1 TB',
    camera: '48 MP Main + 48 MP UW + 12 MP 5x Tele',
    battery: '3582 mAh, USB-C PD + MagSafe',
    os: 'iOS 18',
    connectivity: '5G, Wi-Fi 7, BT 5.3, UWB, NFC',
  },
  {
    id: 'oneplus-13',
    brand: 'OnePlus',
    model: 'OnePlus 13',
    year: 2025,
    display: '6.82" LTPO 4.1 AMOLED, 120Hz, QHD+',
    chipset: 'Snapdragon 8 Elite',
    ram: '12 / 16 GB',
    storage: '256 / 512 GB',
    camera: '50 MP Main + 50 MP UW + 50 MP 3x Tele',
    battery: '6000 mAh, 100W wired',
    os: 'Android 15 (OxygenOS 15)',
    connectivity: '5G, Wi-Fi 7, BT 5.4, IR, NFC',
  },
  {
    id: 'xiaomi-15',
    brand: 'Xiaomi',
    model: 'Xiaomi 15',
    year: 2025,
    display: '6.36" LTPO OLED, 120Hz, 1.5K',
    chipset: 'Snapdragon 8 Elite',
    ram: '12 / 16 GB',
    storage: '256 / 512 GB / 1 TB',
    camera: '50 MP Main + 50 MP UW + 50 MP Tele',
    battery: '5240 mAh, 90W wired',
    os: 'Android 15 (HyperOS 2)',
    connectivity: '5G, Wi-Fi 7, BT 5.4, IR, NFC',
  },
  {
    id: 'galaxy-a55',
    brand: 'Samsung',
    model: 'Galaxy A55 5G',
    year: 2024,
    display: '6.6" Super AMOLED, 120Hz, FHD+',
    chipset: 'Exynos 1480',
    ram: '8 / 12 GB',
    storage: '128 / 256 GB + microSD',
    camera: '50 MP Main + 12 MP UW + 5 MP Macro',
    battery: '5000 mAh, 25W wired',
    os: 'Android 14 (upgradeable)',
    connectivity: '5G, Wi-Fi 6, BT 5.3, NFC',
  },
];

export const COMMON_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
];

export const REFERENCE_FX_RATES_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  INR: 84.5,
  BDT: 119.5,
  PKR: 278.0,
  AED: 3.67,
  SAR: 3.75,
  JPY: 154.0,
  CAD: 1.4,
  AUD: 1.54,
  SGD: 1.34,
};

export const WORLD_TIMEZONES = [
  { zone: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { zone: 'America/New_York', label: 'New York (EST/EDT)' },
  { zone: 'America/Chicago', label: 'Chicago (CST/CDT)' },
  { zone: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)' },
  { zone: 'Europe/London', label: 'London (GMT/BST)' },
  { zone: 'Europe/Berlin', label: 'Berlin / Paris (CET/CEST)' },
  { zone: 'Asia/Dubai', label: 'Dubai (GST)' },
  { zone: 'Asia/Karachi', label: 'Karachi (PKT)' },
  { zone: 'Asia/Kolkata', label: 'Mumbai / New Delhi (IST)' },
  { zone: 'Asia/Dhaka', label: 'Dhaka (BST)' },
  { zone: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { zone: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { zone: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
];
