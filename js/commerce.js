/* ==========================================================================
   TechFix — محرك المتجر والماليات والاستردادات والنزاعات والمحادثة
   يتبع نفس نمط النواة: كل إجراء يتحقق من (الدور + الملكية + الحالة) ثم يعدّل الحالة.
   الماليات تُحسب دائمًا من الكيانات (طلبات الخدمة، طلبات المتجر، الاستردادات، التسويات)
   فلا يوجد رقم مخزّن منفصل قد يخالف مصدره.
   كل ما هو غير مؤكد في وثائق المنتج موسوم «توضيحي» في الواجهة.
   ========================================================================== */
(function () {
  "use strict";
  const { L, ui: U } = TF;
  const C = (TF.C = {});
  let seeding = null;
  const S = () => seeding || TF.get();
  const MIN = TF.MIN, HOUR = TF.HOUR, DAY = TF.DAY;
  const ago = (ms) => Date.now() - ms;
  const uid = (k) => {
    const q = S().seqs;
    q[k] = (q[k] || 0) + 1;
    return q[k];
  };
  const fail = (code, msg) => ({ ok: false, code, msg: msg || L.ERR[code] || "تعذر تنفيذ الإجراء." });
  const OK = (extra) => {
    TF.save();
    return { ok: true, ...extra };
  };
  const need = (role) => {
    const m = TF.me();
    return m && m.role === role ? m : null;
  };
  const notify = (to, text, link) =>
    S().notifs.unshift({
      id: "n" + Math.random().toString(36).slice(2, 8),
      to,
      text,
      link,
      t: Date.now(),
      read: false,
    });
  const audit = (action, target, note = "") => {
    const m = TF.me();
    S().audit.unshift({
      id: "au" + uid("audit"),
      t: Date.now(),
      actor: m ? m.user.name : "النظام",
      role: m ? m.role : "system",
      action,
      target,
      note,
    });
  };
  C.audit = audit;

  /* ------------------------------------------------------------------ قواميس */
  Object.assign(L.PAYSTATE, { REFUNDED: "تم الاسترداد", PART_REFUND: "مسترد جزئيًا" });
  Object.assign(L.ERR, {
    EMPTY_CART: "السلة فارغة.",
    STOCK: "الكمية المطلوبة غير متوفرة.",
    NO_SHOP: "لا يوجد متجر معتمد لحسابك بعد.",
    SHOP_LOCKED: "متجرك غير معتمد أو موقوف حاليا، لذلك لا يمكن تنفيذ هذا الإجراء.",
    REFUND_EXCEEDS: "المبلغ يتجاوز المتبقي القابل للاسترداد.",
    HAS_ORDERS: "لا يمكن حذف منتج ورد عليه طلبات. أخفِه من المتجر بدلا من حذفه.",
    WINDOW: "انتهت مدة الإرجاع لهذا الطلب.",
  });
  const ORDER_ST = {
    AWAITING_PAYMENT: ["بانتظار الدفع", "warn"],
    NEW: ["جديد", "warn"],
    PREPARING: ["قيد التجهيز", "info"],
    SHIPPED: ["تم الشحن", "live"],
    DELIVERED: ["تم التسليم", "ok"],
    CANCELLED: ["ملغي", "bad"],
    RETURNED: ["مرتجع", "bad"],
  };
  const ORDER_PAY = {
    PENDING: "لم يُدفع بعد",
    PAID: "مدفوع",
    FAILED: "فشلت المحاولة الأخيرة",
    REFUNDED: "تم الاسترداد",
    PART_REFUND: "مسترد جزئيًا",
  };
  const REFUND_ST = { PENDING_REVIEW: ["بانتظار قرار المشرف", "warn"], REFUNDED: ["تم الاسترداد", "ok"], REJECTED: ["مرفوض", "bad"] };
  const REFUND_KIND = { CANCEL: "إلغاء بعد الدفع", RETURN: "إرجاع منتج", DISPUTE: "قرار نزاع" };
  const DISPUTE_ST = { OPEN: ["مفتوح", "warn"], IN_REVIEW: ["قيد المراجعة", "info"], RESOLVED: ["تم الحل", "ok"] };
  const DISPUTE_KIND = {
    SERVICE: "ملاحظة على التنفيذ",
    NO_SHOW_ENGINEER: "عدم حضور المهندس",
    NO_SHOW_CUSTOMER: "غياب العميل",
    EXTRA_QUOTE: "خلاف على عرض إضافي",
  };
  const SHOP_ST = { PENDING: ["قيد المراجعة", "warn"], APPROVED: ["معتمد", "ok"], REJECTED: ["مرفوض", "bad"], SUSPENDED: ["موقوف", "bad"] };
  const MOVE = {
    OPENING: "رصيد افتتاحي",
    ADD: "توريد",
    SALE: "بيع",
    CANCEL_RETURN: "إرجاع بسبب إلغاء",
    COUNT_UP: "تسوية بعد جرد (زيادة)",
    COUNT_DOWN: "تسوية بعد جرد (نقص)",
    DAMAGED: "تالف",
    RETURN_RESTOCK: "إرجاع بعد الفحص (عاد للمخزون)",
    RETURN_DAMAGED: "مرتجع تالف (لم يعد للمخزون)",
  };
  const CATS = ["كاميرات", "إنتركم", "شبكات", "أقمار صناعية", "ملحقات"];
  Object.assign(C, { ORDER_ST, ORDER_PAY, REFUND_ST, REFUND_KIND, DISPUTE_ST, DISPUTE_KIND, SHOP_ST, MOVE, CATS });
  const chip = (map, k) => `<span class="chip chip--${(map[k] || [])[1] || ""}">${(map[k] || ["—"])[0]}</span>`;
  C.chip = chip;
  C.subs = (k) => (S().settings.subs && S().settings.subs[k]) || L.SERVICES[k].subs;

  /* --------------------------------------------------------------- البيانات */
  C.prod = (id) => S().products.find((p) => p.id === id);
  C.shop = (id) => S().shops.find((s) => s.id === id);
  C.order = (id) => S().orders.find((o) => o.id === id);
  C.myShop = () => {
    const m = TF.me();
    return m ? S().shops.find((s) => s.ownerId === m.id) : null;
  };
  C.stockState = (p) => (p.qty <= 0 ? "OUT" : p.qty <= p.threshold ? "LOW" : "OK");
  C.discount = (p) => (p.compareAt && p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0);
  C.visible = (p) => {
    const s = C.shop(p.shopId);
    return p.status === "ACTIVE" && !!s && s.status === "APPROVED";
  };
  C.orderPay = (o) => {
    const p = o.payment;
    if (p.refunded > 0) return p.refunded >= p.paid ? "REFUNDED" : "PART_REFUND";
    if (p.paid >= o.total) return "PAID";
    return p.lastFail ? "FAILED" : "PENDING";
  };
  C.moneyFmt = (n) => Number(n || 0).toLocaleString("en-US");
  C.refundOf = (type, ref) => S().refunds.filter((x) => x.type === type && x.ref === ref);
  C.pendingRefund = (type, ref) => S().refunds.find((x) => x.type === type && x.ref === ref && x.status === "PENDING_REVIEW");
  C.disputeOf = (rid) => S().disputes.filter((d) => d.requestId === rid);
  C.chat = (rid) => S().chats[rid] || [];

  // حركة مخزون: الرصيد = مجموع الحركات دائما، ولا ينزل تحت الصفر.
  function move(p, type, delta, note, orderId, t) {
    const prev = p.qty, next = prev + delta;
    if (next < 0) return false;
    p.qty = next;
    S().moves.unshift({
      id: "m" + uid("move"),
      pid: p.id,
      shopId: p.shopId,
      type,
      delta,
      balance: next,
      note: note || "",
      orderId: orderId || null,
      t: t || Date.now(),
    });
    const shop = C.shop(p.shopId);
    if (shop && t == null) {
      if (next === 0 && prev > 0) notify("e:" + shop.ownerId, `نفد مخزون «${p.name}».`, "inventory.html");
      else if (next > 0 && next <= p.threshold && prev > p.threshold) notify("e:" + shop.ownerId, `مخزون «${p.name}» على وشك النفاد (${next} قطعة).`, "inventory.html");
    }
    return true;
  }
  C.move = move;

  /* ------------------------------------------------------------ بيانات تجريبية */
  TF.extendSeed = (st) => {
    seeding = st;
    try {
      seedAll(st);
    } finally {
      seeding = null;
    }
  };
  const seedAll = (st) => {
    st.seqs = { audit: 0, move: 0, refund: 3, dispute: 1, order: 2090, product: 11, shop: 3, settlement: 1 };
    Object.assign(st.settings, { gatewayPct: 2.5, shopCommission: 15, cancelFee: 0, shipping: 60, returnDays: 14, carrier: "J&T Express", subs: null, responseMinutes: 15, quoteHours: 48, debtLimit: 0, provider: "MOCK" });
    st.customers.forEach((c) => ((c.account = "ACTIVE"), (c.createdAt = ago(40 * DAY))));
    const eng = (id) => st.engineers.find((e) => e.id === id);
    Object.assign(eng("e1"), { hasShop: true, shop: "هاي لاين للأنظمة الذكية" });
    Object.assign(eng("e3"), { hasShop: true, shop: "عالم الشبكات" });
    Object.assign(eng("e5"), { hasShop: true, shop: "الحديثة للأقمار الصناعية" });
    st.shops = [
      { id: "s1", ownerId: "e1", name: "هاي لاين للأنظمة الذكية", desc: "كاميرات مراقبة وأنظمة إنتركم وملحقاتها بخامات أصلية وضمان.", phone: "0111 222 3344", city: "الدقي", status: "APPROVED", createdAt: ago(60 * DAY) },
      { id: "s2", ownerId: "e3", name: "عالم الشبكات", desc: "راوترات ونقاط وصول وكابلات ومعدات شبكات منزلية وتجارية.", phone: "0100 777 8899", city: "العجوزة", status: "APPROVED", createdAt: ago(45 * DAY) },
      { id: "s3", ownerId: "e5", name: "الحديثة للأقمار الصناعية", desc: "أجهزة استقبال وأطباق وملحقات.", phone: "0155 444 5566", city: "الجيزة", status: "PENDING", createdAt: ago(2 * DAY) },
    ];
    const P = (id, shopId, name, sku, category, price, compareAt, open, threshold = 3, desc = "") => ({ id, shopId, name, sku, category, price, compareAt, qty: 0, open, threshold, desc, status: "ACTIVE", image: { name: sku.toLowerCase() + ".jpg", ok: true }, createdAt: ago(50 * DAY) });
    st.products = [
      P("p1", "s1", "كاميرا IP خارجية 4MP", "CAM-IP4", "كاميرات", 1250, 1450, 9, 3, "كاميرا مراقبة شبكية للاستخدام الخارجي بدقة 4 ميجابكسل ورؤية ليلية. المواصفات والضمان يحددهما المتجر."),
      P("p2", "s1", "جهاز تسجيل 4 قنوات", "DVR-4", "كاميرات", 600, null, 13, 3, "جهاز تسجيل لأربع كاميرات مع مشاهدة عن بعد."),
      P("p3", "s1", "مصدر طاقة مركزي 12V", "PSU-12", "ملحقات", 200, null, 4, 3, "مصدر طاقة مركزي لتشغيل عدة كاميرات."),
      P("p4", "s1", "شاشة إنتركم مرئي 7 بوصة", "INT-V7", "إنتركم", 1900, 2200, 0, 2, "شاشة إنتركم مرئي ملونة مع سماعة."),
      P("p5", "s1", "كابل شبكة Cat6 — 100م", "NET-C6", "شبكات", 890, null, 16, 3, "لفة كابل Cat6 بطول 100 متر."),
      P("p6", "s2", "راوتر Wi-Fi 6 ثنائي النطاق", "RT-W6", "شبكات", 1450, 1700, 10, 3, "راوتر منزلي بتغطية واسعة وسرعات عالية."),
      P("p7", "s2", "نقطة وصول سقفية", "AP-CE", "شبكات", 700, null, 8, 3, "نقطة وصول للتركيب السقفي في المباني والمحال."),
      P("p8", "s2", "موزع شبكة 8 منافذ", "SW-8", "شبكات", 150, null, 24, 5, "موزع شبكة غير مُدار بثمانية منافذ."),
      P("p9", "s3", "LNB رباعي المخارج", "SAT-440", "أقمار صناعية", 480, null, 12, 3, "LNB رباعي المخارج لأطباق الاستقبال."),
      P("p10", "s3", "جهاز استقبال HD", "SAT-RX", "أقمار صناعية", 650, 750, 7, 3, "جهاز استقبال بدقة عالية."),
    ];
    st.moves = [];
    st.products.forEach((p) => move(p, "OPENING", p.open, "رصيد افتتاحي", null, ago(50 * DAY)));
    st.carts = { c1: [], c2: [], c3: [] };
    st.orders = [];
    const mkOrder = (o) => {
      const items = o.items.map(([pid, qty]) => {
        const p = C.prod(pid);
        return { pid, name: p.name, sku: p.sku, price: p.price, qty };
      });
      const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0), shipping = st.settings.shipping;
      const ord = {
        id: o.id, customerId: o.c, shopId: o.s, items, subtotal, shipping, total: subtotal + shipping,
        method: o.method, status: o.status, carrier: st.settings.carrier, tracking: o.tracking || "",
        commissionRate: st.settings.shopCommission, createdAt: ago(o.age),
        address: { name: o.name, phone: o.phone, text: o.addr },
        payment: { paid: 0, refunded: 0, attempt: null, lastFail: o.failed ? { at: ago(o.age - 5 * MIN), ref: "PAY-FAIL01" } : null, history: [] },
        returnReq: null, cancelReason: "", deliveredAt: o.delivered ? ago(o.delivered) : null,
        events: o.events.map(([age, s, text]) => ({ t: ago(age), st: s, text })),
      };
      items.forEach((i) => move(C.prod(i.pid), "SALE", -i.qty, "طلب " + o.id, o.id, ago(o.age)));
      if (o.paid) {
        ord.payment.paid = ord.total;
        ord.payment.history.push({ t: ago(o.paid), amount: ord.total, ref: o.method === "ONLINE" ? "PAY-" + o.id.slice(2) : "COD", method: o.method });
      }
      st.orders.push(ord);
      return ord;
    };
    const addr1 = "شارع التحرير، الدقي، الجيزة";
    mkOrder({ id: "O-2050", c: "c3", s: "s1", items: [["p5", 1]], method: "ONLINE", status: "CANCELLED", age: 6 * DAY, paid: 6 * DAY, name: "هبة جمال", phone: "0101 987 6543", addr: "شارع الحرية، العجوزة", events: [[6 * DAY, "NEW", "تم الدفع وإرسال الطلب للمتجر"], [5 * DAY, "CANCELLED", "ألغى العميل الطلب"]] });
    const o50 = C.order("O-2050");
    o50.cancelReason = "غيرت رأيي";
    move(C.prod("p5"), "CANCEL_RETURN", 1, "إلغاء طلب O-2050", "O-2050", ago(5 * DAY));
    mkOrder({ id: "O-2060", c: "c2", s: "s2", items: [["p8", 3]], method: "COD", status: "DELIVERED", age: 12 * DAY, paid: 9 * DAY, delivered: 9 * DAY, tracking: "JT55021904", name: "منى السيد", phone: "0112 345 6789", addr: "شارع سوريا، المهندسين", events: [[12 * DAY, "NEW", "طلب جديد (الدفع عند الاستلام)"], [11 * DAY, "PREPARING", "بدأ المتجر التجهيز"], [10 * DAY, "SHIPPED", "تم الشحن عبر J&T Express"], [9 * DAY, "DELIVERED", "تم التسليم وتحصيل المبلغ"]] });
    C.order("O-2060").codCollected = { at: ago(7 * DAY), by: "إدارة المنصة" };
    mkOrder({ id: "O-2070", c: "c3", s: "s2", items: [["p7", 2]], method: "ONLINE", status: "SHIPPED", age: 2 * DAY, paid: 2 * DAY, tracking: "JT55087112", name: "هبة جمال", phone: "0101 987 6543", addr: "شارع الحرية، العجوزة", events: [[2 * DAY, "NEW", "تم الدفع وإرسال الطلب للمتجر"], [DAY + 6 * HOUR, "PREPARING", "بدأ المتجر التجهيز"], [DAY, "SHIPPED", "تم الشحن عبر J&T Express"]] });
    mkOrder({ id: "O-2074", c: "c1", s: "s2", items: [["p6", 1], ["p8", 1]], method: "ONLINE", status: "DELIVERED", age: 7 * DAY, paid: 7 * DAY, delivered: 4 * DAY, tracking: "JT55040231", name: "طارق محمود", phone: "0100 123 4567", addr: addr1, events: [[7 * DAY, "NEW", "تم الدفع وإرسال الطلب للمتجر"], [6 * DAY, "PREPARING", "بدأ المتجر التجهيز"], [5 * DAY, "SHIPPED", "تم الشحن عبر J&T Express"], [4 * DAY, "DELIVERED", "تم التسليم"]] });
    mkOrder({ id: "O-2081", c: "c1", s: "s1", items: [["p1", 1], ["p3", 2]], method: "COD", status: "PREPARING", age: DAY, name: "طارق محمود", phone: "0100 123 4567", addr: addr1, events: [[DAY, "NEW", "طلب جديد (الدفع عند الاستلام)"], [20 * HOUR, "PREPARING", "بدأ المتجر التجهيز"]] });
    mkOrder({ id: "O-2085", c: "c2", s: "s1", items: [["p5", 1]], method: "COD", status: "NEW", age: 3 * HOUR, name: "منى السيد", phone: "0112 345 6789", addr: "شارع سوريا، المهندسين", events: [[3 * HOUR, "NEW", "طلب جديد (الدفع عند الاستلام)"]] });
    mkOrder({ id: "O-2090", c: "c1", s: "s1", items: [["p2", 1]], method: "ONLINE", status: "AWAITING_PAYMENT", age: 2 * HOUR, failed: true, name: "طارق محمود", phone: "0100 123 4567", addr: addr1, events: [[2 * HOUR, "AWAITING_PAYMENT", "بانتظار الدفع الإلكتروني"]] });
    st.seqs.order = 2090;

    // طلبات خدمة إضافية لتغطية النزاع والاسترداد
    const quote = (id, status, items, duration) => ({ id, kind: "MAIN", status, items, duration, notes: "", total: items.reduce((a, i) => a + i.qty * i.price, 0), at: ago(3 * DAY) });
    const base = { rejectedBy: [], quotes: [], payment: null, rating: null, dispute: null, cancelReason: "" };
    st.requests.unshift(
      {
        ...base, id: "R-1057", customerId: "c2", service: "CCTV", sub: "صيانة وإصلاح", desc: "جهاز التسجيل لا يحفظ المقاطع وكاميرا واحدة لا تعمل.",
        address: "شارع سوريا، المهندسين", area: "المهندسين", lat: 30.0555, lng: 31.2, when: { date: TF.dayISO(-1), slot: "NOON" },
        status: "COMPLETION_PENDING", engineerId: "e1", createdAt: ago(3 * DAY),
        quotes: [quote("Q-1057a", "ACCEPTED", [{ type: "LABOR", desc: "فحص وإصلاح", qty: 1, price: 700 }, { type: "MATERIAL", desc: "قرص تخزين 1 تيرا", qty: 1, price: 800 }], "ساعتان")],
        payment: { method: "ONLINE", paid: 1500, refunded: 0, status: "PAID", paidAt: ago(2 * DAY), attempt: null, history: [{ t: ago(2 * DAY), amount: 1500, ref: "PAY-1057A", method: "ONLINE" }] },
        dispute: { id: "D-1", text: "الكاميرا الثالثة ما زالت لا تعمل بعد انتهاء العمل.", at: ago(2 * HOUR) },
        events: [[3 * DAY, "REQUESTED", "أرسلت الطلب"], [3 * DAY - 10 * MIN, "ENGINEER_SELECTED", "اختارتك العميلة"], [2 * DAY + 20 * HOUR, "ENGINEER_ACCEPTED", "قبلت الطلب"], [2 * DAY + 19 * HOUR, "QUOTE_SENT", "أرسلت عرض السعر"], [2 * DAY, "CONFIRMED", "تم الدفع إلكترونيا — تم تأكيد الحجز"], [5 * HOUR, "COMPLETION_PENDING", "أنهيت العمل"], [2 * HOUR, "COMPLETION_PENDING", "أبلغت العميلة عن ملاحظة على التنفيذ"]].map(([a, s, text]) => ({ t: ago(a), st: s, text })),
      },
      {
        ...base, id: "R-1058", customerId: "c3", service: "NETWORK", sub: "مد شبكة كابلات", desc: "مد كابلات شبكة لغرفتين.",
        address: "شارع الحرية، العجوزة", area: "العجوزة", lat: 30.0605, lng: 31.2095, when: { date: TF.dayISO(-2), slot: "MORNING" },
        status: "CANCELLED", engineerId: "e1", cancelReason: "وجدت مهندسا آخر", createdAt: ago(5 * DAY),
        quotes: [quote("Q-1058a", "ACCEPTED", [{ type: "LABOR", desc: "أجر المد والتركيب", qty: 1, price: 500 }, { type: "MATERIAL", desc: "كابل شبكة بالمتر", qty: 10, price: 30 }], "نصف يوم")],
        payment: { method: "ONLINE", paid: 800, refunded: 800, status: "PAID", paidAt: ago(4 * DAY), attempt: null, history: [{ t: ago(4 * DAY), amount: 800, ref: "PAY-1058A", method: "ONLINE" }] },
        events: [[5 * DAY, "REQUESTED", "أرسلت الطلب"], [4 * DAY, "CONFIRMED", "تم الدفع إلكترونيا — تم تأكيد الحجز"], [3 * DAY + 6 * HOUR, "CANCELLED", "ألغيت الطلب"]].map(([a, s, text]) => ({ t: ago(a), st: s, text })),
      },
    );
    st.requests.sort((a, b) => b.createdAt - a.createdAt);
    st.refunds = [
      { id: "RF-1", kind: "CANCEL", type: "order", ref: "O-2050", requested: 950, fee: 0, reason: "إلغاء طلب بعد الدفع الإلكتروني", by: "system", status: "PENDING_REVIEW", createdAt: ago(5 * DAY), decidedAt: null, decidedBy: "", note: "", amountRefunded: 0, manual: false },
      { id: "RF-2", kind: "CANCEL", type: "service", ref: "R-1058", requested: 800, fee: 0, reason: "إلغاء حجز بعد الدفع الإلكتروني", by: "system", status: "REFUNDED", createdAt: ago(3 * DAY + 6 * HOUR), decidedAt: ago(3 * DAY), decidedBy: "إدارة المنصة", note: "تمت الموافقة", amountRefunded: 800, manual: false },
      { id: "RF-3", kind: "RETURN", type: "order", ref: "O-2074", requested: 156, cause: "DEFECTIVE", shipPart: 6, fee: 0, reason: "الموزع لا يعمل", by: "customer", status: "PENDING_REVIEW", createdAt: ago(3 * HOUR), decidedAt: null, decidedBy: "", note: "", amountRefunded: 0, manual: false },
    ];
    C.order("O-2050").payment.refundReqSeed = undefined;
    C.order("O-2074").returnReq = { status: "REQUESTED", stage: "REQUESTED", cause: "DEFECTIVE", shipPart: 6, refundId: "RF-3", items: [{ pid: "p8", qty: 1 }], amount: 156, reason: "الموزع لا يعمل", at: ago(3 * HOUR) };
    st.disputes = [
      { id: "D-1", kind: "SERVICE", requestId: "R-1057", by: "customer", text: "الكاميرا الثالثة ما زالت لا تعمل بعد انتهاء العمل.", status: "OPEN", createdAt: ago(2 * HOUR), resolution: null, events: [{ t: ago(2 * HOUR), text: "فتح العميل البلاغ" }] },
    ];
    st.chats = {
      "R-1060": [
        { from: "customer", text: "السلام عليكم، هل ستصل في الموعد المحدد؟", t: ago(5 * HOUR) },
        { from: "engineer", text: "وعليكم السلام، نعم إن شاء الله في الفترة المسائية.", t: ago(4 * HOUR) },
      ],
    };
    st.settlements = [{ id: "ST-1", party: "engineer", partyId: "e1", amount: 1000, note: "تسوية تجريبية", by: "إدارة المنصة", t: ago(5 * DAY) }];
    st.audit = [
      { id: "au0", t: ago(60 * DAY), actor: "إدارة المنصة", role: "admin", action: "اعتماد متجر", target: "هاي لاين للأنظمة الذكية", note: "" },
      { id: "au00", t: ago(5 * DAY), actor: "إدارة المنصة", role: "admin", action: "تسوية مالية", target: "أحمد حسن", note: "ST-1 بقيمة 1,000 ج.م" },
      { id: "au000", t: ago(3 * DAY), actor: "إدارة المنصة", role: "admin", action: "قرار استرداد", target: "RF-2", note: "تمت الموافقة" },
    ];
    st.seqs.audit = 3;
    st.reviews.forEach((v, i) => ((v.id = "v" + (i + 1)), (v.hidden = false), (v.rid = ["R-1048", "R-1040", "R-1044"][i])));
    st.notifs.unshift(
      { id: "na1", to: "admin", text: "طلب استرداد جديد RF-3 (إرجاع منتج) بانتظار قرارك.", link: "refunds.html", t: ago(3 * HOUR), read: false },
      { id: "na2", to: "admin", text: "بلاغ مشكلة في الطلب R-1057 بانتظار المراجعة.", link: "disputes.html", t: ago(2 * HOUR), read: false },
      { id: "na3", to: "admin", text: "متجر جديد بانتظار الاعتماد: الحديثة للأقمار الصناعية.", link: "shops.html", t: ago(2 * DAY), read: false },
      { id: "na4", to: "e:e1", text: "طلب جديد في متجرك: O-2085 (الدفع عند الاستلام).", link: "shop-order.html?o=O-2085", t: ago(3 * HOUR), read: false },
      { id: "na5", to: "e:e1", text: "مخزون «مصدر طاقة مركزي 12V» على وشك النفاد (2 قطعة).", link: "inventory.html", t: ago(DAY), read: false },
      { id: "na6", to: "c:c1", text: "فشلت محاولة دفع الطلب O-2090. يمكنك المحاولة مرة أخرى.", link: "order.html?o=O-2090", t: ago(2 * HOUR), read: false },
    );
  };

  /* ------------------------------------------------------------------ الماليات */
  const F = (TF.fin = {});
  const cfg = () => S().settings;
  F.serviceRow = (r) => {
    const p = r.payment;
    if (!p || !(p.paid > 0)) return null;
    const refunded = p.refunded || 0, net = p.paid - refunded;
    const rate = r.commissionRate != null ? r.commissionRate : cfg().commission;
    const commission = Math.round((net * rate) / 100), online = p.method === "ONLINE";
    return { kind: "service", id: r.id, ownerId: r.engineerId, method: p.method, online, gross: p.paid, refunded, net, rate, commission, fee: online ? Math.round((p.paid * cfg().gatewayPct) / 100) : 0, ship: 0, provider: net - commission, done: ["COMPLETED", "RATED"].includes(r.status), at: p.paidAt || r.createdAt, ref: r };
  };
  F.orderRow = (o) => {
    const p = o.payment;
    if (!(p.paid > 0)) return null;
    const refunded = p.refunded || 0, net = p.paid - refunded, online = o.method === "ONLINE";
    // شحن مسترد بسبب خطأ المتجر (تالف/مختلف): يتحمله المتجر من حصته. غير ذلك يُخصم من المنتجات أولا ثم الشحن.
    const done = S().refunds.filter((x) => x.type === "order" && x.ref === o.id && x.status === "REFUNDED");
    const faultShip = Math.min(o.shipping, done.reduce((a, x) => a + Math.min(x.shipPart || 0, x.amountRefunded), 0));
    const rest = refunded - faultShip, itemsRef = Math.min(rest, o.subtotal), shipRef = rest - itemsRef;
    const subNet = o.subtotal - itemsRef, commission = Math.round((subNet * o.commissionRate) / 100);
    return { kind: "order", id: o.id, ownerId: o.shopId, method: o.method, online, gross: p.paid, refunded, net, rate: o.commissionRate, commission, fee: online ? Math.round((p.paid * cfg().gatewayPct) / 100) : 0, ship: o.shipping - shipRef, faultShip, provider: subNet - commission - faultShip, done: o.status === "DELIVERED" || o.status === "RETURNED", collected: online || !!o.codCollected, at: (p.history[0] || {}).t || o.createdAt, ref: o };
  };
  F.rows = () => [...S().requests.map(F.serviceRow), ...S().orders.map(F.orderRow)].filter(Boolean);
  const sum = (a, k) => a.reduce((x, r) => x + (typeof k === "function" ? k(r) : r[k]), 0);
  F.platform = () => {
    const rows = F.rows();
    const commission = sum(rows, "commission"), fee = sum(rows, "fee");
    // العمولة المستحقة على المزوّدين: نقد الخدمات + الدفع عند الاستلام (تُسوّى عند التسوية — توضيحي)
    const due = sum(rows.filter((r) => !r.online), "commission");
    return { rows, gross: sum(rows, "gross"), refunded: sum(rows, "refunded"), net: sum(rows, "net"), commission, commissionOnline: commission - due, commissionDue: due, fee, revenue: commission - fee, provider: sum(rows, "provider"), ship: sum(rows, "ship"), pendingRefunds: sum(S().refunds.filter((x) => x.status === "PENDING_REVIEW"), "requested") };
  };
  F.balance = (party, id) => {
    const rows = F.rows().filter((r) => (party === "engineer" ? r.kind === "service" : r.kind === "order") && r.ownerId === id);
    const settled = sum(S().settlements.filter((x) => x.party === party && x.partyId === id), "amount");
    let pending, available, cashDue = 0, awaitingCollection = 0;
    if (party === "engineer") {
      pending = sum(rows.filter((r) => r.online && !r.done), "provider");
      available = sum(rows.filter((r) => r.online && r.done), "provider");
      cashDue = sum(rows.filter((r) => !r.online && r.done), "commission");
    } else {
      // الدفع عند الاستلام لا يدخل التسوية قبل تأكيد وصول التحصيل (حالة التسليم وحدها لا تكفي)
      pending = sum(rows.filter((r) => !r.done), "provider");
      awaitingCollection = sum(rows.filter((r) => r.done && !r.collected), "provider");
      available = sum(rows.filter((r) => r.done && r.collected), "provider");
    }
    // احتياطي: استردادات بانتظار القرار على كيانات هذا الطرف
    const ids = new Set(rows.map((r) => r.id));
    const reserve = Math.min(Math.max(0, available - cashDue - settled), sum(S().refunds.filter((x) => x.status === "PENDING_REVIEW" && ids.has(x.ref)), "requested"));
    const payable = available - cashDue - settled - reserve;
    return { rows, pending, available, cashDue, awaitingCollection, reserve, settled, payable, debt: Math.max(0, -(available - cashDue - settled)), gross: sum(rows, "gross"), net: sum(rows, "net"), commission: sum(rows, "commission"), provider: sum(rows, "provider") };
  };
  // إغلاق التسوية الأسبوعي: كل سبت. ما لم يكتمل ينتقل للدورة التالية.
  C.nextClose = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
    return d.getTime();
  };
  C.overDebt = (engineerId) => {
    const lim = cfg().debtLimit;
    return lim > 0 && S().engineers.some((e) => e.id === engineerId) && F.balance("engineer", engineerId).debt > lim;
  };
  F.ledger = () => {
    const out = [], lbl = (r) => (r.kind === "service" ? r.id : r.id);
    F.rows().forEach((r) => {
      const h = r.kind === "service" ? r.ref.payment.history || [] : r.ref.payment.history || [];
      (h.length ? h : [{ t: r.at, amount: r.gross, method: r.method }]).forEach((x) => out.push({ t: x.t, kind: "دفعة", ref: lbl(r), note: r.method === "ONLINE" ? "دفع إلكتروني (بوابة محاكاة)" : r.kind === "order" ? "تحصيل عند الاستلام" : "نقدًا للمهندس مباشرة", amount: x.amount }));
      if (r.commission) out.push({ t: r.at, kind: "عمولة المنصة", ref: lbl(r), note: r.rate + "% من القيمة الصافية", amount: r.commission });
      if (r.fee) out.push({ t: r.at, kind: "رسوم البوابة (تتحملها المنصة — توضيحي)", ref: lbl(r), note: cfg().gatewayPct + "% من المدفوع إلكترونيًا، لا تُخصم من المزوّد ولا تُسترد", amount: -r.fee });
    });
    S().refunds.filter((x) => x.status === "REFUNDED").forEach((x) => out.push({ t: x.decidedAt, kind: "استرداد", ref: x.ref + " · " + x.id, note: REFUND_KIND[x.kind], amount: -x.amountRefunded }));
    S().settlements.forEach((x) => out.push({ t: x.t, kind: "تسوية", ref: x.id, note: (x.party === "engineer" ? "مهندس: " : "متجر: ") + C.partyName(x.party, x.partyId), amount: -x.amount }));
    return out.sort((a, b) => b.t - a.t);
  };
  C.partyName = (party, id) => (party === "engineer" ? (S().engineers.find((e) => e.id === id) || {}).name : (C.shop(id) || {}).name) || "—";

  /* ------------------------------------------------------------------ الاستردادات */
  function makeRefund({ kind, type, ref, amount, reason, by, fee = 0, manual = false }) {
    const r = { id: "RF-" + uid("refund"), kind, type, ref, requested: amount, fee, reason, by, status: "PENDING_REVIEW", createdAt: Date.now(), decidedAt: null, decidedBy: "", note: "", amountRefunded: 0, manual };
    S().refunds.unshift(r);
    notify("admin", `طلب استرداد جديد ${r.id} (${REFUND_KIND[kind]}) بانتظار قرارك.`, "refunds.html");
    return r;
  }
  const entity = (rf) => (rf.type === "service" ? TF.req(rf.ref) : C.order(rf.ref));
  C.remaining = (rf) => {
    const e = entity(rf);
    return e.payment.paid - (e.payment.refunded || 0);
  };
  function executeRefund(rf, amount, note) {
    const e = entity(rf), p = e.payment;
    p.refunded = (p.refunded || 0) + amount;
    rf.status = "REFUNDED";
    rf.amountRefunded = amount;
    rf.decidedAt = Date.now();
    rf.decidedBy = (TF.me() || { user: { name: "النظام" } }).user.name;
    rf.note = note || "";
    if (rf.type === "order") {
      if (e.returnReq && e.returnReq.refundId === rf.id) e.returnReq.status = "APPROVED";
      if (p.refunded >= p.paid && e.status === "DELIVERED") {
        e.status = "RETURNED";
        e.events.push({ t: Date.now(), st: "RETURNED", text: "تم استرداد قيمة الطلب" });
      }
    }
    const cid = e.customerId;
    notify("c:" + cid, `تمت الموافقة على الاسترداد ${rf.id} بقيمة ${TF.moneyTxt(amount)}${rf.manual ? " (يُحوَّل لك خارج المنصة)" : " إلى وسيلة الدفع الأصلية"}.`, rf.type === "service" ? "request.html?r=" + rf.ref : "order.html?o=" + rf.ref);
  }
  C.afterServiceCancel = (r, by) => {
    const p = r.payment;
    if (!p) return;
    p.attempt = null;
    if (p.paid > 0 && p.method === "ONLINE") {
      const fee = by === "customer" && r.events.some((x) => x.st === "CONFIRMED") ? cfg().cancelFee : 0;
      const amount = Math.max(0, p.paid - (p.refunded || 0) - fee);
      if (amount > 0) {
        makeRefund({ kind: "CANCEL", type: "service", ref: r.id, amount, fee, reason: "إلغاء حجز بعد الدفع الإلكتروني", by: "system" });
        notify("c:" + r.customerId, `تم إنشاء طلب استرداد بقيمة ${TF.moneyTxt(amount)} وهو بانتظار موافقة الإدارة.`, "request.html?r=" + r.id);
      }
    }
  };
  const A = TF.A;
  A.approveRefund = (id, amount, note) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const rf = S().refunds.find((x) => x.id === id);
    if (!rf) return fail("NOT_FOUND");
    if (rf.status !== "PENDING_REVIEW") return fail("INVALID_STATE");
    amount = Number(amount);
    if (!(amount > 0)) return fail("VALIDATION", "أدخل مبلغ استرداد صحيحا.");
    if (amount > C.remaining(rf)) return fail("REFUND_EXCEEDS");
    if (amount !== rf.requested && (note || "").trim().length < 5) return fail("VALIDATION", "اذكر سبب تعديل مبلغ الاسترداد.");
    executeRefund(rf, amount, (note || "").trim());
    audit("موافقة على استرداد", rf.id, `${rf.ref} — ${TF.moneyTxt(amount)}`);
    return OK();
  };
  A.rejectRefund = (id, reason) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const rf = S().refunds.find((x) => x.id === id);
    if (!rf) return fail("NOT_FOUND");
    if (rf.status !== "PENDING_REVIEW") return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "سبب الرفض مطلوب.");
    rf.status = "REJECTED";
    rf.decidedAt = Date.now();
    rf.decidedBy = TF.me().user.name;
    rf.note = reason.trim();
    const e = entity(rf);
    if (rf.type === "order" && e.returnReq && e.returnReq.refundId === id) e.returnReq.status = "REJECTED";
    notify("c:" + e.customerId, `تم رفض طلب الاسترداد ${rf.id}: ${rf.note}`, rf.type === "service" ? "request.html?r=" + rf.ref : "order.html?o=" + rf.ref);
    audit("رفض استرداد", rf.id, reason.trim());
    return OK();
  };

  /* -------------------------------------------------------------------- النزاعات */
  C.openDispute = ({ kind, requestId, by, text }) => {
    const d = { id: "D-" + uid("dispute"), kind, requestId, by, text, status: "OPEN", createdAt: Date.now(), resolution: null, events: [{ t: Date.now(), text: by === "customer" ? "فتح العميل البلاغ" : "فتح المهندس البلاغ" }] };
    S().disputes.unshift(d);
    notify("admin", `${DISPUTE_KIND[kind]} — الطلب ${requestId}.`, "disputes.html");
    return d;
  };
  A.startReview = (id) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const d = S().disputes.find((x) => x.id === id);
    if (!d) return fail("NOT_FOUND");
    if (d.status !== "OPEN") return fail("INVALID_STATE");
    d.status = "IN_REVIEW";
    d.events.push({ t: Date.now(), text: "بدأت الإدارة المراجعة" });
    audit("بدء مراجعة نزاع", d.id);
    return OK();
  };
  C.disputeActions = (d) => {
    const r = TF.req(d.requestId), pi = TF.payInfo(r);
    const acts = [["DISMISS", "رفض البلاغ ومتابعة الطلب"]];
    if (d.kind === "SERVICE") acts.push(["REWORK", "إلزام المهندس بمعالجة الملاحظة"]);
    if (r.payment && r.payment.method === "ONLINE" && r.payment.paid - (r.payment.refunded || 0) > 0 && !["CANCELLED"].includes(r.status)) acts.push(["REFUND", "استرداد جزء من المبلغ"]);
    if (d.kind.startsWith("NO_SHOW") && TF.adminCancellable(r)) acts.push(["CANCEL", "إلغاء الطلب" + (pi.paid > 0 ? " مع استرداد كامل المدفوع" : "")]);
    return acts;
  };
  A.resolveDispute = (id, { action, note, amount }) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const d = S().disputes.find((x) => x.id === id);
    if (!d) return fail("NOT_FOUND");
    if (d.status === "RESOLVED") return fail("INVALID_STATE");
    if (!C.disputeActions(d).some((x) => x[0] === action)) return fail("INVALID_STATE");
    if ((note || "").trim().length < 5) return fail("VALIDATION", "اكتب قرار الإدارة وسببه (5 أحرف على الأقل).");
    const r = TF.req(d.requestId);
    let label = "";
    if (action === "REFUND") {
      amount = Number(amount);
      const left = r.payment.paid - (r.payment.refunded || 0);
      if (!(amount > 0)) return fail("VALIDATION", "أدخل مبلغ استرداد صحيحا.");
      if (amount > left) return fail("REFUND_EXCEEDS");
      const rf = makeRefund({ kind: "DISPUTE", type: "service", ref: r.id, amount, reason: "قرار نزاع " + d.id, by: "admin" });
      executeRefund(rf, amount, note.trim());
      label = `استرداد ${TF.moneyTxt(amount)}`;
    } else if (action === "CANCEL") {
      const res = A.adminCancel(r.id, "قرار نزاع " + d.id);
      if (!res.ok) return res;
      const rf = C.pendingRefund("service", r.id);
      if (rf) executeRefund(rf, rf.requested, note.trim());
      label = "إلغاء الطلب";
    } else label = action === "REWORK" ? "إلزام المهندس بمعالجة الملاحظة" : "رفض البلاغ";
    d.status = "RESOLVED";
    d.resolution = { action, label, note: note.trim(), at: Date.now(), by: TF.me().user.name };
    d.events.push({ t: Date.now(), text: "قرار الإدارة: " + label });
    if (r.dispute && r.dispute.id === d.id) r.dispute.closed = true;
    r.events.push({ t: Date.now(), st: r.status, text: "قرار الإدارة في البلاغ: " + label });
    notify("c:" + r.customerId, `قرار الإدارة في بلاغ الطلب ${r.id}: ${label}. ${note.trim()}`, "request.html?r=" + r.id);
    notify("e:" + r.engineerId, `قرار الإدارة في بلاغ الطلب ${r.id}: ${label}. ${note.trim()}`, "request.html?r=" + r.id);
    audit("حل نزاع", d.id, `${r.id} — ${label}`);
    return OK();
  };

  /* --------------------------------------------------------------------- المحادثة */
  const CHAT_STATES = ["CONFIRMED", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "COMPLETION_PENDING", "COMPLETED"];
  C.canChat = (r) => CHAT_STATES.includes(r.status);
  A.sendMessage = (rid, text) => {
    const m = TF.me();
    if (!m || !["customer", "engineer"].includes(m.role)) return fail("FORBIDDEN");
    const r = TF.req(rid);
    if (!r || (m.role === "customer" ? r.customerId !== m.id : r.engineerId !== m.id)) return fail("NOT_FOUND");
    if (!C.canChat(r)) return fail("INVALID_STATE");
    text = (text || "").trim();
    if (!text || text.length > 500) return fail("VALIDATION", "اكتب رسالة من 1 إلى 500 حرف.");
    (S().chats[rid] = S().chats[rid] || []).push({ from: m.role, text, t: Date.now() });
    const to = m.role === "customer" ? "e:" + r.engineerId : "c:" + r.customerId;
    if (!S().notifs.some((n) => n.to === to && !n.read && n.chat === rid)) {
      notify(to, `رسالة جديدة في الطلب ${r.id}.`, "request.html?r=" + r.id);
      S().notifs[0].chat = rid;
    }
    return OK();
  };

  /* ------------------------------------------------------------ المتجر (المهندس) */
  const myShopOk = () => {
    const m = need("engineer");
    if (!m) return { err: fail("FORBIDDEN") };
    const s = C.myShop();
    if (!s) return { err: fail("NO_SHOP") };
    return { m, s };
  };
  A.createShop = (d) => {
    const m = need("engineer");
    if (!m) return fail("FORBIDDEN");
    if (m.user.verification !== "VERIFIED") return fail("NOT_VERIFIED");
    if (C.myShop()) return fail("INVALID_STATE");
    const name = (d.name || "").trim();
    if (name.length < 3 || (d.desc || "").trim().length < 10 || !/^01[0125]\d{8}$/.test(String(d.phone || "").replace(/\s/g, ""))) return fail("VALIDATION", "أدخل اسم المتجر ووصفا لا يقل عن 10 أحرف ورقم هاتف مصريا صحيحا.");
    const s = { id: "s" + uid("shop"), ownerId: m.id, name, desc: d.desc.trim(), phone: d.phone, city: (d.city || m.user.area || "").trim(), status: "PENDING", createdAt: Date.now() };
    S().shops.push(s);
    Object.assign(m.user, { hasShop: true, shop: name });
    notify("admin", `متجر جديد بانتظار الاعتماد: ${name}.`, "shops.html");
    return OK({ id: s.id });
  };
  A.saveShop = (d) => {
    const { s, err } = myShopOk();
    if (err) return err;
    if (s.status === "SUSPENDED") return fail("SHOP_LOCKED");
    const name = (d.name || "").trim();
    if (name.length < 3 || (d.desc || "").trim().length < 10 || !/^01[0125]\d{8}$/.test(String(d.phone || "").replace(/\s/g, ""))) return fail("VALIDATION", "راجع اسم المتجر والوصف ورقم الهاتف.");
    Object.assign(s, { name, desc: d.desc.trim(), phone: d.phone, city: (d.city || "").trim() });
    TF.me().user.shop = name;
    return OK();
  };
  A.resubmitShop = () => {
    const { s, err } = myShopOk();
    if (err) return err;
    if (s.status !== "REJECTED") return fail("INVALID_STATE");
    s.status = "PENDING";
    s.rejectReason = "";
    notify("admin", `أعاد المتجر ${s.name} إرسال طلب الاعتماد.`, "shops.html");
    return OK();
  };
  A.saveProduct = (d, pid) => {
    const { s, err } = myShopOk();
    if (err) return err;
    if (s.status === "SUSPENDED" || s.status === "REJECTED") return fail("SHOP_LOCKED");
    const p = pid ? C.prod(pid) : null;
    if (pid && (!p || p.shopId !== s.id)) return fail("NOT_FOUND");
    const price = Number(d.price), cmp = d.compareAt === "" || d.compareAt == null ? null : Number(d.compareAt), thr = Number(d.threshold);
    const name = (d.name || "").trim(), sku = (d.sku || "").trim().toUpperCase();
    const errs = {};
    if (name.length < 3) errs.name = "اسم المنتج لا يقل عن 3 أحرف.";
    if (!/^[A-Z0-9\-]{3,20}$/.test(sku)) errs.sku = "رمز المنتج 3–20 حرفا إنجليزيا أو رقما أو شرطة.";
    else if (S().products.some((x) => x.shopId === s.id && x.sku === sku && x.id !== pid)) errs.sku = "رمز المنتج مستخدم لمنتج آخر في متجرك.";
    if (!CATS.includes(d.category)) errs.category = "اختر التصنيف.";
    if (!(price > 0)) errs.price = "أدخل سعرا أكبر من صفر.";
    if (cmp != null && !(cmp > price)) errs.compareAt = "السعر قبل الخصم يجب أن يكون أكبر من السعر الحالي.";
    if (!Number.isInteger(thr) || thr < 0) errs.threshold = "حد التنبيه رقم صحيح لا يقل عن صفر.";
    if (!pid) {
      const q = Number(d.qty);
      if (!Number.isInteger(q) || q < 0) errs.qty = "الكمية الافتتاحية رقم صحيح لا يقل عن صفر.";
    }
    if (!pid && !d.imageName) errs.image = "اختر صورة للمنتج.";
    else if (!d.imageOk) errs.image = "أكد أن الصورة واضحة وبخلفية بيضاء.";
    if (Object.keys(errs).length) return { ok: false, code: "VALIDATION", msg: L.ERR.VALIDATION, errs };
    const body = { name, sku, category: d.category, price, compareAt: cmp, threshold: thr, desc: (d.desc || "").trim() };
    if (p) {
      Object.assign(p, body);
      if (d.imageName) p.image = { name: d.imageName, ok: true };
      return OK({ id: p.id });
    }
    const np = { id: "p" + uid("product"), shopId: s.id, ...body, qty: 0, open: Number(d.qty), status: "ACTIVE", image: { name: d.imageName, ok: true }, createdAt: Date.now() };
    S().products.push(np);
    move(np, "OPENING", np.open, "رصيد افتتاحي", null, Date.now());
    return OK({ id: np.id });
  };
  A.toggleProduct = (pid) => {
    const { s, err } = myShopOk();
    if (err) return err;
    const p = C.prod(pid);
    if (!p || p.shopId !== s.id) return fail("NOT_FOUND");
    if (["SUSPENDED", "REJECTED"].includes(s.status)) return fail("SHOP_LOCKED");
    p.status = p.status === "ACTIVE" ? "HIDDEN" : "ACTIVE";
    return OK();
  };
  A.deleteProduct = (pid) => {
    const { s, err } = myShopOk();
    if (err) return err;
    const p = C.prod(pid);
    if (!p || p.shopId !== s.id) return fail("NOT_FOUND");
    if (S().orders.some((o) => o.items.some((i) => i.pid === pid))) return fail("HAS_ORDERS");
    S().products = S().products.filter((x) => x.id !== pid);
    S().moves = S().moves.filter((x) => x.pid !== pid);
    Object.values(S().carts).forEach((c) => c.splice(0, c.length, ...c.filter((i) => i.pid !== pid)));
    return OK();
  };
  A.adjustStock = (pid, type, qty, note) => {
    const { s, err } = myShopOk();
    if (err) return err;
    const p = C.prod(pid);
    if (!p || p.shopId !== s.id) return fail("NOT_FOUND");
    if (["SUSPENDED", "REJECTED"].includes(s.status)) return fail("SHOP_LOCKED");
    qty = Number(qty);
    if (!Number.isInteger(qty) || qty < 0 || (type !== "COUNT" && qty < 1)) return fail("VALIDATION", type === "COUNT" ? "أدخل الكمية المعدودة (رقم صحيح)." : "أدخل كمية صحيحة أكبر من صفر.");
    if (type === "COUNT" && (note || "").trim().length < 3) return fail("VALIDATION", "اذكر سبب الجرد.");
    let delta, mt;
    if (type === "ADD") (delta = qty), (mt = "ADD");
    else if (type === "DAMAGED") (delta = -qty), (mt = "DAMAGED");
    else (delta = qty - p.qty), (mt = delta >= 0 ? "COUNT_UP" : "COUNT_DOWN");
    if (delta === 0) return fail("VALIDATION", "الكمية المعدودة تطابق الرصيد الحالي.");
    if (!move(p, mt, delta, (note || "").trim(), null)) return fail("STOCK", "لا يمكن أن ينزل الرصيد تحت الصفر.");
    return OK();
  };

  /* ---------------------------------------------------------- السلة والطلبات */
  C.cart = () => {
    const m = TF.me();
    return m && m.role === "customer" ? S().carts[m.id] || (S().carts[m.id] = []) : [];
  };
  C.cartCount = () => C.cart().reduce((a, i) => a + i.qty, 0);
  C.cartLines = () => C.cart().map((i) => { const p = C.prod(i.pid); return { ...i, p, ok: !!p && C.visible(p) && p.qty >= 1, over: !!p && i.qty > p.qty }; });
  A.addToCart = (pid, qty = 1) => {
    const m = need("customer");
    if (!m) return fail("FORBIDDEN", "الشراء من المتجر متاح لحسابات العملاء فقط.");
    const p = C.prod(pid);
    if (!p || !C.visible(p)) return fail("NOT_FOUND", "هذا المنتج غير متاح.");
    qty = Number(qty);
    const cart = C.cart(), ex = cart.find((i) => i.pid === pid), have = ex ? ex.qty : 0;
    if (!(qty >= 1) || !Number.isInteger(qty)) return fail("VALIDATION", "أدخل كمية صحيحة.");
    if (have + qty > p.qty) return fail("STOCK", p.qty <= 0 ? "نفد مخزون هذا المنتج." : `المتاح من هذا المنتج ${p.qty} قطعة فقط${have ? ` (لديك ${have} في السلة)` : ""}.`);
    if (ex) ex.qty += qty;
    else cart.push({ pid, qty });
    return OK();
  };
  A.setCartQty = (pid, qty) => {
    const m = need("customer");
    if (!m) return fail("FORBIDDEN");
    const it = C.cart().find((i) => i.pid === pid), p = C.prod(pid);
    if (!it || !p) return fail("NOT_FOUND");
    qty = Number(qty);
    if (!Number.isInteger(qty) || qty < 1) return fail("VALIDATION", "الكمية لا تقل عن 1. استخدم الحذف لإزالة المنتج.");
    if (qty > p.qty) return fail("STOCK", `المتاح من هذا المنتج ${p.qty} قطعة فقط.`);
    it.qty = qty;
    return OK();
  };
  A.removeFromCart = (pid) => {
    if (!need("customer")) return fail("FORBIDDEN");
    const c = C.cart(), i = c.findIndex((x) => x.pid === pid);
    if (i < 0) return fail("NOT_FOUND");
    c.splice(i, 1);
    return OK();
  };
  A.checkout = (d) => {
    const m = need("customer");
    if (!m) return fail("FORBIDDEN");
    const lines = C.cartLines();
    if (!lines.length) return fail("EMPTY_CART");
    const errs = {};
    if ((d.name || "").trim().length < 3) errs.name = "أدخل اسم المستلم.";
    if (!/^01[0125]\d{8}$/.test(String(d.phone || "").replace(/\s/g, ""))) errs.phone = "أدخل رقم هاتف مصريا صحيحا (11 رقما يبدأ بـ 01).";
    if ((d.address || "").trim().length < 8) errs.address = "أدخل عنوان التوصيل بالتفصيل.";
    if (!["COD", "ONLINE"].includes(d.method)) errs.method = "اختر طريقة الدفع.";
    if (Object.keys(errs).length) return { ok: false, code: "VALIDATION", msg: L.ERR.VALIDATION, errs };
    for (const l of lines) {
      if (!l.p || !C.visible(l.p)) return fail("NOT_FOUND", `«${l.p ? l.p.name : "منتج"}» لم يعد متاحا. أزله من السلة وأعد المحاولة.`);
      if (l.qty > l.p.qty) return fail("STOCK", `«${l.p.name}»: المتاح ${l.p.qty} قطعة فقط. عدّل الكمية.`);
    }
    // إعادة التسعير من المنتجات الحالية (لا نثق بأسعار السلة المعروضة)
    const byShop = {};
    lines.forEach((l) => (byShop[l.p.shopId] = byShop[l.p.shopId] || []).push(l));
    const made = [];
    Object.entries(byShop).forEach(([sid, ls]) => {
      const items = ls.map((l) => ({ pid: l.p.id, name: l.p.name, sku: l.p.sku, price: l.p.price, qty: l.qty }));
      const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0), shipping = cfg().shipping, id = "O-" + uid("order");
      const online = d.method === "ONLINE";
      const o = { id, customerId: m.id, shopId: sid, items, subtotal, shipping, total: subtotal + shipping, method: d.method, status: online ? "AWAITING_PAYMENT" : "NEW", carrier: cfg().carrier, tracking: "", commissionRate: cfg().shopCommission, createdAt: Date.now(), address: { name: d.name.trim(), phone: d.phone, text: d.address.trim() }, payment: { paid: 0, refunded: 0, attempt: null, lastFail: null, history: [] }, returnReq: null, cancelReason: "", deliveredAt: null, events: [{ t: Date.now(), st: online ? "AWAITING_PAYMENT" : "NEW", text: online ? "بانتظار الدفع الإلكتروني" : "طلب جديد (الدفع عند الاستلام)" }] };
      items.forEach((i) => move(C.prod(i.pid), "SALE", -i.qty, "طلب " + id, id));
      S().orders.unshift(o);
      made.push(o.id);
      if (!online) notify("e:" + C.shop(sid).ownerId, `طلب جديد في متجرك: ${id} (الدفع عند الاستلام).`, "shop-order.html?o=" + id);
    });
    S().carts[m.id] = [];
    return OK({ ids: made });
  };
  A.beginOrderPayment = (ids) => {
    const m = need("customer");
    if (!m) return fail("FORBIDDEN");
    const os = ids.map(C.order);
    if (!os.length || os.some((o) => !o || o.customerId !== m.id)) return fail("NOT_FOUND");
    if (os.some((o) => o.status !== "AWAITING_PAYMENT")) return fail("INVALID_STATE");
    const ref = "PAY-" + Math.random().toString(36).slice(2, 8).toUpperCase(), amount = os.reduce((a, o) => a + o.total, 0);
    os.forEach((o) => ((o.payment.attempt = { ref, amount: o.total, at: Date.now() }), (o.payment.lastFail = null)));
    return OK({ attempt: { ref, amount, ids } });
  };
  // مصدر الحقيقة: إشعار البوابة فقط (محاكاة)
  A.orderWebhook = (ref, ok) => {
    const os = S().orders.filter((o) => o.payment.attempt && o.payment.attempt.ref === ref);
    if (!os.length) return fail("PAYMENT_UNVERIFIED");
    os.forEach((o) => {
      const at = o.payment.attempt;
      o.payment.attempt = null;
      if (!ok) return void (o.payment.lastFail = { at: Date.now(), ref });
      o.payment.paid += at.amount;
      o.payment.history.push({ t: Date.now(), amount: at.amount, ref, method: "ONLINE" });
      o.status = "NEW";
      o.events.push({ t: Date.now(), st: "NEW", text: "تم الدفع وإرسال الطلب للمتجر" });
      notify("e:" + C.shop(o.shopId).ownerId, `طلب جديد مدفوع في متجرك: ${o.id}.`, "shop-order.html?o=" + o.id);
    });
    return OK({ paid: !!ok });
  };
  const ownOrder = (oid, role) => {
    const m = need(role);
    if (!m) return { err: fail("FORBIDDEN") };
    const o = C.order(oid);
    if (!o) return { err: fail("NOT_FOUND") };
    if (role === "customer" && o.customerId !== m.id) return { err: fail("NOT_FOUND") };
    if (role === "engineer") {
      const s = C.myShop();
      if (!s || o.shopId !== s.id) return { err: fail("NOT_FOUND") };
    }
    return { o, m };
  };
  const evo = (o, st, text) => {
    o.status = st;
    o.events.push({ t: Date.now(), st, text });
  };
  function cancelOrder(o, who, reason) {
    o.cancelReason = reason;
    o.items.forEach((i) => { const p = C.prod(i.pid); if (p) move(p, "CANCEL_RETURN", i.qty, "إلغاء طلب " + o.id, o.id); });
    evo(o, "CANCELLED", who);
    o.payment.attempt = null;
    if (o.payment.paid > 0 && o.method === "ONLINE") {
      const amt = o.payment.paid - (o.payment.refunded || 0);
      if (amt > 0) {
        makeRefund({ kind: "CANCEL", type: "order", ref: o.id, amount: amt, reason: "إلغاء طلب بعد الدفع الإلكتروني", by: "system" });
        notify("c:" + o.customerId, `تم إنشاء طلب استرداد ${TF.moneyTxt(amt)} للطلب ${o.id} وهو بانتظار موافقة الإدارة.`, "order.html?o=" + o.id);
      }
    }
  }
  A.cancelOrderByCustomer = (oid, reason) => {
    const { o, err } = ownOrder(oid, "customer");
    if (err) return err;
    if (!["AWAITING_PAYMENT", "NEW"].includes(o.status)) return fail("INVALID_STATE");
    cancelOrder(o, "ألغى العميل الطلب", (reason || "").trim() || "بدون سبب");
    notify("e:" + C.shop(o.shopId).ownerId, `ألغى العميل الطلب ${o.id}.`, "shop-order.html?o=" + o.id);
    return OK();
  };
  A.shopAccept = (oid) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    if (o.status !== "NEW") return fail("INVALID_STATE");
    evo(o, "PREPARING", "بدأ المتجر التجهيز");
    notify("c:" + o.customerId, `بدأ المتجر تجهيز طلبك ${o.id}.`, "order.html?o=" + o.id);
    return OK();
  };
  A.shopShip = (oid, tracking) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    if (o.status !== "PREPARING") return fail("INVALID_STATE");
    tracking = (tracking || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(tracking)) return fail("VALIDATION", "أدخل رقم تتبع الشحنة (6–20 حرفا أو رقما).");
    o.tracking = tracking;
    evo(o, "SHIPPED", "تم الشحن عبر " + o.carrier);
    notify("c:" + o.customerId, `تم شحن طلبك ${o.id} عبر ${o.carrier}. رقم التتبع ${tracking}.`, "order.html?o=" + o.id);
    return OK();
  };
  A.shopDeliver = (oid) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    if (o.status !== "SHIPPED") return fail("INVALID_STATE");
    o.deliveredAt = Date.now();
    if (o.method === "COD") {
      o.payment.paid = o.total;
      o.payment.history.push({ t: Date.now(), amount: o.total, ref: "COD", method: "COD" });
    }
    evo(o, "DELIVERED", o.method === "COD" ? "تم التسليم وتحصيل المبلغ" : "تم التسليم");
    notify("c:" + o.customerId, `تم تسليم طلبك ${o.id}. يمكنك طلب الإرجاع خلال ${cfg().returnDays} يومًا.`, "order.html?o=" + o.id);
    return OK();
  };
  A.shopCancel = (oid, reason) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    if (!["NEW", "PREPARING"].includes(o.status)) return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "اذكر سبب الإلغاء ليصل للعميل.");
    cancelOrder(o, "ألغى المتجر الطلب", reason.trim());
    notify("c:" + o.customerId, `ألغى المتجر طلبك ${o.id}: ${reason.trim()}`, "order.html?o=" + o.id);
    return OK();
  };
  A.adminCancelOrder = (oid, reason) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const o = C.order(oid);
    if (!o) return fail("NOT_FOUND");
    if (!["AWAITING_PAYMENT", "NEW", "PREPARING"].includes(o.status)) return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "سبب الإلغاء مطلوب.");
    cancelOrder(o, "ألغت الإدارة الطلب", reason.trim());
    notify("c:" + o.customerId, `ألغت الإدارة طلبك ${o.id}: ${reason.trim()}`, "order.html?o=" + o.id);
    notify("e:" + C.shop(o.shopId).ownerId, `ألغت الإدارة الطلب ${o.id}.`, "shop-order.html?o=" + o.id);
    audit("إلغاء طلب متجر", o.id, reason.trim());
    return OK();
  };
  C.returnWindowOpen = (o) => o.status === "DELIVERED" && o.deliveredAt && Date.now() - o.deliveredAt <= cfg().returnDays * DAY;
  A.requestReturn = (oid, sel, reason, cause = "CHANGED_MIND") => {
    const { o, err } = ownOrder(oid, "customer");
    if (err) return err;
    if (o.status !== "DELIVERED") return fail("INVALID_STATE");
    if (!C.returnWindowOpen(o)) return fail("WINDOW", `انتهت مدة الإرجاع (${cfg().returnDays} يومًا من التسليم).`);
    if (o.returnReq && o.returnReq.status !== "REJECTED") return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "اذكر سبب الإرجاع.");
    const items = (sel || []).filter((s) => s.qty > 0).map((s) => ({ pid: s.pid, qty: Number(s.qty) }));
    if (!items.length || items.some((s) => { const it = o.items.find((i) => i.pid === s.pid); return !it || !Number.isInteger(s.qty) || s.qty > it.qty; })) return fail("VALIDATION", "اختر المنتجات والكميات المراد إرجاعها.");
    if (!["CHANGED_MIND", "DEFECTIVE"].includes(cause)) return fail("VALIDATION", "اختر سبب الإرجاع.");
    const itemsAmt = items.reduce((a, s) => a + o.items.find((i) => i.pid === s.pid).price * s.qty, 0);
    // تالف أو مختلف عن الوصف: يشمل الشحن المناسب ويتحمله المتجر. تغيير الرأي: المنتجات فقط وفق سياسة الإرجاع.
    const shipPart = cause === "DEFECTIVE" ? Math.round((o.shipping * itemsAmt) / o.subtotal) : 0;
    const amount = itemsAmt + shipPart;
    const rf = makeRefund({ kind: "RETURN", type: "order", ref: o.id, amount, reason: reason.trim(), by: "customer", manual: o.method === "COD" });
    rf.cause = cause;
    rf.shipPart = shipPart;
    o.returnReq = { status: "REQUESTED", stage: "REQUESTED", cause, refundId: rf.id, items, amount, shipPart, reason: reason.trim(), at: Date.now() };
    o.events.push({ t: Date.now(), st: "DELIVERED", text: "طلب العميل إرجاع منتجات" });
    notify("e:" + C.shop(o.shopId).ownerId, `طلب العميل إرجاع منتجات من الطلب ${o.id}. ستراجعه الإدارة.`, "shop-order.html?o=" + o.id);
    return OK();
  };

  // دورة المرتجع داخل المتجر: طلب → استلام → فحص → (عاد للمخزون / تالف / مرفوض). لا يعود مخزون قبل الفحص ولا مرتين.
  A.returnReceived = (oid) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    const rq = o.returnReq;
    if (!rq || rq.status === "REJECTED" || rq.stage !== "REQUESTED") return fail("INVALID_STATE");
    rq.stage = "RECEIVED";
    rq.receivedAt = Date.now();
    o.events.push({ t: Date.now(), st: o.status, text: "استلم المتجر المرتجع" });
    return OK();
  };
  A.returnInspect = (oid, outcome, note) => {
    const { o, err } = ownOrder(oid, "engineer");
    if (err) return err;
    const rq = o.returnReq;
    if (!rq || rq.stage !== "RECEIVED") return fail("INVALID_STATE");
    if (!["RESTOCKED", "DAMAGED", "REJECTED"].includes(outcome)) return fail("VALIDATION", "اختر نتيجة الفحص.");
    if ((note || "").trim().length < 5) return fail("VALIDATION", "اكتب حالة المنتج بعد الفحص.");
    rq.items.forEach((i) => {
      const p = C.prod(i.pid);
      if (!p) return;
      if (outcome === "RESTOCKED") move(p, "RETURN_RESTOCK", i.qty, "مرتجع الطلب " + o.id, o.id);
      else if (outcome === "DAMAGED") move(p, "RETURN_DAMAGED", 0, `مرتجع تالف (${i.qty}) — الطلب ${o.id}`, o.id);
    });
    rq.stage = "INSPECTED";
    rq.outcome = outcome;
    rq.inspection = { note: note.trim(), at: Date.now() };
    o.events.push({ t: Date.now(), st: o.status, text: { RESTOCKED: "فُحص المرتجع وعاد للمخزون", DAMAGED: "فُحص المرتجع وسُجل تالفا", REJECTED: "رفض المتجر المرتجع بعد الفحص" }[outcome] });
    notify("admin", `المتجر ${C.shop(o.shopId).name} سجّل نتيجة فحص المرتجع للطلب ${o.id}: ${{ RESTOCKED: "عاد للمخزون", DAMAGED: "تالف", REJECTED: "مرفوض" }[outcome]}.`, "refunds.html");
    return OK();
  };
  A.confirmCollection = (oid) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const o = C.order(oid);
    if (!o) return fail("NOT_FOUND");
    if (o.method !== "COD" || !["DELIVERED", "RETURNED"].includes(o.status) || o.codCollected) return fail("INVALID_STATE");
    o.codCollected = { at: Date.now(), by: TF.me().user.name };
    o.events.push({ t: Date.now(), st: o.status, text: "أكدت الإدارة وصول مبلغ التحصيل" });
    audit("تأكيد وصول تحصيل COD", o.id, TF.moneyTxt(o.payment.paid));
    return OK();
  };

  /* ------------------------------------------------------------ المهل (نظام) */
  const HRS = 3600000;
  ["chooseEngineer", "sendQuote", "engineerAccept", "acceptQuote"].forEach((name) => {
    const f = A[name];
    A[name] = (...a) => {
      C.sweep(true);
      const r = f(...a);
      if (r.ok) {
        const q = TF.req(a[0]);
        if (name === "chooseEngineer") q.selectedAt = Date.now();
        if (name === "sendQuote" && a[2] !== "ADDITIONAL") {
          const qt = q.quotes[q.quotes.length - 1];
          qt.expiresAt = qt.at + cfg().quoteHours * HRS;
        }
        TF.save();
      }
      return r;
    };
  });
  // تطبيق المهل المنتهية: لا يُقبل رد بعد المهلة ولا عرض منتهٍ، ويُسجَّل الانتهاء في سجل الطلب.
  C.sweep = (silent) => {
    const s = S();
    if (!s || !s.requests) return;
    let changed = false;
    s.requests.forEach((r) => {
      if (r.status === "ENGINEER_SELECTED" && r.selectedAt && Date.now() > r.selectedAt + cfg().responseMinutes * MIN) {
        TF.sys.timeout(r, true);
        changed = true;
      }
      const qt = r.status === "QUOTE_SENT" && TF.sys.pendingQuote(r);
      if (qt && qt.expiresAt && Date.now() > qt.expiresAt) {
        TF.sys.expire(r, qt, true);
        changed = true;
      }
    });
    if (changed) TF.save();
  };
  // نص المهلة الظاهر للعميل والمهندس (يُحسب عند العرض)
  C.deadline = (r) => {
    const left = (t) => {
      const m = Math.max(0, Math.ceil((t - Date.now()) / MIN));
      return m >= 120 ? `${Math.floor(m / 60)} ساعة` : `${m} دقيقة`;
    };
    if (r.status === "ENGINEER_SELECTED" && r.selectedAt) return `مهلة رد المهندس: يتبقى ${left(r.selectedAt + cfg().responseMinutes * MIN)} (${cfg().responseMinutes} دقيقة من وقت الاختيار)`;
    const qt = r.status === "QUOTE_SENT" && TF.sys.pendingQuote(r);
    if (qt && qt.expiresAt) return `صلاحية العرض: يتبقى ${left(qt.expiresAt)} (${cfg().quoteHours} ساعة من إصداره)`;
    return "";
  };

  /* ------------------------------------------------------------ إدارة المنصة */
  A.approveShop = (id) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const s = C.shop(id);
    if (!s) return fail("NOT_FOUND");
    if (!["PENDING", "SUSPENDED"].includes(s.status)) return fail("INVALID_STATE");
    s.status = "APPROVED";
    s.rejectReason = "";
    notify("e:" + s.ownerId, "تم اعتماد متجرك. أصبحت منتجاتك ظاهرة للعملاء.", "shop.html");
    audit(s.status === "APPROVED" ? "اعتماد متجر" : "", s.name);
    return OK();
  };
  A.rejectShop = (id, reason) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const s = C.shop(id);
    if (!s) return fail("NOT_FOUND");
    if (s.status !== "PENDING") return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "سبب الرفض مطلوب.");
    s.status = "REJECTED";
    s.rejectReason = reason.trim();
    notify("e:" + s.ownerId, `لم يُعتمد متجرك: ${s.rejectReason}`, "shop.html");
    audit("رفض متجر", s.name, reason.trim());
    return OK();
  };
  A.suspendShop = (id, reason) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const s = C.shop(id);
    if (!s) return fail("NOT_FOUND");
    if (s.status !== "APPROVED") return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "سبب الإيقاف مطلوب.");
    s.status = "SUSPENDED";
    s.rejectReason = reason.trim();
    notify("e:" + s.ownerId, `تم إيقاف متجرك: ${s.rejectReason}`, "shop.html");
    audit("إيقاف متجر", s.name, reason.trim());
    return OK();
  };
  A.setCustomerAccount = (id, v) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const c = S().customers.find((x) => x.id === id);
    if (!c) return fail("NOT_FOUND");
    if (!["ACTIVE", "SUSPENDED"].includes(v) || c.account === v) return fail("INVALID_STATE");
    c.account = v;
    audit(v === "SUSPENDED" ? "إيقاف حساب عميل" : "إعادة تفعيل حساب عميل", c.name);
    return OK();
  };
  A.hideReview = (id, reason) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const v = S().reviews.find((x) => x.id === id);
    if (!v) return fail("NOT_FOUND");
    if (v.hidden) return fail("INVALID_STATE");
    if ((reason || "").trim().length < 5) return fail("VALIDATION", "سبب الإخفاء مطلوب.");
    v.hidden = true;
    v.hideReason = reason.trim();
    const e = S().engineers.find((x) => x.id === v.eid);
    if (e && e.reviews > 1) {
      e.rating = Math.round(((e.rating * e.reviews - v.stars) / (e.reviews - 1)) * 10) / 10;
      e.reviews--;
    }
    audit("إخفاء تقييم", e ? e.name : v.eid, reason.trim());
    return OK();
  };
  A.restoreReview = (id) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const v = S().reviews.find((x) => x.id === id);
    if (!v) return fail("NOT_FOUND");
    if (!v.hidden) return fail("INVALID_STATE");
    v.hidden = false;
    const e = S().engineers.find((x) => x.id === v.eid);
    if (e) {
      e.rating = Math.round(((e.rating * e.reviews + v.stars) / (e.reviews + 1)) * 10) / 10;
      e.reviews++;
    }
    audit("إعادة إظهار تقييم", e ? e.name : v.eid);
    return OK();
  };
  A.createSettlement = (party, partyId, amount, note) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const b = F.balance(party, partyId);
    amount = Number(amount);
    if (!(amount > 0)) return fail("VALIDATION", "أدخل مبلغ تسوية صحيحا.");
    if (amount > b.payable) return fail("VALIDATION", `المبلغ يتجاوز الرصيد القابل للتسوية (${TF.moneyTxt(Math.max(0, b.payable))}).`);
    const st = { id: "ST-" + uid("settlement"), party, partyId, amount, note: (note || "").trim(), by: TF.me().user.name, t: Date.now() };
    S().settlements.unshift(st);
    notify(party === "engineer" ? "e:" + partyId : "e:" + C.shop(partyId).ownerId, `تمت تسوية ${TF.moneyTxt(amount)} لحسابك (${st.id}).`, "earnings.html");
    audit("تسوية مالية", C.partyName(party, partyId), `${st.id} بقيمة ${TF.moneyTxt(amount)}`);
    return OK({ id: st.id });
  };
  A.saveFees = (d) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const g = Number(d.gatewayPct), sc = Number(d.shopCommission), cf = Number(d.cancelFee), sh = Number(d.shipping), rd = Number(d.returnDays), rm = Number(d.responseMinutes), qh = Number(d.quoteHours), dl = Number(d.debtLimit);
    if (!(g >= 0 && g <= 10) || !(sc >= 0 && sc <= 30) || !(cf >= 0 && cf <= 1000) || !(sh >= 0 && sh <= 500) || !Number.isInteger(rd) || rd < 0 || rd > 60 || !Number.isInteger(rm) || rm < 1 || rm > 120 || !Number.isInteger(qh) || qh < 1 || qh > 168 || !(dl >= 0 && dl <= 100000)) return fail("VALIDATION", "راجع القيم: رسوم البوابة 0–10%، عمولة المتجر 0–30%، رسوم الإلغاء 0–1000، الشحن 0–500، مدة الإرجاع 0–60 يومًا، مهلة الرد 1–120 دقيقة، صلاحية العرض 1–168 ساعة، حد المديونية 0–100000.");
    Object.assign(cfg(), { gatewayPct: g, shopCommission: sc, cancelFee: cf, shipping: sh, returnDays: rd, responseMinutes: rm, quoteHours: qh, debtLimit: dl });
    audit("تعديل إعدادات مالية", "المنصة", `رسوم البوابة ${g}% · عمولة المتجر ${sc}% · رسوم الإلغاء ${cf} · الشحن ${sh} · الإرجاع ${rd} يوم · مهلة الرد ${rm} د · صلاحية العرض ${qh} س · حد المديونية ${dl}`);
    return OK();
  };
  A.addSub = (k, name) => {
    if (!need("admin")) return fail("FORBIDDEN");
    name = (name || "").trim();
    if (!L.SERVICES[k]) return fail("NOT_FOUND");
    if (name.length < 3) return fail("VALIDATION", "اكتب اسم نوع العمل (3 أحرف على الأقل).");
    const subs = C.subs(k);
    if (subs.includes(name)) return fail("VALIDATION", "هذا النوع موجود بالفعل.");
    cfg().subs = { ...(cfg().subs || {}), [k]: [...subs, name] };
    audit("إضافة نوع عمل", L.SERVICES[k].name, name);
    return OK();
  };
  A.removeSub = (k, name) => {
    if (!need("admin")) return fail("FORBIDDEN");
    const subs = C.subs(k);
    if (!subs.includes(name)) return fail("NOT_FOUND");
    if (subs.length <= 1) return fail("VALIDATION", "يجب أن يبقى نوع عمل واحد على الأقل.");
    cfg().subs = { ...(cfg().subs || {}), [k]: subs.filter((x) => x !== name) };
    audit("حذف نوع عمل", L.SERVICES[k].name, name + " (لا يؤثر على الطلبات القائمة)");
    return OK();
  };

  // تدقيق الإجراءات الإدارية القائمة في النواة دون تكرار منطقها
  const wrap = (name, text, target) => {
    const f = A[name];
    A[name] = (...a) => {
      const r = f(...a);
      if (r.ok) audit(text, target(...a));
      return r;
    };
  };
  wrap("verify", "مراجعة توثيق مهندس", (id, ok, why) => ((S().engineers.find((e) => e.id === id) || {}).name || id) + (ok ? " — توثيق" : " — رفض: " + (why || "")));
  wrap("setAccount", "تغيير حالة حساب مهندس", (id, v) => ((S().engineers.find((e) => e.id === id) || {}).name || id) + " — " + L.ACCOUNT[v]);
  wrap("adminCancel", "إلغاء طلب خدمة", (id) => id);
  wrap("engineerTimeout", "محاكاة انتهاء مهلة المهندس", (id) => id);
  wrap("expireQuote", "محاكاة انتهاء صلاحية عرض", (id) => id);
  wrap("saveSettings", "تعديل إعدادات المنصة", (p) => (p.weights ? "أوزان الترشيح" : p.commission != null ? "عمولة الخدمات " + p.commission + "%" : "إعدادات"));


  // عميل موقوف: لا إنشاء طلبات جديدة ولا مشتريات (الطلبات الجارية لا تتأثر)
  ["createRequest", "addToCart", "checkout"].forEach((name) => {
    const f = A[name];
    A[name] = (...a) => {
      const m = TF.me();
      if (m && m.role === "customer" && m.user.account === "SUSPENDED") return fail("FORBIDDEN", "حسابك موقوف حاليا. تواصل مع الإدارة لإعادة التفعيل.");
      return f(...a);
    };
  });

  /* --------------------------------------------------------- سلة جانبية (Drawer) */
  const drawerHtml = () => {
    const lines = C.cartLines(), cfgv = cfg(), esc = TF.esc, ic = TF.ic;
    const head = `<div class="drawer__head"><h3>${ic("shopping-cart")} سلة المشتريات</h3><button class="iconbtn" data-act="close" aria-label="إغلاق السلة">${ic("x")}</button></div>`;
    if (!lines.length) return `${head}<div class="drawer__body">${U.empty("shopping-cart", "السلة فارغة", "أضف منتجات من المتجر وستظهر هنا.", '<button class="btn btn--primary" data-act="close">متابعة التسوق</button>')}</div>`;
    const shops = new Set(lines.filter((l) => l.p).map((l) => l.p.shopId)), sub = lines.reduce((a, l) => a + (l.p ? l.p.price * l.qty : 0), 0), bad = lines.some((l) => !l.ok || l.over);
    const row = (l) => `<li class="drawer__line"><div class="drawer__img">${ic(({ "كاميرات": "camera", "إنتركم": "phone-call", "شبكات": "network", "أقمار صناعية": "satellite-dish" })[l.p && l.p.category] || "package")}</div><div class="grow"><b>${esc(l.p ? l.p.name : "منتج محذوف")}</b><div class="muted xs">${l.p ? esc((C.shop(l.p.shopId) || {}).name || "") + " · " + TF.money(l.p.price) : ""}</div>${!l.ok ? '<div class="err">غير متاح — أزله من السلة.</div>' : l.over ? `<div class="err">المتاح ${l.p.qty} قطعة فقط.</div>` : ""}<div class="row between mt0"><div class="stepper" role="group" aria-label="الكمية"><button data-act="dr-dec" data-id="${l.pid}" aria-label="إنقاص">−</button><input type="number" min="1" value="${l.qty}" data-change="dr-qty" data-id="${l.pid}" aria-label="الكمية"><button data-act="dr-inc" data-id="${l.pid}" aria-label="زيادة">+</button></div><button class="iconbtn" data-act="dr-del" data-id="${l.pid}" aria-label="حذف">${ic("trash-2")}</button></div></div></li>`;
    return `${head}<ul class="drawer__body drawer__list">${lines.map(row).join("")}</ul><div class="drawer__foot"><div class="row between"><span>إجمالي المنتجات</span><b>${TF.money(sub)}</b></div><div class="row between muted sm"><span>الشحن (${shops.size} ${shops.size === 1 ? "متجر" : "متاجر"} × ${TF.moneyTxt(cfgv.shipping)})</span><span>${TF.money(cfgv.shipping * shops.size)}</span></div><div class="row between"><b>الإجمالي التقديري</b><b style="font-size:19px">${TF.money(sub + cfgv.shipping * shops.size)}</b></div><p class="hint">كل متجر في سلتك يصبح طلبا مستقلا. الأسعار والمخزون تُراجع عند الإرسال، ورسم الشحن قيمة توضيحية.</p><a class="btn btn--primary btn--block ${bad ? "is-disabled" : ""}" ${bad ? 'aria-disabled="true"' : ""} href="${TF.root}customer/cart.html">إتمام الطلب</a><button class="btn btn--quiet btn--block" data-act="close">متابعة التسوق</button></div>`;
  };
  C.openCart = () => {
    U.close();
    const s = document.createElement("div");
    s.className = "scrim scrim--drawer";
    s.id = "sheet";
    s.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true" aria-label="سلة المشتريات">${drawerHtml()}</aside>`;
    s.addEventListener("click", (e) => {
      if (e.target === s) U.close();
      const a = e.target.closest("a.is-disabled");
      if (a) e.preventDefault();
    });
    document.body.appendChild(s);
    const f = s.querySelector(".drawer__foot a, .drawer__body .btn, .drawer .iconbtn");
    if (f) f.focus();
  };
  C.drawerRefresh = () => {
    const d = document.querySelector(".scrim--drawer .drawer");
    if (d) d.innerHTML = drawerHtml();
  };
  const drAct = (r) => {
    if (!r.ok) U.toast(r.msg, "bad");
    TF.refresh();
    C.drawerRefresh();
  };
  TF.on("cart-open", () => C.openCart());
  TF.on("dr-inc", (el) => drAct(A.setCartQty(el.dataset.id, C.cart().find((i) => i.pid === el.dataset.id).qty + 1)));
  TF.on("dr-dec", (el) => {
    const it = C.cart().find((i) => i.pid === el.dataset.id);
    if (it.qty <= 1) U.toast("الكمية لا تقل عن 1. استخدم الحذف لإزالة المنتج.", "bad");
    else drAct(A.setCartQty(el.dataset.id, it.qty - 1));
  });
  TF.on("change:dr-qty", (el) => drAct(A.setCartQty(el.dataset.id, el.value)));
  TF.on("dr-del", (el) => drAct(A.removeFromCart(el.dataset.id)));

  /* ------------------------------------------------------------------ الشارات */
  C.badge = (role, page) => {
    const s = S(), m = TF.me();
    if (role === "customer") {
      if (page === "cart" || page === "../shop/index.html") return C.cartCount();
      if (page === "orders") return s.orders.filter((o) => o.customerId === m.id && o.status === "AWAITING_PAYMENT").length;
    }
    if (role === "engineer") {
      const sh = C.myShop();
      if (page === "shop-orders") return sh ? s.orders.filter((o) => o.shopId === sh.id && o.status === "NEW").length : 0;
      if (page === "inventory") return sh ? s.products.filter((p) => p.shopId === sh.id && C.stockState(p) !== "OK").length : 0;
    }
    if (role === "admin") {
      if (page === "shops") return s.shops.filter((x) => x.status === "PENDING").length;
      if (page === "refunds") return s.refunds.filter((x) => x.status === "PENDING_REVIEW").length;
      if (page === "disputes") return s.disputes.filter((x) => x.status !== "RESOLVED").length;
      if (page === "requests") return 0;
    }
    return null;
  };
})();
