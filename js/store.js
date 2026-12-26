/**
 * PC TRADE MANAGER — LocalStorage Data Store & Business Logic
 * Maintains inventory movements, cost conservation, and immutable transaction history.
 */
window.Store = (() => {
  const STORAGE_KEY = "pctm_erp_v1";

  function uid(prefix = "ID") {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
    return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function todayYMD() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function createEmptyState() {
    return {
      version: 1,
      settings: {
        shopName: "PC TRADE MANAGER",
        currency: "THB",
        timezone: "Asia/Bangkok",
        agingDays: 45,
      },
      inventory: [],
      purchases: [],
      sales: [],
      assemblies: [],
      disassemblies: [],
      repairs: [],
      expenses: [],
      movements: [],
      marketListings: [],
      savedDeals: [],
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw);
      return { ...createEmptyState(), ...parsed };
    } catch {
      return createEmptyState();
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (window.Cloud && typeof window.Cloud.schedulePush === "function") {
      window.Cloud.schedulePush(state);
    }
  }

  function replaceStateFromCloud(remoteState) {
    state = { ...createEmptyState(), ...remoteState };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  function getState() {
    return state;
  }

  function itemTotalCost(item) {
    return Money.add(
      item.purchaseCost || 0,
      item.allocatedExtraCost || 0,
      item.repairCost || 0,
      item.upgradeCost || 0
    );
  }

  function logMovement({ itemId, itemName, type, qtyDelta, unitCost, refId, note }) {
    state.movements.unshift({
      id: uid("MOV"),
      date: nowISO(),
      itemId,
      itemName,
      type,
      qtyDelta,
      unitCost: Money.roundMoney(unitCost),
      refId: refId || "",
      note: note || "",
    });
  }

  // 1. PURCHASE (Adds to Inventory + PURCHASE_IN movement)
  function recordPurchase(payload) {
    const purchaseId = uid("PUR");
    const itemId = uid(payload.category === "PC" ? "PC" : payload.category === "LAPTOP" ? "NB" : "PT");
    const purchaseCost = Money.roundMoney(payload.purchaseCost);
    const extraCost = Money.roundMoney(payload.extraCost || 0);
    const totalCost = Money.add(purchaseCost, extraCost);
    const date = payload.date || todayYMD();

    const item = {
      id: itemId,
      name: payload.name.trim(),
      category: payload.category, // PC | LAPTOP | COMPONENT | ACCESSORY
      componentType: payload.componentType || "",
      specs: (payload.specs || "").trim(),
      serial: (payload.serial || "").trim(),
      condition: payload.condition || "มือสองสภาพดี",
      warranty: (payload.warranty || "").trim(),
      image: payload.image || "",
      status: "AVAILABLE", // AVAILABLE | REPAIR | SOLD | CONSUMED | DISASSEMBLED
      purchaseCost,
      allocatedExtraCost: extraCost,
      repairCost: 0,
      upgradeCost: 0,
      expectedSellPrice: Money.roundMoney(payload.expectedSellPrice || 0),
      purchaseDate: date,
      supplier: (payload.supplier || "").trim(),
      sourcePurchaseId: purchaseId,
      createdAt: nowISO(),
    };

    const purchase = {
      id: purchaseId,
      date,
      supplier: item.supplier || "ทั่วไป",
      itemId,
      itemName: item.name,
      category: item.category,
      purchaseCost,
      extraCost,
      totalCost,
      paymentMethod: payload.paymentMethod || "โอนเงิน",
      note: (payload.note || "").trim(),
      createdAt: nowISO(),
    };

    state.inventory.unshift(item);
    state.purchases.unshift(purchase);
    logMovement({
      itemId,
      itemName: item.name,
      type: "PURCHASE_IN",
      qtyDelta: 1,
      unitCost: totalCost,
      refId: purchaseId,
      note: `รับซื้อจาก ${purchase.supplier}`,
    });

    save();
    return { purchase, item };
  }

  // 2. ASSEMBLY (Consumes available components -> Creates new PC with summed cost)
  function recordAssembly({ pcName, specs, componentIds, laborCost = 0, expectedSellPrice = 0, image = "", date }) {
    if (!componentIds || componentIds.length === 0) {
      throw new Error("กรุณาเลือกอะไหล่อย่างน้อย 1 ชิ้น");
    }

    const components = componentIds.map((id) => {
      const found = state.inventory.find((i) => i.id === id && i.status === "AVAILABLE");
      if (!found) throw new Error(`ไม่พบอะไหล่พร้อมใช้รหัส ${id}`);
      return found;
    });

    const assemblyId = uid("ASM");
    const pcId = uid("PC");
    const useDate = date || todayYMD();
    const partsTotalCost = components.reduce((sum, c) => Money.add(sum, itemTotalCost(c)), 0);
    const labor = Money.roundMoney(laborCost);
    const totalPcCost = Money.add(partsTotalCost, labor);

    // Consume components
    components.forEach((c) => {
      c.status = "CONSUMED";
      c.consumedByAssemblyId = assemblyId;
      logMovement({
        itemId: c.id,
        itemName: c.name,
        type: "ASSEMBLY_CONSUMPTION",
        qtyDelta: -1,
        unitCost: itemTotalCost(c),
        refId: assemblyId,
        note: `ใช้ประกอบเป็น ${pcName}`,
      });
    });

    const autoSpecs =
      (specs || "").trim() || components.map((c) => c.name).join(" / ");

    const newPc = {
      id: pcId,
      name: pcName.trim(),
      category: "PC",
      componentType: "COMPLETE_PC",
      specs: autoSpecs,
      serial: "",
      condition: "ประกอบใหม่/มือสองคัดสภาพ",
      warranty: "",
      image: image || "",
      status: "AVAILABLE",
      purchaseCost: partsTotalCost,
      allocatedExtraCost: labor,
      repairCost: 0,
      upgradeCost: 0,
      expectedSellPrice: Money.roundMoney(expectedSellPrice || 0),
      purchaseDate: useDate,
      supplier: "ประกอบจากคลัง",
      sourceAssemblyId: assemblyId,
      createdAt: nowISO(),
    };

    const assemblyRecord = {
      id: assemblyId,
      date: useDate,
      outputItemId: pcId,
      outputItemName: newPc.name,
      componentIds: components.map((c) => c.id),
      componentNames: components.map((c) => c.name),
      partsTotalCost,
      laborCost: labor,
      totalCost: totalPcCost,
      createdAt: nowISO(),
    };

    state.inventory.unshift(newPc);
    state.assemblies.unshift(assemblyRecord);
    logMovement({
      itemId: pcId,
      itemName: newPc.name,
      type: "ASSEMBLY_OUTPUT",
      qtyDelta: 1,
      unitCost: totalPcCost,
      refId: assemblyId,
      note: `ประกอบจากอะไหล่ ${components.length} ชิ้น`,
    });

    save();
    return { assemblyRecord, newPc };
  }

  // 3. DISASSEMBLY (Removes PC from available -> Allocates 100% cost to extracted components)
  function recordDisassembly({ pcId, extractedParts, allocationMethod = "proportional", scrapLoss = 0, date }) {
    const pc = state.inventory.find((i) => i.id === pcId && i.status === "AVAILABLE");
    if (!pc) throw new Error("ไม่พบเครื่องคอมพิวเตอร์ที่พร้อมแยกชิ้นส่วน");
    if (!extractedParts || extractedParts.length === 0) {
      throw new Error("กรุณาระบุชิ้นส่วนที่แยกออกมาอย่างน้อย 1 ชิ้น");
    }

    const originalCost = itemTotalCost(pc);
    const loss = Money.roundMoney(scrapLoss);
    if (loss < 0 || loss > originalCost) {
      throw new Error("มูลค่าสูญเสีย/ซากต้องอยู่ระหว่าง 0 ถึงต้นทุนเครื่อง");
    }
    const recoverableCost = Money.sub(originalCost, loss);
    const disassemblyId = uid("DIS");
    const useDate = date || todayYMD();

    const targets = extractedParts.map((p, idx) => ({
      id: `part_${idx}`,
      weight: Number(p.estimatedValue) || 0,
    }));
    const allocated = Money.allocateCost(recoverableCost, targets, allocationMethod);

    // Mark original PC as DISASSEMBLED (never double-counted!)
    pc.status = "DISASSEMBLED";
    pc.disassembledById = disassemblyId;
    logMovement({
      itemId: pc.id,
      itemName: pc.name,
      type: "DISASSEMBLY_CONSUMPTION",
      qtyDelta: -1,
      unitCost: originalCost,
      refId: disassemblyId,
      note: `แยกเป็นอะไหล่ ${extractedParts.length} ชิ้น`,
    });

    const createdItems = extractedParts.map((p, idx) => {
      const partId = uid("PT");
      const cost = allocated[`part_${idx}`];
      const item = {
        id: partId,
        name: p.name.trim(),
        category: "COMPONENT",
        componentType: p.componentType || "OTHER",
        specs: (p.specs || "").trim(),
        serial: (p.serial || "").trim(),
        condition: p.condition || pc.condition || "มือสองสภาพดี",
        warranty: "",
        status: "AVAILABLE",
        purchaseCost: cost,
        allocatedExtraCost: 0,
        repairCost: 0,
        upgradeCost: 0,
        expectedSellPrice: Money.roundMoney(p.estimatedValue || 0),
        purchaseDate: useDate,
        supplier: `แยกจาก ${pc.name}`,
        sourceDisassemblyId: disassemblyId,
        createdAt: nowISO(),
      };
      state.inventory.unshift(item);
      logMovement({
        itemId: partId,
        itemName: item.name,
        type: "DISASSEMBLY_OUTPUT",
        qtyDelta: 1,
        unitCost: cost,
        refId: disassemblyId,
        note: `จัดสรรต้นทุนจาก ${pc.id}`,
      });
      return item;
    });

    const record = {
      id: disassemblyId,
      date: useDate,
      sourcePcId: pc.id,
      sourcePcName: pc.name,
      originalCost,
      scrapLoss: loss,
      recoverableCost,
      allocationMethod,
      outputItems: createdItems.map((i) => ({ id: i.id, name: i.name, allocatedCost: i.purchaseCost })),
      createdAt: nowISO(),
    };

    state.disassemblies.unshift(record);
    save();
    return { record, createdItems };
  }

  // 4. REPAIR / UPGRADE (Capitalizes cost into item total cost)
  function recordRepairOrUpgrade({ itemId, kind = "REPAIR", description, cost, date }) {
    const item = state.inventory.find(
      (i) => i.id === itemId && (i.status === "AVAILABLE" || i.status === "REPAIR")
    );
    if (!item) throw new Error("ไม่พบสินค้าที่สามารถบันทึกซ่อม/อัปเกรดได้");

    const amount = Money.roundMoney(cost);
    if (amount < 0) throw new Error("ค่าใช้จ่ายต้องไม่ติดลบ");

    const repairId = uid("REP");
    const useDate = date || todayYMD();

    if (kind === "UPGRADE") {
      item.upgradeCost = Money.add(item.upgradeCost || 0, amount);
    } else {
      item.repairCost = Money.add(item.repairCost || 0, amount);
    }

    const record = {
      id: repairId,
      date: useDate,
      itemId: item.id,
      itemName: item.name,
      kind,
      description: description.trim(),
      cost: amount,
      newTotalCost: itemTotalCost(item),
      createdAt: nowISO(),
    };

    state.repairs.unshift(record);
    logMovement({
      itemId: item.id,
      itemName: item.name,
      type: "REPAIR_CONSUMPTION",
      qtyDelta: 0,
      unitCost: amount,
      refId: repairId,
      note: `${kind === "UPGRADE" ? "อัปเกรด" : "ซ่อม"}: ${record.description}`,
    });

    save();
    return record;
  }

  function toggleRepairStatus(itemId) {
    const item = state.inventory.find((i) => i.id === itemId);
    if (!item || (item.status !== "AVAILABLE" && item.status !== "REPAIR")) return null;
    item.status = item.status === "REPAIR" ? "AVAILABLE" : "REPAIR";
    save();
    return item;
  }

  function updateItemImage(itemId, imageDataUrl) {
    const item = state.inventory.find((i) => i.id === itemId);
    if (!item) return null;
    item.image = imageDataUrl || "";
    save();
    return item;
  }

  function updateItem(itemId, updates) {
    const item = state.inventory.find((i) => i.id === itemId);
    if (!item) throw new Error("ไม่พบสินค้านี้");
    if (updates.name !== undefined) item.name = String(updates.name).trim();
    if (updates.category !== undefined) item.category = updates.category;
    if (updates.specs !== undefined) item.specs = String(updates.specs).trim();
    if (updates.serial !== undefined) item.serial = String(updates.serial).trim();
    if (updates.condition !== undefined) item.condition = String(updates.condition).trim();
    if (updates.warranty !== undefined) item.warranty = String(updates.warranty).trim();
    if (updates.supplier !== undefined) item.supplier = String(updates.supplier).trim();
    if (updates.purchaseDate !== undefined) item.purchaseDate = updates.purchaseDate;
    if (updates.purchaseCost !== undefined) item.purchaseCost = Money.roundMoney(updates.purchaseCost);
    if (updates.allocatedExtraCost !== undefined) item.allocatedExtraCost = Money.roundMoney(updates.allocatedExtraCost);
    if (updates.expectedSellPrice !== undefined) item.expectedSellPrice = Money.roundMoney(updates.expectedSellPrice);
    if (updates.image !== undefined) item.image = updates.image;

    // Keep linked purchase record in sync if present
    if (item.sourcePurchaseId) {
      const pur = state.purchases.find((p) => p.id === item.sourcePurchaseId);
      if (pur) {
        pur.itemName = item.name;
        pur.category = item.category;
        pur.supplier = item.supplier || "ทั่วไป";
        pur.date = item.purchaseDate;
        pur.purchaseCost = item.purchaseCost;
        pur.extraCost = item.allocatedExtraCost;
        pur.totalCost = Money.add(item.purchaseCost, item.allocatedExtraCost);
      }
    }

    save();
    return item;
  }

  function deleteItem(itemId) {
    const item = state.inventory.find((i) => i.id === itemId);
    if (!item) throw new Error("ไม่พบสินค้านี้");
    if (item.status === "SOLD") {
      throw new Error("สินค้านี้ขายออกไปแล้ว กรุณากดยกเลิกการขายในหน้าการขายก่อนจึงจะลบได้");
    }
    state.inventory = state.inventory.filter((i) => i.id !== itemId);
    if (item.sourcePurchaseId) {
      state.purchases = state.purchases.filter((p) => p.id !== item.sourcePurchaseId);
    }
    state.repairs = state.repairs.filter((r) => r.itemId !== itemId);
    state.movements = state.movements.filter((m) => m.itemId !== itemId);
    save();
    return true;
  }

  function deleteRepair(repairId) {
    const rec = state.repairs.find((r) => r.id === repairId);
    if (!rec) return false;
    const item = state.inventory.find((i) => i.id === rec.itemId);
    if (item) {
      if (rec.kind === "UPGRADE") {
        item.upgradeCost = Math.max(0, Money.sub(item.upgradeCost || 0, rec.cost));
      } else {
        item.repairCost = Math.max(0, Money.sub(item.repairCost || 0, rec.cost));
      }
    }
    state.repairs = state.repairs.filter((r) => r.id !== repairId);
    state.movements = state.movements.filter((m) => m.refId !== repairId);
    save();
    return true;
  }

  function deleteExpense(expenseId) {
    state.expenses = state.expenses.filter((e) => e.id !== expenseId);
    save();
    return true;
  }

  // 5. SALE (Deducts stock, recognizes COGS & Gross Profit)
  function recordSale({ itemId, customer, sellingPrice, discount = 0, sellFees = 0, paymentMethod, warranty, date, note }) {
    const item = state.inventory.find((i) => i.id === itemId && i.status === "AVAILABLE");
    if (!item) throw new Error("สินค้านี้ไม่พร้อมขาย (อาจขายไปแล้วหรือกำลังซ่อม)");

    const saleId = uid("SAL");
    const useDate = date || todayYMD();
    const profit = Money.calculateProfit({
      purchaseCost: item.purchaseCost,
      extraPurchaseCost: item.allocatedExtraCost,
      repairCost: item.repairCost,
      upgradeCost: item.upgradeCost,
      sellingPrice,
      discount,
      sellFees,
    });

    item.status = "SOLD";
    item.soldSaleId = saleId;
    item.soldDate = useDate;

    const sale = {
      id: saleId,
      date: useDate,
      status: "COMPLETED", // COMPLETED | REVERSED
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      customer: (customer || "ลูกค้าทั่วไป").trim(),
      sellingPrice: Money.roundMoney(sellingPrice),
      discount: Money.roundMoney(discount),
      sellFees: Money.roundMoney(sellFees),
      netRevenue: profit.netSellingPrice,
      cogs: profit.totalCost,
      grossProfit: profit.grossProfit,
      grossMarginPercent: profit.grossMarginPercent,
      paymentMethod: paymentMethod || "โอนเงิน",
      warranty: (warranty || "").trim(),
      note: (note || "").trim(),
      createdAt: nowISO(),
    };

    state.sales.unshift(sale);
    logMovement({
      itemId: item.id,
      itemName: item.name,
      type: "SALE_OUT",
      qtyDelta: -1,
      unitCost: profit.totalCost,
      refId: saleId,
      note: `ขายให้ ${sale.customer} ราคาสุทธิ ${Money.formatTHB(sale.netRevenue)}`,
    });

    save();
    return sale;
  }

  // Immutable Reversal (never deletes completed sale history)
  function reverseSale(saleId) {
    const sale = state.sales.find((s) => s.id === saleId && s.status === "COMPLETED");
    if (!sale) throw new Error("ไม่พบรายการขายที่สามารถยกเลิกได้");

    sale.status = "REVERSED";
    sale.reversedAt = nowISO();

    const item = state.inventory.find((i) => i.id === sale.itemId);
    if (item) {
      item.status = "AVAILABLE";
      delete item.soldSaleId;
      delete item.soldDate;
      logMovement({
        itemId: item.id,
        itemName: item.name,
        type: "RETURN_IN",
        qtyDelta: 1,
        unitCost: sale.cogs,
        refId: sale.id,
        note: `ยกเลิก/รับคืนรายการขาย ${sale.id}`,
      });
    }

    save();
    return sale;
  }

  // 6. OPERATING EXPENSES (Separate from Inventory Purchases / COGS)
  function recordExpense({ category, description, amount, paymentMethod, date }) {
    const exp = {
      id: uid("EXP"),
      date: date || todayYMD(),
      category: category || "ค่าใช้จ่ายทั่วไป",
      description: description.trim(),
      amount: Money.roundMoney(amount),
      paymentMethod: paymentMethod || "โอนเงิน",
      createdAt: nowISO(),
    };
    state.expenses.unshift(exp);
    save();
    return exp;
  }

  // 7. MARKET LISTINGS & SAVED DEALS
  function addMarketListing(payload) {
    const listing = {
      id: uid("MKT"),
      date: payload.date || todayYMD(),
      productName: payload.productName.trim(),
      category: payload.category || "COMPONENT",
      condition: payload.condition || "มือสอง",
      priceType: payload.priceType === "SOLD" ? "SOLD" : "ASKING",
      price: Money.roundMoney(payload.price),
      source: (payload.source || "Facebook Marketplace").trim(),
      url: (payload.url || "").trim(),
      warranty: (payload.warranty || "").trim(),
      note: (payload.note || "").trim(),
      createdAt: nowISO(),
    };
    state.marketListings.unshift(listing);
    save();
    return listing;
  }

  function deleteMarketListing(id) {
    state.marketListings = state.marketListings.filter((m) => m.id !== id);
    save();
  }

  function saveDeal(deal) {
    const record = {
      id: uid("DEAL"),
      date: todayYMD(),
      ...deal,
      createdAt: nowISO(),
    };
    state.savedDeals.unshift(record);
    save();
    return record;
  }

  function deleteDeal(id) {
    state.savedDeals = state.savedDeals.filter((d) => d.id !== id);
    save();
  }

  function updateSettings(partial) {
    state.settings = { ...state.settings, ...partial };
    save();
    return state.settings;
  }

  function exportBackupJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importBackupJSON(jsonString) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.inventory)) {
      throw new Error("ไฟล์สำรองข้อมูลไม่ถูกต้อง");
    }
    state = { ...createEmptyState(), ...parsed };
    save();
    return state;
  }

  function clearAllData() {
    state = createEmptyState();
    save();
    return state;
  }

  function loadSampleData() {
    state = createEmptyState();
    const today = todayYMD();
    // Sample 1: Buy a Complete Used PC
    const p1 = recordPurchase({
      name: "Gaming PC Ryzen 5 5600 + RTX 3060 12GB",
      category: "PC",
      specs: "Ryzen 5 5600 / RTX 3060 12GB / B550M / RAM 16GB / SSD 512GB / PSU 650W",
      condition: "มือสองสภาพดี 95%",
      warranty: "ประกันร้าน 30 วัน",
      purchaseCost: 15000,
      extraCost: 200,
      expectedSellPrice: 18500,
      supplier: "รับซื้อบ้านลูกค้า (ลาดพร้าว)",
      date: today,
    });
    recordRepairOrUpgrade({
      itemId: p1.item.id,
      kind: "REPAIR",
      description: "เปลี่ยนซิลิโคน CPU + ทำความสะอาดเครื่อง",
      cost: 500,
      date: today,
    });
    recordRepairOrUpgrade({
      itemId: p1.item.id,
      kind: "UPGRADE",
      description: "อัปเกรดพัดลมเคส RGB 3 ตัว",
      cost: 300,
      date: today,
    });

    // Sample 2: Buy another PC and sell it
    const p2 = recordPurchase({
      name: "Workstation i5-12400F + RTX 4060",
      category: "PC",
      specs: "i5-12400F / RTX 4060 8GB / B660M / RAM 16GB / NVMe 1TB",
      condition: "มือสองสภาพนางฟ้า",
      warranty: "ประกันศูนย์เหลือ 1 ปี",
      purchaseCost: 19500,
      extraCost: 300,
      expectedSellPrice: 23500,
      supplier: "กลุ่ม Facebook ซื้อขายคอมมือสอง",
      date: today,
    });
    recordSale({
      itemId: p2.item.id,
      customer: "คุณกิตติพงษ์",
      sellingPrice: 23200,
      discount: 200,
      sellFees: 0,
      paymentMethod: "โอนเงิน",
      warranty: "ประกันร้าน 30 วัน",
      date: today,
    });

    // Sample 3: Buy individual components for assembly
    recordPurchase({
      name: "CPU AMD Ryzen 5 5600 (Box)",
      category: "COMPONENT",
      componentType: "CPU",
      specs: "6C/12T AM4",
      purchaseCost: 3100,
      extraCost: 50,
      expectedSellPrice: 3700,
      supplier: "Shopee มือสอง",
      date: today,
    });
    recordPurchase({
      name: "GPU RTX 3060 Ti 8GB Dual",
      category: "COMPONENT",
      componentType: "GPU",
      specs: "GDDR6 8GB ประกันหมด",
      purchaseCost: 6800,
      extraCost: 100,
      expectedSellPrice: 7900,
      supplier: "Facebook Marketplace",
      date: today,
    });

    // Sample Expense
    recordExpense({
      category: "ค่าโฆษณา / ยิงแอด",
      description: "โปรโมทโพสต์ Facebook Marketplace",
      amount: 500,
      paymentMethod: "โอนเงิน",
      date: today,
    });

    // Sample Market Data
    addMarketListing({
      productName: "RTX 3060 12GB มือสอง",
      category: "COMPONENT",
      condition: "มือสอง ประกันหมด",
      priceType: "SOLD",
      price: 6900,
      source: "กลุ่มซื้อขายคอมมือสอง (Facebook)",
      warranty: "ประกันใจ 7 วัน",
      note: "ปิดการขายจริงในกลุ่ม",
    });
    addMarketListing({
      productName: "RTX 3060 12GB มือสอง",
      category: "COMPONENT",
      condition: "มือสอง มีกล่อง",
      priceType: "ASKING",
      price: 7500,
      source: "Facebook Marketplace",
      warranty: "ประกันเหลือ 6 เดือน",
      note: "ราคาตั้งขาย ยังไม่ต่อรอง",
    });

    save();
    return state;
  }

  return {
    getState,
    replaceStateFromCloud,
    todayYMD,
    itemTotalCost,
    recordPurchase,
    recordAssembly,
    recordDisassembly,
    recordRepairOrUpgrade,
    deleteRepair,
    toggleRepairStatus,
    updateItemImage,
    updateItem,
    deleteItem,
    recordSale,
    reverseSale,
    recordExpense,
    deleteExpense,
    addMarketListing,
    deleteMarketListing,
    saveDeal,
    deleteDeal,
    updateSettings,
    exportBackupJSON,
    importBackupJSON,
    clearAllData,
    loadSampleData,
  };
})();
