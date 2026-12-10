/* ==========================================================================
   TechFix — التسجيل المبكر / الدخول ببياناتك
   البيانات تُتحقق في المتصفح فقط ثم تُرسل كرسالة واتساب جاهزة إلى رقم المشروع.
   لا خادم ولا قاعدة بيانات: لا شيء يُحفظ خارج جهاز المستخدم.
   تُستخدم هذه الوحدة في early.html و login.html.
   ========================================================================== */
(function () {
  "use strict";
  const { esc, ic } = TF;

  const WA_NUMBER = "201104256678"; // رقم واتساب المشروع
  const SV = Object.entries(TF.L.SERVICES);
  const DRAFT = "tf.entry.draft";
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const AR = "٠١٢٣٤٥٦٧٨٩";
  const FA = "۰۱۲۳۴۵۶۷۸۹";

  /* الأرقام العربية والفارسية إلى لاتينية، ثم توحيد صيغة الموبايل المصري */
  const digits = (s) =>
    String(s || "")
      .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)));

  const phone = (raw) => {
    let s = digits(raw).replace(/[\s\-().]/g, "");
    if (s.startsWith("+20")) s = "0" + s.slice(3);
    else if (s.startsWith("0020")) s = "0" + s.slice(4);
    else if (/^20\d{10}$/.test(s)) s = "0" + s.slice(2);
    else if (/^1[0125]\d{8}$/.test(s)) s = "0" + s;
    return s;
  };

  const svcName = (k) => (TF.L.SERVICES[k] ? TF.L.SERVICES[k].name : k);

  const blank = () => ({
    role: "customer",
    name: "",
    phone: "",
    email: "",
    area: "",
    service: "",
    services: [],
    years: "",
    hasShop: false,
    notes: "",
  });

  const E = (TF.entry = {
    step: "form", // form | review
    d: blank(),
    errors: {},
  });

  /* --------------------------------------------------------- حفظ المسودة */
  E.save = () => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ step: E.step, d: E.d }));
    } catch (e) {}
  };
  E.load = () => {
    try {
      const raw = localStorage.getItem(DRAFT);
      if (!raw) return;
      const o = JSON.parse(raw);
      if (o && o.d && typeof o.d === "object") {
        E.d = Object.assign(blank(), o.d);
        E.step = o.step === "review" ? "review" : "form";
      }
    } catch (e) {}
  };
  E.clear = () => {
    E.step = "form";
    E.d = blank();
    E.errors = {};
    try {
      localStorage.removeItem(DRAFT);
    } catch (e) {}
  };

  /* ------------------------------------------------------------- التحقق */
  E.validate = (d) => {
    const e = {};
    const name = String(d.name || "").trim();
    if (!name) e.name = "اكتب الاسم الكامل.";
    else if (name.length < 3) e.name = "الاسم قصير جدا. اكتب الاسم الكامل.";
    else if (!/^[\u0600-\u06FFa-zA-Z\s.'\-]+$/.test(name))
      e.name = "الاسم فيه رموز أو أرقام. اكتب الاسم بالحروف فقط.";

    if (!d.phone) e.phone = "اكتب رقم الموبايل.";
    else if (!/^01[0125]\d{8}$/.test(d.phone))
      e.phone = "رقم الموبايل غير صحيح. اكتبه بالشكل 01xxxxxxxxx.";

    if (d.email && !EMAIL.test(d.email))
      e.email = "البريد الإلكتروني غير صحيح.";

    const area = String(d.area || "").trim();
    if (!area) e.area = "اكتب المنطقة أو العنوان.";
    else if (area.length < 2) e.area = "اكتب اسم المنطقة بشكل أوضح.";

    if (d.role === "customer" && !d.service)
      e.service = "اختر الخدمة التي تحتاجها.";

    if (d.role === "engineer") {
      if (!d.services || !d.services.length)
        e.services = "اختر تخصصا واحدا على الأقل.";
      const y = Number(d.years);
      if (d.years === "" || isNaN(y) || y < 0 || y > 60)
        e.years = "اكتب سنوات الخبرة من 0 إلى 60.";
    }

    if (String(d.notes || "").length > 500)
      e.notes = "الملاحظات طويلة. اختصرها إلى 500 حرف.";
    return e;
  };

  /* ------------------------------------------------------- نص رسالة واتساب */
  E.message = (d) => {
    const lines = ["السلام عليكم، أريد التسجيل المبكر في TechFix.", ""];
    lines.push("نوع الحساب: " + (d.role === "engineer" ? "مهندس / فني" : "عميل"));
    lines.push("الاسم: " + d.name);
    lines.push("الموبايل: " + d.phone);
    if (d.email) lines.push("الإيميل: " + d.email);
    lines.push("المنطقة: " + d.area);
    if (d.role === "customer") {
      lines.push("الخدمة المطلوبة: " + svcName(d.service));
    } else {
      lines.push("التخصصات: " + d.services.map(svcName).join("، "));
      lines.push("سنوات الخبرة: " + d.years);
      lines.push("محل تجاري: " + (d.hasShop ? "نعم" : "لا"));
    }
    if (d.notes) lines.push("ملاحظات: " + d.notes);
    lines.push("", "(من صفحة التسجيل المبكر في موقع TechFix)");
    return lines.join("\n");
  };
  E.href = (d) =>
    "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(E.message(d));

  /* ------------------------------------------------------------- الرسم */
  const errOf = (k) =>
    E.errors[k] ? `<span class="err" id="e-${k}">${esc(E.errors[k])}</span>` : "";
  const bad = (k) => (E.errors[k] ? ' aria-invalid="true"' : "");

  E.form = (mode) => {
    const d = E.d;
    const eng = d.role === "engineer";
    const login = mode === "login";
    return `<form class="stack" data-form="entry" novalidate>
      <div class="typepick" role="radiogroup" aria-label="نوع الحساب">
        <button type="button" class="svc-tile" data-act="entry-role" data-t="customer" aria-pressed="${!eng}">${ic("user")}<b>عميل</b><span class="muted xs">أطلب خدمة</span></button>
        <button type="button" class="svc-tile" data-act="entry-role" data-t="engineer" aria-pressed="${eng}">${ic("wrench")}<b>مهندس</b><span class="muted xs">أقدم خدمة</span></button>
      </div>

      <div class="field"><label for="en">الاسم الكامل</label>
        <input class="input" id="en" name="name" autocomplete="name" value="${esc(d.name)}"${bad("name")} placeholder="مثال: أحمد محمود">${errOf("name")}</div>

      <div class="grid g2 g2--stack">
        <div class="field"><label for="ep">رقم الموبايل</label>
          <input class="input" id="ep" name="phone" type="tel" inputmode="tel" dir="ltr" style="text-align:end" autocomplete="tel" value="${esc(d.phone)}"${bad("phone")} placeholder="01xxxxxxxxx">${errOf("phone")}</div>
        <div class="field"><label for="ee">البريد الإلكتروني <span class="muted xs">(اختياري)</span></label>
          <input class="input" id="ee" name="email" type="email" dir="ltr" style="text-align:end" autocomplete="email" value="${esc(d.email)}"${bad("email")} placeholder="name@example.com">${errOf("email")}</div>
      </div>

      <div class="field"><label for="ea">المنطقة أو العنوان</label>
        <input class="input" id="ea" name="area" value="${esc(d.area)}"${bad("area")} placeholder="مثال: بنها - شارع فريد ندا">${errOf("area")}</div>

      ${
        eng
          ? `<div class="field"><label>التخصصات</label>
              <div class="grid g2 g2--stack">${SV.map(
                ([k, v]) =>
                  `<label class="choice"><input type="checkbox" name="svc" value="${k}"${d.services.includes(k) ? " checked" : ""}>${ic(v.icon)} ${v.name}</label>`,
              ).join("")}</div>${errOf("services")}</div>
            <div class="grid g2 g2--stack">
              <div class="field"><label for="ey">سنوات الخبرة</label>
                <input class="input" id="ey" name="years" type="number" inputmode="numeric" min="0" max="60" value="${esc(d.years)}"${bad("years")} placeholder="3">${errOf("years")}</div>
              <div class="field"><label for="eh">محل تجاري</label>
                <label class="choice" style="min-height:46px"><input type="checkbox" id="eh" name="hasShop"${d.hasShop ? " checked" : ""}> لدي محل</label></div>
            </div>`
          : `<div class="field"><label for="es">الخدمة التي تحتاجها</label>
              <select class="select" id="es" name="service"${bad("service")}>
                <option value="">اختر الخدمة</option>
                ${SV.map(([k, v]) => `<option value="${k}"${d.service === k ? " selected" : ""}>${v.name}</option>`).join("")}
              </select>${errOf("service")}</div>`
      }

      <div class="field"><label for="eno">ملاحظات <span class="muted xs">(اختياري)</span></label>
        <textarea class="textarea" id="eno" name="notes" rows="3" maxlength="500" placeholder="أي تفاصيل تساعدنا">${esc(d.notes)}</textarea>${errOf("notes")}</div>

      <button class="btn btn--primary btn--block" type="submit">${ic("clipboard-check")} ${login ? "تحقق من البيانات" : "راجع بياناتك"}</button>
      <p class="hint">بياناتك لا تُحفظ على أي خادم. تنتقل إلى واتساب TechFix كرسالة جاهزة تراجعها قبل الإرسال.</p>
    </form>`;
  };

  E.review = (mode) => {
    const d = E.d;
    const eng = d.role === "engineer";
    const rows = [
      ["نوع الحساب", eng ? "مهندس / فني" : "عميل"],
      ["الاسم", d.name],
      ["الموبايل", d.phone],
    ];
    if (d.email) rows.push(["البريد الإلكتروني", d.email]);
    rows.push(["المنطقة", d.area]);
    if (eng) {
      rows.push(["التخصصات", d.services.map(svcName).join("، ")]);
      rows.push(["سنوات الخبرة", d.years]);
      rows.push(["محل تجاري", d.hasShop ? "نعم" : "لا"]);
    } else {
      rows.push(["الخدمة المطلوبة", svcName(d.service)]);
    }
    if (d.notes) rows.push(["ملاحظات", d.notes]);

    return `<div class="stack">
      <div class="ticket ticket--accent">
        <div class="ticket__body">
          <div class="row between"><b>ملخص بيانات التسجيل</b><span class="chip chip--brand">${eng ? "مهندس" : "عميل"}</span></div>
          <table class="table mt0" style="font-size:14px"><tbody>
            ${rows
              .map(
                ([k, v]) =>
                  `<tr><td class="muted" style="white-space:nowrap">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`,
              )
              .join("")}
          </tbody></table>
        </div>
        <div class="ticket__cut"></div>
        <div class="ticket__body stack stack--sm">
          <a class="btn btn--primary btn--block" href="${esc(E.href(d))}" target="_blank" rel="noopener" data-act="entry-send">${ic("send")} إرسال البيانات على واتساب</a>
          <button type="button" class="btn btn--ghost btn--block" data-act="entry-back">${ic("pencil")} تعديل البيانات</button>
          <p class="hint">سيفتح واتساب برسالة جاهزة فيها بياناتك. راجعها ثم اضغط إرسال داخل واتساب.</p>
          <details><summary class="sm muted">لم يفتح واتساب؟ انسخ النص وأرسله إلى ${esc(WA_NUMBER.replace(/^20/, "0"))}</summary>
            <textarea class="textarea mt" rows="9" readonly dir="auto">${esc(E.message(d))}</textarea>
          </details>
        </div>
      </div>
      <p class="hint">${mode === "login" ? "" : ""}رقم المشروع على واتساب: <span class="ltr">01104256678</span></p>
    </div>`;
  };

  E.block = (mode) => (E.step === "review" ? E.review(mode) : E.form(mode));

  /* ----------------------------------------------------------- الأحداث */
  TF.on("entry-role", (el) => {
    E.d.role = el.dataset.t;
    E.errors = {};
    E.save();
    TF.refresh();
  });

  TF.on("entry-back", () => {
    E.step = "form";
    E.save();
    TF.refresh();
  });

  TF.on("form:entry", (f) => {
    const d = {
      role: E.d.role,
      name: f.name.value.trim(),
      phone: phone(f.phone.value),
      email: f.email.value.trim(),
      area: f.area.value.trim(),
      service: f.service ? f.service.value : "",
      services: TF.$$('input[name="svc"]:checked', f).map((x) => x.value),
      years: f.years ? f.years.value.trim() : "",
      hasShop: f.hasShop ? f.hasShop.checked : false,
      notes: f.notes.value.trim(),
    };
    const errs = E.validate(d);
    E.d = d;
    E.errors = errs;
    if (Object.keys(errs).length) {
      E.save();
      TF.refresh();
      return;
    }
    E.step = "review";
    E.save();
    TF.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  TF.on("entry-restart", () => {
    E.clear();
    TF.refresh();
  });

  E.load();
})();
