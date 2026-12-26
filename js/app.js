/**
 * PC TRADE MANAGER — Simplified, Beginner-Friendly UI with Product Photo Support
 */
(() => {
  let currentView = "dashboard";
  let dashboardRange = "month";
  let inventoryTab = "AVAILABLE";
  let inventorySearch = "";
  let inventorySort = "newest";
  let salesSubTab = "sales";
  let assemblySubTab = "build";
  let calcSubTab = "calc";
  let marketSearch = "";

  const VIEW_TITLES = {
    dashboard: "หน้าหลัก (ภาพรวม)",
    inventory: "คลังสินค้า & รับซื้อ",
    sales: "การขาย & ค่าใช้จ่าย",
    assembly: "ประกอบ / แยกชิ้นส่วน PC",
    calculator: "คำนวณราคาซื้อ & ตลาด",
    settings: "สำรองข้อมูล & ตั้งค่า",
  };

  const CATEGORY_META = {
    PC: { label: "คอมพิวเตอร์ PC", icon: "🖥️" },
    LAPTOP: { label: "โน้ตบุ๊ก", icon: "💻" },
    COMPONENT: { label: "อะไหล่", icon: "🧩" },
    ACCESSORY: { label: "อุปกรณ์เสริม", icon: "⌨️" },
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
    document.getElementById("modalBox").innerHTML = html;
    document.getElementById("modalBackdrop").classList.add("open");
  }

  function closeModal() {
    document.getElementById("modalBackdrop").classList.remove("open");
  }

  /**
   * Compresses an uploaded image file to max 640x640 JPEG so localStorage can store 100+ photos easily.
   */
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP)"));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("ไฟล์รูปภาพไม่ถูกต้อง"));
        img.onload = () => {
          const MAX = 640;
          let { width, height } = img;
          if (width > MAX || height > MAX) {
            if (width > height) {
              height = Math.round((height * MAX) / width);
              width = MAX;
            } else {
              width = Math.round((width * MAX) / height);
              height = MAX;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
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
    if (range === "year") return d.getFullYear() === now.getFullYear();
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
    return "\uFEFF" + lines.join("\r\n");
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

  // =========================================================================
  // REUSABLE MODALS: ADD PURCHASE (WITH PHOTO), REPAIR/UPGRADE, PRODUCT DETAIL
  // =========================================================================
  function openPurchaseModal() {
    let pendingImage = "";
    openModal(`
      <div class="card-header">
        <div>
          <h3 class="card-title">🛒 รับซื้อ / เพิ่มสินค้าเข้าคลัง</h3>
          <p class="card-desc">ใส่รูปภาพและราคาซื้อ ระบบจะคำนวณต้นทุนรวมให้อัตโนมัติ</p>
        </div>
        <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
      </div>
      <form id="purchaseModalForm" class="form-grid">
        <div class="field field-full">
          <label>รูปภาพสินค้า (ถ่ายหรือเลือกจากเครื่อง)</label>
          <div class="img-upload-box">
            <div class="img-preview" id="purImgPreview">📷</div>
            <div style="flex:1;">
              <label class="btn btn-sm btn-primary" style="cursor:pointer;">
                เลือกรูปภาพ
                <input type="file" id="purImgInput" accept="image/*" style="display:none;" />
              </label>
              <button type="button" class="btn btn-sm" id="purImgClear" style="margin-left:6px;">ลบรูป</button>
              <div style="font-size:11px; color:var(--text-muted); margin-top:6px;">
                ระบบย่อขนาดรูปอัตโนมัติ เก็บได้หลายร้อยรูป
              </div>
            </div>
          </div>
        </div>

        <div class="field">
          <label>ประเภทสินค้า *</label>
          <select name="category" required>
            <option value="PC">🖥️ คอมพิวเตอร์ (PC)</option>
            <option value="LAPTOP">💻 โน้ตบุ๊ก (Laptop)</option>
            <option value="COMPONENT">🧩 อะไหล่ (CPU/GPU/RAM ฯลฯ)</option>
            <option value="ACCESSORY">⌨️ อุปกรณ์เสริม</option>
          </select>
        </div>
        <div class="field">
          <label>ชื่อสินค้า / รุ่น *</label>
          <input name="name" required placeholder="เช่น PC R5 5600 + RTX 3060" />
        </div>
        <div class="field">
          <label>ราคาซื้อ (บาท) *</label>
          <input name="purchaseCost" type="number" step="0.01" min="0" required placeholder="15000" />
        </div>
        <div class="field">
          <label>ค่าขนส่ง / ค่าใช้จ่ายเพิ่ม (บาท)</label>
          <input name="extraCost" type="number" step="0.01" min="0" value="0" />
        </div>
        <div class="field">
          <label>ราคาตั้งขาย (บาท)</label>
          <input name="expectedSellPrice" type="number" step="0.01" min="0" value="0" />
        </div>
        <div class="field">
          <label>วันที่รับซื้อ</label>
          <input name="date" type="date" value="${Store.todayYMD()}" />
        </div>
        <div class="field">
          <label>แหล่งที่ซื้อ / ผู้ขาย</label>
          <input name="supplier" placeholder="เช่น ลูกค้าหน้าร้าน / Facebook" />
        </div>
        <div class="field">
          <label>สภาพ / ประกัน</label>
          <input name="condition" value="มือสองสภาพดี" />
        </div>
        <div class="field field-full">
          <label>สเปกโดยละเอียด / Serial (ถ้ามี)</label>
          <input name="specs" placeholder="เช่น CPU / GPU / RAM 16GB / SSD 512GB" />
        </div>
        <div class="field-full" style="display:flex; justify-content:flex-end; gap:8px;">
          <button type="button" class="btn" id="cancelModalBtn">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">บันทึกเข้าคลังสินค้า</button>
        </div>
      </form>
    `);

    document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
    document.getElementById("cancelModalBtn")?.addEventListener("click", closeModal);

    document.getElementById("purImgInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingImage = await compressImage(file);
        document.getElementById("purImgPreview").innerHTML = `<img src="${pendingImage}" alt="preview" />`;
      } catch (err) {
        toast(err.message, "error");
      }
    });

    document.getElementById("purImgClear")?.addEventListener("click", () => {
      pendingImage = "";
      document.getElementById("purImgPreview").innerHTML = "📷";
      const inp = document.getElementById("purImgInput");
      if (inp) inp.value = "";
    });

    document.getElementById("purchaseModalForm")?.addEventListener("submit", (e) => {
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
          condition: fd.get("condition"),
          specs: fd.get("specs"),
          image: pendingImage,
        });
        closeModal();
        toast("เพิ่มสินค้าเข้าคลังเรียบร้อยแล้ว!");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  function openRepairModal(itemId) {
    const item = Store.getState().inventory.find((i) => i.id === itemId);
    if (!item) return;
    openModal(`
      <div class="card-header">
        <div>
          <h3 class="card-title">🛠️ ซ่อม / อัปเกรด: ${esc(item.name)}</h3>
          <p class="card-desc">ต้นทุนปัจจุบัน ${fmt(Store.itemTotalCost(item))} — ค่าซ่อม/อัปเกรดจะบวกเข้าต้นทุนสินค้านี้อัตโนมัติ</p>
        </div>
        <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
      </div>
      <form id="repairModalForm" class="form-grid">
        <div class="field">
          <label>ประเภท</label>
          <select name="kind">
            <option value="REPAIR">ซ่อม / ทำความสะอาด</option>
            <option value="UPGRADE">อัปเกรดเพิ่มสเปก</option>
          </select>
        </div>
        <div class="field">
          <label>ค่าใช้จ่าย (บาท) *</label>
          <input name="cost" type="number" step="0.01" min="0" required placeholder="500" />
        </div>
        <div class="field field-full">
          <label>รายละเอียด *</label>
          <input name="description" required placeholder="เช่น เปลี่ยนซิลิโคน / เพิ่ม RAM 16GB" />
        </div>
        <div class="field-full" style="display:flex; justify-content:space-between; align-items:center;">
          <button type="button" class="btn btn-sm" id="toggleRepairFlagBtn">
            ${item.status === "REPAIR" ? "✅ เปลี่ยนสถานะเป็นพร้อมขาย" : "🔧 ติดป้ายกำลังซ่อม"}
          </button>
          <button type="submit" class="btn btn-primary">บันทึกค่าใช้จ่าย</button>
        </div>
      </form>
    `);
    document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
    document.getElementById("toggleRepairFlagBtn")?.addEventListener("click", () => {
      Store.toggleRepairStatus(item.id);
      closeModal();
      toast("อัปเดตสถานะสินค้าแล้ว");
      render();
    });
    document.getElementById("repairModalForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        Store.recordRepairOrUpgrade({
          itemId: item.id,
          kind: fd.get("kind"),
          cost: fd.get("cost"),
          description: fd.get("description"),
        });
        closeModal();
        toast("บันทึกค่าซ่อม/อัปเกรดและอัปเดตต้นทุนแล้ว!");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  function daysInStock(dateStr) {
    if (!dateStr) return 0;
    const d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
    if (Number.isNaN(d.getTime())) return 0;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  }

  function openEditModal(itemId) {
    const item = Store.getState().inventory.find((i) => i.id === itemId);
    if (!item) return;
    let pendingImage = item.image || "";

    openModal(`
      <div class="card-header">
        <div>
          <h3 class="card-title">✏️ แก้ไขข้อมูลสินค้า</h3>
          <p class="card-desc">รหัส ${esc(item.id)}</p>
        </div>
        <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
      </div>
      <form id="editItemForm" class="form-grid">
        <div class="field field-full">
          <label>รูปภาพสินค้า</label>
          <div class="img-upload-box">
            <div class="img-preview" id="editImgPreview">${pendingImage ? `<img src="${pendingImage}" alt="preview" />` : "📷"}</div>
            <div>
              <label class="btn btn-sm btn-primary" style="cursor:pointer;">
                เปลี่ยนรูปภาพ
                <input type="file" id="editImgInput" accept="image/*" style="display:none;" />
              </label>
              <button type="button" class="btn btn-sm" id="editImgClear" style="margin-left:6px;">ลบรูป</button>
            </div>
          </div>
        </div>
        <div class="field">
          <label>ประเภทสินค้า *</label>
          <select name="category" required>
            <option value="PC" ${item.category === "PC" ? "selected" : ""}>🖥️ คอมพิวเตอร์ (PC)</option>
            <option value="LAPTOP" ${item.category === "LAPTOP" ? "selected" : ""}>💻 โน้ตบุ๊ก (Laptop)</option>
            <option value="COMPONENT" ${item.category === "COMPONENT" ? "selected" : ""}>🧩 อะไหล่ (Component)</option>
            <option value="ACCESSORY" ${item.category === "ACCESSORY" ? "selected" : ""}>⌨️ อุปกรณ์เสริม</option>
          </select>
        </div>
        <div class="field">
          <label>ชื่อสินค้า / รุ่น *</label>
          <input name="name" required value="${esc(item.name)}" />
        </div>
        <div class="field">
          <label>ราคาซื้อ (บาท) *</label>
          <input name="purchaseCost" type="number" step="0.01" min="0" required value="${item.purchaseCost}" />
        </div>
        <div class="field">
          <label>ค่าขนส่ง / เพิ่มตอนซื้อ (บาท)</label>
          <input name="allocatedExtraCost" type="number" step="0.01" min="0" value="${item.allocatedExtraCost || 0}" />
        </div>
        <div class="field">
          <label>ราคาตั้งขาย (บาท)</label>
          <input name="expectedSellPrice" type="number" step="0.01" min="0" value="${item.expectedSellPrice || 0}" />
        </div>
        <div class="field">
          <label>วันที่รับซื้อ</label>
          <input name="purchaseDate" type="date" value="${esc(item.purchaseDate || Store.todayYMD())}" />
        </div>
        <div class="field">
          <label>แหล่งที่ซื้อ / ผู้ขาย</label>
          <input name="supplier" value="${esc(item.supplier || "")}" />
        </div>
        <div class="field">
          <label>สภาพสินค้า</label>
          <input name="condition" value="${esc(item.condition || "")}" />
        </div>
        <div class="field">
          <label>การรับประกัน</label>
          <input name="warranty" value="${esc(item.warranty || "")}" placeholder="เช่น ประกันร้าน 30 วัน" />
        </div>
        <div class="field">
          <label>Serial Number</label>
          <input name="serial" value="${esc(item.serial || "")}" />
        </div>
        <div class="field field-full">
          <label>สเปกโดยละเอียด</label>
          <input name="specs" value="${esc(item.specs || "")}" />
        </div>
        <div class="field-full" style="display:flex; justify-content:space-between; align-items:center;">
          ${
            item.status !== "SOLD"
              ? `<button type="button" class="btn btn-sm btn-danger" id="editDeleteBtn">🗑️ ลบสินค้านี้ออก</button>`
              : `<span></span>`
          }
          <div class="btn-group">
            <button type="button" class="btn" id="cancelModalBtn">ยกเลิก</button>
            <button type="submit" class="btn btn-primary">บันทึกการแก้ไข</button>
          </div>
        </div>
      </form>
    `);

    document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
    document.getElementById("cancelModalBtn")?.addEventListener("click", closeModal);
    document.getElementById("editImgInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingImage = await compressImage(file);
        document.getElementById("editImgPreview").innerHTML = `<img src="${pendingImage}" alt="preview" />`;
      } catch (err) {
        toast(err.message, "error");
      }
    });
    document.getElementById("editImgClear")?.addEventListener("click", () => {
      pendingImage = "";
      document.getElementById("editImgPreview").innerHTML = "📷";
    });
    document.getElementById("editDeleteBtn")?.addEventListener("click", () => {
      if (!confirm(`ยืนยันลบ "${item.name}" ออกจากคลังถาวร?`)) return;
      try {
        Store.deleteItem(item.id);
        closeModal();
        toast("ลบสินค้าเรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
    document.getElementById("editItemForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        Store.updateItem(item.id, {
          category: fd.get("category"),
          name: fd.get("name"),
          purchaseCost: fd.get("purchaseCost"),
          allocatedExtraCost: fd.get("allocatedExtraCost"),
          expectedSellPrice: fd.get("expectedSellPrice"),
          purchaseDate: fd.get("purchaseDate"),
          supplier: fd.get("supplier"),
          condition: fd.get("condition"),
          warranty: fd.get("warranty"),
          serial: fd.get("serial"),
          specs: fd.get("specs"),
          image: pendingImage,
        });
        closeModal();
        toast("บันทึกการแก้ไขเรียบร้อยแล้ว!");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  function copySellPost(itemId) {
    const item = Store.getState().inventory.find((i) => i.id === itemId);
    if (!item) return;
    const shop = Store.getState().settings.shopName || "PC TRADE MANAGER";
    const lines = [
      `🔥 ${item.name}`,
      item.specs ? `📌 สเปก: ${item.specs}` : "",
      item.condition ? `✨ สภาพ: ${item.condition}` : "",
      item.warranty ? `🛡️ ประกัน: ${item.warranty}` : "",
      item.expectedSellPrice > 0 ? `💰 ราคา: ${fmt(item.expectedSellPrice)}` : "",
      `📩 สนใจทักแชทสอบถามได้เลยครับ (${shop})`,
    ].filter(Boolean);
    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast("คัดลอกข้อความโพสต์ขายแล้ว! วางใน Facebook/Line ได้เลย"),
        () => prompt("คัดลอกข้อความด้านล่าง:", text)
      );
    } else {
      prompt("คัดลอกข้อความด้านล่าง:", text);
    }
  }

  function openDetailModal(itemId) {
    const state = Store.getState();
    const item = state.inventory.find((i) => i.id === itemId);
    if (!item) return;
    const movs = state.movements.filter((m) => m.itemId === item.id);
    const meta = CATEGORY_META[item.category] || { label: item.category, icon: "📦" };

    openModal(`
      <div class="card-header">
        <div>
          <h3 class="card-title">${esc(item.name)}</h3>
          <p class="card-desc">${meta.icon} ${meta.label} • รหัส ${esc(item.id)}</p>
        </div>
        <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
      </div>

      <div style="margin-bottom:14px;">
        ${
          item.image
            ? `<img src="${item.image}" alt="${esc(item.name)}" style="width:100%; max-height:280px; object-fit:contain; border-radius:10px; background:var(--surface-2); border:1px solid var(--border);" />`
            : `<div class="empty-state" style="padding:20px;">ยังไม่มีรูปภาพสินค้า</div>`
        }
        <div style="margin-top:8px; display:flex; gap:8px;">
          <label class="btn btn-sm" style="cursor:pointer;">
            📷 ${item.image ? "เปลี่ยนรูปภาพ" : "เพิ่มรูปภาพ"}
            <input type="file" id="detailPhotoInput" accept="image/*" style="display:none;" />
          </label>
          ${item.image ? `<button type="button" class="btn btn-sm btn-danger" id="detailPhotoRemove">ลบรูป</button>` : ""}
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:12px; font-size:13px;">
        <div><strong>สเปก:</strong> ${esc(item.specs || "—")}</div>
        <div><strong>สภาพ:</strong> ${esc(item.condition || "—")}</div>
        <div><strong>แหล่งรับซื้อ:</strong> ${esc(item.supplier || "—")}</div>
        <div><strong>วันที่ซื้อ:</strong> ${esc(item.purchaseDate || "—")}</div>
      </div>

      <div class="card" style="background:var(--surface-2); margin-bottom:12px; padding:12px;">
        <div style="display:grid; grid-template-columns:1fr auto; gap:6px; font-size:13px;">
          <span>ราคาซื้อ:</span><strong>${fmt(item.purchaseCost)}</strong>
          <span>ค่าขนส่ง/เพิ่มตอนซื้อ:</span><strong>${fmt(item.allocatedExtraCost)}</strong>
          <span>ค่าซ่อมสะสม:</span><strong>${fmt(item.repairCost)}</strong>
          <span>ค่าอัปเกรดสะสม:</span><strong>${fmt(item.upgradeCost)}</strong>
          <span style="border-top:1px solid var(--border); padding-top:6px;"><strong>ต้นทุนรวมจริง:</strong></span>
          <strong style="border-top:1px solid var(--border); padding-top:6px; color:var(--primary);">${fmt(Store.itemTotalCost(item))}</strong>
        </div>
      </div>

      <div style="font-size:12px; font-weight:700; margin-bottom:6px;">ประวัติรายการ (${movs.length})</div>
      <div class="table-wrap" style="margin-bottom:14px;">
        <table>
          <thead><tr><th>รายการ</th><th>รายละเอียด</th><th class="num">มูลค่า</th></tr></thead>
          <tbody>
            ${movs
              .map(
                (m) => `<tr><td><span class="badge badge-muted">${esc(m.type)}</span></td><td>${esc(m.note)}</td><td class="num">${fmt(m.unitCost)}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <div style="display:flex; justify-content:space-between; gap:8px;">
        <button type="button" class="btn btn-sm" id="detailEditBtn">✏️ แก้ไขข้อมูลสินค้า</button>
        ${
          item.status !== "SOLD"
            ? `<button type="button" class="btn btn-sm btn-danger" id="detailDeleteBtn">🗑️ ลบสินค้านี้ออก</button>`
            : ""
        }
      </div>
    `);

    document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
    document.getElementById("detailEditBtn")?.addEventListener("click", () => openEditModal(item.id));
    document.getElementById("detailDeleteBtn")?.addEventListener("click", () => {
      if (!confirm(`ยืนยันลบ "${item.name}" ออกจากคลัง?`)) return;
      try {
        Store.deleteItem(item.id);
        closeModal();
        toast("ลบสินค้าเรียบร้อยแล้ว");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
    document.getElementById("detailPhotoInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImage(file);
        Store.updateItemImage(item.id, dataUrl);
        toast("อัปเดตรูปภาพเรียบร้อยแล้ว!");
        openDetailModal(item.id);
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
    document.getElementById("detailPhotoRemove")?.addEventListener("click", () => {
      Store.updateItemImage(item.id, "");
      toast("ลบรูปภาพแล้ว");
      openDetailModal(item.id);
      render();
    });
  }

  // Reusable Product Photo Card renderer
  function renderProductCard(item) {
    const total = Store.itemTotalCost(item);
    const meta = CATEGORY_META[item.category] || { label: item.category, icon: "📦" };
    const [stLbl, stCls] = STATUS_LABELS[item.status] || [item.status, "badge-muted"];
    const age = item.status === "AVAILABLE" ? daysInStock(item.purchaseDate) : 0;
    const isAging = age >= 30;

    return `
      <div class="product-card">
        <div class="product-thumb" data-detail="${item.id}">
          ${
            item.image
              ? `<img src="${item.image}" alt="${esc(item.name)}" />`
              : `<div class="no-img"><span>${meta.icon}</span><span>กดเพื่อเพิ่มรูป</span></div>`
          }
          <span class="badge ${stCls} thumb-badge">${stLbl}${isAging ? ` • ค้าง ${age} วัน` : ""}</span>
          <label class="thumb-photo-btn" onclick="event.stopPropagation()">
            📷 ${item.image ? "เปลี่ยนรูป" : "เพิ่มรูป"}
            <input type="file" accept="image/*" data-cardphoto="${item.id}" style="display:none;" />
          </label>
        </div>
        <div class="product-body">
          <div class="product-title">${esc(item.name)}</div>
          <div class="product-specs">${esc(item.specs || meta.label)}</div>
          <div class="product-prices">
            <div>
              <div style="font-size:11px; color:var(--text-muted);">ต้นทุนรวม</div>
              <strong style="font-size:15px;">${fmt(total)}</strong>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px; color:var(--text-muted);">ราคาตั้งขาย</div>
              <strong style="font-size:15px; color:var(--primary);">${item.expectedSellPrice > 0 ? fmt(item.expectedSellPrice) : "—"}</strong>
            </div>
          </div>
        </div>
        <div class="product-actions">
          ${
            item.status === "AVAILABLE"
              ? `<button class="btn btn-sm btn-success" data-quicksell="${item.id}">💰 ขาย</button>
                 <button class="btn btn-sm" data-copypost="${item.id}" title="คัดลอกข้อความไปโพสต์ขาย">📋 โพสต์</button>`
              : ""
          }
          ${
            item.status === "AVAILABLE" || item.status === "REPAIR"
              ? `<button class="btn btn-sm" data-quickrepair="${item.id}">🛠️ ซ่อม</button>`
              : ""
          }
          <button class="btn btn-sm" data-quickedit="${item.id}">✏️ แก้ไข</button>
          ${
            item.status !== "SOLD"
              ? `<button class="btn btn-sm btn-danger" data-quickdelete="${item.id}" title="ลบรายการนี้">🗑️</button>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function bindProductCardEvents() {
    document.querySelectorAll("[data-detail]").forEach((el) => {
      el.addEventListener("click", () => openDetailModal(el.dataset.detail));
    });
    document.querySelectorAll("[data-quickedit]").forEach((el) => {
      el.addEventListener("click", () => openEditModal(el.dataset.quickedit));
    });
    document.querySelectorAll("[data-copypost]").forEach((el) => {
      el.addEventListener("click", () => copySellPost(el.dataset.copypost));
    });
    document.querySelectorAll("[data-quickdelete]").forEach((el) => {
      el.addEventListener("click", () => {
        const item = Store.getState().inventory.find((i) => i.id === el.dataset.quickdelete);
        if (!item) return;
        if (!confirm(`ยืนยันลบ "${item.name}" ออกจากคลัง?`)) return;
        try {
          Store.deleteItem(item.id);
          toast("ลบสินค้าเรียบร้อยแล้ว");
          render();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
    document.querySelectorAll("[data-quickrepair]").forEach((el) => {
      el.addEventListener("click", () => openRepairModal(el.dataset.quickrepair));
    });
    document.querySelectorAll("[data-quicksell]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.quicksell;
        salesSubTab = "sales";
        navigate("sales");
        const sel = document.getElementById("saleItemId");
        if (sel) {
          sel.value = id;
          sel.dispatchEvent(new Event("change"));
        }
      });
    });
    document.querySelectorAll("[data-cardphoto]").forEach((inp) => {
      inp.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await compressImage(file);
          Store.updateItemImage(inp.dataset.cardphoto, dataUrl);
          toast("เพิ่มรูปภาพสินค้าเรียบร้อยแล้ว!");
          render();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
  }

  // =========================================================================
  // 1. DASHBOARD (CLEAN & SIMPLE)
  // =========================================================================
  function renderDashboard(state) {
    const completedSales = state.sales.filter(
      (s) => s.status === "COMPLETED" && inRange(s.date, dashboardRange)
    );
    const periodExpenses = state.expenses.filter((e) => inRange(e.date, dashboardRange));

    const totalRevenue = completedSales.reduce((acc, s) => Money.add(acc, s.netRevenue), 0);
    const totalCogs = completedSales.reduce((acc, s) => Money.add(acc, s.cogs), 0);
    const grossProfit = Money.sub(totalRevenue, totalCogs);
    const totalExpenses = periodExpenses.reduce((acc, e) => Money.add(acc, e.amount), 0);
    const netProfit = Money.sub(grossProfit, totalExpenses);

    const activeStock = state.inventory.filter(
      (i) => i.status === "AVAILABLE" || i.status === "REPAIR"
    );
    const inventoryAssetVal = activeStock.reduce(
      (acc, i) => Money.add(acc, Store.itemTotalCost(i)),
      0
    );
    const availableItems = state.inventory.filter((i) => i.status === "AVAILABLE");
    const isEmpty = state.inventory.length === 0 && state.sales.length === 0;
    const cloudUser = window.Cloud?.getUser();

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">ภาพรวมร้านของคุณ</h1>
          <p class="page-subtitle">ดูยอดขาย กำไรจริง และของในสต็อกได้ในหน้าเดียว</p>
        </div>
        <div class="btn-group">
          ${[
            ["today", "วันนี้"],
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
        !cloudUser
          ? `<div class="card" style="border-color:var(--warning); background:var(--warning-soft);">
              <div class="card-header" style="margin-bottom:0;">
                <div>
                  <h3 class="card-title">☁️ ยังไม่ได้เชื่อมต่อซิงก์ระหว่างมือถือและคอม</h3>
                  <p class="card-desc" style="color:var(--text);">กดปุ่มด้านขวาเพื่อสมัคร/เข้าสู่ระบบฟรี ด้วยอีเมลเดียวกันทั้ง 2 เครื่อง ข้อมูลและรูปจะซิงก์หากันอัตโนมัติ</p>
                </div>
                <button class="btn btn-primary btn-sm" id="dashCloudLoginBtn" type="button">☁️ เข้าสู่ระบบ / สมัครฟรี</button>
              </div>
            </div>`
          : ""
      }

      ${
        isEmpty
          ? `<div class="card" style="border-color:var(--primary); background:var(--primary-soft);">
              <div class="card-header" style="margin-bottom:0;">
                <div>
                  <h3 class="card-title">เริ่มต้นใช้งานง่ายๆ ใน 1 คลิก 👋</h3>
                  <p class="card-desc" style="color:var(--text);">กด <strong>+ เพิ่ม/รับซื้อสินค้า</strong> เพื่อใส่รูปและราคาสินค้าของคุณ หรือลองกดดูตัวอย่างก่อนก็ได้</p>
                </div>
                <button class="btn btn-primary btn-sm" id="dashLoadSampleBtn">🧪 โหลดข้อมูลตัวอย่าง</button>
              </div>
            </div>`
          : ""
      }

      <!-- 4 Simple KPIs -->
      <div class="kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="kpi-card">
          <div class="kpi-label">💰 กำไรสุทธิ (หักต้นทุน+ค่าใช้จ่ายแล้ว)</div>
          <div class="kpi-value ${netProfit >= 0 ? "positive" : "negative"}">${fmt(netProfit)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📈 รายได้จากการขาย</div>
          <div class="kpi-value">${fmt(totalRevenue)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📦 มูลค่าของในคลังตอนนี้</div>
          <div class="kpi-value">${fmt(inventoryAssetVal)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🖥️ สินค้าพร้อมขาย</div>
          <div class="kpi-value">${availableItems.length} รายการ</div>
        </div>
      </div>

      <!-- 3 Big Quick Actions -->
      <div class="quick-actions">
        <button class="quick-action-btn" id="qaAddPurchase" type="button">
          <span class="qa-icon">🛒</span>
          <div>
            <div>รับซื้อ / เพิ่มสินค้า</div>
            <div style="font-size:11px; color:var(--text-muted); font-weight:400;">ใส่รูปภาพ สเปก และราคาซื้อ</div>
          </div>
        </button>
        <button class="quick-action-btn" id="qaGoSales" type="button">
          <span class="qa-icon">💰</span>
          <div>
            <div>บันทึกการขาย</div>
            <div style="font-size:11px; color:var(--text-muted); font-weight:400;">ตัดสต็อกและคิดกำไรทันที</div>
          </div>
        </button>
        <button class="quick-action-btn" id="qaGoCalc" type="button">
          <span class="qa-icon">🧮</span>
          <div>
            <div>คำนวณราคาซื้อสูงสุด</div>
            <div style="font-size:11px; color:var(--text-muted); font-weight:400;">เช็กว่าดีลนี้ควรซื้อหรือต่อราคา</div>
          </div>
        </button>
      </div>

      <!-- Available Products with Photos -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">สินค้าพร้อมขายในคลัง (${availableItems.length})</h3>
            <p class="card-desc">กดปุ่ม 📷 มุมขวาล่างของรูปเพื่อเพิ่มหรือเปลี่ยนรูปสินค้าได้ทันที</p>
          </div>
          <button class="btn btn-sm" id="dashSeeAllInv">ดูคลังทั้งหมด →</button>
        </div>
        ${
          availableItems.length === 0
            ? `<div class="empty-state">ยังไม่มีสินค้าพร้อมขาย กดปุ่ม <strong>+ เพิ่ม/รับซื้อสินค้า</strong> ด้านบนได้เลย</div>`
            : `<div class="product-grid">${availableItems.slice(0, 8).map(renderProductCard).join("")}</div>`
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
    document.getElementById("dashLoadSampleBtn")?.addEventListener("click", () => {
      Store.loadSampleData();
      toast("โหลดข้อมูลตัวอย่างแล้ว ลองกดเพิ่มรูปบนการ์ดสินค้าได้เลย!");
      render();
    });
    document.getElementById("dashCloudLoginBtn")?.addEventListener("click", openCloudModal);
    document.getElementById("qaAddPurchase")?.addEventListener("click", openPurchaseModal);
    document.getElementById("qaGoSales")?.addEventListener("click", () => navigate("sales"));
    document.getElementById("qaGoCalc")?.addEventListener("click", () => navigate("calculator"));
    document.getElementById("dashSeeAllInv")?.addEventListener("click", () => navigate("inventory"));
    bindProductCardEvents();
  }

  // =========================================================================
  // 2. INVENTORY & PURCHASES (PHOTO CARDS)
  // =========================================================================
  function renderInventory(state) {
    const q = inventorySearch.trim().toLowerCase();
    const filtered = state.inventory.filter((item) => {
      if (inventoryTab === "AVAILABLE" && item.status !== "AVAILABLE") return false;
      if (inventoryTab === "PC" && item.category !== "PC" && item.category !== "LAPTOP") return false;
      if (inventoryTab === "COMPONENT" && item.category !== "COMPONENT" && item.category !== "ACCESSORY") return false;
      if (inventoryTab === "REPAIR" && item.status !== "REPAIR") return false;
      if (inventoryTab === "SOLD" && item.status !== "SOLD") return false;
      if (
        (inventoryTab === "PC" || inventoryTab === "COMPONENT") &&
        (item.status === "CONSUMED" || item.status === "DISASSEMBLED")
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.id} ${item.name} ${item.specs} ${item.supplier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (inventorySort === "cost_asc") return Store.itemTotalCost(a) - Store.itemTotalCost(b);
      if (inventorySort === "cost_desc") return Store.itemTotalCost(b) - Store.itemTotalCost(a);
      if (inventorySort === "sell_desc") return (b.expectedSellPrice || 0) - (a.expectedSellPrice || 0);
      if (inventorySort === "oldest") return (a.purchaseDate || "").localeCompare(b.purchaseDate || "");
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">คลังสินค้า (${filtered.length})</h1>
          <p class="page-subtitle">จัดการสินค้าทั้งหมด เพิ่มรูปภาพ บันทึกซ่อม/อัปเกรด หรือกดขายได้จากบนการ์ด</p>
        </div>
        <button class="btn btn-primary" id="invAddBtn">+ รับซื้อ / เพิ่มสินค้าใหม่</button>
      </div>

      <div class="card">
        <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <div class="tabs" style="margin-bottom:0;">
            ${[
              ["AVAILABLE", "พร้อมขาย"],
              ["PC", "คอม / โน้ตบุ๊ก"],
              ["COMPONENT", "อะไหล่"],
              ["REPAIR", "กำลังซ่อม"],
              ["SOLD", "ขายแล้ว"],
            ]
              .map(
                ([k, lbl]) =>
                  `<button class="tab-btn ${inventoryTab === k ? "active" : ""}" data-invtab="${k}">${lbl}</button>`
              )
              .join("")}
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <div class="field" style="min-width:200px;">
              <input id="invSearchInput" type="search" placeholder="ค้นหาชื่อสินค้า, สเปก..." value="${esc(inventorySearch)}" />
            </div>
            <div class="field" style="min-width:160px;">
              <select id="invSortSelect">
                <option value="newest" ${inventorySort === "newest" ? "selected" : ""}>เรียง: ใหม่ล่าสุด</option>
                <option value="oldest" ${inventorySort === "oldest" ? "selected" : ""}>เรียง: ค้างสต็อกนานสุด</option>
                <option value="cost_desc" ${inventorySort === "cost_desc" ? "selected" : ""}>เรียง: ต้นทุนสูง→ต่ำ</option>
                <option value="cost_asc" ${inventorySort === "cost_asc" ? "selected" : ""}>เรียง: ต้นทุนต่ำ→สูง</option>
                <option value="sell_desc" ${inventorySort === "sell_desc" ? "selected" : ""}>เรียง: ราคาขายสูง→ต่ำ</option>
              </select>
            </div>
          </div>
        </div>

        ${
          filtered.length === 0
            ? `<div class="empty-state">ไม่พบสินค้าในหมวดนี้</div>`
            : `<div class="product-grid">${filtered.map(renderProductCard).join("")}</div>`
        }
      </div>
    `;
  }

  function bindInventory() {
    document.getElementById("invAddBtn")?.addEventListener("click", openPurchaseModal);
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
    document.getElementById("invSortSelect")?.addEventListener("change", (e) => {
      inventorySort = e.target.value;
      render();
    });
    bindProductCardEvents();
  }

  // =========================================================================
  // 3. SALES & OPERATING EXPENSES (2 SIMPLE SUB-TABS)
  // =========================================================================
  function renderSales(state) {
    const avail = state.inventory.filter((i) => i.status === "AVAILABLE");
    const totalExp = state.expenses.reduce((acc, e) => Money.add(acc, e.amount), 0);

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">การขาย &amp; ค่าใช้จ่ายร้าน</h1>
          <p class="page-subtitle">บันทึกขายสินค้าพร้อมคำนวณกำไรจริง และจดค่าใช้จ่ายดำเนินงาน</p>
        </div>
        <div class="tabs" style="margin-bottom:0;">
          <button class="tab-btn ${salesSubTab === "sales" ? "active" : ""}" data-salestab="sales">💰 รายการขาย (${state.sales.length})</button>
          <button class="tab-btn ${salesSubTab === "expenses" ? "active" : ""}" data-salestab="expenses">🧾 ค่าใช้จ่ายร้าน (${fmt(totalExp)})</button>
        </div>
      </div>

      ${
        salesSubTab === "sales"
          ? `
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
                      `<option value="${i.id}" data-cost="${Store.itemTotalCost(i)}" data-exp="${i.expectedSellPrice || 0}">${esc(i.name)} (ต้นทุน ${fmt(Store.itemTotalCost(i))})</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="field">
              <label>ชื่อลูกค้า</label>
              <input name="customer" placeholder="เช่น คุณสมชาย / หน้าร้าน" />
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
              <label>ค่าส่ง / ค่าธรรมเนียม (บาท)</label>
              <input name="sellFees" id="saleFees" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field">
              <label>ช่องทางรับเงิน</label>
              <select name="paymentMethod">
                <option value="โอนเงิน">โอนเงิน / PromptPay</option>
                <option value="เงินสด">เงินสด</option>
                <option value="COD">เก็บเงินปลายทาง</option>
              </select>
            </div>
            <div class="field field-full">
              <div class="decision-box" style="display:flex; flex-wrap:wrap; gap:16px; justify-content:space-between;">
                <span>ต้นทุนสินค้า: <strong id="prevCogs">฿0.00</strong></span>
                <span>รับเงินสุทธิ: <strong id="prevNet">฿0.00</strong></span>
                <span>กำไรขั้นต้น: <strong id="prevProfit">฿0.00</strong> (<span id="prevMargin">0.00%</span>)</span>
              </div>
            </div>
            <div class="field-full" style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-success" ${avail.length === 0 ? "disabled" : ""}>ยืนยันการขาย</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">ประวัติการขาย</h3>
          ${
            state.sales.length === 0
              ? `<div class="empty-state">ยังไม่มีรายการขาย</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>วันที่</th><th>สินค้า</th><th>ลูกค้า</th><th class="num">ขายสุทธิ</th><th class="num">ต้นทุน</th><th class="num">กำไร</th><th>จัดการ</th></tr></thead>
                  <tbody>
                    ${state.sales
                      .map(
                        (s) => `
                      <tr>
                        <td>${esc(s.date)}</td>
                        <td><strong>${esc(s.itemName)}</strong></td>
                        <td>${esc(s.customer)}</td>
                        <td class="num">${fmt(s.netRevenue)}</td>
                        <td class="num">${fmt(s.cogs)}</td>
                        <td class="num" style="color:${s.grossProfit >= 0 ? "var(--success)" : "var(--danger)"}; font-weight:700;">
                          ${fmt(s.grossProfit)}
                        </td>
                        <td>
                          ${
                            s.status === "COMPLETED"
                              ? `<button class="btn btn-sm btn-danger" data-reversesale="${s.id}">ยกเลิก/คืนของ</button>`
                              : `<span class="badge badge-danger">คืนสต็อกแล้ว</span>`
                          }
                        </td>
                      </tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
          }
        </div>
      `
          : `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">บันทึกค่าใช้จ่ายร้าน (ไม่เกี่ยวกับต้นทุนซื้อของ)</h3>
          <form id="expenseForm" class="form-grid">
            <div class="field">
              <label>หมวดหมู่</label>
              <select name="category">
                <option value="ค่าโฆษณา / ยิงแอด">ค่าโฆษณา / ยิงแอด</option>
                <option value="ค่ากล่อง / แพ็คของ">ค่ากล่อง / แพ็คของ</option>
                <option value="ค่าเช่า / ค่าน้ำ / ค่าไฟ">ค่าเช่า / ค่าน้ำ / ค่าไฟ</option>
                <option value="ค่าใช้จ่ายทั่วไป">ค่าใช้จ่ายทั่วไป</option>
              </select>
            </div>
            <div class="field">
              <label>รายละเอียด *</label>
              <input name="description" required placeholder="เช่น โปรโมทโพสต์ Facebook" />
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
          <h3 class="card-title" style="margin-bottom:12px;">รายการค่าใช้จ่ายทั้งหมด</h3>
          ${
            state.expenses.length === 0
              ? `<div class="empty-state">ยังไม่มีบันทึกค่าใช้จ่าย</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>วันที่</th><th>หมวดหมู่</th><th>รายละเอียด</th><th class="num">จำนวนเงิน</th><th>ลบ</th></tr></thead>
                  <tbody>
                    ${state.expenses
                      .map(
                        (e) => `<tr><td>${esc(e.date)}</td><td><span class="badge badge-muted">${esc(e.category)}</span></td><td>${esc(e.description)}</td><td class="num"><strong>${fmt(e.amount)}</strong></td><td><button class="btn btn-sm btn-danger" data-delexp="${e.id}">ลบ</button></td></tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
          }
        </div>
      `
      }
    `;
  }

  function bindSales() {
    document.querySelectorAll("[data-salestab]").forEach((b) => {
      b.addEventListener("click", () => {
        salesSubTab = b.dataset.salestab;
        render();
      });
    });

    if (salesSubTab === "sales") {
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
          });
          toast(`ขายสำเร็จ! กำไร ${fmt(sale.grossProfit)}`);
          render();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      document.querySelectorAll("[data-reversesale]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!confirm("ยืนยันยกเลิกรายการขายนี้และนำสินค้ากลับเข้าคลัง?")) return;
          Store.reverseSale(btn.dataset.reversesale);
          toast("ยกเลิกการขายและคืนสินค้าเข้าคลังแล้ว");
          render();
        });
      });
    } else {
      document.getElementById("expenseForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        Store.recordExpense({
          category: fd.get("category"),
          description: fd.get("description"),
          amount: fd.get("amount"),
          date: fd.get("date"),
        });
        toast("บันทึกค่าใช้จ่ายแล้ว");
        render();
      });
      document.querySelectorAll("[data-delexp]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!confirm("ยืนยันลบรายการค่าใช้จ่ายนี้?")) return;
          Store.deleteExpense(btn.dataset.delexp);
          toast("ลบค่าใช้จ่ายเรียบร้อยแล้ว");
          render();
        });
      });
    }
  }

  // =========================================================================
  // 4. ASSEMBLY & DISASSEMBLY (WITH PC PHOTO UPLOAD)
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
          <h1 class="page-title">ประกอบ / แยกชิ้นส่วน PC</h1>
          <p class="page-subtitle">รวมอะไหล่เป็นเครื่อง PC หรือแยกเครื่อง PC ออกขายเป็นอะไหล่แบบไม่นับสต็อกซ้ำ</p>
        </div>
        <div class="tabs" style="margin-bottom:0;">
          <button class="tab-btn ${assemblySubTab === "build" ? "active" : ""}" data-asmtab="build">🔧 ประกอบ PC</button>
          <button class="tab-btn ${assemblySubTab === "split" ? "active" : ""}" data-asmtab="split">🧩 แยกชิ้นส่วน PC</button>
        </div>
      </div>

      ${
        assemblySubTab === "build"
          ? `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">ประกอบ PC จากอะไหล่ในคลัง</h3>
          <form id="assemblyForm" class="form-grid">
            <div class="field field-full">
              <label>รูปภาพเครื่อง PC ที่ประกอบเสร็จ (ไม่บังคับ)</label>
              <div class="img-upload-box">
                <div class="img-preview" id="asmImgPreview">🖥️</div>
                <div>
                  <label class="btn btn-sm btn-primary" style="cursor:pointer;">
                    เลือกรูปเครื่อง PC
                    <input type="file" id="asmImgInput" accept="image/*" style="display:none;" />
                  </label>
                </div>
              </div>
            </div>
            <div class="field">
              <label>ชื่อเครื่อง PC ใหม่ *</label>
              <input name="pcName" required placeholder="เช่น Gaming PC R5 5600 + RTX 3060" />
            </div>
            <div class="field">
              <label>ค่าแรง / ค่าใช้จ่ายประกอบเพิ่ม (บาท)</label>
              <input name="laborCost" id="asmLabor" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field">
              <label>ราคาตั้งขาย (บาท)</label>
              <input name="expectedSellPrice" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field field-full">
              <label>ติ๊กเลือกอะไหล่ที่จะใช้ประกอบ (${availParts.length} ชิ้นพร้อมใช้)</label>
              ${
                availParts.length === 0
                  ? `<div class="empty-state" style="padding:16px;">ยังไม่มีอะไหล่ในคลัง — กดปุ่ม <strong>+ เพิ่ม/รับซื้อสินค้า</strong> ด้านบนเพื่อเพิ่มอะไหล่ก่อนครับ</div>`
                  : `<div style="max-height:240px; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:8px;">
                      ${availParts
                        .map(
                          (p) => `
                        <label style="display:flex; justify-content:space-between; align-items:center; padding:7px; border-bottom:1px solid var(--border); cursor:pointer;">
                          <span><input type="checkbox" class="asm-part-cb" value="${p.id}" data-cost="${Store.itemTotalCost(p)}" /> <strong>${esc(p.name)}</strong></span>
                          <strong>${fmt(Store.itemTotalCost(p))}</strong>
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
      `
          : `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">แยกชิ้นส่วน PC ออกขายแยก</h3>
          <form id="disassemblyForm" class="form-grid">
            <div class="field field-full">
              <label>เลือกเครื่อง PC ที่จะแยกชิ้นส่วน *</label>
              <select name="pcId" required>
                <option value="">-- เลือกเครื่องคอมพิวเตอร์ --</option>
                ${availPCs
                  .map(
                    (pc) =>
                      `<option value="${pc.id}">${esc(pc.name)} (ต้นทุน ${fmt(Store.itemTotalCost(pc))})</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="field">
              <label>วิธีแบ่งต้นทุนไปที่อะไหล่</label>
              <select name="allocationMethod">
                <option value="proportional">แบ่งตามสัดส่วนราคาตลาด (แนะนำ)</option>
                <option value="equal">หารเท่ากันทุกชิ้น</option>
              </select>
            </div>
            <div class="field">
              <label>มูลค่าของเสีย/ขายไม่ได้ (บาท)</label>
              <input name="scrapLoss" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="field field-full">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <label>รายการชิ้นส่วนที่แยกได้</label>
                <button type="button" class="btn btn-sm" id="addDisPartRow">+ เพิ่มชิ้นส่วน</button>
              </div>
              <div id="disPartsContainer"></div>
            </div>
            <div class="field-full" style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary" ${availPCs.length === 0 ? "disabled" : ""}>ยืนยันแยกชิ้นส่วน</button>
            </div>
          </form>
        </div>
      `
      }
    `;
  }

  function bindAssembly() {
    document.querySelectorAll("[data-asmtab]").forEach((b) => {
      b.addEventListener("click", () => {
        assemblySubTab = b.dataset.asmtab;
        render();
      });
    });

    if (assemblySubTab === "build") {
      let asmImage = "";
      document.getElementById("asmImgInput")?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          asmImage = await compressImage(file);
          document.getElementById("asmImgPreview").innerHTML = `<img src="${asmImage}" alt="pc" />`;
        } catch (err) {
          toast(err.message, "error");
        }
      });

      const updateTotal = () => {
        let sum = Number(document.getElementById("asmLabor")?.value || 0);
        document.querySelectorAll(".asm-part-cb:checked").forEach((cb) => {
          sum = Money.add(sum, cb.dataset.cost);
        });
        const el = document.getElementById("asmTotalPreview");
        if (el) el.textContent = fmt(sum);
      };
      document.querySelectorAll(".asm-part-cb").forEach((cb) => cb.addEventListener("change", updateTotal));
      document.getElementById("asmLabor")?.addEventListener("input", updateTotal);

      document.getElementById("assemblyForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const ids = Array.from(document.querySelectorAll(".asm-part-cb:checked")).map((c) => c.value);
        try {
          Store.recordAssembly({
            pcName: fd.get("pcName"),
            laborCost: fd.get("laborCost"),
            expectedSellPrice: fd.get("expectedSellPrice"),
            image: asmImage,
            componentIds: ids,
          });
          toast("ประกอบ PC ใหม่เรียบร้อยแล้ว!");
          navigate("inventory");
        } catch (err) {
          toast(err.message, "error");
        }
      });
    } else {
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
        addPartRow("การ์ดจอ (GPU)", "7000");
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
          toast("แยกชิ้นส่วนและแบ่งต้นทุน 100% เรียบร้อยแล้ว!");
          navigate("inventory");
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  }

  // =========================================================================
  // 5. CALCULATOR & MARKET (2 SIMPLE SUB-TABS)
  // =========================================================================
  function renderCalculator(state) {
    const q = marketSearch.trim().toLowerCase();
    const list = state.marketListings.filter(
      (m) => !q || `${m.productName} ${m.source} ${m.note}`.toLowerCase().includes(q)
    );

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">คำนวณราคาซื้อ &amp; ตลาดมือสอง</h1>
          <p class="page-subtitle">เช็กความคุ้มค่าก่อนซื้อของ และจดราคาขายจริงในตลาดไว้เทียบ</p>
        </div>
        <div class="tabs" style="margin-bottom:0;">
          <button class="tab-btn ${calcSubTab === "calc" ? "active" : ""}" data-calctab="calc">🧮 คำนวณราคาซื้อสูงสุด</button>
          <button class="tab-btn ${calcSubTab === "market" ? "active" : ""}" data-calctab="market">📈 บันทึกราคาตลาด (${state.marketListings.length})</button>
        </div>
      </div>

      ${
        calcSubTab === "calc"
          ? `
        <div class="grid-2">
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">กรอกข้อมูลดีลที่เจอ</h3>
            <form id="calcForm" class="form-grid">
              <div class="field field-full">
                <label>ชื่อสินค้า / สเปก *</label>
                <input id="cName" required placeholder="เช่น PC i5-12400F + RTX 3060" />
              </div>
              <div class="field">
                <label>ราคาที่คนขายตั้งไว้ (บาท)</label>
                <input id="cAsk" type="number" step="0.01" min="0" value="14000" />
              </div>
              <div class="field">
                <label>ราคาคาดว่าจะขายออกได้ (บาท)</label>
                <input id="cSell" type="number" step="0.01" min="0" value="18000" />
              </div>
              <div class="field">
                <label>ค่าซ่อม / ค่าอัปเกรดประเมิน (บาท)</label>
                <input id="cRepair" type="number" step="0.01" min="0" value="800" />
              </div>
              <div class="field">
                <label>ค่าเดินทาง / ขนส่ง (บาท)</label>
                <input id="cTrans" type="number" step="0.01" min="0" value="200" />
              </div>
              <div class="field field-full">
                <label>กำไรขั้นต่ำที่อยากได้ (บาท)</label>
                <input id="cTarget" type="number" step="0.01" min="0" value="2500" />
              </div>
              <div class="field-full" style="display:flex; justify-content:flex-end;">
                <button type="submit" class="btn btn-primary">บันทึกดีลเก็บไว้ดู</button>
              </div>
            </form>
          </div>
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">คำแนะนำ</h3>
            <div id="calcResultArea"></div>
          </div>
        </div>
      `
          : `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">จดราคาตลาดมือสอง</h3>
          <form id="marketForm" class="form-grid">
            <div class="field">
              <label>รุ่นสินค้า *</label>
              <input name="productName" required placeholder="เช่น RTX 3060 12GB" />
            </div>
            <div class="field">
              <label>ประเภทราคา</label>
              <select name="priceType">
                <option value="SOLD">ราคาขายจริง (Sold)</option>
                <option value="ASKING">ราคาตั้งขาย (Asking)</option>
              </select>
            </div>
            <div class="field">
              <label>ราคา (บาท) *</label>
              <input name="price" type="number" step="0.01" min="0" required />
            </div>
            <div class="field">
              <label>แหล่งที่มา</label>
              <input name="source" value="Facebook Marketplace" />
            </div>
            <div class="field-full" style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">บันทึกราคาตลาด</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">ราคาตลาดที่จดไว้ (${list.length})</h3>
            <div class="field" style="min-width:200px;">
              <input id="mktSearch" type="search" placeholder="ค้นหารุ่น..." value="${esc(marketSearch)}" />
            </div>
          </div>
          ${
            list.length === 0
              ? `<div class="empty-state">ยังไม่มีข้อมูลราคาตลาด</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>วันที่</th><th>รุ่นสินค้า</th><th>ประเภท</th><th class="num">ราคา</th><th>แหล่ง</th><th>ลบ</th></tr></thead>
                  <tbody>
                    ${list
                      .map(
                        (m) => `<tr><td>${esc(m.date)}</td><td><strong>${esc(m.productName)}</strong></td><td><span class="badge ${m.priceType === "SOLD" ? "badge-available" : "badge-repair"}">${m.priceType === "SOLD" ? "ขายจริง" : "ตั้งขาย"}</span></td><td class="num"><strong>${fmt(m.price)}</strong></td><td>${esc(m.source)}</td><td><button class="btn btn-sm btn-danger" data-delmkt="${m.id}">ลบ</button></td></tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
          }
        </div>
      `
      }
    `;
  }

  function bindCalculator() {
    document.querySelectorAll("[data-calctab]").forEach((b) => {
      b.addEventListener("click", () => {
        calcSubTab = b.dataset.calctab;
        render();
      });
    });

    if (calcSubTab === "calc") {
      const read = () => ({
        name: document.getElementById("cName")?.value.trim() || "",
        askingPrice: Number(document.getElementById("cAsk")?.value || 0),
        expectedSellingPrice: Number(document.getElementById("cSell")?.value || 0),
        repairCost: Number(document.getElementById("cRepair")?.value || 0),
        upgradeCost: 0,
        transportCost: Number(document.getElementById("cTrans")?.value || 0),
        targetProfit: Number(document.getElementById("cTarget")?.value || 0),
      });
      const update = () => {
        const res = Money.evaluateDeal(read());
        const reasons = {
          BUY: "คุ้มค่า! กำไรถึงเป้า ซื้อได้เลย",
          NEGOTIATE: `ยังมีกำไรแต่ต่ำกว่าเป้า ลองต่อราคาลงมาไม่เกิน ${fmt(res.maxPurchasePrice)}`,
          AVOID: "ไม่คุ้มทุน! ต้นทุนสูงกว่าราคาขาย",
          NEED_MORE_DATA: "กรุณากรอกราคาคาดว่าจะขายได้",
        };
        document.getElementById("calcResultArea").innerHTML = `
          <div class="decision-box decision-${res.decision}">
            <div style="font-size:22px; font-weight:800; margin-bottom:4px;">${res.decision}</div>
            <p style="margin:0 0 12px;">${reasons[res.decision]}</p>
            <div style="display:grid; grid-template-columns:1fr auto; gap:8px;">
              <span>ต้นทุนรวมทั้งหมด:</span><strong>${fmt(res.totalInvestment)}</strong>
              <span>ราคาซื้อสูงสุดที่ควรจ่าย:</span><strong style="font-size:16px;">${res.maxPurchasePrice != null ? fmt(res.maxPurchasePrice) : "—"}</strong>
              <span>กำไรคาดหวัง:</span><strong>${res.expectedProfit != null ? fmt(res.expectedProfit) : "—"}</strong>
            </div>
          </div>`;
      };
      ["cAsk", "cSell", "cRepair", "cTrans", "cTarget"].forEach((id) =>
        document.getElementById(id)?.addEventListener("input", update)
      );
      update();
      document.getElementById("calcForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = read();
        Store.saveDeal({ ...inp, ...Money.evaluateDeal(inp) });
        toast("บันทึกดีลไว้เรียบร้อยแล้ว");
      });
    } else {
      document.getElementById("marketForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        Store.addMarketListing({
          productName: fd.get("productName"),
          priceType: fd.get("priceType"),
          price: fd.get("price"),
          source: fd.get("source"),
        });
        toast("บันทึกราคาตลาดแล้ว");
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
  }

  // =========================================================================
  // 6. SETTINGS & BACKUP
  // =========================================================================
  function renderSettings(state) {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">สำรองข้อมูล &amp; ตั้งค่าร้าน</h1>
          <p class="page-subtitle">ตั้งชื่อร้าน สำรองข้อมูล (รวมรูปภาพ) หรือส่งออกไฟล์ Excel (.csv)</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">ชื่อร้านของคุณ</h3>
          <form id="settingsForm" class="form-grid">
            <div class="field field-full">
              <input name="shopName" value="${esc(state.settings.shopName)}" required />
            </div>
            <div class="field-full">
              <button type="submit" class="btn btn-primary">บันทึกชื่อร้าน</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">สำรองข้อมูล &amp; ส่งออกไฟล์</h3>
          <div class="btn-group" style="margin-bottom:12px;">
            <button class="btn btn-primary" id="exportJsonBtn">⬇️ สำรองข้อมูล (.json)</button>
            <label class="btn" style="cursor:pointer;">
              ⬆️ กู้คืนข้อมูล (.json)
              <input type="file" id="importJsonInput" accept=".json" style="display:none;" />
            </label>
          </div>
          <div class="btn-group" style="margin-bottom:12px;">
            <button class="btn" id="exportInvCsvBtn">📄 ส่งออกคลัง (.csv)</button>
            <button class="btn" id="exportSalesCsvBtn">📄 ส่งออกยอดขาย (.csv)</button>
          </div>
          <hr style="border:none; border-top:1px solid var(--border); margin:12px 0;" />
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
      Store.updateSettings({ shopName: new FormData(e.target).get("shopName").trim() });
      toast("บันทึกชื่อร้านแล้ว");
      render();
    });
    document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
      downloadFile(`pc-trade-backup-${Store.todayYMD()}.json`, Store.exportBackupJSON(), "application/json");
      toast("ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว");
    });
    document.getElementById("importJsonInput")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Store.importBackupJSON(reader.result);
          toast("กู้คืนข้อมูลสำเร็จ!");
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
        ["รหัส", "วันที่ซื้อ", "ประเภท", "ชื่อสินค้า", "สถานะ", "ต้นทุนรวม", "ราคาตั้งขาย"],
        s.inventory.map((i) => [i.id, i.purchaseDate, i.category, i.name, i.status, Store.itemTotalCost(i), i.expectedSellPrice])
      );
      downloadFile(`inventory-${Store.todayYMD()}.csv`, csv, "text/csv;charset=utf-8");
    });
    document.getElementById("exportSalesCsvBtn")?.addEventListener("click", () => {
      const s = Store.getState();
      const csv = toCSV(
        ["วันที่", "สินค้า", "ลูกค้า", "ขายสุทธิ", "ต้นทุน", "กำไรขั้นต้น"],
        s.sales.map((x) => [x.date, x.itemName, x.customer, x.netRevenue, x.cogs, x.grossProfit])
      );
      downloadFile(`sales-${Store.todayYMD()}.csv`, csv, "text/csv;charset=utf-8");
    });
    document.getElementById("loadSampleBtn")?.addEventListener("click", () => {
      if (!confirm("โหลดข้อมูลตัวอย่างจะทับข้อมูลปัจจุบัน ยืนยันหรือไม่?")) return;
      Store.loadSampleData();
      toast("โหลดข้อมูลตัวอย่างแล้ว");
      navigate("dashboard");
    });
    document.getElementById("clearAllBtn")?.addEventListener("click", () => {
      if (!confirm("ยืนยันล้างข้อมูลทั้งหมด?")) return;
      Store.clearAllData();
      toast("ล้างข้อมูลทั้งหมดแล้ว");
      navigate("dashboard");
    });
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
      case "sales":
        container.innerHTML = renderSales(state);
        bindSales();
        break;
      case "assembly":
        container.innerHTML = renderAssembly(state);
        bindAssembly();
        break;
      case "calculator":
        container.innerHTML = renderCalculator(state);
        bindCalculator();
        break;
      case "settings":
        container.innerHTML = renderSettings(state);
        bindSettings();
        break;
    }
  }

  function openCloudModal() {
    const user = window.Cloud?.getUser();
    if (user) {
      openModal(`
        <div class="card-header">
          <div>
            <h3 class="card-title">☁️ ซิงก์ข้อมูลคลาวด์ (เปิดใช้งานอยู่)</h3>
            <p class="card-desc">บัญชี: <strong>${esc(user.email)}</strong></p>
          </div>
          <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
        </div>
        <p style="font-size:13px; color:var(--text-muted); margin-top:0;">
          ข้อมูลสินค้า รูปภาพ ยอดขาย และค่าใช้จ่ายของคุณจะซิงก์ระหว่างมือถือและคอมพิวเตอร์อัตโนมัติเมื่อล็อกอินด้วยอีเมลเดียวกัน
        </p>
        <div class="btn-group" style="justify-content:flex-end; margin-top:16px;">
          <button type="button" class="btn" id="cloudManualPullBtn">🔄 ดึงข้อมูลล่าสุดตอนนี้</button>
          <button type="button" class="btn btn-danger" id="cloudSignOutBtn">ออกจากระบบ</button>
        </div>
      `);
      document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
      document.getElementById("cloudManualPullBtn")?.addEventListener("click", async () => {
        await window.Cloud.pullFromCloud();
        toast("ซิงก์ข้อมูลล่าสุดแล้ว");
        closeModal();
      });
      document.getElementById("cloudSignOutBtn")?.addEventListener("click", async () => {
        await window.Cloud.signOut();
        toast("ออกจากระบบคลาวด์แล้ว");
        closeModal();
      });
      return;
    }

    let mode = "signin";
    const renderForm = () => {
      openModal(`
        <div class="card-header">
          <div>
            <h3 class="card-title">☁️ ${mode === "signin" ? "เข้าสู่ระบบซิงก์ข้อมูล" : "สมัครบัญชีซิงก์ข้อมูลฟรี"}</h3>
            <p class="card-desc">ใช้อีเมลเดียวกันทั้งในมือถือและคอมพิวเตอร์ ข้อมูลและรูปจะตรงกันอัตโนมัติ (ฟรี 100%)</p>
          </div>
          <button class="btn btn-sm" id="closeModalBtn" type="button">ปิด</button>
        </div>
        <div class="tabs">
          <button type="button" class="tab-btn ${mode === "signin" ? "active" : ""}" id="tabSignIn">เข้าสู่ระบบ</button>
          <button type="button" class="tab-btn ${mode === "signup" ? "active" : ""}" id="tabSignUp">สมัครบัญชีใหม่</button>
        </div>
        <form id="cloudAuthForm" class="form-grid">
          <div class="field field-full">
            <label>อีเมล *</label>
            <input name="email" type="email" required placeholder="name@example.com" />
          </div>
          <div class="field field-full">
            <label>รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) *</label>
            <input name="password" type="password" minlength="6" required placeholder="••••••" />
          </div>
          <div id="cloudAuthMsg" class="field-full" style="font-size:12px; color:var(--danger); display:none;"></div>
          <div class="field-full" style="display:flex; justify-content:flex-end; gap:8px;">
            <button type="submit" class="btn btn-primary" id="cloudSubmitBtn">
              ${mode === "signin" ? "เข้าสู่ระบบ" : "สมัครและเริ่มซิงก์เลย"}
            </button>
          </div>
        </form>
      `);

      document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
      document.getElementById("tabSignIn")?.addEventListener("click", () => {
        mode = "signin";
        renderForm();
      });
      document.getElementById("tabSignUp")?.addEventListener("click", () => {
        mode = "signup";
        renderForm();
      });
      document.getElementById("cloudAuthForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const email = fd.get("email").trim();
        const password = fd.get("password");
        const msgEl = document.getElementById("cloudAuthMsg");
        const submitBtn = document.getElementById("cloudSubmitBtn");
        msgEl.style.display = "none";
        submitBtn.disabled = true;
        submitBtn.textContent = "กำลังดำเนินการ...";
        try {
          if (mode === "signin") {
            await window.Cloud.signIn(email, password);
            toast("เข้าสู่ระบบสำเร็จ! ซิงก์ข้อมูลเรียบร้อย");
            closeModal();
            render();
          } else {
            const res = await window.Cloud.signUp(email, password);
            if (res.needsEmailConfirm) {
              msgEl.style.display = "block";
              msgEl.style.color = "var(--success)";
              msgEl.textContent = "สมัครสำเร็จ! กรุณากดยืนยันในอีเมลของคุณ แล้วกลับมาเข้าสู่ระบบครับ";
              submitBtn.disabled = false;
              submitBtn.textContent = "สมัครและเริ่มซิงก์เลย";
            } else {
              toast("สมัครและเชื่อมต่อซิงก์ข้อมูลเรียบร้อย!");
              closeModal();
              render();
            }
          }
        } catch (err) {
          msgEl.style.display = "block";
          msgEl.style.color = "var(--danger)";
          msgEl.textContent = err.message;
          submitBtn.disabled = false;
          submitBtn.textContent = mode === "signin" ? "เข้าสู่ระบบ" : "สมัครและเริ่มซิงก์เลย";
        }
      });
    };
    renderForm();
  }

  function init() {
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

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.view));
    });
    document.getElementById("quickPurchaseBtn")?.addEventListener("click", openPurchaseModal);
    document.getElementById("cloudAuthBtn")?.addEventListener("click", openCloudModal);

    if (window.Cloud) {
      const cloudBtn = document.getElementById("cloudAuthBtn");
      window.Cloud.init({
        onStatus: ({ status, user }) => {
          if (!cloudBtn) return;
          if (!user) {
            cloudBtn.textContent = "☁️ ซิงก์มือถือ/คอม";
            cloudBtn.classList.remove("btn-success");
          } else if (status === "syncing") {
            cloudBtn.textContent = "⏳ กำลังซิงก์...";
          } else if (status === "error") {
            cloudBtn.textContent = "⚠️ ซิงก์ไม่สำเร็จ";
          } else {
            cloudBtn.textContent = "☁️ ซิงก์แล้ว";
          }
        },
        onRemote: (remoteState) => {
          Store.replaceStateFromCloud(remoteState);
          render();
        },
      });
    }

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
    document.getElementById("modalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "modalBackdrop") closeModal();
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
