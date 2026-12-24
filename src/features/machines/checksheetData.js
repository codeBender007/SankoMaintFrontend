export const CHECKSHEET_META = {
  title: 'DAILY CHECK SHEET',
  docNo: 'STD/MNT/F04-01',
  revNo: '00',
  revDate: '18.11.2018',
  machineType: 'Injection Moulding Machine',
};

export const MTC_CHECKSHEET_META = {
  title: 'DAILY CHECK SHEET',
  docNo: 'STD/MNT/F04-04',
  revNo: '01',
  revDate: '18.11.2018',
  revDateLabel: 'R Date',
  equipmentName: 'Mould Temperature Controller',
  machineType: 'Mould Temperature Controller',
};

export const TWIN_LOADER_CHECKSHEET_META = {
  title: 'DAILY CHECK SHEET',
  docNo: 'STD/MNT/F04-02',
  revNo: '01',
  revDate: '18.11.2018',
  revDateLabel: 'R Date',
  equipmentName: 'Vacuum Loader',
  machineType: 'Vacuum Loader',
};

export const HOPPER_DRYER_CHECKSHEET_META = {
  title: 'DAILY CHECK SHEET',
  docNo: 'STD/MNT/F04',
  revNo: '01',
  revDate: '18.11.2018',
  revDateLabel: 'R Date',
  equipmentName: 'Hopper Dryer',
  machineType: 'Hopper Dryer',
};

export const isMtcEquipment = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  return (
    /\bmtc\b/.test(combined) ||
    combined.includes('mould temperature controller') ||
    combined.includes('mold temperature controller')
  );
};

export const isTwinLoaderEquipment = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  return (
    combined.includes('twin loader') ||
    combined.includes('twin-loader') ||
    combined.includes('twinloader') ||
    combined.includes('vacuum loader') ||
    combined.includes('vacuum-loader') ||
    combined.includes('vacuumloader')
  );
};

export const isHopperDryerEquipment = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  return (
    combined.includes('hopper dryer') ||
    combined.includes('hopper-dryer') ||
    combined.includes('hopperdryer') ||
    combined.includes('hopper air dryer') ||
    combined.includes('hopper-air-dryer') ||
    (combined.includes('hopper') && combined.includes('dryer'))
  );
};

export const isHrtcEquipment = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  return (
    /\bhrtc\b/.test(combined) ||
    combined.includes('hot runner')
  );
};

export const isRobotEquipment = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  return /\brobot\b/.test(combined);
};

export const ALL_PM_FREQUENCIES = [
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

export const AUXILIARY_SUPPORTED_FREQUENCIES = {
  mtc: ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-Yearly'],
  twin_loader: ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-Yearly'],
  hopper_dryer: ['Daily', 'Weekly', 'Quarterly', 'Half-Yearly'],
  hrtc: ['Quarterly', 'Half-Yearly'],
  robot: ['Quarterly'],
  matl: ['Quarterly', 'Half-Yearly'],
};

export const getSupportedFrequenciesForAuxiliary = (...candidates) => {
  const cleaned = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  if (cleaned.length === 0) return ALL_PM_FREQUENCIES;
  if (isMtcEquipment(...candidates) || cleaned.includes('mtc')) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.mtc;
  }
  if (isTwinLoaderEquipment(...candidates) || cleaned.includes('twin_loader')) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.twin_loader;
  }
  if (
    isHopperDryerEquipment(...candidates) ||
    cleaned.includes('hopper_dryer')
  ) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.hopper_dryer;
  }
  if (
    isHrtcEquipment(...candidates) ||
    cleaned.includes('hrtc') ||
    cleaned.includes('virtual-hrtc') ||
    cleaned.includes('aux-virtual-hrtc')
  ) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.hrtc;
  }
  if (isRobotEquipment(...candidates) || cleaned.includes('robot')) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.robot;
  }
  if (cleaned.includes('matl')) {
    return AUXILIARY_SUPPORTED_FREQUENCIES.matl;
  }
  return ALL_PM_FREQUENCIES;
};

export const resolveAuxiliaryChecksheetTemplate = (...candidates) => {
  if (isMtcEquipment(...candidates)) return 'mtc';
  if (isTwinLoaderEquipment(...candidates)) return 'twin_loader';
  if (isHopperDryerEquipment(...candidates)) return 'hopper_dryer';
  return 'imm';
};

export const HOPPER_DRYER_CHECKSHEET_ITEMS = [
  {
    sNo: 1,
    freq: 'D',
    checkpoint: 'Cleaning all machine',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 2,
    freq: 'D',
    checkpoint:
      'Check and correct temperature setting 80° to 130°C(Depends on material running )',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 3,
    freq: 'D',
    checkpoint: 'Check material level in hopper',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 4,
    freq: 'D',
    checkpoint: 'Check and correct any air leakage',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 5,
    freq: 'D',
    checkpoint: 'Check on/off button is working condition',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 6,
    freq: 'D',
    checkpoint: 'Check all indication lamp working',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 7,
    freq: 'W',
    checkpoint: 'Check incoming supply',
    specification: 'It should be 385 to 430 Vac/ Machine End',
    howToCheck: 'By Multimeter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 8,
    freq: 'W',
    checkpoint: 'Check heater amp by clamp meter',
    specification: 'Machine end / It should be less then 15 Amps',
    howToCheck: 'By Multimeter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 9,
    freq: 'W',
    checkpoint: 'Check motor amp by clamp meter',
    specification: 'Machine End/ It should be less then 10 Amps',
    howToCheck: 'By Multimeter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 10,
    freq: 'W',
    checkpoint: 'Check and clean all relay and contractor point',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 11,
    freq: 'W',
    checkpoint: 'Check and tight all nuts and bolts in machine',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 12,
    freq: 'W',
    checkpoint: 'Check the thermostate temp setting marking',
    specification: 'Machine end, Should not be more temp 120 DC',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 13,
    freq: 'W',
    checkpoint: 'Check and correct position of hopper',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
];

export const HOPPER_DRYER_TRACKING_GROUPS = [
  {
    frequency: 'Daily',
    label: 'DAILY',
    rows: [
      { sNo: 1, checkpoint: 'Cleaning all machine' },
      {
        sNo: 2,
        checkpoint:
          'Check and correct temperature setting 80° to 130°C(Depends on material running )',
      },
      { sNo: 3, checkpoint: 'Check material level in hopper' },
      { sNo: 4, checkpoint: 'Check and correct any air leakage' },
      { sNo: 5, checkpoint: 'Check on/off button is working condition' },
      { sNo: 6, checkpoint: 'Check all indication lamp working' },
    ],
  },
  {
    frequency: 'Weekly',
    label: 'WEEKLY',
    rows: [
      { sNo: 7, checkpoint: 'Check incoming supply' },
      { sNo: 8, checkpoint: 'Check heater amp by clamp meter' },
      { sNo: 9, checkpoint: 'Check motor amp by clamp meter' },
      { sNo: 10, checkpoint: 'Check and clean all relay and contractor point' },
      { sNo: 11, checkpoint: 'Check and tight all nuts and bolts in machine' },
      { sNo: 12, checkpoint: 'Check the thermostate temp setting marking' },
      { sNo: 13, checkpoint: 'Check and correct position of hopper' },
    ],
  },
];

export const TWIN_LOADER_CHECKSHEET_ITEMS = [
  {
    sNo: 1,
    freq: 'D',
    checkpoint: 'Cleaning all machine',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 2,
    freq: 'D',
    checkpoint: 'Check and correct any vacuum leakage',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 3,
    freq: 'D',
    checkpoint: 'Check and clean all air filter',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 4,
    freq: 'D',
    checkpoint: 'Check any abnormal sound',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 5,
    freq: 'D',
    checkpoint: 'Check timer setting 15 to 40 sec',
    specification: 'PLC end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 6,
    freq: 'D',
    checkpoint: 'Check all indication lamp working',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 7,
    freq: 'W',
    checkpoint: 'Check incoming supply',
    specification: 'It should be 385 to 430 Vac/ Machine End',
    howToCheck: 'By Multimeter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 8,
    freq: 'W',
    checkpoint: 'Check all limit switch working ok',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 9,
    freq: 'W',
    checkpoint: 'Check control supply voltage',
    specification: 'Supply voltage should be 24Vdc / SPMS or Transformer end',
    howToCheck: 'By Multimeter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 10,
    freq: 'W',
    checkpoint: 'Check change over valve proper working',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 11,
    freq: 'W',
    checkpoint: 'Check and clean all relay point',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 12,
    freq: 'W',
    checkpoint: 'Check and correct all pipe laying proper',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 13,
    freq: 'M',
    checkpoint: 'Check and correct the motor cooling fan condition',
    specification: 'Machine end',
    howToCheck:
      'Open the back cover of motor and check if there no any damage',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 14,
    freq: 'M',
    checkpoint: 'Check the over load relay and motor terminal condition',
    specification:
      'Machine end/ Over load relay and terminal block should not be in burn condition',
    howToCheck: 'Visual/ Manually',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
];

export const TWIN_LOADER_TRACKING_GROUPS = [
  {
    frequency: 'Daily',
    label: 'DAILY',
    rows: [
      { sNo: 1, checkpoint: 'Cleaning all machine' },
      { sNo: 2, checkpoint: 'Check and correct any vacuum leakage' },
      { sNo: 3, checkpoint: 'Check and clean all air filter' },
      { sNo: 4, checkpoint: 'Check any abnormal sound' },
      { sNo: 5, checkpoint: 'Check timer setting 15 to 40 sec' },
      { sNo: 6, checkpoint: 'Check all indication lamp working' },
    ],
  },
  {
    frequency: 'Weekly',
    label: 'WEEKLY',
    rows: [
      { sNo: 7, checkpoint: 'Check incoming supply' },
      { sNo: 8, checkpoint: 'Check all limit switch working ok' },
      { sNo: 9, checkpoint: 'Check control supply voltage' },
      { sNo: 10, checkpoint: 'Check change over valve proper working' },
      { sNo: 11, checkpoint: 'Check and clean all relay point' },
      { sNo: 12, checkpoint: 'Check and correct all pipe laying proper' },
    ],
  },
  {
    frequency: 'Monthly',
    label: 'Monthly',
    rows: [
      {
        sNo: 13,
        checkpoint: 'Check and correct the motor cooling fan condition',
      },
      {
        sNo: 14,
        checkpoint: 'Check the over load relay and motor terminal condition',
      },
    ],
  },
];

export const MTC_CHECKSHEET_ITEMS = [
  {
    sNo: 1,
    freq: 'D',
    checkpoint: 'Cleaning all machine',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 2,
    freq: 'D',
    checkpoint: 'Check and correct temperature setting',
    specification:
      'Machine end / It should be less then 120 °C (Depends upon running material running)',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 3,
    freq: 'D',
    checkpoint: 'Check flow direction of water',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 4,
    freq: 'D',
    checkpoint: 'Check and correct any water leakage',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 5,
    freq: 'D',
    checkpoint: 'Check on/off button is working condition',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 6,
    freq: 'D',
    checkpoint: 'Check all indication lamp working',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 7,
    freq: 'W',
    checkpoint: 'Check incoming supply',
    specification: 'It should be 385 to 430 Vac/ Machine End',
    howToCheck: 'By Multi meter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 8,
    freq: 'W',
    checkpoint: 'Check heater amp by clamp meter',
    specification: 'Machine end / It should be less then 15 Amps',
    howToCheck: 'By Multi meter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 9,
    freq: 'W',
    checkpoint: 'Check motor amp by clamp meter',
    specification: 'Machine End/ It should be less then 10 Amps',
    howToCheck: 'By Multi meter',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 10,
    freq: 'W',
    checkpoint: 'Check and clean all relay and contractor point',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 11,
    freq: 'W',
    checkpoint: 'Check and tight all nuts and bolts in machine',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 12,
    freq: 'W',
    checkpoint: 'Check and clean Y stainer of the machine',
    specification: 'Machine end',
    howToCheck: 'Manually/ Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 13,
    freq: 'M',
    checkpoint: 'Check Solenoid valve condition',
    specification: 'Machine end',
    howToCheck: 'Check for no damage (Manually/Visual)',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
];

export const MTC_TRACKING_GROUPS = [
  {
    frequency: 'Daily',
    label: 'DAILY',
    rows: [
      { sNo: 1, checkpoint: 'Cleaning all machine' },
      { sNo: 2, checkpoint: 'Check and correct temperature setting' },
      { sNo: 3, checkpoint: 'Check flow direction of water' },
      { sNo: 4, checkpoint: 'Check and correct any water leakage' },
      { sNo: 5, checkpoint: 'Check on/off button is working condition' },
      { sNo: 6, checkpoint: 'Check all indication lamp working' },
    ],
  },
  {
    frequency: 'Weekly',
    label: 'WEEKLY',
    rows: [
      { sNo: 7, checkpoint: 'Check incoming supply' },
      { sNo: 8, checkpoint: 'Check heater amp by clamp meter' },
      { sNo: 9, checkpoint: 'Check motor amp by clamp meter' },
      { sNo: 10, checkpoint: 'Check and clean all relay and contractor point' },
      { sNo: 11, checkpoint: 'Check and tight all nuts and bolts in machine' },
      { sNo: 12, checkpoint: 'Check and clean Y stainer of the machine' },
    ],
  },
  {
    frequency: 'Monthly',
    label: 'Monthly',
    rows: [{ sNo: 13, checkpoint: 'Check Solenoid valve condition' }],
  },
];

export const DAILY_CHECKSHEET_ITEMS = [
  {
    sNo: 1,
    checkpoint: 'Clean the machine and surrounding area',
    specification: 'Machine end',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to dept Heads',
  },
  {
    sNo: 2,
    checkpoint:
      'Check the emergency button, front gate, rear guard , purge shield, gate valve interlock condition',
    specification: 'Near machine HMI',
    howToCheck: 'Manual and Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report.',
  },
  {
    sNo: 3,
    checkpoint: 'Check and ensure that hydraulic gate valve safety',
    specification: 'On machine HMI, During clamp close condition',
    howToCheck: 'Perform Clamp close operation, It should not be closed',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 4,
    checkpoint: 'Check and ensure the oil level in oil tank',
    specification: 'On oil level indicator on oil tank / More then 3/4 of the tank',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 5,
    checkpoint: 'Check the oil temperature of the tank it should be 20°c to 50°c.',
    specification: 'On the HMI of the machine/ Temp should be 45±5°C',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 6,
    checkpoint:
      'Checked the feed throat temperature of the machine it should be less than 60°C',
    specification: 'On the HMI of the machine/ Temp should be less then 60°C',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 7,
    checkpoint: 'Check no material accumulation on nozzle/ Barrel heater',
    specification: 'Injection unit',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 8,
    checkpoint: 'Check grease level and function of grease pump',
    specification: 'Lubrication tank/ More than 3/4 of the tank',
    howToCheck: 'Observe and visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 9,
    checkpoint: 'Check gear oil level and color also',
    specification: 'On the injection unit/ Colour should not be dark',
    howToCheck: 'Observe and visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 10,
    checkpoint: 'Check and ensure voltage between earthing and Neutral',
    specification: 'In Electrical panel/ Should be less than 1Vac',
    howToCheck: 'Check with multimeter',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 11,
    checkpoint: 'Check the visualizer indicator on the machine',
    specification:
      'On the oil tank unit/ All three lights red, Green, Yellow should be blink',
    howToCheck: 'Visual',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 12,
    checkpoint: 'Check and ensure the main input supply',
    specification: 'In Electrical panel/ Should be between 380 to 450 vac',
    howToCheck: 'Check with multimeter',
    reactionPlan: 'any abnormality, inform to maintenance dept, provide B/D report',
  },
  {
    sNo: 13,
    checkpoint:
      'Check the blower fan working condition, Clean the air filter of electrical cabinet',
    specification: 'In Electrical cabinet/ It should be free from dust',
    howToCheck: 'Visual / With Mild air pressure using electrical air blower',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 14,
    checkpoint: 'Check and clean air breather filter',
    specification: 'On the top of oil tank/ It should be free from dust',
    howToCheck: 'Visual / Manual',
    reactionPlan: 'Found blockage then replace with spare',
  },
  {
    sNo: 15,
    checkpoint:
      'Check for tightness of drive terminal, connector, contactor and relay and lose wiring of limit switch',
    specification: 'In the electrical cabinet / It should not be loose',
    howToCheck: 'Manual pull with hand loose then tight with screw drive',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 16,
    checkpoint: 'Check thermocouple and holder condition',
    specification: 'Injection unit / breakage and loosening not allowed',
    howToCheck: 'Visual',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 17,
    checkpoint: 'Check and tight injection piston nut',
    specification: 'Injection unit / it should not be loose',
    howToCheck: 'Visual / Manual',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 18,
    checkpoint: 'Check Nozzel tip radius',
    specification: 'Nozzel tip radius should be R20',
    howToCheck: 'With Radius gauge',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 19,
    checkpoint: 'Check the strain rods condition',
    specification: 'Clamp unit side/ scoring not allowed',
    howToCheck: 'Visual',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 20,
    checkpoint: 'Check the fuse block condition',
    specification: 'In the electrical cabinet/ It should be clean',
    howToCheck: 'Visual / Manual',
    reactionPlan: 'any abnormality, inform to maintenance dept/provide B/D report',
  },
  {
    sNo: 21,
    checkpoint: 'Check the heater band',
    specification: 'Injection unit /It should not be loose',
    howToCheck: 'Manually pull the wire of heater band',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 22,
    checkpoint: 'Clean Y type strainer of the machine',
    specification: 'Near heat exchanger',
    howToCheck: 'Manual',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 23,
    checkpoint: 'Check HRS Card condition',
    specification:
      'Check on HRS System check the current in each zone should not be more then 50Amp',
    howToCheck: 'With Multimeter',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 24,
    checkpoint: 'Check cable insulation condition',
    specification: 'In Injection unit/ Cable insulation should not be damaged',
    howToCheck: 'Visual / Manual',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 25,
    checkpoint: 'Check the Drive cooling fan working condition',
    specification: 'Check the on the machine drive',
    howToCheck:
      'If air are blow out from the drive then fan is in working condition(Visual/ Manual)',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 26,
    checkpoint: 'Check the nozzle centering of the machine',
    specification:
      'In the injection unit/ Centering should not be more than 1mm for all direction',
    howToCheck: 'With Vernier Callippus',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
  },
  {
    sNo: 27,
    checkpoint: 'Check the temperature inside the panel',
    specification:
      'In the electrical panel of the machine/ Temp is should not be more then 40°C',
    howToCheck: 'With the tempearture gun',
    reactionPlan: 'Any abnormality, inform to maintenance dept.',
    highlightRow: true,
  },
];

// Exact rows 1-27 for the Daily/Weekly/Monthly tracking grid (matching the uploaded screenshots)
export const CHECKSHEET_TRACKING_GROUPS = [
  {
    frequency: 'Daily',
    rows: [
      { sNo: 1, checkpoint: 'Clean the machine and surrounding area' },
      {
        sNo: 2,
        checkpoint:
          'Check the emergency button, front gate, rear guard , purge shield, gate valve interlock condition',
      },
      { sNo: 3, checkpoint: 'Check and ensure that hydraulic gate valve safety' },
      { sNo: 4, checkpoint: 'Check and ensure the oil level in oil tank' },
      {
        sNo: 5,
        checkpoint: 'Check the oil temperature of the tank it should be 20°c to 50°c.',
      },
      {
        sNo: 6,
        checkpoint:
          'Checked the feed throat temperature of the machine it should be less than 60°C',
      },
      { sNo: 7, checkpoint: 'Check no material accumulation on nozzle/ Barrel heater' },
      { sNo: 8, checkpoint: 'Check grease level and function of grease pump' },
      { sNo: 9, checkpoint: 'Check gear oil level and color also' },
      { sNo: 10, checkpoint: 'Check and ensure voltage between earthing and Neutral' },
      { sNo: 11, checkpoint: 'Check the visualizer indicator on the machine' },
      { sNo: 12, checkpoint: 'Check the visualizer indicator on the machine' },
      { sNo: 13, checkpoint: 'Check and ensure the main input supply' },
    ],
  },
  {
    frequency: 'Weekly',
    rows: [
      {
        sNo: 14,
        checkpoint:
          'Check the blower fan working condition, Clean the air filter of electrical cabinet',
      },
      { sNo: 15, checkpoint: 'Check and clean air breather filter' },
      {
        sNo: 16,
        checkpoint:
          'Check for tightness of drive terminal, connector, contactor and relay and lose wiring of limit switch',
      },
      { sNo: 17, checkpoint: 'Check thermocouple and holder condition' },
      { sNo: 18, checkpoint: 'Check and tight injection piston nut' },
      { sNo: 19, checkpoint: 'Check Nozzel tip radius' },
    ],
  },
  {
    frequency: 'Monthly',
    rows: [
      { sNo: 20, checkpoint: 'Check the strain rods condition' },
      { sNo: 21, checkpoint: 'Check the fuse block condition' },
      { sNo: 22, checkpoint: 'Check the heater band' },
      { sNo: 23, checkpoint: 'Clean Y type strainer of the machine' },
      { sNo: 24, checkpoint: 'Check HRS Card condition' },
      { sNo: 25, checkpoint: 'Check cable insulation condition' },
      { sNo: 26, checkpoint: 'Check the Drive cooling fan working condition' },
      { sNo: 27, checkpoint: 'Check the nozzle centering of the machine' },
    ],
  },
];

export const REVISION_HISTORY_ROWS = [
  {
    sNo: '01',
    description: 'Panel temp point added on the monthely basis',
    revisionNo: '01',
    revisionDate: '01.09.2026',
  },
  { sNo: '', description: '', revisionNo: '', revisionDate: '' },
  { sNo: '', description: '', revisionNo: '', revisionDate: '' },
  { sNo: '', description: '', revisionNo: '', revisionDate: '' },
];

export const OBSERVATION_ROW_NUMBERS = Array.from({ length: 10 }, (_, i) => i + 1);

export const CHECKSHEET_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export const getChecksheetDataForFrequency = (frequency, options = {}) => {
  const template =
    options?.template || (options?.isMtc ? 'mtc' : 'imm');
  const sourceItems =
    template === 'mtc'
      ? MTC_CHECKSHEET_ITEMS
      : template === 'twin_loader'
        ? TWIN_LOADER_CHECKSHEET_ITEMS
        : template === 'hopper_dryer'
          ? HOPPER_DRYER_CHECKSHEET_ITEMS
          : DAILY_CHECKSHEET_ITEMS;
  const sourceGroups =
    template === 'mtc'
      ? MTC_TRACKING_GROUPS
      : template === 'twin_loader'
        ? TWIN_LOADER_TRACKING_GROUPS
        : template === 'hopper_dryer'
          ? HOPPER_DRYER_TRACKING_GROUPS
          : CHECKSHEET_TRACKING_GROUPS;

  if (!frequency) {
    return {
      items: sourceItems,
      trackingGroups: sourceGroups,
    };
  }

  const normalizedFreq = String(frequency).trim().toLowerCase();
  const matchingGroups = sourceGroups.filter(
    (group) => group.frequency.toLowerCase() === normalizedFreq
  );
  const allowedSNos = new Set(
    matchingGroups.flatMap((group) => group.rows.map((row) => row.sNo))
  );

  return {
    items: sourceItems.filter((item) => allowedSNos.has(item.sNo)),
    trackingGroups: matchingGroups,
  };
};

export const getChecksheetTitleForFrequency = (frequency) => {
  if (frequency === 'Daily') return 'DAILY CHECK SHEET';
  if (frequency === 'Weekly') return 'WEEKLY CHECK SHEET';
  if (frequency === 'Monthly') return 'MONTHLY CHECK SHEET';
  return CHECKSHEET_META.title;
};
