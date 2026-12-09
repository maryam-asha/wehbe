/* WEHBE AUTO SERVICES · 3D parts explorer · catalog
   The ONE place that links 3D components to store categories.

   - CATEGORIES: the ten store categories. `slug` must match the keys used by products.html
     (its catList), because the store reads ?cat=<slug>. Do not invent new slugs here.
   - PARTS: one entry per component TYPE built by vehicle.js (component ids are `<type>` or
     `<type>_<side>`, e.g. brake_disc_fl). `cats` lists every category the part genuinely
     belongs to; the first one is the primary category. A type with no cats is shown in 3D
     but is not selectable (e.g. tyres: not sold in the ten categories).
   - route(slug): the store URL. Change it here if the store routing changes.

   The photoreal car (model.js) maps its glTF nodes onto these same component ids, so this file
   works for both the glTF car and the procedural fallback. A different glTF car only needs a new
   MAP in model.js; the categories and routes here stay as they are.
*/
(function () {
  'use strict';

  var STORE_PAGE = 'products.html';

  var CATEGORIES = [
    { slug: 'engine', en: 'Engine Parts', ar: 'قطع المحرك',
      blurb: 'Blocks, heads, pistons, gaskets and the timing system.',
      examples: ['Pistons', 'Gaskets', 'Timing belts', 'Oil pumps'] },
    { slug: 'transmission', en: 'Transmission & Clutch', ar: 'الفتيس والكلتش',
      blurb: 'Gearbox, clutch kits, flywheels and shifting parts.',
      examples: ['Clutch kits', 'Flywheels', 'Gearbox parts', 'Mounts'] },
    { slug: 'brakes', en: 'Brakes & Suspension', ar: 'الفرامل والتعليق',
      blurb: 'Discs, calipers, pads, shock absorbers, springs and arms.',
      examples: ['Brake pads', 'Discs', 'Shock absorbers', 'Control arms'] },
    { slug: 'filters', en: 'Filters, Oils & Fluids', ar: 'الفلاتر والزيوت والسوائل',
      blurb: 'Oil, air, cabin and fuel filters, oils and fluid reservoirs.',
      examples: ['Oil filters', 'Air filters', 'Engine oil', 'Brake fluid'] },
    { slug: 'fuel', en: 'Fuel System', ar: 'نظام الوقود',
      blurb: 'Tank, pump, lines, rail, injectors and throttle body.',
      examples: ['Fuel pumps', 'Injectors', 'Fuel filters', 'Throttle bodies'] },
    { slug: 'cooling', en: 'Cooling & Air Conditioning', ar: 'التبريد والتكييف',
      blurb: 'Radiator, fans, water pump, thermostat and A/C parts.',
      examples: ['Radiators', 'Water pumps', 'A/C compressors', 'Fans'] },
    { slug: 'electrical', en: 'Electrical, Ignition & Sensors', ar: 'الكهرباء والإشعال والحساسات',
      blurb: 'Battery, alternator, starter, ignition, wiring, ECUs and sensors.',
      examples: ['Alternators', 'Starters', 'Spark plugs', 'Sensors'] },
    { slug: 'body', en: 'Body Parts & Lighting', ar: 'الهيكل والإضاءة',
      blurb: 'Bumpers, doors, hood, trunk, mirrors and all exterior lighting.',
      examples: ['Bumpers', 'Mirrors', 'Headlights', 'Tail lamps'] },
    { slug: 'exhaust', en: 'Exhaust System', ar: 'نظام العادم',
      blurb: 'Manifold, pipes, catalytic converter and muffler.',
      examples: ['Mufflers', 'Catalytic converters', 'Manifolds', 'O2 sensors'] },
    { slug: 'steering', en: 'Steering & Drivetrain', ar: 'التوجيه ومحاور الدفع',
      blurb: 'Steering wheel, column, rack, drive shaft, axles and differential.',
      examples: ['Steering racks', 'Tie rods', 'Drive shafts', 'CV joints'] }
  ];

  // type -> { en, cats }
  var PARTS = {
    // Body Parts & Lighting
    bumper_front: { en: 'Front bumper', cats: ['body'] },
    bumper_rear: { en: 'Rear bumper', cats: ['body'] },
    grille: { en: 'Front grille', cats: ['body'] },
    hood: { en: 'Hood', cats: ['body'] },
    trunk: { en: 'Trunk lid', cats: ['body'] },
    fender: { en: 'Front fender', cats: ['body'] },
    door_front: { en: 'Front door', cats: ['body'] },
    door_rear: { en: 'Rear door', cats: ['body'] },
    quarter: { en: 'Rear quarter panel', cats: ['body'] },
    roof: { en: 'Roof & pillars', cats: ['body'] },
    windshield: { en: 'Windshield', cats: ['body'] },
    rear_glass: { en: 'Rear window', cats: ['body'] },
    mirror: { en: 'Side mirror', cats: ['body'] },
    headlight: { en: 'Headlight', cats: ['body'] },
    taillight: { en: 'Taillight', cats: ['body'] },
    shell: { en: 'Floor pan & firewall', cats: ['body'] },
    side_skirt: { en: 'Side skirt', cats: ['body'] },

    // Engine Parts
    engine_block: { en: 'Engine block', cats: ['engine'] },
    cylinder_head: { en: 'Cylinder head & valves', cats: ['engine'] },
    valve_cover: { en: 'Valve cover', cats: ['engine'] },
    pistons: { en: 'Pistons & connecting rods', cats: ['engine'] },
    timing: { en: 'Timing belt & pulleys', cats: ['engine'] },
    intake_manifold: { en: 'Intake manifold', cats: ['engine'] },
    oil_pan: { en: 'Oil pan (sump)', cats: ['engine', 'filters'] },

    // Transmission & Clutch
    gearbox: { en: 'Gearbox & bell housing', cats: ['transmission'] },
    clutch: { en: 'Clutch disc & pressure plate', cats: ['transmission'] },
    flywheel: { en: 'Flywheel', cats: ['transmission'] },
    shifter: { en: 'Gear shifter', cats: ['transmission'] },

    // Steering & Drivetrain
    steering_wheel: { en: 'Steering wheel', cats: ['steering'] },
    steering_column: { en: 'Steering column', cats: ['steering'] },
    steering_rack: { en: 'Steering rack & tie rods', cats: ['steering'] },
    propshaft: { en: 'Drive shaft', cats: ['steering'] },
    differential: { en: 'Differential', cats: ['steering'] },
    axle: { en: 'Axle shaft & CV joints', cats: ['steering'] },

    // Brakes & Suspension
    brake_disc: { en: 'Brake disc', cats: ['brakes'] },
    caliper: { en: 'Brake caliper', cats: ['brakes'] },
    brake_pads: { en: 'Brake pads', cats: ['brakes'] },
    hub: { en: 'Wheel hub & bearing', cats: ['brakes'] },
    strut: { en: 'Shock absorber', cats: ['brakes'] },
    spring: { en: 'Coil spring', cats: ['brakes'] },
    control_arm: { en: 'Control arm', cats: ['brakes'] },
    subframe: { en: 'Front subframe', cats: ['brakes'] },
    brake_booster: { en: 'Brake booster & master cylinder', cats: ['brakes'] },
    brake_fluid: { en: 'Brake fluid reservoir', cats: ['brakes', 'filters'] },

    // Exhaust System
    exhaust_manifold: { en: 'Exhaust manifold', cats: ['exhaust'] },
    catalytic: { en: 'Catalytic converter', cats: ['exhaust'] },
    exhaust_pipe: { en: 'Exhaust pipes & resonator', cats: ['exhaust'] },
    muffler: { en: 'Muffler & tailpipe', cats: ['exhaust'] },
    o2_sensor: { en: 'Oxygen (O2) sensor', cats: ['electrical', 'exhaust'] },

    // Electrical, Ignition & Sensors
    battery: { en: 'Battery', cats: ['electrical'] },
    alternator: { en: 'Alternator', cats: ['electrical'] },
    starter: { en: 'Starter motor', cats: ['electrical'] },
    ignition: { en: 'Ignition coils & spark plugs', cats: ['electrical'] },
    ecu: { en: 'Engine control unit (ECU)', cats: ['electrical'] },
    wiring: { en: 'Wiring harness & fuse box', cats: ['electrical'] },

    // Cooling & Air Conditioning
    radiator: { en: 'Radiator', cats: ['cooling'] },
    condenser: { en: 'A/C condenser', cats: ['cooling'] },
    cooling_fan: { en: 'Cooling fan & shroud', cats: ['cooling'] },
    water_pump: { en: 'Water pump', cats: ['cooling'] },
    thermostat: { en: 'Thermostat housing', cats: ['cooling'] },
    ac_compressor: { en: 'A/C compressor', cats: ['cooling'] },
    hoses: { en: 'Radiator hoses', cats: ['cooling'] },
    coolant_tank: { en: 'Coolant expansion tank', cats: ['cooling', 'filters'] },

    // Fuel System
    fuel_tank: { en: 'Fuel tank', cats: ['fuel'] },
    fuel_pump: { en: 'Fuel pump', cats: ['fuel'] },
    fuel_lines: { en: 'Fuel lines', cats: ['fuel'] },
    fuel_rail: { en: 'Fuel rail & injectors', cats: ['fuel'] },
    throttle: { en: 'Throttle body', cats: ['fuel'] },
    fuel_filter: { en: 'Fuel filter', cats: ['fuel', 'filters'] },
    fuel_filler: { en: 'Fuel filler neck & cap', cats: ['fuel'] },

    // Filters, Oils & Fluids
    air_filter: { en: 'Air filter box', cats: ['filters'] },
    oil_filter: { en: 'Oil filter', cats: ['filters'] },
    cabin_filter: { en: 'Cabin air filter', cats: ['filters'] },
    washer_tank: { en: 'Washer fluid reservoir', cats: ['filters'] },

    // Shown, not selectable
    wheel: { en: 'Wheel & tyre', cats: [] },
    interior: { en: 'Interior', cats: [] }
  };

  var SIDES = { fl: 'front left', fr: 'front right', rl: 'rear left', rr: 'rear right', l: 'left', r: 'right' };

  var bySlug = {};
  CATEGORIES.forEach(function (c) { bySlug[c.slug] = c; });

  function typeOf(id) {
    if (PARTS[id]) return id;
    var i = id.lastIndexOf('_');
    return i > 0 && SIDES[id.slice(i + 1)] ? id.slice(0, i) : id;
  }
  function sideOf(id) {
    var i = id.lastIndexOf('_'), s = i > 0 ? id.slice(i + 1) : '';
    return !PARTS[id] && SIDES[s] ? SIDES[s] : '';
  }

  window.WBX = window.WBX || {};
  window.WBX.catalog = {
    categories: CATEGORIES,
    category: function (slug) { return bySlug[slug] || null; },
    label: function (slug, lang) { var c = bySlug[slug]; return c ? (lang === 'ar' ? c.ar : c.en) : slug; },
    part: function (id) { return PARTS[typeOf(id)] || null; },
    /** categories of a component id, primary first; [] = not selectable */
    catsOf: function (id) { var p = PARTS[typeOf(id)]; return p ? p.cats.slice() : []; },
    nameOf: function (id) {
      var p = PARTS[typeOf(id)], side = sideOf(id);
      if (!p) return id;
      return side ? p.en + ' · ' + side : p.en;
    },
    selectable: function (id) { var p = PARTS[typeOf(id)]; return !!(p && p.cats.length); },
    route: function (slug) { return STORE_PAGE + '?cat=' + encodeURIComponent(slug); }
  };
})();
