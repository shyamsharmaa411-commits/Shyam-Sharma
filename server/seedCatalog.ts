import type { DbExecutor } from './db.ts';
import { isPostgres } from './db.ts';

export interface CategorySeedItem {
  name: string;
  slug: string;
  sort_order: number;
  description: string;
  image_url: string;
}

export const CATEGORIES_20: CategorySeedItem[] = [
  {
    name: 'Smartphones',
    slug: 'smartphones',
    sort_order: 1,
    description: 'Flagship and performance 5G smartphones engineered for mobile photography, speed, and all-day endurance.',
    image_url: '/src/assets/images/prod_smartphone_flagship_1797045167472.jpg',
  },
  {
    name: 'Laptops',
    slug: 'laptops',
    sort_order: 2,
    description: 'Precision workstations, ultrabooks, and gaming notebooks with color-calibrated displays.',
    image_url: '/src/assets/images/prod_laptop_ultrabook_1797045168882.jpg',
  },
  {
    name: 'Tablets',
    slug: 'tablets',
    sort_order: 3,
    description: 'High-refresh creative slates and productivity tablets built for stylus workflows.',
    image_url: '/catalog/tablet-studio.svg',
  },
  {
    name: 'Smart Watches',
    slug: 'smart-watches',
    sort_order: 4,
    description: 'Titanium chronographs, AMOLED fitness wearables, and biometric health trackers.',
    image_url: '/src/assets/images/prod_smartwatch_titanium_1797045171336.jpg',
  },
  {
    name: 'Earbuds',
    slug: 'earbuds',
    sort_order: 5,
    description: 'True wireless spatial audio earbuds with adaptive ANC and lossless codecs.',
    image_url: '/src/assets/images/prod_headphones_wireless_1797045169326.jpg',
  },
  {
    name: 'Headphones',
    slug: 'headphones',
    sort_order: 6,
    description: 'Active noise-cancelling studio over-ear and hi-fi reference headphones.',
    image_url: '/src/assets/images/prod_headphones_wireless_1797045169326.jpg',
  },
  {
    name: 'Bluetooth Speakers',
    slug: 'bluetooth-speakers',
    sort_order: 7,
    description: 'Architectural wireless speakers, portable hi-res audio units, and room acoustic systems.',
    image_url: '/src/assets/images/prod_camera_speaker_studio_1797045170507.jpg',
  },
  {
    name: 'Gaming Accessories',
    slug: 'gaming-accessories',
    sort_order: 8,
    description: 'Low-latency wireless controllers, esports headsets, capture rigs, and tournament gear.',
    image_url: '/catalog/gaming-studio.svg',
  },
  {
    name: 'Computer Accessories',
    slug: 'computer-accessories',
    sort_order: 9,
    description: 'Thunderbolt 4 docks, multi-port desktop hubs, studio webcams, and ergonomic stands.',
    image_url: '/catalog/dock-studio.svg',
  },
  {
    name: 'Cameras',
    slug: 'cameras',
    sort_order: 10,
    description: 'Mirrorless camera bodies, prime lenses, action cameras, and stabilized creator rigs.',
    image_url: '/src/assets/images/prod_camera_speaker_studio_1797045170507.jpg',
  },
  {
    name: 'Power Banks',
    slug: 'power-banks',
    sort_order: 11,
    description: 'High-density PD 100W+ fast-charging battery packs for laptops and mobile gear.',
    image_url: '/catalog/powerbank-studio.svg',
  },
  {
    name: 'Chargers and Cables',
    slug: 'chargers-and-cables',
    sort_order: 12,
    description: 'Multi-port GaN wall adapters, braided 240W USB-C cables, and magnetic charging stands.',
    image_url: '/catalog/charger-studio.svg',
  },
  {
    name: 'Storage Devices',
    slug: 'storage-devices',
    sort_order: 13,
    description: 'Rugged NVMe portable SSDs, Gen4 internal drives, and desktop NAS arrays.',
    image_url: '/catalog/ssd-studio.svg',
  },
  {
    name: 'Networking Devices',
    slug: 'networking-devices',
    sort_order: 14,
    description: 'Wi-Fi 7 mesh routers, 2.5GbE switches, and enterprise travel hotspots.',
    image_url: '/catalog/router-studio.svg',
  },
  {
    name: 'Smart Home Devices',
    slug: 'smart-home-devices',
    sort_order: 15,
    description: 'Matter-ready smart speakers, adaptive lighting, air purifiers, and security hubs.',
    image_url: '/catalog/smarthome-studio.svg',
  },
  {
    name: 'Monitors',
    slug: 'monitors',
    sort_order: 16,
    description: '4K/5K creator reference displays and 240Hz OLED gaming monitors.',
    image_url: '/catalog/monitor-studio.svg',
  },
  {
    name: 'Keyboards and Mice',
    slug: 'keyboards-and-mice',
    sort_order: 17,
    description: 'CNC aluminum mechanical keyboards, silent productivity boards, and precision mice.',
    image_url: '/src/assets/images/prod_keyboard_mouse_set_1797045169894.jpg',
  },
  {
    name: 'Printers',
    slug: 'printers',
    sort_order: 18,
    description: 'EcoTank wireless printers, duplex monochrome laser printers, and photo studios.',
    image_url: '/catalog/printer-studio.svg',
  },
  {
    name: 'Gaming Consoles',
    slug: 'gaming-consoles',
    sort_order: 19,
    description: 'Next-gen 4K home gaming consoles and OLED handheld PC systems.',
    image_url: '/catalog/console-studio.svg',
  },
  {
    name: 'Mobile Accessories',
    slug: 'mobile-accessories',
    sort_order: 20,
    description: 'Aramid & MagSafe cases, sapphire-grade glass protectors, and creator phone rigs.',
    image_url: '/catalog/mobile-acc-studio.svg',
  },
];

interface CategoryBlueprint {
  slug: string;
  skuPrefix: string;
  primaryImage: string;
  secondaryImage: string;
  warranty: string;
  items: Array<[string, string, string]>; // [Brand, Base Product Name, Base Model]
  specBuilder: (variant: string, brand: string, model: string) => Record<string, string>;
}

const CATALOG_BLUEPRINTS: CategoryBlueprint[] = [
  {
    slug: 'smartphones',
    skuPrefix: 'SM',
    primaryImage: '/src/assets/images/prod_smartphone_flagship_1797045167472.jpg',
    secondaryImage: '/catalog/smartphone-angle.svg',
    warranty: '1 Year Manufacturer Warranty in India',
    items: [
      ['Apple', 'iPhone 16 Pro', 'A3292'],
      ['Apple', 'iPhone 16 Pro Max', 'A3295'],
      ['Apple', 'iPhone 16', 'A3287'],
      ['Samsung', 'Galaxy S24 Ultra 5G', 'SM-S928B'],
      ['Samsung', 'Galaxy S24+ 5G', 'SM-S926B'],
      ['Samsung', 'Galaxy Z Fold6 5G', 'SM-F956B'],
      ['Google', 'Pixel 9 Pro', 'GR83Y'],
      ['Google', 'Pixel 9', 'G2YBB'],
      ['OnePlus', 'OnePlus 13 5G', 'CPH2653'],
      ['OnePlus', 'OnePlus 12R 5G', 'CPH2585'],
      ['Nothing', 'Nothing Phone (2)', 'A065'],
      ['Xiaomi', 'Xiaomi 14 Ultra', '24030PN60G'],
      ['iQOO', 'iQOO 13 5G', 'I2401'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Configuration: variant,
      Connectivity: '5G Dual SIM / Wi-Fi 7 / USB-C',
      Display: '120Hz LTPO AMOLED',
    }),
  },
  {
    slug: 'laptops',
    skuPrefix: 'LP',
    primaryImage: '/src/assets/images/prod_laptop_ultrabook_1797045168882.jpg',
    secondaryImage: '/catalog/laptop-profile.svg',
    warranty: '1 Year On-Site Manufacturer Warranty',
    items: [
      ['Apple', 'MacBook Pro 14 M4 Pro', 'MX2H3HN'],
      ['Apple', 'MacBook Pro 16 M4 Max', 'MX2W3HN'],
      ['Apple', 'MacBook Air 13 M3', 'MRXN3HN'],
      ['ASUS', 'ROG Zephyrus G16 OLED', 'GU605MV'],
      ['ASUS', 'Zenbook 14 OLED', 'UX3405MA'],
      ['Dell', 'XPS 14 Creator Edition', '9440-CTO'],
      ['Dell', 'Alienware m16 R2 Gaming', 'AWM16R2'],
      ['Lenovo', 'ThinkPad X1 Carbon Gen 12', '21KC00'],
      ['Lenovo', 'Legion Pro 7i Gaming', '83DE00'],
      ['HP', 'Spectre x360 14', '14-eu00'],
      ['HP', 'Omen Transcend 14', '14-fb00'],
      ['Acer', 'Swift Go 14 OLED', 'SFG14-73'],
      ['MSI', 'Stealth 16 AI Studio', 'A1VGG'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      MemoryStorage: variant,
      Chassis: 'CNC Anodized Aluminum',
      Ports: 'Thunderbolt 4 / HDMI 2.1',
    }),
  },
  {
    slug: 'tablets',
    skuPrefix: 'TB',
    primaryImage: '/catalog/tablet-studio.svg',
    secondaryImage: '/src/assets/images/prod_laptop_ultrabook_1797045168882.jpg',
    warranty: '1 Year Brand Warranty in India',
    items: [
      ['Apple', 'iPad Pro 13 M4 Tandem OLED', 'MVX23HN'],
      ['Apple', 'iPad Pro 11 M4', 'MVV83HN'],
      ['Apple', 'iPad Air 13 M2', 'MV273HN'],
      ['Apple', 'iPad mini A17 Pro', 'MXN63HN'],
      ['Samsung', 'Galaxy Tab S10 Ultra', 'SM-X920'],
      ['Samsung', 'Galaxy Tab S9 FE+', 'SM-X610'],
      ['OnePlus', 'OnePlus Pad 2', 'OPD2403'],
      ['Xiaomi', 'Xiaomi Pad 6S Pro', '24018RPACG'],
      ['Lenovo', 'Tab P12 Pro OLED', 'ZA9D00'],
      ['Wacom', 'Movink 13 OLED Pen Display', 'DTH135K'],
      ['Apple', 'iPad 10th Gen', 'MPQ13HN'],
      ['Samsung', 'Galaxy Tab S9', 'SM-X710'],
      ['Lenovo', 'Legion Tab 8.8', 'ZAEF00'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Edition: variant,
      Stylus: 'Low-Latency Magnetic Stylus Ready',
      Display: '120Hz Calibrated IPS / OLED',
    }),
  },
  {
    slug: 'smart-watches',
    skuPrefix: 'SW',
    primaryImage: '/src/assets/images/prod_smartwatch_titanium_1797045171336.jpg',
    secondaryImage: '/catalog/watch-dial.svg',
    warranty: '1 Year Official India Warranty',
    items: [
      ['Apple', 'Watch Ultra 2 Titanium', 'MX4P3HN'],
      ['Apple', 'Watch Series 10 46mm', 'MWWE3HN'],
      ['Samsung', 'Galaxy Watch Ultra', 'SM-L705F'],
      ['Samsung', 'Galaxy Watch7 44mm', 'SM-L310N'],
      ['Garmin', 'Fenix 8 AMOLED 47mm', '010-02904'],
      ['Garmin', 'Forerunner 965', '010-02809'],
      ['Garmin', 'Epix Pro Gen 2', '010-02803'],
      ['Google', 'Pixel Watch 3 45mm', 'GA05785'],
      ['OnePlus', 'Watch 2R Titanium', 'OPWWE234'],
      ['Amazfit', 'T-Rex 3 Adventure', 'A2323'],
      ['Amazfit', 'Balance NFC', 'A2287'],
      ['Withings', 'ScanWatch 2 Hybrid', 'HWA10'],
      ['Suunto', 'Race Titanium', 'SS050929'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Finish: variant,
      Sensors: 'ECG / SpO2 / Dual-Band GPS',
      WaterResistance: '5 ATM / 100m Certified',
    }),
  },
  {
    slug: 'earbuds',
    skuPrefix: 'EB',
    primaryImage: '/src/assets/images/prod_headphones_wireless_1797045169326.jpg',
    secondaryImage: '/catalog/earbuds-studio.svg',
    warranty: '1 Year Manufacturer Warranty',
    items: [
      ['Apple', 'AirPods Pro 2 USB-C', 'MTJV3HN'],
      ['Sony', 'WF-1000XM5 ANC', 'WF1000XM5/B'],
      ['Samsung', 'Galaxy Buds3 Pro', 'SM-R630N'],
      ['Bose', 'QuietComfort Ultra Earbuds', '882826-0010'],
      ['Sennheiser', 'Momentum True Wireless 4', 'MTW4-BK'],
      ['Nothing', 'Nothing Ear (a)', 'B162'],
      ['Nothing', 'Nothing Ear Ceramic', 'B171'],
      ['Technics', 'EAH-AZ80 Reference', 'EAH-AZ80E'],
      ['Jabra', 'Elite 10 Gen 2', '100-99282'],
      ['Beats', 'Fit Pro Wireless', 'MK2F3HN'],
      ['OnePlus', 'Buds Pro 3', 'E512A'],
      ['Bang & Olufsen', 'Beoplay EX', '1240600'],
      ['Anker', 'Soundcore Liberty 4 Pro', 'A3954'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Colorway: variant,
      ANC: 'Adaptive Hybrid Noise Cancellation',
      CaseCharging: 'USB-C & Qi Wireless',
    }),
  },
  {
    slug: 'headphones',
    skuPrefix: 'HP',
    primaryImage: '/src/assets/images/prod_headphones_wireless_1797045169326.jpg',
    secondaryImage: '/catalog/headphones-studio.svg',
    warranty: '1 Year Manufacturer Warranty',
    items: [
      ['Sony', 'WH-1000XM5 Wireless ANC', 'WH1000XM5/B'],
      ['Sony', 'WH-1000XM4 Studio', 'WH1000XM4/B'],
      ['Bose', 'QuietComfort Ultra Headphones', '880066-0100'],
      ['Apple', 'AirPods Max USB-C', 'MWW43HN'],
      ['Sennheiser', 'Momentum 4 Wireless', 'M4AEBT'],
      ['Sennheiser', 'HD 660S2 Open-Back', 'HD660S2'],
      ['Bowers & Wilkins', 'Px8 Flagship Wireless', 'FP43173'],
      ['Bang & Olufsen', 'Beoplay H95', '1234000'],
      ['Audio-Technica', 'ATH-M50xBT2 Monitor', 'ATHM50XBT2'],
      ['Beyerdynamic', 'DT 770 Pro X Studio', 'DT770PX'],
      ['Focal', 'Bathys Hi-Fi Wireless', 'FBATHYS'],
      ['Marshall', 'Monitor III ANC', '1006884'],
      ['Shure', 'AONIC 50 Gen 2', 'SBH50G2'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Edition: variant,
      Codecs: 'LDAC / aptX Adaptive / USB-C Lossless',
      Battery: 'Up to 60 Hours Playback',
    }),
  },
  {
    slug: 'bluetooth-speakers',
    skuPrefix: 'BS',
    primaryImage: '/src/assets/images/prod_camera_speaker_studio_1797045170507.jpg',
    secondaryImage: '/catalog/speaker-studio.svg',
    warranty: '1 Year Manufacturer Warranty',
    items: [
      ['Bose', 'SoundLink Max Portable', '883848-0100'],
      ['Bose', 'SoundLink Flex Gen 2', '887612-0100'],
      ['JBL', 'Charge 5 Wi-Fi', 'JBLCHARGE5WIFI'],
      ['JBL', 'Xtreme 4 Portable', 'JBLXTREME4BLK'],
      ['Marshall', 'Emberton III Acoustic', '1006825'],
      ['Marshall', 'Acton III Home Bluetooth', '1006003'],
      ['Sonos', 'Move 2 Smart Portable', 'MOVE2IN1BLK'],
      ['Sonos', 'Roam 2 Compact', 'ROAM2IN1BLK'],
      ['Bang & Olufsen', 'Beosound A1 2nd Gen', '1734000'],
      ['Sony', 'ULT Field 7 Party', 'SRSULT70'],
      ['Harman Kardon', 'Onyx Studio 9', 'HKOS9BLK'],
      ['Klipsch', 'Nashville Portable', '1071894'],
      ['Ultimate Ears', 'Megaboom 4', '984-001925'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Finish: variant,
      IngressRating: 'IP67 Dust & Water Resistant',
      Wireless: 'Bluetooth 5.3 Multipoint',
    }),
  },
  {
    slug: 'gaming-accessories',
    skuPrefix: 'GA',
    primaryImage: '/catalog/gaming-studio.svg',
    secondaryImage: '/src/assets/images/prod_keyboard_mouse_set_1797045169894.jpg',
    warranty: '2 Years Manufacturer Warranty',
    items: [
      ['Sony', 'DualSense Edge Wireless Controller', 'CFI-ZCP1'],
      ['Microsoft', 'Xbox Elite Series 2 Core', '4IK-00001'],
      ['Razer', 'Wolverine V3 Pro Wireless', 'RZ06-0520'],
      ['SteelSeries', 'Arctis Nova Pro Wireless', '61520'],
      ['Logitech G', 'PRO X 2 Lightspeed Headset', '981-001262'],
      ['Elgato', 'Stream Deck MK.2 15-Key', '10GBA9901'],
      ['Elgato', 'Game Capture 4K X', '10GBH9901'],
      ['8BitDo', 'Ultimate 2.4G Wireless Hall', '81HC'],
      ['Thrustmaster', 'T300RS GT Racing Wheel', '4169088'],
      ['Backbone', 'Backbone One USB-C Gen 2', 'BB-51-P-B'],
      ['Razer', 'Kishi Ultra Mobile Controller', 'RZ06-0507'],
      ['HyperX', 'Cloud III Wireless', '77Z45AA'],
      ['Corsair', 'Virtuoso MAX Wireless', 'CA-9011372'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Edition: variant,
      PollingRate: '1000Hz Ultra-Low Latency',
      Compatibility: 'PC / Console / Mobile',
    }),
  },
  {
    slug: 'computer-accessories',
    skuPrefix: 'CA',
    primaryImage: '/catalog/dock-studio.svg',
    secondaryImage: '/src/assets/images/prod_keyboard_mouse_set_1797045169894.jpg',
    warranty: '2 Years Hardware Warranty',
    items: [
      ['CalDigit', 'TS4 Thunderbolt 4 Dock 18-Port', '500124'],
      ['Anker', 'Prime TB5 14-in-1 Dock', 'A83B5'],
      ['Belkin', 'Connect Pro Thunderbolt 4 Dock', 'INC006'],
      ['Logitech', 'MX Brio 4K Studio Webcam', '960-001552'],
      ['Insta360', 'Link 2 Gimbal 4K Webcam', 'CINSABNA'],
      ['Satechi', 'USB-C Dual HDMI Multiport', 'ST-UCDHM'],
      ['Twelve South', 'BookArc Flex Vertical Stand', '12-2314'],
      ['BenQ', 'ScreenBar Halo Monitor Light', '9H.W48WT'],
      ['Elgato', 'Key Light Air Studio LED', '10LAB9901'],
      ['Shure', 'MV7+ USB-C Podcast Mic', 'MV7PLUS-K'],
      ['Rode', 'NT-USB+ Studio Microphone', 'NTUSBPLUS'],
      ['Ergotron', 'LX Desk Monitor Arm', '45-241-224'],
      ['Rain Design', 'mStand Aluminum Laptop Stand', '10032'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Variant: variant,
      Material: 'CNC Space-Grade Aluminum',
      HostInterface: 'USB4 / Thunderbolt 4',
    }),
  },
  {
    slug: 'cameras',
    skuPrefix: 'CM',
    primaryImage: '/src/assets/images/prod_camera_speaker_studio_1797045170507.jpg',
    secondaryImage: '/catalog/camera-studio.svg',
    warranty: '2 Years Official India Camera Warranty',
    items: [
      ['Sony', 'Alpha 7 IV Full-Frame Body', 'ILCE-7M4'],
      ['Sony', 'Alpha ZV-E10 II Creator', 'ILCE-ZV-E10M2'],
      ['Fujifilm', 'X-T5 Mirrorless 40MP', '16782339'],
      ['Fujifilm', 'X100VI Fixed Prime', '16821822'],
      ['Canon', 'EOS R6 Mark II Body', '5666C002'],
      ['Canon', 'EOS R50 Vlogger Kit', '5811C012'],
      ['Nikon', 'Z6 III Full-Frame', '1691'],
      ['Nikon', 'Zfc Retro DX Mirrorless', '1671'],
      ['DJI', 'Osmo Pocket 3 Creator Combo', 'CP.OS.00000302'],
      ['GoPro', 'HERO13 Black Action', 'CHDHX-131'],
      ['Insta360', 'X4 8K 360 Action Camera', 'CINSABMA'],
      ['Leica', 'D-Lux 8 Compact', '19191'],
      ['Panasonic', 'Lumix S5 IIX Cinema', 'DC-S5M2X'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Configuration: variant,
      VideoOutput: '4K 60fps 10-bit 4:2:2',
      Stabilization: '5-Axis In-Body IS',
    }),
  },
  {
    slug: 'power-banks',
    skuPrefix: 'PB',
    primaryImage: '/catalog/powerbank-studio.svg',
    secondaryImage: '/src/assets/images/prod_smartphone_flagship_1797045167472.jpg',
    warranty: '18 Months Manufacturer Warranty',
    items: [
      ['Anker', 'Prime 27,650mAh 250W PD', 'A1340'],
      ['Anker', 'Prime 20,000mAh 200W', 'A1336'],
      ['Anker', 'MagGo Qi2 10,000mAh Slim', 'A1654'],
      ['Belkin', 'BoostCharge Pro 20K 65W', 'BPB020'],
      ['Xiaomi', 'Power Bank 4i 20,000mAh', 'PB200LZM'],
      ['Baseus', 'Blade HD 100W Laptop Pack', 'PPBL000201'],
      ['UGREEN', 'Nexode 145W 25,000mAh', 'PB205'],
      ['Spigen', 'ArcPack 10,000mAh 30W', 'PE2201'],
      ['Samsung', '20,000mAh 45W Super Fast', 'EB-P4520'],
      ['Sharge', 'Shargeek 170 Transparent', 'STM2-2'],
      ['Nothing', 'CMF Power 10K MagSafe', 'D399'],
      ['Ambrane', 'Stylo Pro 27K 65W', 'PP-270'],
      ['Zendure', 'SuperTank Pro 100W', 'ZDA8STP'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      CapacitySpec: variant,
      Protocol: 'USB-C PD 3.1 / PPS',
      FlightSafe: 'TSA / DGCA Carry-On Compliant',
    }),
  },
  {
    slug: 'chargers-and-cables',
    skuPrefix: 'CC',
    primaryImage: '/catalog/charger-studio.svg',
    secondaryImage: '/catalog/powerbank-studio.svg',
    warranty: '2 Years Replacement Warranty',
    items: [
      ['Anker', 'Prime 140W 4-Port GaN Charger', 'A2697'],
      ['Anker', 'Nano II 65W GaN III', 'A2663'],
      ['Apple', '140W USB-C Power Adapter', 'MW2M3HN'],
      ['Apple', '70W Dual USB-C Compact', 'MQM23HN'],
      ['Belkin', 'BoostCharge Pro 3-in-1 Qi2', 'WIZ023'],
      ['UGREEN', 'Nexode Pro 100W GaN Mini', 'X757'],
      ['Spigen', 'ArcStation Pro 65W GaN', 'PE2104'],
      ['Samsung', '65W Trio GaN Adapter', 'EP-T6530'],
      ['Nomad', '240W Kevlar USB-C Cable 2m', 'NM017150'],
      ['Apple', 'Thunderbolt 4 Pro Cable 1.8m', 'MW5H3HN'],
      ['Anker', 'Bio-Braided 240W USB-C Cable', 'A80E6'],
      ['Twelve South', 'HiRise 3 Deluxe Stand', '12-2331'],
      ['OnePlus', 'SUPERVOOC 100W Dual Port', 'VCA7JAIN'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Spec: variant,
      Architecture: 'Gallium Nitride (GaN) Thermal Control',
      InputVoltage: '100-240V India 3-Pin / Type-C',
    }),
  },
  {
    slug: 'storage-devices',
    skuPrefix: 'SD',
    primaryImage: '/catalog/ssd-studio.svg',
    secondaryImage: '/src/assets/images/prod_laptop_ultrabook_1797045168882.jpg',
    warranty: '5 Years Limited Warranty',
    items: [
      ['Samsung', 'T9 Portable SSD 4000MB/s', 'MU-PG2T0B'],
      ['Samsung', 'T7 Shield Rugged SSD', 'MU-PE2T0S'],
      ['Samsung', '990 PRO PCIe 4.0 NVMe M.2', 'MZ-V9P2T0BW'],
      ['SanDisk', 'Extreme PRO Portable V2', 'SDSSDE81-2T00'],
      ['WD', 'WD_BLACK SN850X NVMe', 'WDS200T2X0E'],
      ['WD', 'My Passport Ultra Metal 4TB', 'WDBFTM0040B'],
      ['Crucial', 'X10 Pro 2100MB/s SSD', 'CT2000X10PRO'],
      ['Kingston', 'XS2000 Pocket SSD', 'SXS2000/2000G'],
      ['LaCie', 'Rugged SSD Pro Thunderbolt', 'STHZ2000800'],
      ['Lexar', 'Professional CFexpress Type B', 'LCXEXSL512G'],
      ['Synology', 'DiskStation DS224+ 2-Bay NAS', 'DS224PLUS'],
      ['Seagate', 'FireCuda 530R Heatsink', 'ZP2000GM3A073'],
      ['OWC', 'Express 1M2 USB4 NVMe', 'OWCUS4EXP1MT02'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Capacity: variant,
      Encryption: 'AES 256-bit Hardware Security',
      Interface: 'USB 3.2 Gen 2x2 / PCIe 4.0',
    }),
  },
  {
    slug: 'networking-devices',
    skuPrefix: 'NW',
    primaryImage: '/catalog/router-studio.svg',
    secondaryImage: '/catalog/smarthome-studio.svg',
    warranty: '3 Years Manufacturer Warranty',
    items: [
      ['TP-Link', 'Deco BE85 Wi-Fi 7 Mesh', 'DECO-BE85'],
      ['TP-Link', 'Archer BE800 Tri-Band Wi-Fi 7', 'ARCHER-BE800'],
      ['ASUS', 'ROG Rapture GT-BE98 Pro', 'GT-BE98'],
      ['ASUS', 'ZenWiFi BQ16 Pro Mesh', 'ZENWIFI-BQ16'],
      ['Netgear', 'Orbi 970 Quad-Band Mesh', 'RBE972S'],
      ['Netgear', 'Nighthawk RS700S Wi-Fi 7', 'RS700S'],
      ['Ubiquiti', 'UniFi Cloud Gateway Ultra', 'UCG-ULTRA'],
      ['Ubiquiti', 'UniFi U7 Pro Wall Access Point', 'U7-PRO-WALL'],
      ['Synology', 'RT6600ax Tri-Band Router', 'RT6600AX'],
      ['TP-Link', 'TL-SG108PE 8-Port PoE Switch', 'TL-SG108PE'],
      ['GL.iNet', 'Beryl AX Travel Router', 'GL-MT3000'],
      ['Netgear', 'Nighthawk M6 Pro 5G Hotspot', 'MR6500'],
      ['D-Link', 'AQUILA PRO AI M60 Mesh', 'M60-2'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Package: variant,
      Ethernet: '10GbE / 2.5GbE Multi-Gig WAN',
      Security: 'WPA3-Personal & Enterprise',
    }),
  },
  {
    slug: 'smart-home-devices',
    skuPrefix: 'SH',
    primaryImage: '/catalog/smarthome-studio.svg',
    secondaryImage: '/src/assets/images/prod_camera_speaker_studio_1797045170507.jpg',
    warranty: '1 Year Official India Warranty',
    items: [
      ['Apple', 'HomePod (2nd Gen) Spatial', 'MQJ73HN'],
      ['Apple', 'HomePod mini Smart Hub', 'MY5G2HN'],
      ['Google', 'Nest Hub (2nd Gen) Sleep', 'GA01331'],
      ['Philips Hue', 'Bridge + White & Color Starter', '9290024687'],
      ['Philips Hue', 'Play Gradient Lightstrip 65"', '9290024228'],
      ['Dyson', 'Purifier Cool Gen1 TP10', '497882-01'],
      ['Aqara', 'Presence Sensor FP2 mmWave', 'PS-S02D'],
      ['Aqara', 'Hub M3 Matter Controller', 'HM-G01D'],
      ['TP-Link', 'Tapo C520WS Outdoor Pan/Tilt', 'TAPO-C520WS'],
      ['Eufy', 'Video Doorbell E340 Dual Cam', 'T8214'],
      ['Nanoleaf', 'Shapes Hexagon Smarter Kit', 'NL42-0003'],
      ['Yale', 'YDM 7116A Biometric Smart Lock', 'YDM7116A'],
      ['Roborock', 'Qrevo Master Robot Vacuum', 'QREVOM-BLK'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Version: variant,
      Protocol: 'Matter / Thread / Wi-Fi',
      VoiceSupport: 'Apple Home / Google Home / Alexa',
    }),
  },
  {
    slug: 'monitors',
    skuPrefix: 'MN',
    primaryImage: '/catalog/monitor-studio.svg',
    secondaryImage: '/src/assets/images/prod_laptop_ultrabook_1797045168882.jpg',
    warranty: '3 Years On-Site Replacement Warranty',
    items: [
      ['Apple', 'Studio Display 27" 5K Retina', 'MK0U3HN'],
      ['Dell', 'UltraSharp U2723QE 4K IPS Black', 'U2723QE'],
      ['Dell', 'Alienware AW3225QF 4K QD-OLED', 'AW3225QF'],
      ['LG', 'UltraGear 27GS95QE 240Hz OLED', '27GS95QE'],
      ['LG', 'DualUp Ergo 28MQ780', '28MQ780-B'],
      ['Samsung', 'Odyssey OLED G8 32" 4K', 'LS32DG802S'],
      ['Samsung', 'ViewFinity S9 5K Creator', 'LS27C902PA'],
      ['BenQ', 'PD2725U DesignVue Thunderbolt', 'PD2725U'],
      ['BenQ', 'MOBIUZ EX3210U 4K 144Hz', 'EX3210U'],
      ['ASUS', 'ProArt Display PA279CRV', 'PA279CRV'],
      ['ASUS', 'ROG Swift OLED PG32UCDM', 'PG32UCDM'],
      ['MSI', 'MPG 321URX QD-OLED', '321URX'],
      ['Gigabyte', 'M27Q X 240Hz KVM', 'M27Q-X'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      StandOption: variant,
      ColorGamut: '99% DCI-P3 Factory Calibrated',
      Inputs: 'USB-C 90W PD / DisplayPort 1.4 / HDMI 2.1',
    }),
  },
  {
    slug: 'keyboards-and-mice',
    skuPrefix: 'KM',
    primaryImage: '/src/assets/images/prod_keyboard_mouse_set_1797045169894.jpg',
    secondaryImage: '/catalog/gaming-studio.svg',
    warranty: '1 Year Manufacturer Warranty',
    items: [
      ['Keychron', 'Q1 Pro QMK/VIA Wireless', 'Q1P-M1'],
      ['Keychron', 'K2 Pro Low-Latency Mechanical', 'K2P-H1'],
      ['Logitech', 'MX Master 3S Wireless Mouse', '910-006561'],
      ['Logitech', 'MX Mechanical Mini Tactile', '920-010551'],
      ['Logitech G', 'PRO X Superlight 2 Mouse', '910-006628'],
      ['NuPhy', 'Air75 V2 Low-Profile QMK', 'AIR75V2'],
      ['Apple', 'Magic Keyboard with Touch ID', 'MXK83HN'],
      ['Apple', 'Magic Trackpad USB-C Black', 'MXKA3HN'],
      ['Razer', 'DeathAdder V3 Pro Wireless', 'RZ01-0463'],
      ['Razer', 'BlackWidow V4 Pro 75%', 'RZ03-0512'],
      ['Wooting', '60HE+ Rapid Trigger Hall', 'WOOT60HE'],
      ['Lofree', 'Flow Low-Profile Kailh Ghost', 'OE915'],
      ['Pulsar', 'X2V2 Mini Wireless Esports', 'PX2V2M'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      SwitchFinish: variant,
      Connectivity: 'Tri-Mode 2.4GHz / Bluetooth / USB-C',
      Body: 'CNC Aluminum / Matte PBT',
    }),
  },
  {
    slug: 'printers',
    skuPrefix: 'PR',
    primaryImage: '/catalog/printer-studio.svg',
    secondaryImage: '/catalog/dock-studio.svg',
    warranty: '1 Year On-Site India Warranty',
    items: [
      ['Epson', 'EcoTank L3250 Wi-Fi All-in-One', 'C11CJ67503'],
      ['Epson', 'EcoTank L8050 6-Color Photo', 'C11CK37502'],
      ['Brother', 'DCP-L2541DW Auto-Duplex Laser', 'DCPL2541DW'],
      ['Brother', 'HL-L2350DW Mono Laser', 'HLL2350DW'],
      ['Canon', 'PIXMA G3770 MegaTank Wi-Fi', '5805C013'],
      ['Canon', 'imageCLASS MF244dw Laser', '1418C022'],
      ['HP', 'Smart Tank 580 All-in-One', '1F3Y2A'],
      ['HP', 'LaserJet M211dw Compact', '9YF83A'],
      ['Canon', 'SELPHY CP1500 Compact Photo', '5539C001'],
      ['Epson', 'WorkForce WF-2930 Duplex', 'C11CK63401'],
      ['Brother', 'MFC-T920DW InkTank ADF', 'MFCT920DW'],
      ['HP', 'OfficeJet Pro 9120e', '403X0A'],
      ['Fujifilm', 'Instax Link Wide Printer', '16734679'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Package: variant,
      Connectivity: 'Dual-Band Wi-Fi / AirPrint / USB',
      Duplex: 'Automatic Two-Sided Support',
    }),
  },
  {
    slug: 'gaming-consoles',
    skuPrefix: 'GC',
    primaryImage: '/catalog/console-studio.svg',
    secondaryImage: '/catalog/gaming-studio.svg',
    warranty: '1 Year Official India Warranty',
    items: [
      ['Sony', 'PlayStation 5 Slim Disc Edition', 'CFI-2008A'],
      ['Sony', 'PlayStation 5 Slim Digital', 'CFI-2008B'],
      ['Sony', 'PlayStation 5 Pro 2TB', 'CFI-7021'],
      ['Sony', 'PlayStation Portal Remote Player', 'CFI-Y1008'],
      ['Microsoft', 'Xbox Series X 1TB Carbon', 'RRT-00022'],
      ['Microsoft', 'Xbox Series S 1TB Black', 'XXU-00008'],
      ['Nintendo', 'Switch OLED White Set', 'HEG-S-KAAAA'],
      ['Nintendo', 'Switch Lite Hyrule Edition', 'HDH-S-DAZAA'],
      ['Valve', 'Steam Deck OLED 1TB', 'V004460'],
      ['ASUS', 'ROG Ally X Z1 Extreme', 'RC72LA'],
      ['Lenovo', 'Legion Go 8.8" QHD+ 144Hz', '83E100'],
      ['MSI', 'Claw A1M Core Ultra 7', 'A1M-052IN'],
      ['Meta', 'Quest 3 512GB Mixed Reality', '899-00583'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Bundle: variant,
      Storage: 'High-Speed NVMe SSD',
      VideoOutput: '4K 120Hz HDR / VRR',
    }),
  },
  {
    slug: 'mobile-accessories',
    skuPrefix: 'MA',
    primaryImage: '/catalog/mobile-acc-studio.svg',
    secondaryImage: '/src/assets/images/prod_smartphone_flagship_1797045167472.jpg',
    warranty: '1 Year Replacement Warranty',
    items: [
      ['Apple', 'MagSafe Silicone Case', 'MYY73ZM'],
      ['Apple', 'Clear Case with MagSafe', 'MA7E4ZM'],
      ['Pitaka', 'MagEZ Case 5 Aramid Fiber', 'KI1601P'],
      ['Spigen', 'Ultra Hybrid MagFit Matte', 'ACS08102'],
      ['Spigen', 'EZ Fit Tempered Glass 2-Pack', 'AGL08010'],
      ['Belkin', 'UltraGlass 2 Screen Protector', 'OVA134ZZ'],
      ['Peak Design', 'Mobile Everyday Case', 'M-MC-AG'],
      ['Peak Design', 'Mobile Tripod MagSafe', 'M-TR-AA'],
      ['Nomad', 'Modern Horween Leather Case', 'NM012183'],
      ['Anker', 'MagGo Magnetic Ring Grip', 'A25A0'],
      ['DJI', 'Osmo Mobile 6 Gimbal Stabilizer', 'CP.OS.00000213'],
      ['Moft', 'Snap-On MagSafe Wallet Stand', 'MS007M'],
      ['dbrand', 'Grip Case Matte Obsidian', 'DB-GRIP-16'],
    ],
    specBuilder: (variant, brand, model) => ({
      Brand: brand,
      Model: model,
      Variant: variant,
      Compatibility: 'MagSafe / Qi2 Magnetic Array',
      Protection: 'MIL-STD-810G Drop Rated',
    }),
  },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 85);
}

export async function seed520DemoProducts(tx: DbExecutor): Promise<number> {
  const catRows = await tx.query<{ id: number; slug: string }>('SELECT id, slug FROM categories');
  const catIdBySlug = new Map<string, number>();
  for (const c of catRows) {
    catIdBySlug.set(c.slug, Number(c.id));
  }

  const boolVal = (v: boolean) => (isPostgres ? v : v ? 1 : 0);
  const variants = ['Standard Edition', 'Pro Studio Pack'];
  let totalInserted = 0;

  for (const bp of CATALOG_BLUEPRINTS) {
    const categoryId = catIdBySlug.get(bp.slug);
    if (!categoryId) continue;

    let itemIndex = 0;
    for (const [brand, baseName, baseModel] of bp.items) {
      for (let vIdx = 0; vIdx < variants.length; vIdx += 1) {
        itemIndex += 1;
        const variant = variants[vIdx];
        const sku = `GK-${bp.skuPrefix}-${String(itemIndex).padStart(3, '0')}`;
        const name = vIdx === 0 ? `${brand} ${baseName}` : `${brand} ${baseName} (${variant})`;
        const model = vIdx === 0 ? baseModel : `${baseModel}-SP`;
        const slug = `${slugify(name)}-${sku.toLowerCase()}`;

        const existing = await tx.get<{ id: number }>('SELECT id FROM products WHERE sku = ?', [sku]);
        if (existing) continue;

        // Every preloaded sample product is priced at exact ₹1 (100 paise) and marked is_demo_pricing = true
        const stockQty = itemIndex % 11 === 0 ? 3 : itemIndex % 7 === 0 ? 5 : 15 + (itemIndex % 25);
        const isFeatured = itemIndex <= 2;
        const isTrending = itemIndex % 5 === 1;
        const isBestSeller = itemIndex % 6 === 2;
        const isNewArrival = itemIndex % 4 === 0;
        const isRecommended = itemIndex % 7 === 3;
        const specs = bp.specBuilder(variant, brand, model);

        const description = `${name} (${model}) — High-precision ${bp.slug.replace(/-/g, ' ')} hardware listed under GadgetKart ₹1 Demo / Sample Pricing for storefront evaluation.`;

        const ins = await tx.run(
          `INSERT INTO products (
            sku, name, slug, brand, model, category_id, description,
            original_price_paise, selling_price_paise, stock_quantity,
            specifications_json, warranty_info, is_featured, is_trending,
            is_best_seller, is_new_arrival, is_recommended, is_demo_pricing,
            availability_status, is_active, sales_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 100, 100, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_stock', ?, ?)`,
          [
            sku,
            name,
            slug,
            brand,
            model,
            categoryId,
            description,
            stockQty,
            JSON.stringify(specs),
            bp.warranty,
            boolVal(isFeatured),
            boolVal(isTrending),
            boolVal(isBestSeller),
            boolVal(isNewArrival),
            boolVal(isRecommended),
            boolVal(true),
            boolVal(true),
            isBestSeller ? 120 - itemIndex : itemIndex % 18,
          ]
        );

        const productId = ins.lastInsertRowid;
        await tx.run(
          'INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, 0, ?)',
          [productId, bp.primaryImage, boolVal(true)]
        );
        await tx.run(
          'INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, 1, ?)',
          [productId, bp.secondaryImage, boolVal(false)]
        );

        totalInserted += 1;
      }
    }
  }

  return totalInserted;
}
