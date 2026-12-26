/**
 * PC TRADE MANAGER — Exact Financial Math Engine (Satang-precision)
 * Avoids floating-point errors by converting THB to integer satang (1 THB = 100 satang).
 */
window.Money = (() => {
  function toSatang(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 100);
  }

  function fromSatang(satang) {
    return Number((satang / 100).toFixed(2));
  }

  function roundMoney(value) {
    return fromSatang(toSatang(value));
  }

  function add(...values) {
    return fromSatang(values.reduce((sum, v) => sum + toSatang(v), 0));
  }

  function sub(a, b) {
    return fromSatang(toSatang(a) - toSatang(b));
  }

  function formatTHB(value, locale = "th") {
    const num = roundMoney(value);
    return new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US", {
      style: "currency",
      currency: "THB",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }

  function formatPercent(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return "0.00%";
    return `${num.toFixed(2)}%`;
  }

  function calculateProfit({
    purchaseCost = 0,
    extraPurchaseCost = 0,
    repairCost = 0,
    upgradeCost = 0,
    sellingPrice = 0,
    discount = 0,
    sellFees = 0,
  }) {
    const totalCostSatang =
      toSatang(purchaseCost) +
      toSatang(extraPurchaseCost) +
      toSatang(repairCost) +
      toSatang(upgradeCost);
    const netSellSatang = toSatang(sellingPrice) - toSatang(discount) - toSatang(sellFees);
    const grossProfitSatang = netSellSatang - totalCostSatang;
    const marginPercent =
      netSellSatang > 0 ? Number(((grossProfitSatang / netSellSatang) * 100).toFixed(2)) : 0;

    return {
      totalCost: fromSatang(totalCostSatang),
      netSellingPrice: fromSatang(netSellSatang),
      grossProfit: fromSatang(grossProfitSatang),
      grossMarginPercent: marginPercent,
    };
  }

  /**
   * Conserves 100% of totalAmount across targets using 'equal' or 'proportional' weights.
   * Any 1-satang rounding remainder goes to the highest-weight item.
   */
  function allocateCost(totalAmount, targets, method = "proportional") {
    if (!targets || targets.length === 0) return {};
    const totalSatang = toSatang(totalAmount);
    if (totalSatang === 0) {
      return Object.fromEntries(targets.map((t) => [t.id, 0]));
    }

    const weights =
      method === "equal"
        ? targets.map(() => 1)
        : targets.map((t) => Math.max(0, Number(t.weight) || 0));

    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const effectiveWeights = totalWeight > 0 ? weights : targets.map(() => 1);
    const effectiveTotal = effectiveWeights.reduce((a, b) => a + b, 0);

    let running = 0;
    let maxIdx = 0;
    const shares = targets.map((t, idx) => {
      if (effectiveWeights[idx] > effectiveWeights[maxIdx]) maxIdx = idx;
      const s = Math.round((totalSatang * effectiveWeights[idx]) / effectiveTotal);
      running += s;
      return s;
    });

    const remainder = totalSatang - running;
    shares[maxIdx] += remainder;

    const out = {};
    targets.forEach((t, idx) => {
      out[t.id] = fromSatang(shares[idx]);
    });
    return out;
  }

  function evaluateDeal({
    askingPrice = 0,
    repairCost = 0,
    upgradeCost = 0,
    transportCost = 0,
    expectedSellingPrice = 0,
    targetProfit = 0,
  }) {
    const askingS = toSatang(askingPrice);
    const addS = toSatang(repairCost) + toSatang(upgradeCost) + toSatang(transportCost);
    const totalInvS = askingS + addS;
    const targetS = toSatang(targetProfit);
    const expectedSellS = toSatang(expectedSellingPrice);

    if (expectedSellS <= 0) {
      return {
        additionalCosts: fromSatang(addS),
        totalInvestment: fromSatang(totalInvS),
        expectedProfit: null,
        expectedMarginPercent: null,
        maxPurchasePrice: null,
        decision: "NEED_MORE_DATA",
      };
    }

    const profitS = expectedSellS - totalInvS;
    const margin = Number(((profitS / expectedSellS) * 100).toFixed(2));
    const maxBuyS = expectedSellS - addS - targetS;

    let decision = "AVOID";
    if (profitS >= targetS) decision = "BUY";
    else if (profitS > 0) decision = "NEGOTIATE";

    return {
      additionalCosts: fromSatang(addS),
      totalInvestment: fromSatang(totalInvS),
      expectedProfit: fromSatang(profitS),
      expectedMarginPercent: margin,
      maxPurchasePrice: fromSatang(maxBuyS),
      decision,
    };
  }

  return {
    toSatang,
    fromSatang,
    roundMoney,
    add,
    sub,
    formatTHB,
    formatPercent,
    calculateProfit,
    allocateCost,
    evaluateDeal,
  };
})();
