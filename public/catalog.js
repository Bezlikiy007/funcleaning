const services = [
 {id:'snow',name:'Snow Removal',from:68.35,per:'visit',season:'winter',seasonLabel:'Winter',icon:'i-snow',
  desc:'Driveway and walkway clearing after snowfall.',
  inc:['Driveway','Walkway to your door','Clearing after a snowfall','One visit or regular winter service'],
  extra:['Ice removal and de-icing','Very heavy snow','Public sidewalk, steps or deck'],
  dep:'Driveway size, snow depth and timing. Ice removal, de-icing and heavy snow may cost extra.'},
 {id:'cleaning',name:'House Cleaning',from:129,per:'visit',season:'all',seasonLabel:'Year-round',icon:'i-clean',
  desc:'Kitchens, bathrooms, floors and dusting, one-time or recurring.',
  inc:['Kitchen counters, sink, stovetop, outside of appliances','Bathroom toilet, tub or shower, sink, mirror','Dusting within reach','Vacuuming and mopping','Garbage out'],
  extra:['Inside oven or fridge','Inside cabinets','Move-out cleaning','Laundry'],
  dep:'Home size, condition, frequency and any add-ons.'},
 {id:'windows',name:'Window Washing',from:149,per:'visit',season:'spring',seasonLabel:'Spring',icon:'i-window',
  desc:'Interior and exterior residential window cleaning.',
  inc:['Inside glass','Outside glass','Sills wiped'],
  extra:['Screens and tracks','High or hard-to-reach windows'],
  dep:'Number of windows, floors, access and add-ons.'},
 {id:'car',name:'Mobile Car Washing',from:61.85,per:'vehicle',season:'all',seasonLabel:'Year-round',icon:'i-car',
  desc:'Exterior wash and basic interior cleaning at your home.',
  inc:['Exterior wash','Interior vacuum','Dashboard and surfaces wiped','At your home'],
  extra:['Pet hair and heavy stains','Full detailing','Large vehicles'],
  dep:'Vehicle size, condition and the level of detailing.'},
 {id:'lawn',name:'Lawn Mowing',from:65.75,per:'visit',season:'summer',seasonLabel:'Summer',icon:'i-lawn',
  desc:'Mowing, edging and cleanup for small and standard residential yards.',
  inc:['Mowing','Edging','Cleanup of clippings','Small and standard yards'],
  extra:['Overgrown grass','Large properties','Extra yard work'],
  dep:'Overgrown grass, large properties and extra yard work may need a custom quote.'},
 {id:'leaf',name:'Leaf Cleanup',from:99,per:'visit',season:'fall',seasonLabel:'Fall',icon:'i-leaf',
  desc:'Raking, bagging and seasonal yard cleanup.',
  inc:['Raking','Bagging','Seasonal yard cleanup'],
  extra:['Hauling bags away','Very large yards or heavy leaf cover'],
  dep:'Yard size, leaf volume, bagging and haul-away.'}
];

(() => {
  // Shared by the browser and Worker. Prices are integer CAD cents.
  const roomRates = [
    ["bed", "Bedrooms", 2000, 1, 10],
    ["bath", "Full bathrooms", 3000, 1, 8],
    ["half", "Half bathrooms", 1500, 0, 8],
    ["kitchen", "Kitchens", 3500, 1, 4],
    ["living", "Living rooms", 2000, 1, 6],
    ["other", "Other rooms", 2000, 0, 10],
    ["oven", "Oven interiors", 3500, 0, 4],
    ["fridge", "Fridge interiors", 3000, 0, 4],
  ];
  function calculateBooking(counts, urgent = false) {
    if (!counts || typeof counts !== "object" || typeof urgent !== "boolean")
      throw Error("Invalid pricing inputs.");
    if (
      Object.keys(counts).length !== roomRates.length ||
      !roomRates.slice(0, 6).some(([key]) => counts[key] > 0)
    )
      throw Error("Select at least one room.");
    const rows = [{ label: "Standard home clean", amount: 12900 }];
    for (const [key, label, rate, included, max] of roomRates) {
      const n = counts[key];
      if (!Number.isInteger(n) || n < 0 || n > max)
        throw Error("Check the number of " + label.toLowerCase() + ".");
      if (n > included)
        rows.push({
          label: label + " · " + (n - included) + " extra",
          amount: (n - included) * rate,
        });
    }
    if (urgent) rows.push({ label: "Arrival within 24 hours", amount: 3500 });
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    const subtotal = Math.round((total * 100) / 105);
    return { rows, subtotal, tax: total - subtotal, total };
  }
  const localHour = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton",
    hour: "2-digit",
    hourCycle: "h23",
  });
  function visitOptions(now = Date.now()) {
    const options = [];
    // Work in instants, then select local arrival hours. DST is handled by Intl.
    for (
      let t = (Math.floor(now / 3600000) + 1) * 3600000;
      t <= now + 14 * 86400000;
      t += 3600000
    ) {
      if (
        t - now <= 3600000 ||
        ![9, 13, 16].includes(Number(localHour.format(t)))
      )
        continue;
      options.push({
        id: new Date(t).toISOString(),
        starts: t,
        urgent: t - now < 86400000,
      });
    }
    return options;
  }
  globalThis.FunPricing = { services, roomRates, calculateBooking, visitOptions };
})();
