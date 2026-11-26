// Shop lots traced from materials/G Floor.png and M Floor.png.
// Rects are [x0, y0, x1, y1] in plan pixels (2048x1152 image).

export type Floor = 'G' | 'M'
export type Category =
  | 'fnb' | 'dutyfree' | 'shopping' | 'convenience' | 'wellness'
  | 'ticketing' | 'it' | 'money' | 'office' | 'lounge' | 'vacant'

export const CATEGORY: Record<Category, { label: string; color: string }> = {
  fnb: { label: 'Food & Beverages', color: '#fbb215' },
  dutyfree: { label: 'Duty Free', color: '#53bac0' },
  shopping: { label: 'Shopping', color: '#f08a90' },
  convenience: { label: 'Convenience & Services', color: '#b8d75d' },
  wellness: { label: 'Wellness, Health & Beauty', color: '#c69dc9' },
  ticketing: { label: 'Ticketing Counter', color: '#f6ecc0' },
  it: { label: 'IT & Electronics', color: '#93a89c' },
  money: { label: 'Money Changer', color: '#cda293' },
  office: { label: 'Office', color: '#b9bcc0' },
  lounge: { label: 'Lounge & Training', color: '#8fdcd0' },
  vacant: { label: 'Vacant', color: '#5b6b7d' },
}

export type Rect = [number, number, number, number]
export interface Lot {
  id: string
  floor: Floor
  brand: string
  cat: Category
  r: Rect
  r2?: Rect // second box for L-shaped lots
  logo?: string // file in public/logos (without .png)
  seating?: boolean // external seating area: lighting only, no water
}

const g = (id: string, brand: string, cat: Category, r: Rect, logo?: string, extra: Partial<Lot> = {}): Lot =>
  ({ id, floor: 'G', brand, cat, r, logo, ...extra })
const m = (id: string, brand: string, cat: Category, r: Rect, logo?: string, extra: Partial<Lot> = {}): Lot =>
  ({ id, floor: 'M', brand, cat, r, logo, ...extra })

export const LOTS: Lot[] = [
  // --- G floor, north row
  g('G33', 'Firefly Office', 'office', [617, 698, 815, 740], 'firefly'),
  g('G32A', 'Subway', 'fnb', [815, 698, 861, 782], 'subway'),
  g('G32B', 'Burger King', 'fnb', [861, 698, 948, 742], 'burgerking', { r2: [861, 742, 905, 782] }),
  g('G31', 'Pill Box Pharmacy', 'wellness', [998, 698, 1035, 782], 'pillbox'),
  g('G30', 'Best Friend Foot Massage', 'wellness', [1035, 698, 1073, 756], 'bestfriend'),
  g('G29', 'AirAsia', 'ticketing', [1073, 698, 1149, 756], 'airasia'),
  g('G28', 'TransNusa', 'ticketing', [1149, 698, 1187, 756], 'transnusa'),
  g('G27', 'Adcrew', 'money', [1187, 698, 1226, 756], 'adcrew'),
  g('G26', 'Hello Glass', 'shopping', [1226, 722, 1288, 756], 'helloglass'),
  g('KG19', 'Maybank ATM', 'convenience', [1393, 701, 1415, 728], 'maybank'),
  g('G25A', 'Petite Maison', 'fnb', [1415, 729, 1480, 751], 'petitemaison'),
  g('G25', 'Airport Gadget & DIGI', 'it', [1480, 729, 1531, 751], 'airportgadget'),
  g('G24', 'Bungkus Kaw Kaw', 'fnb', [1544, 729, 1608, 751], 'bungkus'),
  g('G23A', 'Kopi Saigon', 'fnb', [1627, 719, 1654, 751], 'kopisaigon'),
  g('G23', 'Vacant', 'vacant', [1680, 699, 1707, 722]),
  g('G22', 'Vacant', 'vacant', [1707, 699, 1734, 722]),
  g('G21', 'Nasi Kandar Meed', 'fnb', [1734, 699, 1761, 722], 'nasikandar'),
  g('G20', 'Zulan Samudera', 'fnb', [1761, 699, 1788, 722], 'zulan'),
  // --- G floor, concourse islands
  g('TC4', 'Hertz Rent A Car', 'ticketing', [1081, 821, 1106, 836], 'hertz'),
  g('TC3', 'Vacant', 'vacant', [1106, 821, 1132, 836]),
  g('TC2', 'Vacant', 'vacant', [1132, 821, 1157, 836]),
  g('TC1', 'Gemilang Kristal Resources', 'ticketing', [1157, 821, 1182, 836]),
  g('KG21', 'Famous Amos', 'fnb', [1182, 806, 1210, 836], 'famousamos'),
  g('KG8', 'Krispy Kreme', 'fnb', [1254, 796, 1288, 818], 'krispykreme'),
  g('G12-ES', 'Starbucks Seating', 'fnb', [1145, 856, 1251, 885], undefined, { seating: true }),
  g('G25A-ES', 'Petite Maison Seating', 'fnb', [1415, 796, 1462, 825], undefined, { seating: true }),
  g('G16-ES', 'CU External Seating', 'convenience', [1480, 796, 1535, 825], undefined, { seating: true }),
  g('G24-ES', 'Bungkus Kaw Kaw Seating', 'fnb', [1549, 796, 1604, 825], undefined, { seating: true }),
  // --- G floor, south row
  g('G3', 'Firefly', 'ticketing', [533, 847, 590, 875], 'firefly'),
  g('G4', 'Batik Air Malaysia', 'ticketing', [533, 875, 590, 902], 'batikair'),
  g('G5', 'MyNews.Com', 'convenience', [533, 902, 638, 959], 'mynews'),
  g('KG18', 'CIMB ATM', 'convenience', [638, 902, 660, 931], 'cimb'),
  g('KG17', 'Super Strap', 'convenience', [763, 902, 785, 931], 'superstrap'),
  g('G6&7', 'The Coffee Bean & Tea Leaf', 'fnb', [785, 902, 891, 959], 'coffeebean'),
  g('G8&9', 'Watsons', 'wellness', [891, 902, 996, 959], 'watsons'),
  g('G10A', 'Zus Coffee', 'fnb', [996, 902, 1035, 959], 'zus'),
  g('G10B', "Beryl's", 'fnb', [1035, 902, 1079, 959], 'beryls'),
  g('G11', 'Jet Set Go', 'shopping', [1079, 902, 1145, 959], 'jetsetgo'),
  g('G12&13', 'Starbucks', 'fnb', [1145, 902, 1251, 959], 'starbucks'),
  g('G14', 'Tealive', 'fnb', [1251, 902, 1286, 959], 'tealive'),
  g('KG16', 'Affin Bank CRM', 'convenience', [1286, 902, 1308, 931], 'affin'),
  g('G15', 'Tea Garden', 'fnb', [1415, 871, 1480, 958], 'teagarden'),
  g('G16', 'CU', 'convenience', [1480, 871, 1544, 958], 'cu'),
  g('G17', 'Kapitan Kopitiam', 'fnb', [1544, 871, 1609, 958], 'kapitan'),
  g('G18', 'Puas Cafe', 'fnb', [1609, 871, 1674, 958], 'puas'),
  g('G19', 'Vacant', 'vacant', [1674, 871, 1738, 958]),
  // --- G floor, arrival / departure wing
  g('KG23', 'Shins', 'wellness', [1343, 576, 1365, 634], 'shins'),
  g('KG10&11', 'Swisscoutics', 'wellness', [1386, 493, 1410, 548]),
  g('G34', 'Plus Max Duty Free', 'dutyfree', [1370, 268, 1462, 319]),
  g('G35B(ii)', 'Café Mesra', 'fnb', [1583, 233, 1623, 264], 'cafemesra'),
  g('G35B(i)', 'Famous Amos', 'fnb', [1583, 271, 1623, 301], 'famousamos'),
  g('G38-39', 'Flamenco', 'wellness', [1583, 308, 1623, 346]),
  g('G37', '7-Eleven', 'convenience', [1692, 311, 1737, 349], 'seveneleven'),
  g('KGD-3', "O'Briens Kiosk", 'fnb', [1674, 352, 1698, 366]),
  g('G36A', 'Chocolate Box', 'fnb', [1580, 370, 1611, 409], 'chocolatebox'),
  g('G36B&C', "O'Briens", 'fnb', [1611, 370, 1674, 409], 'obriens'),

  // --- M floor
  m('KM1', 'Vacant Kiosk', 'vacant', [703, 490, 740, 507]),
  m('M25-ES', 'Old Town Seating', 'fnb', [846, 490, 949, 507], undefined, { seating: true }),
  m('M25', 'Old Town White Coffee', 'fnb', [860, 519, 912, 545], 'oldtown'),
  m('M1-2', 'Firefly Office', 'office', [556, 548, 606, 650], 'firefly'),
  m('M4', 'SKS Airways', 'office', [556, 692, 660, 749], 'sks'),
  m('M5', 'SKS Airways', 'office', [795, 692, 898, 749], 'sks'),
  m('M6-7', 'Asia Jet', 'office', [898, 692, 1001, 749]),
  m('M8-9', 'Office', 'office', [1001, 692, 1103, 749]),
  m('M10-11', 'Cabin Crew Academy', 'lounge', [1143, 692, 1293, 749]),
  m('M24', 'Batik Air Office', 'office', [1090, 490, 1163, 540], 'batikair'),
  m('M20-23', 'Lounge', 'lounge', [1163, 490, 1422, 540]),
  m('M19', 'Selcare Clinic', 'wellness', [1422, 490, 1495, 540], 'selcare'),
  m('MGMT', 'Subang Skypark Management Office', 'office', [1562, 490, 1801, 540], 'skypark', { r2: [1742, 540, 1801, 702] }),
  m('M18A', 'SkyLounge by NAZA', 'lounge', [1450, 643, 1624, 689], 'skylounge'),
  m('M18B', 'Batik Air Office', 'office', [1624, 643, 1710, 689], 'batikair'),
  m('M12', 'Vacant', 'vacant', [1431, 702, 1496, 749]),
  m('M13', 'PDRM Office', 'office', [1496, 702, 1562, 749], 'pdrm'),
  m('M14-15', 'Asia AeroTechnic', 'lounge', [1562, 702, 1686, 749]),
  m('CPO', 'Car Park Office', 'office', [1686, 702, 1801, 749]),
]

// shortcut: duplicate ids would silently share meters; fail loudly at load instead of a test file
if (new Set(LOTS.map((l) => l.id)).size !== LOTS.length) throw new Error('duplicate lot id in LOTS')

/** Non-metered areas drawn flat on the slab for orientation. */
export const ZONES: { floor: Floor; label: string; r: Rect }[] = [
  { floor: 'G', label: 'CHECK-IN COUNTER', r: [617, 740, 795, 847] },
  { floor: 'G', label: 'ARRIVAL HALL', r: [1290, 420, 1335, 670] },
  { floor: 'G', label: 'INTERNATIONAL DEPARTURE', r: [1420, 165, 1560, 228] },
  { floor: 'G', label: 'DOMESTIC DEPARTURE', r: [1640, 165, 1805, 228] },
  { floor: 'G', label: 'AG1', r: [1840, 699, 1932, 958] },
  { floor: 'M', label: 'AM1', r: [1840, 490, 1932, 749] },
]

/** Building slab outlines per floor. */
export const SLABS: Record<Floor, Rect[]> = {
  G: [[517, 675, 1942, 976], [1286, 268, 1415, 675], [1415, 159, 1811, 409]],
  M: [[517, 468, 1943, 770]],
}

// --- plan pixels -> world units. M plan sits 207px higher in its image than G.
export const S = 0.1
const CX = 1230, CY = 825, M_DY = 207
export const FLOOR_Y: Record<Floor, number> = { G: 0, M: 14 }

/** Rect -> world centre x/z and size w/d. */
export function box(r: Rect, floor: Floor) {
  const dy = floor === 'M' ? M_DY : 0
  return {
    x: ((r[0] + r[2]) / 2 - CX) * S,
    z: ((r[1] + r[3]) / 2 + dy - CY) * S,
    w: (r[2] - r[0]) * S,
    d: (r[3] - r[1]) * S,
  }
}

/** Lettable area in m², assuming 1 plan px ~ 0.18 m (terminal ~255 m long). */
export const areaM2 = (l: Lot) =>
  [l.r, l.r2].reduce((a, r) => a + (r ? (r[2] - r[0]) * (r[3] - r[1]) * 0.18 * 0.18 : 0), 0)
