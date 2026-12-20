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
  globalThis.FunPricing = { roomRates, calculateBooking, visitOptions };
})();
