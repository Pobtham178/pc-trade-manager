/**
 * PC TRADE MANAGER — Interactive Frontend Controller (Zero Dependencies)
 */
(() => {
  let currentView = "dashboard";
  let dashboardRange = "month";
  let inventoryTab = "ALL";
  let inventorySearch = "";
  let marketSearch = "";

  const VIEW_TITLES = {
    dashboard: "แดชบอร์ดภาพรวม",
    inventory: "คลังสินค้าทั้งหมด",
    purchases: "รับซื้อสินค้าเข้าคลัง",
    assembly: "ประกอบ / แยกชิ้นส่วน PC",
    repairs: "ซ่อมและอัปเกรดสินค้า",
    sales: "การขายและคำนวณกำไร",
    expenses: "ค่าใช้จ่ายดำเนินงาน",
    movements: "ประวัติเคลื่อนไหวสต็อก",
    calculator: "คำนวณราคาซื้อสูงสุด",
    market: "บันทึกราคาตลาดมือสอง",
    settings: "สำรองข้อมูล & ตั้งค่า",
  };

  const CATEGORY_LABELS = {
    PC: "คอมพิวเตอร์ (PC)",
    LAPTOP: "โน้ตบุ๊ก (Laptop)",
    COMPONENT: "อะไหล่ (Component)",
    ACCESSORY: "อุปกรณ์เสริม",
  };

  const STATUS_LABELS = {
    AVAILABLE: ["พร้อมขาย", "badge-available"],
    REPAIR: ["กำลังซ่อม", "badge-repair"],
    SOLD: ["ขายแล้ว", "badge-sold"],
    CONSUMED: ["ใช้ประกอบแล้ว", "badge-muted"],
    DISASSEMBLED: ["แยกชิ้นส่วนแล้ว", "badge-muted"],
  };

  const esc = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const fmt = (n) => Money.formatTHB(n, "th");

  function toast(message, type = "success") {
    const box = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function openModal(html) {
    const backdrop = document.getElementById("modalBackdrop");
    document.getElementById("modalBox").innerHTML = html;
    backdrop.classList.add("open");
  }

  function closeModal() {
    document.getElementById("modalBackdrop").classList.remove("open");
  }

  function inRange(dateStr, range) {
    if (range === "all" || !dateStr) return true;
    const now = new Date();
    const d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
    if (Number.isNaN(d.getTime())) return true;
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (range === "today") return d >= startOfDay;
    if (range === "week") {
      const weekAgo = new Date(startOfDay);
      weekAgo.setDate(weekAgo.getDate() - 6);
      return d >= weekAgo;
    }
    if (range === "month") {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    if (range === "year") {
      return d.getFullYear() === now.getFullYear();
    }
    return true;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function toCSV(headers, rows) {
    const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [headers.map(escapeCell).join(",")];
    rows.forEach((r) => lines.push(r.map(escapeCell).join(",")));
    return "\uFEFF" + lines.join("\r\n"); // UTF-8 BOM for Thai Excel support
  }

  function navigate(view) {
    currentView = view;
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.getElementById("topbarTitle").textContent = VIEW_TITLES[view] || "";
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarOverlay").classList.remove("open");
    render();
  }

  function render() {
    const state = Store.getState();
    document.getElementById("sidebarShopName").textContent =
      state.settings.shopName || "PC TRADE MANAGER";

    const container = document.getElementById("appContent");
    switch (currentView) {
      case "dashboard":
        container.innerHTML = renderDashboard(state);
        bindDashboard();
        break;
      case "inventory":
        container.innerHTML = renderInventory(state);
        bindInventory();
        break;
      case "purchases":
        container.innerHTML = renderPurchases(state);
        bindPurchases();
        break;
      case "assembly":
        container.innerHTML = renderAssembly(state);
        bindAssembly();
        break;
      case "repairs":
        container.innerHTML = renderRepairs(state);
        bindRepairs();
        break;
      case "sales":
        container.innerHTML = renderSales(state);
        bindSales();
        break;
      case "expenses":
        container.innerHTML = renderExpenses(state);
        bindExpenses();
        break;
      case "movements":
        container.innerHTML = renderMovements(state);
        break;
      case "calculator":
        container.innerHTML = renderCalculator(state);
        bindCalculator();
        break;
      case "market":
        container.innerHTML = renderMarket(state);
        bindMarket();
        break;
      case "settings":
        container.innerHTML = renderSettings(state);
        bindSettings();
        break;
    }
  }

  // =========================================================================
  // 1. DASHBOARD
  // =========================================================================
  function renderDashboard(state) {
    const completedSales = state.sales.filter(
      (s) => s.status === "COMPLETED" && inRange(s.date, dashboardRange)
    );
    const periodPurchases = state.purchases.filter((p) => inRange(p.date, dashboardRange));
    const periodExpenses = state.expenses.filter((e) => inRange(e.date, dashboardRange));

    const totalRevenue = completedSales.reduce((acc, s) => Money.add(acc, s.netRevenue), 0);
    const totalCogs = completedSales.reduce((acc, s) => Money.add(acc, s.cogs), 0);
    const grossProfit = Money.sub(totalRevenue, totalCogs);
    const totalExpenses = periodExpenses.reduce((acc, e) => Money.add(acc, e.amount), 0);
    const netProfit = Money.sub(grossProfit, totalExpenses);
    const netMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    const totalPurchaseVal = periodPurchases.reduce((acc, p) => Money.add(acc, p.totalCost), 0);

    const activeStock = state.inventory.filter(
      (i) => i.status === "AVAILABLE" || i.status === "REPAIR"
    );
    const inventoryAssetVal = activeStock.reduce(
      (acc, i) => Money.add(acc, Store.itemTotalCost(i)),
      0
    );

    const pcAvailable = state.inventory.filter(
      (i) => (i.category === "PC" || i.category === "LAPTOP") && i.status === "AVAILABLE"
    ).length;
    const compAvailable = state.inventory.filter(
      (i) => (i.category === "COMPONENT" || i.category === "ACCESSORY") && i.status === "AVAILABLE"
    ).length;
    const underRepair = state.inventory.filter((i) => i.status === "REPAIR").length;
    const soldCount = state.inventory.filter((i) => i.status === "SOLD").length;

    const maxBar = Math.max(totalRevenue, totalCogs, Math.abs(netProfit), totalExpenses, 1);
    const barH = (v) => Math.max(4, Math.round((Math.abs(v) / maxBar) * 140));

    const isEmptyAll = state.inventory.length === 0 && state.sales.length === 0;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">แดชบอร์ดภาพรวมธุรกิจ</h1>
          <p class="page-subtitle">สรุปยอดขาย ต้นทุนจริง กำไรสุทธิ และมูลค่าสต็อกคงเหลือ (THB)</p>
        </div>
        <div class="btn-group">
          ${[
            ["today", "วันนี้"],
            ["week", "7 วัน"],
            ["month", "เดือนนี้"],
            ["year", "ปีนี้"],
            ["all", "ทั้งหมด"],
          ]
            .map(
              ([k, lbl]) =>
                `<button class="tab-btn ${dashboardRange === k ? "active" : ""}" data-range="${k}">${lbl}</button>`
            )
            .join("")}
        </div>
      </div>

      ${
        isEmptyAll
          ? `<div class="card" style="border-color: var(--primary); background: var(--primary-soft);">
              <div class="card-header" style="margin-bottom: 6px;">
                <div>
                  <h3 class="card-title">ยินดีต้อนรับสู่ PC TRADE MANAGER 👋</h3>
                  <p class="card-desc" style="color: var(--text);">เริ่มต้นด้วยการกด <strong>+ รับซื้อสินค้า</strong> ด้านบน หรือลองกดโหลดข้อมูลตัวอย่างเพื่อดูการทำงานของระบบได้ทันที</p>
                </div>
                <button class="btn btn-primary btn-sm" id="dashLoadSampleBtn">โหลดข้อมูลตัวอย่าง</button>
              </div>
            </div>`
          : ""
      }

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">รายได้รวม (Revenue)</div>
          <div class="kpi-value">${fmt(totalRevenue)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">ต้นทุนขาย (COGS)</div>
          <div class="kpi-value">${fmt(totalCogs)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">กำไรขั้นต้น (Gross Profit)</div>
          <div class="kpi-value ${grossProfit >= 0 ? "positive" : "negative"}">${fmt(grossProfit)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">ค่าใช้จ่ายดำเนินงาน (OpEx)</div>
          <div class="kpi-value">${fmt(totalExpenses)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">กำไรสุทธิ (Net Profit)</div>
          <div class="kpi-value ${netProfit >= 0 ? "positive" : "negative"}">${fmt(netProfit)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">อัตรากำไรสุทธิ (Net Margin)</div>
          <div class="kpi-value">${Money.formatPercent(netMargin)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">มูลค่ารับซื้อช่วงนี้</div>
          <div class="kpi-value">${fmt(totalPurchaseVal)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">มูลค่าสต็อกคงเหลือ (Inventory Asset)</div>
          <div class="kpi-value">${fmt(inventoryAssetVal)}</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">สรุปโครงสร้างกำไรช่วงเวลานี้</h3>
              <p class="card-desc">เปรียบเทียบ รายได้ • ต้นทุนขาย • ค่าใช้จ่าย • กำไรสุทธิ</p>
            </div>
          </div>
          <div class="bar-chart">
            <div class="bar-col">
              <div class="bar-val">${fmt(totalRevenue)}</div>
              <div class="bar-fill" style="height:${barH(totalRevenue)}px; background:var(--primary);"></div>
              <div class="bar-lbl">รายได้</div>
            </div>
            <div class="bar-col">
              <div class="bar-val">${fmt(totalCogs)}</div>
              <div class="bar-fill" style="height:${barH(totalCogs)}px; background:#64748b;"></div>
              <div class="bar-lbl">ต้นทุนขาย</div>
            </div>
            <div class="bar-col">
              <div class="bar-val">${fmt(totalExpenses)}</div>
              <div class="bar-fill" style="height:${barH(totalExpenses)}px; background:var(--warning);"></div>
              <div class="bar-lbl">ค่าใช้จ่าย</div>
            </div>
            <div class="bar-col">
              <div class="bar-val">${fmt(netProfit)}</div>
              <div class="bar-fill" style="height:${barH(netProfit)}px; background:${netProfit >= 0 ? "var(--success)" : "var(--danger)"};"></div>
              <div class="bar-lbl">กำไรสุทธิ</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">สถานะคลังสินค้าปัจจุบัน</h3>
              <p class="card-desc">แยกประเภทสินค้าพร้อมขาย กำลังซ่อม และขายแล้ว</p>
            </div>
          </div>
          <div class="kpi-grid" style="grid-template-columns: repeat(2, 1fr); margin-bottom: 0;">
            <div class="kpi-card">
              <div class="kpi-label">คอมพิวเตอร์ / โน้ตบุ๊ก พร้อมขาย</div>
              <div class="kpi-value">${pcAvailable} เครื่อง</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">อะไหล่ / อุปกรณ์ พร้อมขาย</div>
              <div class="kpi-value">${compAvailable} ชิ้น</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">กำลังซ่อม / อัปเกรด</div>
              <div class="kpi-value">${underRepair} รายการ</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">ขายออกไปแล้วสะสม</div>
              <div class="kpi-value positive">${soldCount} รายการ</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">รายการขายล่าสุด</h3>
        </div>
        ${
          completedSales.length === 0
            ? `<div class="empty-state">ยังไม่มีรายการขายในช่วงเวลานี้</div>`
            : `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>วันที่</th>
                      <th>สินค้า</th>
                      <th>ลูกค้า</th>
                      <th class="num">ราคาขายสุทธิ</th>
                      <th class="num">ต้นทุน (COGS)</th>
                      <th class="num">กำไรขั้นต้น</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${completedSales
                      .slice(0, 6)
                      .map(
                        (s) => `
                      <tr>
                        <td>${esc(s.date)}</td>
                        <td><strong>${esc(s.itemName)}</strong></td>
                        <td>${esc(s.customer)}</td>
                        <td class="num">${fmt(s.netRevenue)}</td>
                        <td class="num">${fmt(s.cogs)}</td>
                        <td class="num" style="color:${s.grossProfit >= 0 ? "var(--success)" : "var(--danger)"}; font-weight:700;">
                          ${fmt(s.grossProfit)} (${Money.formatPercent(s.grossMarginPercent)})
                        </td>
                      </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;
  }

  function bindDashboard() {
    document.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dashboardRange = btn.dataset.range;
        render();
      });
    });
    const sampleBtn = document.getElementById("dashLoadSampleBtn");
    if (sampleBtn) {
      sampleBtn.addEventListener("click", () => {
        Store.loadSampleData();
        toast("โหลดข้อมูลตัวอย่างเรียบร้อยแล้ว");
        render();
      });
    }
  }

  // =========================================================================
  // 2. INVENTORY
  // =========================================================================
  function renderInventory(state) {
    const q = inventorySearch.trim().toLowerCase();
    const filtered = state.inventory.filter((item) => {
      if (inventoryTab === "PC" && item.category !== "PC") return false;
      if (inventoryTab === "LAPTOP" && item.category !== "LAPTOP") return false;
      if (inventoryTab === "COMPONENT" && item.category !== "COMPONENT") return false;
      if (inventoryTab === "ACCESSORY" && item.category !== "ACCESSORY") return false;
      if (inventoryTab === "REPAIR" && item.status !== "REPAIR") return false;
      if (inventoryTab === "SOLD" && item.status !== "SOLD") return false;
      if (
        inventoryTab === "ALL" &&
        (item.status === "CONSUMED" || item.status === "DISASSEMBLED")
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.id} ${item.name} ${item.specs} ${item.serial} ${item.supplier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">คลังสินค้าทั้งหมด (${filtered.length})</h1>
          <p class="page-subtitle">ติดตามต้นทุนจริงต่อชิ้น (ราคาซื้อ + ค่าขนส่ง + ซ่อม/อัปเกรด) และสถานะปัจจุบัน</p>
        </div>
        <button class="btn btn-primary" id="invAddBtn">+ รับซื้อสินค้าใหม่</button>
      </div>

      <div class="card">
        <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div class="tabs" style="margin-bottom:0;">
            ${[
              ["ALL", "คลังหลัก"],
              ["PC", "คอมพิวเตอร์ PC"],
              ["LAPTOP", "โน้ตบุ๊ก"],
              ["COMPONENT", "อะไหล่"],
              ["ACCESSORY", "อุปกรณ์เสริม"],
              ["REPAIR", "กำลังซ่อม"],
              ["SOLD", "ขายแล้ว"],
            ]
              .map(
                ([k, lbl]) =>
                  `<button class="tab-btn ${inventoryTab === k ? "active" : ""}" data-invtab="${k}">${lbl}</button>`
              )
              .join("")}
          </div>
          <div class="field" style="min-width:240px;">
            <input id="invSearchInput" type="search" placeholder="ค้นหาชื่อสินค้า, สเปก, Serial..." value="${esc(inventorySearch)}" />
          </div>
        </div>

        ${
          filtered.length === 0
            ? `<div class="empty-state">ไม่พบรายการสินค้าในหมวดนี้</div>`
            : `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>รหัส / วันที่ซื้อ</th>
                      <th>สินค้า &amp; สเปก</th>
                      <th>สภาพ</th>
                      <th>สถานะ</th>
                      <th class="num">ต้นทุนรวม</th>
                      <th class="num">ราคาตั้งขาย</th>
                      <th>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map((item) => {
                        const total = Store.itemTotalCost(item);
                        const [stLbl, stCls] = STATUS_LABELS[item.status] || [item.status, "badge-muted"];
                        return `
                          <tr>
                            <td>
                              <div style="font-family:monospace; font-size:11px;">${esc(item.id)}</div>
                              <div style="font-size:11px; color:var(--text-muted);">${esc(item.purchaseDate)}</div>
                            </td>
                            <td>
                              <strong>${esc(item.name)}</strong>
                              <div style="font-size:12px; color:var(--text-muted);">${esc(item.specs || CATEGORY_LABELS[item.category] || "")}</div>
                              ${item.serial ? `<div style="font-size:11px; color:var(--text-muted);">SN: ${esc(item.serial)}</div>` : ""}
                            </td>
                            <td>${esc(item.condition)}</td>
                            <td><span class="badge ${stCls}">${stLbl}</span></td>
                            <td class="num">
                              <strong>${fmt(total)}</strong>
                              ${
                                item.repairCost || item.upgradeCost || item.allocatedExtraCost
                                  ? `<div style="font-size:11px; color:var(--text-muted);">ซื้อ ${fmt(item.purchaseCost)} + เพิ่ม ${fmt(Money.sub(total, item.purchaseCost))}</div>`
                                  : ""
                              }
                            </td>
                            <td class="num">${item.expectedSellPrice > 0 ? fmt(item.expectedSellPrice) : "—"}</td>
                            <td>
                              <div class="btn-group">
                                <button class="btn btn-sm" data-detail="${item.id}">ดูรายละเอียด</button>
                                ${
                                  item.status === "AVAILABLE"
                                    ? `<button class="btn btn-sm btn-success" data-quicksell="${item.id}">ขาย</button>`
                                    : ""
                                }
                                ${
                                  item.status === "AVAILABLE" || item.status === "REPAIR"
                                    ? `<button class="btn btn-sm" data-togglerepair="${item.id}">${item.status === "REPAIR" ? "ซ่อมเสร็จ" : "ส่งซ่อม"}</button>`
                                    : ""
                                }
                              </div>
                            </td>
                          </tr>`;
                      })
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;
  }

  function bindInventory() {
    document.getElementById("invAddBtn")?.addEventListener("click", () => navigate("purchases"));
    document.querySelectorAll("[data-invtab]").forEach((b) => {
      b.addEventListener("click", () => {
        inventoryTab = b.dataset.invtab;
        render();
      });
    });
    const searchEl = document.getElementById("invSearchInput");
    if (searchEl) {
      searchEl.addEventListener("input", (e) => {
        inventorySearch = e.target.value;
        render();
        const next = document.getElementById("invSearchInput");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }
    document.querySelectorAll("[data-togglerepair]").forEach((b) => {
      b.addEventListener("click", () => {
        Store.toggleRepairStatus(b.dataset.togglerepair);
        toast("อัปเดตสถานะสินค้าแล้ว");
        render();
      });
    });
    document.querySelectorAll("[data-quicksell]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.dataset.quicksell;
        navigate("sales");
        const sel = document.getElementById("saleItemId");
        if (sel) {
          sel.value = id;
          sel.dispatchEvent(new Event("change"));
        }
      });
    });
    document.querySelectorAll("[data-detail]").forEach((b) => {
      b.addEventListener("click", () => {
        const state = Store.getState();
        const item = state.inventory.find((i) => i.id === b.dataset.detail);
        if (!item) return;
        const movs = state.movements.filter((m) => m.itemId === item.id);
        openModal(`
          <div class="card-header">
            <div>
              <h3 class="card-title">${esc(item.name)}</h3>
              <p class="card-desc">${esc(item.id)} • ${esc(CATEGORY_LABELS[item.category] || item.category)}</p>
            </div>
            <button class="btn btn-sm" id="closeModalBtn">ปิด</button>
          </div>
          <div class="grid-2" style="margin-bottom:14px;">
            <div><strong>สเปก:</strong> ${esc(item.specs || "—")}</div>
            <div><strong>Serial:</strong> ${esc(item.serial || "—")}</div>
            <div><strong>แหล่งรับซื้อ:</strong> ${esc(item.supplier || "—")}</div>
            <div><strong>ประกัน:</strong> ${esc(item.warranty || "—")}</div>
          </div>
          <div class="card" style="background:var(--surface-2); margin-bottom:14px;">
            <div style="display:grid; grid-template-columns:1fr auto; gap:6px; font-size:13px;">
              <span>ราคาซื้อตั้งต้น:</span><strong>${fmt(item.purchaseCost)}</strong>
              <span>ค่าขนส่ง/ค่าใช้จ่ายรับซื้อ:</span><strong>${fmt(item.allocatedExtraCost)}</strong>
              <span>ค่าซ่อมสะสม:</span><strong>${fmt(item.repairCost)}</strong>
              <span>ค่าอัปเกรดสะสม:</span><strong>${fmt(item.upgradeCost)}</strong>
              <span style="border-top:1px solid var(--border); padding-top:6px;"><strong>ต้นทุนรวมสุทธิ:</strong></span>
              <strong style="border-top:1px solid var(--border); padding-top:6px; color:var(--primary);">${fmt(Store.itemTotalCost(item))}</strong>
            </div>
          </div>
          <h4 style="margin:0 0 8px;">ประวัติเคลื่อนไหว (${movs.length})</h4>
          <div class="table-wrap">
            <table>
              <thead><tr><th>ประเภท</th><th>รายละเอียด</th><th class="num">มูลค่า</th></tr></thead>
              <tbody>
                ${movs
                  .map(
                    (m) => `
                  <tr>
                    <td><span class="badge badge-muted">${esc(m.type)}</span></td>
                    <td>${esc(m.note)}</td>
                    <td class="num">${fmt(m.unitCost)}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        `);
        document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
      });
    });
  }

  // =========================================================================
  // 3. PURCHASES
  // =========================================================================
  function renderPurchases(state) {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">รับซื้อสินค้าเข้าคลัง</h1>
          <p class="page-subtitle">บันทึกการซื้อคอมพิวเตอร์หรืออะไหล่ พร้อมค่าขนส่ง/ค่าใช้จ่ายเพิ่ม เพื่อคำนวณต้นทุนรวมอัตโนมัติ</p>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">บันทึกรายการรับซื้อใหม่</h3>
        <form id="purchaseForm" class="form-grid">
          <div class="field">
            <label>ประเภทสินค้า *</label>
            <select name="category" required>
              <option value="PC">คอมพิวเตอร์ตั้งโต๊ะ (Complete PC)</option>
              <option value="LAPTOP">โน้ตบุ๊ก (Laptop)</option>
              <option value="COMPONENT">อะไหล่แยกชิ้น (Component)</option>
              <option value="ACCESSORY">อุปกรณ์เสริม (Accessory)</option>
            </select>
          </div>
          <div class="field">
            <label>ชื่อสินค้า / รุ่น *</label>
            <input name="name" required placeholder="เช่น Gaming PC R5 5600 + RTX 3060 หรือ RTX 3060 12GB" />
          </div>
          <div class="field">
            <label>วันที่รับซื้อ</label>
            <input name="date" type="date" value="${Store.todayYMD()}" />
          </div>
          <div class="field">
            <label>ผู้ขาย / แหล่งที่รับซื้อ</label>
            <input name="supplier" placeholder="เช่น บ้านลูกค้า / Facebook / ร้าน A" />
          </div>
          <div class="field">
            <label>ราคาซื้อ (บาท) *</label>
            <input name="purchaseCost" type="number" step="0.01" min="0" required placeholder="15000" />
          </div>
          <div class="field">
            <label>ค่าขนส่ง / ค่าน้ำมัน / ค่าธรรมเนียม (บาท)</label>
            <input name="extraCost" type="number" step="0.01" min="0" value="0" />
          </div>
          <div class="field">
            <label>ราคาคาดว่าจะขาย (บาท)</label>
            <input name="expectedSellPrice" type="number" step="0.01" min="0" value="0" />
          </div>
          <div class="field">
            <label>วิธีชำระเงิน</label>
            <select name="paymentMethod">
              <option value="โอนเงิน">โอนเงิน / PromptPay</option>
              <option value="เงินสด">เงินสด</option>
              <option value="บัตรเครดิต">บัตรเครดิต</option>
            </select>
          </div>
          <div class="field">
            <label>สภาพสินค้า</label>
            <input name="condition" value="มือสองสภาพดี" />
          </div>
          <div class="field">
            <label>Serial Number (ถ้ามี)</label>
            <input name="serial" placeholder="SN-XXXX" />
          </div>
          <div class="field">
            <label>การรับประกัน</label>
            <input name="warranty" placeholder="เช่น ประกันศูนย์เหลือ 1 ปี / หมดประกัน" />
          </div>
          <div class="field field-full">
            <label>สเปกโดยละเอียด / หมายเหตุ</label>
            <input name="specs" placeholder="เช่น CPU / GPU / MB / RAM / SSD / PSU / Case" />
          </div>
          <div class="field-full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกรับซื้อและเพิ่มเข้าคลัง</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">ประวัติการรับซื้อ (${state.purchases.length})</h3>
        ${
          state.purchases.length === 0
            ? `<div class="empty-state">ยังไม่มีประวัติการรับซื้อ</div>`
            : `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>วันที่</th>
                      <th>รหัส</th>
                      <th>สินค้า</th>
                      <th>แหล่งรับซื้อ</th>
                      <th class="num">ราคาซื้อ</th>
                      <th class="num">ค่าใช้จ่ายเพิ่ม</th>
                      <th class="num">ต้นทุนรวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${state.purchases
                      .map(
                        (p) => `
                      <tr>
                        <td>${esc(p.date)}</td>
                        <td style="font-family:monospace; font-size:11px;">${esc(p.id)}</td>
                        <td><strong>${esc(p.itemName)}</strong></td>
                        <td>${esc(p.supplier)}</td>
                        <td class="num">${fmt(p.purchaseCost)}</td>
                        <td class="num">${fmt(p.extraCost)}</td>
                        <td class="num"><strong>${fmt(p.totalCost)}</strong></td>
                      </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;
  }

  function bindPurchases() {
    document.getElementById("purchaseForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        Store.recordPurchase({
          category: fd.get("category"),
          name: fd.get("name"),
          date: fd.get("date"),
          supplier: fd.get("supplier"),
          purchaseCost: fd.get("purchaseCost"),
          extraCost: fd.get("extraCost"),
          expectedSellPrice: fd.get("expectedSellPrice"),
          paymentMethod: fd.get("paymentMethod"),
          condition: fd.get("condition"),
          serial: fd.get("serial"),
          warranty: fd.get("warranty"),
          specs: fd.get("specs"),
        });
        toast("บันทึกรับซื้อและเพิ่มเข้าคลังสินค้าเรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // =========================================================================
  // 4. ASSEMBLY & DISASSEMBLY
  // =========================================================================
  function renderAssembly(state) {
    const availParts = state.inventory.filter(
      (i) => i.status === "AVAILABLE" && (i.category === "COMPONENT" || i.category === "ACCESSORY")
    );
    const availPCs = state.inventory.filter(
      (i) => i.status === "AVAILABLE" && (i.category === "PC" || i.category === "LAPTOP")
    );

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">ประกอบ &amp; แยกชิ้นส่วนคอมพิวเตอร์</h1>
          <p class="page-subtitle">ตัดสต็อกและรวมต้นทุน/กระจายต้นทุน 100% โดยไม่นับสต็อกซ้ำซ้อน</p>
        </div>
      </div>

      <div class="grid-2">
        <!-- Assembly -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">1. ประกอบ PC จากอะไหล่ในคลัง (Assembly)</h3>
              <p class="card-desc">เลือกอะไหล่ที่มีอยู่ ระบบจะตัดสต็อกอะไหล่และสร้างเป็น PC 1 เครื่อง</p>
            </div>
          </div>
          <form id="assemblyForm" class="form-grid">
            <div class="field field-full">
              <label>ชื่อเครื่อง PC ที่ประกอบเสร็จ *</label>
              <input name="pcName" required placeholder="เช่น Custom Gaming PC R5 5600 + RTX 3060 Ti" />
            </div>
            <div class="field">
              <label>ค่าแรง / ค่าใช้จ่ายประกอบเพิ่ม (บาท)</label>
              <input name="laborCost" id="asmLabor" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field">
              <label>ราคาตั้งขายคาดหวัง (บาท)</label>
              <input name="expectedSellPrice" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field field-full">
              <label>เลือกอะไหล่ในคลัง (${availParts.length} ชิ้นพร้อมใช้)</label>
              ${
                availParts.length === 0
                  ? `<div class="empty-state" style="padding:14px;">ไม่มีอะไหล่พร้อมใช้ในคลัง — กรุณารับซื้ออะไหล่ก่อน</div>`
                  : `<div style="max-height:220px; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:8px;">
                      ${availParts
                        .map(
                          (p) => `
                        <label style="display:flex; justify-content:space-between; align-items:center; padding:6px; border-bottom:1px solid var(--border); cursor:pointer;">
                          <span>
                            <input type="checkbox" class="asm-part-cb" value="${p.id}" data-cost="${Store.itemTotalCost(p)}" />
                            <strong>${esc(p.name)}</strong>
                          </span>
                          <span style="font-weight:600;">${fmt(Store.itemTotalCost(p))}</span>
                        </label>`
                        )
                        .join("")}
                    </div>`
              }
            </div>
            <div class="field-full" style="display:flex; justify-content:space-between; align-items:center;">
              <div>ต้นทุนรวมเครื่องใหม่: <strong id="asmTotalPreview" style="color:var(--primary);">฿0.00</strong></div>
              <button type="submit" class="btn btn-primary" ${availParts.length === 0 ? "disabled" : ""}>ยืนยันประกอบ PC</button>
            </div>
          </form>
        </div>

        <!-- Disassembly -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">2. แยกชิ้นส่วน PC ออกขายแยก (Disassembly)</h3>
              <p class="card-desc">ตัดเครื่องเดิมออกจากสต็อก และกระจายต้นทุน 100% ไปยังอะไหล่ที่แยกออกมา</p>
            </div>
          </div>
          <form id="disassemblyForm" class="form-grid">
            <div class="field field-full">
              <label>เลือกเครื่อง PC ที่ต้องการแยกชิ้นส่วน *</label>
              <select name="pcId" id="disPcSelect" required>
                <option value="">-- เลือกเครื่องคอมพิวเตอร์ --</option>
                ${availPCs
                  .map(
                    (pc) =>
                      `<option value="${pc.id}" data-cost="${Store.itemTotalCost(pc)}">${esc(pc.name)} (ต้นทุน ${fmt(Store.itemTotalCost(pc))})</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="field">
              <label>วิธีแบ่งต้นทุน</label>
              <select name="allocationMethod" id="disMethod">
                <option value="proportional">ตามสัดส่วนราคาประเมินตลาด (แนะนำ)</option>
                <option value="equal">หารเท่ากันทุกชิ้น</option>
              </select>
            </div>
            <div class="field">
              <label>มูลค่าสูญเสีย/ซากที่ขายไม่ได้ (บาท)</label>
              <input name="scrapLoss" id="disLoss" type="number" step="0.01" min="0" value="0" />
            </div>

            <div class="field field-full">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <label>รายการอะไหล่ที่แยกได้</label>
                <button type="button" class="btn btn-sm" id="addDisPartRow">+ เพิ่มชิ้นส่วน</button>
              </div>
              <div id="disPartsContainer"></div>
            </div>

            <div class="field-full" style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary" ${availPCs.length === 0 ? "disabled" : ""}>ยืนยันแยกชิ้นส่วน</button>
            </div>
          </form>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px;">ประวัติการประกอบ (${state.assemblies.length})</h3>
          ${
            state.assemblies.length === 0
              ? `<div class="empty-state">ยังไม่มีประวัติการประกอบ</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>วันที่</th><th>PC ที่ได้</th><th class="num">ต้นทุนรวม</th></tr></thead>
                  <tbody>${state.assemblies
                    .map(
                      (a) => `<tr><td>${esc(a.date)}</td><td><strong>${esc(a.outputItemName)}</strong><div style="font-size:11px;color:var(--text-muted);">${a.componentNames.length} ชิ้นส่วน</div></td><td class="num">${fmt(a.totalCost)}</td></tr>`
                    )
                    .join("")}</tbody>
                </table></div>`
          }
        </div>
        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px;">ประวัติการแยกชิ้นส่วน (${state.disassemblies.length})</h3>
          ${
            state.disassemblies.length === 0
              ? `<div class="empty-state">ยังไม่มีประวัติการแยกชิ้นส่วน</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>วันที่</th><th>เครื่องต้นทาง</th><th class="num">ต้นทุนที่กระจาย</th></tr></thead>
                  <tbody>${state.disassemblies
                    .map(
                      (d) => `<tr><td>${esc(d.date)}</td><td><strong>${esc(d.sourcePcName)}</strong><div style="font-size:11px;color:var(--text-muted);">แยกได้ ${d.outputItems.length} ชิ้น</div></td><td class="num">${fmt(d.recoverableCost)}</td></tr>`
                    )
                    .join("")}</tbody>
                </table></div>`
          }
        </div>
      </div>
    `;
  }

  function bindAssembly() {
    const updateAsmTotal = () => {
      let sum = Number(document.getElementById("asmLabor")?.value || 0);
      document.querySelectorAll(".asm-part-cb:checked").forEach((cb) => {
        sum = Money.add(sum, cb.dataset.cost);
      });
      const el = document.getElementById("asmTotalPreview");
      if (el) el.textContent = fmt(sum);
    };

    document.querySelectorAll(".asm-part-cb").forEach((cb) => cb.addEventListener("change", updateAsmTotal));
    document.getElementById("asmLabor")?.addEventListener("input", updateAsmTotal);

    document.getElementById("assemblyForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const ids = Array.from(document.querySelectorAll(".asm-part-cb:checked")).map((c) => c.value);
      try {
        Store.recordAssembly({
          pcName: fd.get("pcName"),
          laborCost: fd.get("laborCost"),
          expectedSellPrice: fd.get("expectedSellPrice"),
          componentIds: ids,
        });
        toast("ประกอบ PC และอัปเดตคลังสินค้าเรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    // Disassembly dynamic rows
    const container = document.getElementById("disPartsContainer");
    const addPartRow = (nameVal = "", estVal = "") => {
      const row = document.createElement("div");
      row.className = "part-row";
      row.innerHTML = `
        <input type="text" class="dis-part-name" placeholder="ชื่อชิ้นส่วน เช่น RTX 3060 12GB" value="${esc(nameVal)}" required />
        <input type="number" class="dis-part-est" placeholder="ราคาตลาดประเมิน" step="0.01" min="0" value="${esc(estVal)}" />
        <input type="text" class="dis-part-cond" placeholder="สภาพ" value="มือสองสภาพดี" />
        <button type="button" class="btn btn-sm btn-danger remove-part-btn">✕</button>
      `;
      row.querySelector(".remove-part-btn").addEventListener("click", () => row.remove());
      container.appendChild(row);
    };

    if (container) {
      addPartRow("CPU", "3500");
      addPartRow("GPU (การ์ดจอ)", "7000");
      addPartRow("Mainboard + RAM + SSD", "4500");
    }
    document.getElementById("addDisPartRow")?.addEventListener("click", () => addPartRow());

    document.getElementById("disassemblyForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const parts = Array.from(document.querySelectorAll("#disPartsContainer .part-row"))
        .map((row) => ({
          name: row.querySelector(".dis-part-name").value.trim(),
          estimatedValue: Number(row.querySelector(".dis-part-est").value || 0),
          condition: row.querySelector(".dis-part-cond").value.trim(),
        }))
        .filter((p) => p.name.length > 0);

      try {
        Store.recordDisassembly({
          pcId: fd.get("pcId"),
          allocationMethod: fd.get("allocationMethod"),
          scrapLoss: fd.get("scrapLoss"),
          extractedParts: parts,
        });
        toast("แยกชิ้นส่วนและจัดสรรต้นทุน 100% เรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // =========================================================================
  // 5. REPAIRS & UPGRADES
  // =========================================================================
  function renderRepairs(state) {
    const eligible = state.inventory.filter(
      (i) => i.status === "AVAILABLE" || i.status === "REPAIR"
    );

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">ซ่อมและอัปเกรดสินค้าในคลัง</h1>
          <p class="page-subtitle">ค่าซ่อมและค่าอัปเกรดจะถูกบวกเข้าต้นทุนสินค้าอัตโนมัติ (ไม่นับซ้ำกับค่าใช้จ่ายดำเนินงาน)</p>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">บันทึกค่าซ่อม / อัปเกรด</h3>
        <form id="repairForm" class="form-grid">
          <div class="field">
            <label>เลือกสินค้า *</label>
            <select name="itemId" required>
              <option value="">-- เลือกสินค้าในคลัง --</option>
              ${eligible
                .map(
                  (i) =>
                    `<option value="${i.id}">${esc(i.name)} (ต้นทุนปัจจุบัน ${fmt(Store.itemTotalCost(i))})</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="field">
            <label>ประเภท</label>
            <select name="kind">
              <option value="REPAIR">งานซ่อม / ทำความสะอาด (Repair)</option>
              <option value="UPGRADE">อัปเกรดเพิ่มสเปก (Upgrade)</option>
            </select>
          </div>
          <div class="field">
            <label>ค่าใช้จ่าย (บาท) *</label>
            <input name="cost" type="number" step="0.01" min="0" required placeholder="500" />
          </div>
          <div class="field">
            <label>วันที่</label>
            <input name="date" type="date" value="${Store.todayYMD()}" />
          </div>
          <div class="field field-full">
            <label>รายละเอียดการซ่อม / อัปเกรด *</label>
            <input name="description" required placeholder="เช่น เปลี่ยนซิลิโคน + เพิ่ม RAM 16GB" />
          </div>
          <div class="field-full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" ${eligible.length === 0 ? "disabled" : ""}>บันทึกและอัปเดตต้นทุน</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">ประวัติการซ่อม / อัปเกรด (${state.repairs.length})</h3>
        ${
          state.repairs.length === 0
            ? `<div class="empty-state">ยังไม่มีประวัติการซ่อมหรืออัปเกรด</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>วันที่</th><th>สินค้า</th><th>ประเภท</th><th>รายละเอียด</th><th class="num">ค่าใช้จ่าย</th><th class="num">ต้นทุนใหม่</th></tr></thead>
                <tbody>
                  ${state.repairs
                    .map(
                      (r) => `
                    <tr>
                      <td>${esc(r.date)}</td>
                      <td><strong>${esc(r.itemName)}</strong></td>
                      <td><span class="badge ${r.kind === "UPGRADE" ? "badge-sold" : "badge-repair"}">${r.kind === "UPGRADE" ? "อัปเกรด" : "ซ่อม"}</span></td>
                      <td>${esc(r.description)}</td>
                      <td class="num">${fmt(r.cost)}</td>
                      <td class="num"><strong>${fmt(r.newTotalCost)}</strong></td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  function bindRepairs() {
    document.getElementById("repairForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        Store.recordRepairOrUpgrade({
          itemId: fd.get("itemId"),
          kind: fd.get("kind"),
          cost: fd.get("cost"),
          date: fd.get("date"),
          description: fd.get("description"),
        });
        toast("บันทึกค่าซ่อม/อัปเกรดและอัปเดตต้นทุนเรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // =========================================================================
  // 6. SALES
  // =========================================================================
  function renderSales(state) {
    const avail = state.inventory.filter((i) => i.status === "AVAILABLE");

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">การขายและคำนวณกำไรจริง</h1>
          <p class="page-subtitle">ตัดสต็อกและคำนวณกำไรขั้นต้นจากต้นทุนจริงต่อชิ้นทันที (ห้ามลบประวัติ ใช้การยกเลิก/รับคืนแทน)</p>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">บันทึกการขายใหม่</h3>
        <form id="saleForm" class="form-grid">
          <div class="field field-full">
            <label>เลือกสินค้าที่ต้องการขาย *</label>
            <select name="itemId" id="saleItemId" required>
              <option value="">-- เลือกสินค้าพร้อมขาย (${avail.length} รายการ) --</option>
              ${avail
                .map(
                  (i) =>
                    `<option value="${i.id}" data-cost="${Store.itemTotalCost(i)}" data-exp="${i.expectedSellPrice || 0}">${esc(i.name)} — ต้นทุน ${fmt(Store.itemTotalCost(i))}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="field">
            <label>ชื่อลูกค้า</label>
            <input name="customer" placeholder="เช่น คุณสมชาย / ลูกค้าหน้าร้าน" />
          </div>
          <div class="field">
            <label>วันที่ขาย</label>
            <input name="date" type="date" value="${Store.todayYMD()}" />
          </div>
          <div class="field">
            <label>ราคาขาย (บาท) *</label>
            <input name="sellingPrice" id="salePrice" type="number" step="0.01" min="0" required />
          </div>
          <div class="field">
            <label>ส่วนลด (บาท)</label>
            <input name="discount" id="saleDiscount" type="number" step="0.01" min="0" value="0" />
          </div>
          <div class="field">
            <label>ค่าส่ง / ค่าธรรมเนียมแพลตฟอร์ม (บาท)</label>
            <input name="sellFees" id="saleFees" type="number" step="0.01" min="0" value="0" />
          </div>
          <div class="field">
            <label>ช่องทางรับเงิน</label>
            <select name="paymentMethod">
              <option value="โอนเงิน">โอนเงิน / PromptPay</option>
              <option value="เงินสด">เงินสด</option>
              <option value="เก็บเงินปลายทาง">เก็บเงินปลายทาง (COD)</option>
            </select>
          </div>
          <div class="field">
            <label>ประกันที่ให้ลูกค้า</label>
            <input name="warranty" placeholder="เช่น ประกันร้าน 30 วัน" />
          </div>
          <div class="field field-full">
            <div id="saleProfitPreview" class="decision-box" style="display:flex; flex-wrap:wrap; gap:18px; justify-content:space-between;">
              <span>ต้นทุนสินค้า (COGS): <strong id="prevCogs">฿0.00</strong></span>
              <span>รายรับสุทธิ: <strong id="prevNet">฿0.00</strong></span>
              <span>กำไรขั้นต้น: <strong id="prevProfit">฿0.00</strong> (<span id="prevMargin">0.00%</span>)</span>
            </div>
          </div>
          <div class="field-full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-success" ${avail.length === 0 ? "disabled" : ""}>ยืนยันการขาย</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">ประวัติการขายทั้งหมด (${state.sales.length})</h3>
        ${
          state.sales.length === 0
            ? `<div class="empty-state">ยังไม่มีรายการขาย</div>`
            : `<div class="table-wrap"><table>
                <thead>
                  <tr>
                    <th>วันที่</th>
                    <th>สินค้า</th>
                    <th>ลูกค้า</th>
                    <th>สถานะ</th>
                    <th class="num">รายรับสุทธิ</th>
                    <th class="num">ต้นทุน</th>
                    <th class="num">กำไรขั้นต้น</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.sales
                    .map(
                      (s) => `
                    <tr>
                      <td>${esc(s.date)}</td>
                      <td><strong>${esc(s.itemName)}</strong></td>
                      <td>${esc(s.customer)}</td>
                      <td><span class="badge ${s.status === "COMPLETED" ? "badge-available" : "badge-danger"}">${s.status === "COMPLETED" ? "สำเร็จ" : "ยกเลิก/รับคืน"}</span></td>
                      <td class="num">${fmt(s.netRevenue)}</td>
                      <td class="num">${fmt(s.cogs)}</td>
                      <td class="num" style="color:${s.grossProfit >= 0 ? "var(--success)" : "var(--danger)"}; font-weight:700;">
                        ${fmt(s.grossProfit)} (${Money.formatPercent(s.grossMarginPercent)})
                      </td>
                      <td>
                        ${
                          s.status === "COMPLETED"
                            ? `<button class="btn btn-sm btn-danger" data-reversesale="${s.id}">ยกเลิก/คืนของ</button>`
                            : `<span style="font-size:11px; color:var(--text-muted);">คืนสต็อกแล้ว</span>`
                        }
                      </td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  function bindSales() {
    const sel = document.getElementById("saleItemId");
    const priceEl = document.getElementById("salePrice");
    const discEl = document.getElementById("saleDiscount");
    const feeEl = document.getElementById("saleFees");

    const updatePreview = () => {
      const opt = sel?.selectedOptions[0];
      const cost = Number(opt?.dataset.cost || 0);
      const calc = Money.calculateProfit({
        purchaseCost: cost,
        sellingPrice: Number(priceEl?.value || 0),
        discount: Number(discEl?.value || 0),
        sellFees: Number(feeEl?.value || 0),
      });
      document.getElementById("prevCogs").textContent = fmt(calc.totalCost);
      document.getElementById("prevNet").textContent = fmt(calc.netSellingPrice);
      const profEl = document.getElementById("prevProfit");
      profEl.textContent = fmt(calc.grossProfit);
      profEl.style.color = calc.grossProfit >= 0 ? "var(--success)" : "var(--danger)";
      document.getElementById("prevMargin").textContent = Money.formatPercent(calc.grossMarginPercent);
    };

    sel?.addEventListener("change", () => {
      const opt = sel.selectedOptions[0];
      if (opt && Number(opt.dataset.exp) > 0 && !priceEl.value) {
        priceEl.value = opt.dataset.exp;
      }
      updatePreview();
    });
    [priceEl, discEl, feeEl].forEach((el) => el?.addEventListener("input", updatePreview));

    document.getElementById("saleForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const sale = Store.recordSale({
          itemId: fd.get("itemId"),
          customer: fd.get("customer"),
          date: fd.get("date"),
          sellingPrice: fd.get("sellingPrice"),
          discount: fd.get("discount"),
          sellFees: fd.get("sellFees"),
          paymentMethod: fd.get("paymentMethod"),
          warranty: fd.get("warranty"),
        });
        toast(`บันทึกการขายสำเร็จ! กำไรขั้นต้น ${fmt(sale.grossProfit)}`);
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    document.querySelectorAll("[data-reversesale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!confirm("ยืนยันยกเลิกรายการขายนี้และนำสินค้ากลับเข้าคลังพร้อมขาย?")) return;
        try {
          Store.reverseSale(btn.dataset.reversesale);
          toast("ยกเลิกรายการขายและคืนสินค้าเข้าคลังเรียบร้อยแล้ว");
          render();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
  }

  // =========================================================================
  // 7. OPERATING EXPENSES
  // =========================================================================
  function renderExpenses(state) {
    const total = state.expenses.reduce((acc, e) => Money.add(acc, e.amount), 0);
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">ค่าใช้จ่ายดำเนินงาน (OpEx)</h1>
          <p class="page-subtitle">แยกออกจากต้นทุนสินค้าอย่างชัดเจน (เช่น ค่าโฆษณา ค่าแพ็คของ ค่าเช่า ค่าน้ำไฟ) • รวมทั้งหมด ${fmt(total)}</p>
        </div>
      </div>

      <div class="card">
        <form id="expenseForm" class="form-grid">
          <div class="field">
            <label>หมวดหมู่</label>
            <select name="category">
              <option value="ค่าโฆษณา / ยิงแอด">ค่าโฆษณา / ยิงแอด</option>
              <option value="ค่ากล่อง / อุปกรณ์แพ็คของ">ค่ากล่อง / อุปกรณ์แพ็คของ</option>
              <option value="ค่าเช่า / ค่าน้ำ / ค่าไฟ">ค่าเช่า / ค่าน้ำ / ค่าไฟ</option>
              <option value="ค่าเดินทาง / ค่าน้ำมันทั่วไป">ค่าเดินทาง / ค่าน้ำมันทั่วไป</option>
              <option value="ค่าใช้จ่ายทั่วไป">ค่าใช้จ่ายทั่วไป</option>
            </select>
          </div>
          <div class="field">
            <label>รายละเอียด *</label>
            <input name="description" required placeholder="เช่น ยิงแอด Facebook ประจำสัปดาห์" />
          </div>
          <div class="field">
            <label>จำนวนเงิน (บาท) *</label>
            <input name="amount" type="number" step="0.01" min="0" required />
          </div>
          <div class="field">
            <label>วันที่</label>
            <input name="date" type="date" value="${Store.todayYMD()}" />
          </div>
          <div class="field-full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกค่าใช้จ่าย</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">รายการค่าใช้จ่าย (${state.expenses.length})</h3>
        ${
          state.expenses.length === 0
            ? `<div class="empty-state">ยังไม่มีบันทึกค่าใช้จ่าย</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>วันที่</th><th>หมวดหมู่</th><th>รายละเอียด</th><th class="num">จำนวนเงิน</th></tr></thead>
                <tbody>
                  ${state.expenses
                    .map(
                      (e) => `<tr><td>${esc(e.date)}</td><td><span class="badge badge-muted">${esc(e.category)}</span></td><td>${esc(e.description)}</td><td class="num"><strong>${fmt(e.amount)}</strong></td></tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  function bindExpenses() {
    document.getElementById("expenseForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      Store.recordExpense({
        category: fd.get("category"),
        description: fd.get("description"),
        amount: fd.get("amount"),
        date: fd.get("date"),
      });
      toast("บันทึกค่าใช้จ่ายเรียบร้อยแล้ว");
      render();
    });
  }

  // =========================================================================
  // 8. INVENTORY MOVEMENTS LEDGER
  // =========================================================================
  function renderMovements(state) {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">ประวัติเคลื่อนไหวสต็อกทั้งหมด (${state.movements.length})</h1>
          <p class="page-subtitle">ทุกการรับเข้า ขายออก ประกอบ แยกชิ้นส่วน ซ่อม และรับคืน ถูกบันทึกไว้อย่างครบถ้วน</p>
        </div>
      </div>

      <div class="card">
        ${
          state.movements.length === 0
            ? `<div class="empty-state">ยังไม่มีประวัติเคลื่อนไหวสต็อก</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>วัน-เวลา</th><th>ประเภท</th><th>สินค้า</th><th class="num">จำนวน</th><th class="num">มูลค่า/ต้นทุน</th><th>รายละเอียด</th></tr></thead>
                <tbody>
                  ${state.movements
                    .slice(0, 150)
                    .map(
                      (m) => `
                    <tr>
                      <td style="font-size:12px; white-space:nowrap;">${new Date(m.date).toLocaleString("th-TH")}</td>
                      <td><span class="badge badge-muted">${esc(m.type)}</span></td>
                      <td><strong>${esc(m.itemName)}</strong></td>
                      <td class="num" style="font-weight:700; color:${m.qtyDelta > 0 ? "var(--success)" : m.qtyDelta < 0 ? "var(--danger)" : "var(--text-muted)"};">${m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}</td>
                      <td class="num">${fmt(m.unitCost)}</td>
                      <td style="font-size:12px; color:var(--text-muted);">${esc(m.note)}</td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  // =========================================================================
  // 9. BUYING DECISION CALCULATOR
  // =========================================================================
  function renderCalculator(state) {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">เครื่องคำนวณราคาซื้อสูงสุด (Buying Calculator)</h1>
          <p class="page-subtitle">ประเมินความคุ้มค่าก่อนตัดสินใจซื้อ แสดงคำแนะนำ BUY / NEGOTIATE / AVOID ทันที</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">กรอกข้อมูลดีล</h3>
          <form id="calcForm" class="form-grid">
            <div class="field field-full">
              <label>ชื่อสินค้า / สเปก *</label>
              <input id="cName" required placeholder="เช่น PC i5-12400F + RTX 3060 12GB" />
            </div>
            <div class="field">
              <label>ราคาที่คนขายตั้งไว้ (บาท) *</label>
              <input id="cAsk" type="number" step="0.01" min="0" value="14000" />
            </div>
            <div class="field">
              <label>ราคาคาดว่าจะขายออกได้ (บาท) *</label>
              <input id="cSell" type="number" step="0.01" min="0" value="18000" />
            </div>
            <div class="field">
              <label>ค่าซ่อมประเมิน (บาท)</label>
              <input id="cRepair" type="number" step="0.01" min="0" value="500" />
            </div>
            <div class="field">
              <label>ค่าอัปเกรดประเมิน (บาท)</label>
              <input id="cUpgrade" type="number" step="0.01" min="0" value="300" />
            </div>
            <div class="field">
              <label>ค่าเดินทาง / ขนส่ง (บาท)</label>
              <input id="cTrans" type="number" step="0.01" min="0" value="200" />
            </div>
            <div class="field">
              <label>กำไรขั้นต่ำที่ต้องการ (บาท)</label>
              <input id="cTarget" type="number" step="0.01" min="0" value="2500" />
            </div>
            <div class="field-full" style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">บันทึกดีลเก็บไว้ดู (Watchlist)</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">ผลการวิเคราะห์ดีล</h3>
          <div id="calcResultArea"></div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">ดีลที่บันทึกไว้ (${state.savedDeals.length})</h3>
        ${
          state.savedDeals.length === 0
            ? `<div class="empty-state">ยังไม่มีดีลที่บันทึกไว้</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>วันที่</th><th>สินค้า</th><th class="num">ราคาตั้งขาย</th><th class="num">ราคาซื้อสูงสุด</th><th class="num">กำไรคาดหวัง</th><th>คำแนะนำ</th><th>ลบ</th></tr></thead>
                <tbody>
                  ${state.savedDeals
                    .map(
                      (d) => `
                    <tr>
                      <td>${esc(d.date)}</td>
                      <td><strong>${esc(d.name)}</strong></td>
                      <td class="num">${fmt(d.askingPrice)}</td>
                      <td class="num"><strong>${d.maxPurchasePrice != null ? fmt(d.maxPurchasePrice) : "—"}</strong></td>
                      <td class="num">${d.expectedProfit != null ? fmt(d.expectedProfit) : "—"}</td>
                      <td><span class="badge ${d.decision === "BUY" ? "badge-available" : d.decision === "NEGOTIATE" ? "badge-repair" : "badge-danger"}">${esc(d.decision)}</span></td>
                      <td><button class="btn btn-sm btn-danger" data-deldeal="${d.id}">ลบ</button></td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  function bindCalculator() {
    const readInputs = () => ({
      name: document.getElementById("cName")?.value.trim() || "",
      askingPrice: Number(document.getElementById("cAsk")?.value || 0),
      expectedSellingPrice: Number(document.getElementById("cSell")?.value || 0),
      repairCost: Number(document.getElementById("cRepair")?.value || 0),
      upgradeCost: Number(document.getElementById("cUpgrade")?.value || 0),
      transportCost: Number(document.getElementById("cTrans")?.value || 0),
      targetProfit: Number(document.getElementById("cTarget")?.value || 0),
    });

    const updateCalc = () => {
      const inp = readInputs();
      const res = Money.evaluateDeal(inp);
      const reasons = {
        BUY: "คุ้มค่า! กำไรคาดหวังถึงเป้าหมายที่ตั้งไว้ สามารถซื้อได้เลย",
        NEGOTIATE: `ยังมีกำไรแต่ต่ำกว่าเป้า แนะนำให้ต่อรองราคาลงมาไม่เกิน ${fmt(res.maxPurchasePrice)}`,
        AVOID: "ไม่คุ้มทุน! ต้นทุนรวมสูงกว่าราคาที่ขายได้ ควรหลีกเลี่ยง",
        NEED_MORE_DATA: "กรุณาระบุราคาคาดว่าจะขายออกได้ เพื่อคำนวณความคุ้มค่า",
      };
      document.getElementById("calcResultArea").innerHTML = `
        <div class="decision-box decision-${res.decision}">
          <div style="font-size:22px; font-weight:800; margin-bottom:4px;">${res.decision}</div>
          <p style="margin:0 0 14px; font-size:13px;">${reasons[res.decision]}</p>
          <div style="display:grid; grid-template-columns:1fr auto; gap:8px; font-size:13px;">
            <span>ต้นทุนลงทุนรวม (ซื้อ + ค่าใช้จ่ายเพิ่ม):</span><strong>${fmt(res.totalInvestment)}</strong>
            <span>ราคาซื้อสูงสุดที่ควรจ่าย (Max Buy Price):</span><strong style="font-size:16px;">${res.maxPurchasePrice != null ? fmt(res.maxPurchasePrice) : "—"}</strong>
            <span>กำไรคาดหวัง:</span><strong>${res.expectedProfit != null ? fmt(res.expectedProfit) : "—"}</strong>
            <span>อัตรากำไรคาดหวัง:</span><strong>${res.expectedMarginPercent != null ? Money.formatPercent(res.expectedMarginPercent) : "—"}</strong>
          </div>
        </div>
      `;
    };

    ["cAsk", "cSell", "cRepair", "cUpgrade", "cTrans", "cTarget"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateCalc);
    });
    updateCalc();

    document.getElementById("calcForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = readInputs();
      const res = Money.evaluateDeal(inp);
      Store.saveDeal({ ...inp, ...res });
      toast("บันทึกดีลลง Watchlist เรียบร้อยแล้ว");
      render();
    });

    document.querySelectorAll("[data-deldeal]").forEach((b) => {
      b.addEventListener("click", () => {
        Store.deleteDeal(b.dataset.deldeal);
        render();
      });
    });
  }

  // =========================================================================
  // 10. MARKET PRICE TRACKER
  // =========================================================================
  function renderMarket(state) {
    const q = marketSearch.trim().toLowerCase();
    const list = state.marketListings.filter(
      (m) => !q || `${m.productName} ${m.source} ${m.note}`.toLowerCase().includes(q)
    );
    const soldItems = list.filter((m) => m.priceType === "SOLD");
    const askItems = list.filter((m) => m.priceType === "ASKING");
    const avgSold = soldItems.length
      ? soldItems.reduce((a, b) => Money.add(a, b.price), 0) / soldItems.length
      : 0;
    const avgAsk = askItems.length
      ? askItems.reduce((a, b) => Money.add(a, b.price), 0) / askItems.length
      : 0;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">บันทึกราคาตลาดมือสองไทย</h1>
          <p class="page-subtitle">แยกชัดเจนระหว่าง ราคาตั้งขาย (Asking) และ ราคาปิดการขายจริง (Verified Sold)</p>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">เพิ่มข้อมูลราคาตลาด</h3>
        <form id="marketForm" class="form-grid">
          <div class="field">
            <label>ชื่อรุ่น / สเปก *</label>
            <input name="productName" required placeholder="เช่น RTX 3060 12GB หรือ Ryzen 5 5600" />
          </div>
          <div class="field">
            <label>ประเภทรายการ *</label>
            <select name="priceType">
              <option value="SOLD">ราคาขายจริง (Verified Sold)</option>
              <option value="ASKING">ราคาตั้งขาย (Asking Price)</option>
            </select>
          </div>
          <div class="field">
            <label>ราคา (บาท) *</label>
            <input name="price" type="number" step="0.01" min="0" required />
          </div>
          <div class="field">
            <label>แหล่งข้อมูล</label>
            <input name="source" value="Facebook Marketplace" />
          </div>
          <div class="field">
            <label>สภาพ / ประกัน</label>
            <input name="condition" placeholder="เช่น มือสอง มีกล่อง ประกันหมด" />
          </div>
          <div class="field">
            <label>หมายเหตุ / ลิงก์</label>
            <input name="note" placeholder="บันทึกเพิ่มเติม" />
          </div>
          <div class="field-full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกราคาตลาด</button>
          </div>
        </form>
      </div>

      <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="kpi-card">
          <div class="kpi-label">เฉลี่ยราคาขายจริง (Sold) — ${soldItems.length} รายการ</div>
          <div class="kpi-value positive">${soldItems.length ? fmt(avgSold) : "—"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">เฉลี่ยราคาตั้งขาย (Asking) — ${askItems.length} รายการ</div>
          <div class="kpi-value">${askItems.length ? fmt(avgAsk) : "—"}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">ฐานข้อมูลราคาตลาด (${list.length})</h3>
          <div class="field" style="min-width:220px;">
            <input id="mktSearch" type="search" placeholder="ค้นหารุ่นสินค้า..." value="${esc(marketSearch)}" />
          </div>
        </div>
        ${
          list.length === 0
            ? `<div class="empty-state">ยังไม่มีข้อมูลราคาตลาด</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>วันที่</th><th>รุ่นสินค้า</th><th>ประเภท</th><th class="num">ราคา</th><th>แหล่งที่มา</th><th>สภาพ/หมายเหตุ</th><th>ลบ</th></tr></thead>
                <tbody>
                  ${list
                    .map(
                      (m) => `
                    <tr>
                      <td>${esc(m.date)}</td>
                      <td><strong>${esc(m.productName)}</strong></td>
                      <td><span class="badge ${m.priceType === "SOLD" ? "badge-available" : "badge-repair"}">${m.priceType === "SOLD" ? "ขายจริง (Sold)" : "ตั้งขาย (Asking)"}</span></td>
                      <td class="num"><strong>${fmt(m.price)}</strong></td>
                      <td>${esc(m.source)}</td>
                      <td style="font-size:12px; color:var(--text-muted);">${esc(m.condition)} ${esc(m.note)}</td>
                      <td><button class="btn btn-sm btn-danger" data-delmkt="${m.id}">ลบ</button></td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  function bindMarket() {
    document.getElementById("marketForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      Store.addMarketListing({
        productName: fd.get("productName"),
        priceType: fd.get("priceType"),
        price: fd.get("price"),
        source: fd.get("source"),
        condition: fd.get("condition"),
        note: fd.get("note"),
      });
      toast("บันทึกข้อมูลราคาตลาดเรียบร้อยแล้ว");
      render();
    });
    const searchEl = document.getElementById("mktSearch");
    searchEl?.addEventListener("input", (e) => {
      marketSearch = e.target.value;
      render();
      const next = document.getElementById("mktSearch");
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
    document.querySelectorAll("[data-delmkt]").forEach((b) => {
      b.addEventListener("click", () => {
        Store.deleteMarketListing(b.dataset.delmkt);
        render();
      });
    });
  }

  // =========================================================================
  // 11. SETTINGS & BACKUP
  // =========================================================================
  function renderSettings(state) {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">สำรองข้อมูล &amp; ตั้งค่าร้าน</h1>
          <p class="page-subtitle">ส่งออกไฟล์สำรองข้อมูล (.json) หรือส่งออกรายงาน Excel (.csv) ได้ตลอดเวลา</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">ตั้งค่าชื่อร้าน</h3>
          <form id="settingsForm" class="form-grid">
            <div class="field field-full">
              <label>ชื่อร้าน / ธุรกิจ</label>
              <input name="shopName" value="${esc(state.settings.shopName)}" required />
            </div>
            <div class="field-full">
              <button type="submit" class="btn btn-primary">บันทึกชื่อร้าน</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">สำรองข้อมูลและส่งออก Excel (CSV)</h3>
          <div class="btn-group" style="margin-bottom:14px;">
            <button class="btn btn-primary" id="exportJsonBtn">⬇️ สำรองข้อมูลทั้งหมด (.json)</button>
            <label class="btn" style="cursor:pointer;">
              ⬆️ กู้คืนข้อมูล (.json)
              <input type="file" id="importJsonInput" accept=".json" style="display:none;" />
            </label>
          </div>
          <div class="btn-group" style="margin-bottom:14px;">
            <button class="btn" id="exportInvCsvBtn">📄 ส่งออกคลังสินค้า (.csv)</button>
            <button class="btn" id="exportSalesCsvBtn">📄 ส่งออกรายงานขาย/กำไร (.csv)</button>
          </div>
          <hr style="border:none; border-top:1px solid var(--border); margin:14px 0;" />
          <div class="btn-group">
            <button class="btn" id="loadSampleBtn">🧪 โหลดข้อมูลตัวอย่าง</button>
            <button class="btn btn-danger" id="clearAllBtn">🗑️ ล้างข้อมูลทั้งหมด</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindSettings() {
    document.getElementById("settingsForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      Store.updateSettings({ shopName: fd.get("shopName").trim() });
      toast("บันทึกชื่อร้านเรียบร้อยแล้ว");
      render();
    });

    document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
      downloadFile(
        `pc-trade-manager-backup-${Store.todayYMD()}.json`,
        Store.exportBackupJSON(),
        "application/json"
      );
      toast("ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว");
    });

    document.getElementById("importJsonInput")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Store.importBackupJSON(reader.result);
          toast("กู้คืนข้อมูลจากไฟล์สำรองสำเร็จ!");
          render();
        } catch (err) {
          toast(err.message, "error");
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("exportInvCsvBtn")?.addEventListener("click", () => {
      const s = Store.getState();
      const csv = toCSV(
        ["รหัส", "วันที่ซื้อ", "ประเภท", "ชื่อสินค้า", "สเปก", "สถานะ", "ราคาซื้อ", "ค่าใช้จ่ายเพิ่ม", "ค่าซ่อม", "ค่าอัปเกรด", "ต้นทุนรวม", "ราคาตั้งขาย"],
        s.inventory.map((i) => [
          i.id,
          i.purchaseDate,
          i.category,
          i.name,
          i.specs,
          i.status,
          i.purchaseCost,
          i.allocatedExtraCost,
          i.repairCost,
          i.upgradeCost,
          Store.itemTotalCost(i),
          i.expectedSellPrice,
        ])
      );
      downloadFile(`inventory-${Store.todayYMD()}.csv`, csv, "text/csv;charset=utf-8");
      toast("ส่งออกไฟล์คลังสินค้า (.csv) แล้ว");
    });

    document.getElementById("exportSalesCsvBtn")?.addEventListener("click", () => {
      const s = Store.getState();
      const csv = toCSV(
        ["รหัสขาย", "วันที่", "สถานะ", "สินค้า", "ลูกค้า", "ราคาขาย", "ส่วนลด", "ค่าธรรมเนียม", "รายรับสุทธิ", "ต้นทุน (COGS)", "กำไรขั้นต้น", "Margin %"],
        s.sales.map((x) => [
          x.id,
          x.date,
          x.status,
          x.itemName,
          x.customer,
          x.sellingPrice,
          x.discount,
          x.sellFees,
          x.netRevenue,
          x.cogs,
          x.grossProfit,
          x.grossMarginPercent,
        ])
      );
      downloadFile(`sales-profit-${Store.todayYMD()}.csv`, csv, "text/csv;charset=utf-8");
      toast("ส่งออกรายงานขายและกำไร (.csv) แล้ว");
    });

    document.getElementById("loadSampleBtn")?.addEventListener("click", () => {
      if (!confirm("โหลดข้อมูลตัวอย่างจะทับข้อมูลปัจจุบัน ยืนยันหรือไม่?")) return;
      Store.loadSampleData();
      toast("โหลดข้อมูลตัวอย่างเรียบร้อยแล้ว");
      navigate("dashboard");
    });

    document.getElementById("clearAllBtn")?.addEventListener("click", () => {
      if (!confirm("ยืนยันล้างข้อมูลทั้งหมด? (แนะนำให้กดสำรองไฟล์ JSON ก่อน)")) return;
      Store.clearAllData();
      toast("ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว");
      navigate("dashboard");
    });
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  function init() {
    // Theme
    const savedTheme = localStorage.getItem("pctm_theme") || "light";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const themeBtn = document.getElementById("themeToggle");
    themeBtn.textContent = savedTheme === "dark" ? "☀️" : "🌙";
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("pctm_theme", next);
      themeBtn.textContent = next === "dark" ? "☀️" : "🌙";
    });

    // Navigation
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.view));
    });
    document.getElementById("quickPurchaseBtn")?.addEventListener("click", () => navigate("purchases"));

    // Mobile drawer
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");
    document.getElementById("menuToggle")?.addEventListener("click", () => {
      sidebar.classList.toggle("open");
      overlay.classList.toggle("open");
    });
    overlay?.addEventListener("click", () => {
      sidebar.classList.remove("open");
      overlay.classList.remove("open");
    });

    // Modal backdrop close
    document.getElementById("modalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "modalBackdrop") closeModal();
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
