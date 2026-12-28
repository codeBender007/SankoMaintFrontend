export const PM_CHECKSHEET_META = {
  companyName: 'SANKO GOSEI TECHNOLOGY INDIA PVT LTD',
  subtitle: 'PREVENTIVE MAINTENANCE CHECK LIST FOR INJECTION MOULDING MACHINES',
  docNo: 'STD/MNT/F06',
  revNo: '00',
  revDate: '18.08.2022',
};

export const PM_MONTHS_TOP = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN'];
export const PM_MONTHS_BOTTOM = ['JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export const PM_HEATER_SSR_LEFT = [
  { ssrNo: 'KAHN', spec: '1.5-6.0 A' },
  { ssrNo: 'KAH1', spec: '8.25-50.0 A' },
  { ssrNo: 'KAH2', spec: '8.25-50.0 A' },
  { ssrNo: 'KAH3', spec: '8.25-50.0 A' },
];

export const PM_HEATER_SSR_RIGHT = [
  { ssrNo: 'KAH4', spec: '8.25-50.0 A' },
  { ssrNo: 'KAH5', spec: '8.25-50.0 A' },
  { ssrNo: 'KAH6', spec: '8.25-50.0 A' },
];

// Area vertical labels mapped by group id
export const PM_AREA_LABELS = {
  img1: ['I', 'M', 'G'],
  img2: ['I', 'M', 'G'],
  matl: ['MA', "T'L", 'REC', 'EIV', 'ER'],
  mtc: ['M', 'T', 'C'],
  robot: ['R', 'o', 'b', 'o', 't', '', 'A', 'r', 'm'],
  hrtc: ['H', 'R', 'T', 'C'],
};

export const PM_CHECKSHEET_ROWS = [
  {
    no: '1.1',
    areaGroup: 'img1',
    checkpoint: 'Operators Observation need to be collected',
    procedure: 'Get the abnormalities from machine operators before PM',
    method: '',
    specification: 'OK if all observation completed',
    freq: 'Q',
  },
  {
    no: '1',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Cleaning of the machine',
    procedure:
      'Manually- Clean the machine thoroughly and remove the protecting cover and clean wherever is applicable',
    method: 'Manually/Visual',
    specification: 'OK if the machine is free from dust, dirt and strain',
    freq: 'Q',
  },
  {
    no: '2',
    areaGroup: 'img1',
    checkpoint: 'Check cooling water strainer',
    procedure: 'Remove & Check cooling water strainer, clean if found dirty',
    method: 'Manually/Visual',
    specification: 'Cooling water strainer should be in clean',
    freq: 'Q',
  },
  {
    no: '3',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Check input Voltage',
    procedure: 'Visual, measure voltage across R Y B using multimeter',
    method: 'By Multimeter',
    specification:
      'The voltage should be within 395 V to 435.75 V between Lines and 218.5 V to 241.5 V',
    freq: 'Q',
    observationType: 'voltage3Phase',
  },
  {
    no: '4',
    areaGroup: 'img1',
    checkpoint: 'Check Neutral - Earth Voltage',
    procedure: 'With multimeter, measure the voltage across neutral to earth',
    method: 'By Multimeter',
    specification: 'The voltage should be below 1 Volt',
    freq: 'Q',
    observationType: 'voltageNE',
  },
  {
    no: '5',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Check the cleanliness of electrical panel',
    procedure:
      'Check the cleanliness of electrical panel, If dusty, clean the panel using vacuum cleaner',
    method: 'Manually/Visual',
    specification: 'OK if the electrical panel is clean & free from dust.',
    freq: 'Q',
  },
  {
    no: '6',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Check ..5.. no.of  air filter of electrical cabinet',
    procedure: 'Visual, inspect & clean if the filter is dirty',
    method: 'Manually/Visual',
    specification: 'OK if the filter is clean',
    freq: 'Q',
  },
  {
    no: '7',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Check ..5.. no. of cooling fans of electrical cabinet',
    procedure: 'Visual',
    method: 'Manually/Visual',
    specification: 'OK if the cooling fan is working.',
    freq: 'Q',
  },
  {
    no: '8',
    areaGroup: 'img1',
    onlinePoint: true,
    isHeaterRow: true,
    checkpoint:
      'Check heater circuit current each zone individually and heater tightness with the cylinder',
    procedureTop:
      'Check that the heaters are tightly fastened make good contact with the cylinder and check heater circuit current each zone individually.',
    procedureSpecBold: 'Specification :',
    procedureSpecText:
      '(-25% of Normal Wattage for -ve tolerance current and +10% of Normal Wattage for +ve tolerance current )',
    method: 'By Multimeter',
    specificationTop:
      'The heaters should be tightly fastened and make good contact with the cylinder.and check heater measured current with the required current.',
    specificationBottom: 'OK if all the heaters are drawing the specified current.',
    freq: 'Q',
  },
  {
    no: '9',
    areaGroup: 'img1',
    checkpoint: 'Check lubrication pressure build up of central lubrication pump',
    procedure:
      'Switch on the central greasing pump manually by the lubrication option available in maintenance page in monitor screen',
    method: 'Manually/Visual',
    specification:
      'OK if lubrication pressure build up takes place in central lubrication pump',
    freq: 'Q',
  },
  {
    no: '10',
    areaGroup: 'img1',
    checkpoint:
      'Check for corrosion of the uncovered parts (Ball screws, tie bar, guide rails) where there no movement.',
    procedure:
      'Visual, Manual - Check & Coat all the bare parts (Piston rods, tie bar, guide rails) where there no movement with corrosion inhibitors.',
    method: 'Manually/Visual',
    specification:
      'OK if the if the bare parts where there is no moment are free from corrosion & coated with rust inhibitors.',
    freq: 'Q',
  },
  {
    no: '11',
    areaGroup: 'img1',
    checkpoint: 'Check the SMPS output voltage',
    procedure: 'Check the voltage using multimeter',
    method: 'By Multimeter',
    specification:
      'The SMPS output voltage should be within the specified (DC +24 V to + 29 V)',
    freq: 'Q',
  },
  {
    no: '12',
    areaGroup: 'img1',
    onlinePoint: true,
    checkpoint: 'Check the skate setting of platen',
    procedure: 'Check with filler guage gap between platen and guide bearing',
    method: 'Filler Guage',
    specification: 'Gap should not be more than 0.5mm',
    freq: 'Q',
  },
  {
    no: '13',
    areaGroup: 'img1',
    checkpoint: 'Greasing of mold adjustment die height gear and nozzle unit slide .',
    procedure:
      'Through manual  grease points, pump in grease till it forms thin layer on the part to be lubricated when moving.',
    method: 'Manually/Visual',
    specification:
      'OK if the grease forms thin layer on the part to be lubricated when moving.',
    freq: 'Q',
  },
  {
    no: '14',
    areaGroup: 'img1',
    checkpoint: 'Check and clean the feedthroat water solenoid valve',
    procedure:
      'Remove & Check solenoid valves and clean if found dirty and strucked',
    method: 'Manually/Visual',
    specification:
      'The solenoid valve should be working properly and spool should be moving freely',
    freq: 'Q',
  },
  {
    no: '15',
    areaGroup: 'img1',
    checkpoint: 'Check Thermocouples',
    procedure:
      'Check that the thermocouples are coupled tightly in seat & touches bottom of the mounting hole.',
    method: 'Manually/Visual',
    specification: 'OK if the thermocouples are coupled tightly in seat',
    freq: 'Q',
  },
  {
    no: '16',
    areaGroup: 'img1',
    checkpoint: 'Check the nozzle tip radius & condition of nozzle tip',
    procedure:
      'Measure the nozzle tip radius using radius gauge & visually check the nozzle tip condition for any damage',
    method: 'With Radius Guage',
    specification: 'Ok if the Radius is R20 & tip should not be damaged condition',
    freq: 'Q',
  },
  {
    no: '17',
    areaGroup: 'img1',
    checkpoint:
      'Replace the return line filter elements every 1500 opearting hours or three month which will come early',
    procedure: 'Replace with new one in return line cabinet',
    method: 'Manually/Visual',
    specification: 'Ok after replace the filter',
    freq: 'Q',
  },
  {
    no: '18',
    areaGroup: 'img1',
    checkpoint:
      'Check the condition of the air breather on the hydraulic oil reservoir',
    procedure: 'Open the air breatherand check the condition',
    method: 'Manually/Visual',
    specification: 'Repleaced If found damage condition',
    freq: 'Q',
  },
  {
    no: '19',
    areaGroup: 'img1',
    checkpoint: 'Check main electrical cabinet for any loose connections.',
    procedure:
      'Check & tighten the wire terminals in main electrical cabinet & terminal connectors.',
    method: 'Manually/Visual/With Screw Driver',
    specification:
      'OK if the wire terminals in main electrical cabinet & terminal connectors are tight.',
    freq: 'H',
  },
  {
    no: '20',
    areaGroup: 'img1',
    checkpoint:
      'Check the tightness of ball screw mounting screw and screw stopper',
    procedure:
      'Check the ball screw mounting screw and screw stopper using allen key',
    method: 'Manually/Visual',
    specification: 'All the bolts should be fully tightened',
    freq: 'H',
  },
  {
    no: '21',
    areaGroup: 'img1',
    checkpoint: 'Check the ball screws',
    procedure: 'Visual ,check  wear and tear of the all ball screws',
    method: 'Manually/Visual',
    specification: 'Ball screws should be free from wear and tear',
    freq: 'H',
  },
  {
    no: '22',
    areaGroup: 'img1',
    checkpoint: 'Check nozzle concentricity.',
    procedure: 'With mould unloaded, bring the carriage forward & measure',
    method: 'With Varnier Calipar',
    specification: 'OK if the concentricity is with in 1.00mm.',
    freq: 'H',
  },
  {
    no: '23',
    areaGroup: 'img1',
    checkpoint: 'Check the tiebar nuts',
    procedure: 'Check the tie bar mounting screws using allen keys',
    method: 'Tightness with Allen Keys',
    specification: 'All mounting screws should be tight',
    freq: 'H',
  },
  {
    no: '24',
    areaGroup: 'img1',
    checkpoint:
      'Check for Mechanical latch alignment tightness & condition of wire rope',
    procedure:
      '1.Check the tightness of the mounting screws\n2. visual check of wire rope',
    method: 'Manually/Visual',
    specification:
      '1.Ok if the tightness of the screws is good\n2.No damage should be in wire rope',
    freq: 'H',
  },
  {
    no: '25',
    areaGroup: 'img2',
    checkpoint: 'Clean the feedthroat and Heat exchanger water circulation unit',
    procedure:
      'Check for scaling . Do the descaling with descaling chemical . Measure the LPM from the Oil Feedthroat Unit. LPM should not be less than 20 LPM',
    method: 'Manually/Visual',
    specification: 'OK if the measured LPM is more than the specified LPM',
    freq: 'H',
  },
  {
    no: '26',
    areaGroup: 'img2',
    onlinePoint: true,
    checkpoint: 'Replace the electrical cabinet filter',
    procedure: 'Remove the filter , and replace with new filter',
    method: 'Manually/Visual',
    specification: 'filer should be replaced',
    freq: 'H',
  },
  {
    no: '27',
    areaGroup: 'img2',
    checkpoint: 'Check hydraulic oil testing',
    procedure:
      'Check with Oil supplier NAS Value, Viscosity, Water  Content and TAN Value, Density',
    method: 'With Oil Testing Report',
    specification: 'Kinematic Viscosity<46mm²/s and colour should not be dark',
    freq: 'H',
  },
  {
    no: '28',
    areaGroup: 'img2',
    checkpoint: 'Ejector Assembly Condition',
    procedure:
      'Open the Ejector assembly from Ramp of the machine and check the tightness',
    method: 'Manually/Visual/With Allen Keys',
    specification: 'Ok if All nut, cylinder are in tight condition',
    freq: 'H',
  },
  {
    no: '29',
    areaGroup: 'img2',
    checkpoint: 'Reboot the PLC program',
    procedure: 'Reload the PLC program with the help of software and Pandrive',
    method: 'Manually',
    specification: 'Ok if found no error',
    freq: 'H',
  },
  {
    no: '30',
    areaGroup: 'img2',
    checkpoint: 'Check contact points of contactors.',
    procedure:
      'Check contact points of contactors for dirt & carbon deposit & wear. If dirt & carbon found then clean with CRC spray or if the contact is worn-out to about 1/3rd of the original size then replace.',
    method: 'Manually/Visual/With Screw Driver',
    specification:
      'OK if contactors free from dirt & carbon deposit and OK if the contact is not worn-out to more than 1/3rd of the original size.',
    freq: 'Y',
  },
  {
    no: '31',
    areaGroup: 'img2',
    checkpoint: 'Check the machine level, and hydraulic hose condition of machine',
    procedure:
      'Take a precession spirit level, check the level of the machine parallel & perpendicular direction of length of machine & Visually',
    method: 'Check with Sprit Level',
    specification:
      'The level should be falls with in the range of ± 0.2mm / 1000 mm, hose should be good condition',
    freq: 'Y',
  },
  {
    no: '32',
    areaGroup: 'img2',
    checkpoint: 'Check platen surface & Clamping hole thread',
    procedure:
      'Check the platen surface for rust / dent & clamping hole threaded condition.',
    method: 'Manually/Visual',
    specification:
      'The platen surface should be free from rust / dent & Threaded hole should not',
    freq: 'Y',
  },
  {
    no: '33',
    areaGroup: 'img2',
    checkpoint: 'Check the Batteries of sequencer, encoder and HMI',
    procedure:
      'Remove the connector of the batteries when the control power is on & measure the voltage using multimeter',
    method: 'Manually/ Visual/ With Multimeter',
    specification:
      'OK if the voltage measured is same as the voltage rating of the battery not less than',
    freq: 'Y',
  },
  {
    no: '34',
    areaGroup: 'matl',
    checkpoint:
      'Check the raw material receiver gasket,weather gasket is correctly sticking or not',
    procedure:
      'Open the raw material receiver and check .if gasket is not sticking correctly fix the gasket using SEALENT',
    method: 'Manually/Visual',
    specification: 'ok if the gasket is sticking correctly',
    freq: 'Q',
  },
  {
    no: '35',
    areaGroup: 'matl',
    onlinePoint: true,
    checkpoint:
      'Check the tightness of the material receiver mounting bolts',
    procedure:
      'Check the tightness of the screws using spaner or allen key',
    method: 'Manually/Visual',
    specification: 'All the bolts Should be fully tightened',
    freq: 'Q',
  },
  {
    no: '36',
    areaGroup: 'matl',
    onlinePoint: true,
    checkpoint: 'Replace all the filter',
    procedure: 'Manually/ Visual',
    method: 'Manually/Visual',
    specification: 'Ok if all filter replaced',
    freq: 'H',
  },
  {
    no: '37',
    areaGroup: 'matl',
    checkpoint: 'Check for all hose',
    procedure: 'Visual , check the pipe',
    method: 'Manually/Visual',
    specification: 'Ok if there is no leakage,NG then replace the hose',
    freq: 'H',
  },
  {
    no: '38',
    areaGroup: 'matl',
    checkpoint: 'Check the drying agent molecules',
    procedure: 'Check if drying performance rate decline',
    method: 'Manually/Visual',
    specification:
      'Life of agent is 20000 Hrs, ok if the due point is less then 2°C',
    freq: 'H',
  },
  {
    no: '39',
    areaGroup: 'mtc',
    checkpoint: 'Electrical panel cleaning',
    procedure: 'Electrical Panel should be cleaned by vacuum blower',
    method: 'Manually/Visual',
    specification: 'Electrical panel should not get more dust',
    freq: 'Q',
  },
  {
    no: '40',
    areaGroup: 'mtc',
    checkpoint: 'MTC strainer cleaning',
    procedure: 'MTC strainer should be cleaned with regulated pneumatic air',
    method: 'Manually/Visual',
    specification: 'MTC strained should be in neat condition',
    freq: 'Q',
  },
  {
    no: '41',
    areaGroup: 'mtc',
    onlinePoint: true,
    checkpoint: 'Check MTC heater condition.',
    procedure:
      'Check the current for each individual heater (three phase starwinding) , Average of each phase current (7.5 A - 13.40 A)',
    method: 'By Multimeter',
    specification:
      'OK if the current is within the tolerance limit of (7.5 A - 13.40 A)for MTC',
    freq: 'Q',
    observationType: 'mtcHeater',
  },
  {
    no: '42',
    areaGroup: 'mtc',
    checkpoint: 'Check electrical connection for any loose connections.',
    procedure:
      'Check & tighten the wire terminals in terminal connectors.',
    method: 'Manually/Visual/With Screw Driver',
    specification: 'OK if the electrical connections are tight.',
    freq: 'H',
  },
  {
    no: '43',
    areaGroup: 'robot',
    onlinePoint: true,
    checkpoint: 'Check and apply grease in all movement area',
    procedure:
      'Through manual  grease points, pump in grease till it forms thin layer on the part to be lubricated when moving.',
    method: 'Manually/Visual',
    specification:
      'OK if the grease forms thin layer on the part to be lubricated when moving.',
    freq: 'Q',
  },
  {
    no: '44',
    areaGroup: 'robot',
    checkpoint: 'Electrical panel cleaning',
    procedure: 'Electrical Panel should be cleaned by vacuum blower',
    method: 'Manually/Visual',
    specification: 'Electrical panel should not get more dust',
    freq: 'Q',
  },
  {
    no: '45',
    areaGroup: 'robot',
    checkpoint: 'Check electrical connection for any loose connections.',
    procedure:
      'Check & tighten the wire terminals in terminal connectors.',
    method: 'Manually/Visual',
    specification: 'OK if the electrical connections are tight.',
    freq: 'Q',
  },
  {
    no: '46',
    areaGroup: 'hrtc',
    onlinePoint: true,
    checkpoint: 'Check the cleanliness of electrical panel',
    procedure:
      'Check the cleanliness of electrical panel, If dusty, clean the panel using vacuum cleaner',
    method: 'Manually/Visual',
    specification: 'OK if the electrical panel is clean & free from dust.',
    freq: 'Q',
  },
  {
    no: '47',
    areaGroup: 'hrtc',
    onlinePoint: true,
    checkpoint: 'Check two number of air filter of electrical cabinet',
    procedure: 'Visual, inspect & clean if the filter is dirty',
    method: 'Manually/Visual',
    specification: 'OK if the filter is clean',
    freq: 'Q',
  },
  {
    no: '48',
    areaGroup: 'hrtc',
    onlinePoint: true,
    checkpoint: 'Check cooling fans of electrical cabinet',
    procedure: 'Visual',
    method: 'Manually/Visual',
    specification: 'OK if the cooling fan is working.',
    freq: 'Q',
  },
  {
    no: '49',
    areaGroup: 'hrtc',
    onlinePoint: true,
    checkpoint: 'Check the fuses of individual zone',
    procedure: 'Visual,check the fuses using multimeter',
    method: 'By Multimeter',
    specification: 'Ok if the all zones had fuse and fuses are good',
    freq: 'Q',
  },
  {
    no: '50',
    areaGroup: 'hrtc',
    checkpoint:
      'Check finally mould opening and closing , Ejection unit forward and retraction , carriage unit front and back after completing preventive maintenance',
    procedure: 'Visual , check the operation of the machine',
    method: 'Manually/Visual',
    specification:
      'Ok if the machine is operating normally after completing Preventive maintenance',
    freq: 'Q',
  },
  {
    no: '51',
    areaGroup: 'hrtc',
    checkpoint: 'Check electrical connection for any loose connections.',
    procedure:
      'Check & tighten the wire terminals in terminal connectors.',
    method: 'Manually/Visual/With Screw Driver',
    specification: 'OK if the electrical connections are tight.',
    freq: 'H',
  },
];

export const PM_REVISION_ROWS = [
  {
    revNo: '1',
    detail:
      'Hydraulic Oil Testing Frequency Revised from Yearly to Half Yearly and Ejector Assembly conditioion point added in Half yearly',
    revDate: '18.08.2022',
  },
  {
    revNo: '2',
    detail: 'Checking Method Added  and Operators observations point added',
    revDate: '01.03.2024',
  },
  {
    revNo: '3',
    detail: 'PLC program reloaded pont added',
    revDate: '14.09.2025',
  },
];

export const ALLOWED_PM_FREQUENCIES = ['Quarterly', 'Half-Yearly', 'Yearly'];

export const PM_FREQUENCY_CODE_MAP = {
  quarterly: 'Q',
  'half-yearly': 'H',
  'half yearly': 'H',
  yearly: 'Y',
};

const AUXILIARY_AREA_GROUPS = new Set(['matl', 'mtc', 'robot', 'hrtc']);

export const isImmAreaGroup = (areaGroup) => {
  const norm = String(areaGroup || '').trim().toLowerCase();
  if (!norm || AUXILIARY_AREA_GROUPS.has(norm)) return false;
  return (
    norm === 'imm' ||
    norm === 'img' ||
    norm.startsWith('imm') ||
    norm.startsWith('img')
  );
};

export const getPmChecksheetRowsForFrequency = (frequency, options = {}) => {
  const areaGroup = options?.areaGroup || null;
  const immOnly = Boolean(options?.immOnly);
  const scopedRows = areaGroup
    ? PM_CHECKSHEET_ROWS.filter((row) => row.areaGroup === areaGroup)
    : immOnly
      ? PM_CHECKSHEET_ROWS.filter((row) => isImmAreaGroup(row.areaGroup))
      : PM_CHECKSHEET_ROWS;
  if (!frequency) return scopedRows;
  const code = PM_FREQUENCY_CODE_MAP[String(frequency).trim().toLowerCase()];
  if (!code) return [];
  return scopedRows.filter((row) => row.freq === code);
};
