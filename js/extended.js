/* ==========================================================================
   TechFix — رحلات المتجر: الكتالوج العام، سلة العميل وطلباته، متجر المهندس (منتجات، مخزون، طلبات).
   كل صفحة هنا تعمل على حالة حقيقية في commerce.js (TF.A / TF.C) — لا بيانات ثابتة.
   ما هو محاكى: بوابة الدفع، رفع الصور (يُسجَّل اسم الملف فقط)، رقم التتبع وشركة الشحن.
   ========================================================================== */
(function () {
  'use strict';
  const { esc, ic, money, moneyTxt, num, when, ui: U, L, A, $, $$ } = TF;
  const C = TF.C, P = TF.pages;
  const dt = (t) => TF.shortDate.format(t);
  const CAT_ICON = { 'كاميرات': 'camera', 'إنتركم': 'phone-call', 'شبكات': 'network', 'أقمار صناعية': 'satellite-dish', 'ملحقات': 'plug' };
  const simNote = (txt) => `<p class="hint">${ic('info')} ${txt}</p>`;
  const table = (heads, rows) => `<div class="tablewrap"><table class="table"><thead><tr>${heads.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const card = (title, body, icon = 'info') => `<section class="card stack"><div class="card__title">${ic(icon)} ${title}</div>${body}</section>`;
  const stockChip = (p) => ({ OK: '<span class="chip chip--ok">متاح</span>', LOW: `<span class="chip chip--warn">مخزون منخفض (${p.qty})</span>`, OUT: '<span class="chip chip--bad">نفد</span>' })[C.stockState(p)];
  const priceHtml = (p) => `<span class="price">${money(p.price)}${C.discount(p) ? `<s>${money(p.compareAt)}</s>` : ''}</span>${C.discount(p) ? ` <span class="disc">خصم ${C.discount(p)}%</span>` : ''}`;
  const pubPage = (body) => (TF.me() && TF.me().role === 'customer' ? body : `${TF.pubNav('shop')}<main class="wrap section">${body}</main>${TF.pubFooter()}`);
  const noAccess = (txt, href, link) => U.empty('lock', 'لا يمكن عرض هذا الطلب', txt, `<a class="btn btn--solid" href="${href}">${link}</a>`);
  const timeline = (o) => `<ol class="rail">${o.events.map((e, i) => `<li class="${i === o.events.length - 1 ? 'now' : 'done'}"><span class="dot">${i === o.events.length - 1 ? '' : ic('check')}</span><strong>${esc(e.text)}</strong><small>${when(e.t)}</small></li>`).join('')}</ol>`;
  const STEPS = [['NEW', 'تم الطلب'], ['PREPARING', 'قيد التجهيز'], ['SHIPPED', 'تم الشحن'], ['DELIVERED', 'تم التسليم']];
  const stepRail = (o) => {
    const idx = o.status === 'RETURNED' ? 3 : STEPS.findIndex((s) => s[0] === o.status);
    return `<ol class="rail">${STEPS.map((s, i) => `<li class="${o.status === 'CANCELLED' || o.status === 'AWAITING_PAYMENT' ? '' : i < idx || o.status === 'RETURNED' ? 'done' : i === idx ? 'now' : ''}"><span class="dot">${i < idx || o.status === 'RETURNED' ? ic('check') : ''}</span><strong>${s[1]}</strong>${(o.events.slice().reverse().find((e) => e.st === s[0]) || {}).t && o.status !== 'CANCELLED' && o.status !== 'AWAITING_PAYMENT' ? `<small>${when(o.events.slice().reverse().find((e) => e.st === s[0]).t)}</small>` : ''}</li>`).join('')}</ol>`;
  };
  const RSTAGE = (q) => (q.stage === 'INSPECTED' ? 'تم الفحص' : q.stage === 'RECEIVED' ? 'استلمه المتجر وقيد الفحص' : 'بانتظار استلام المتجر');
  const payChip = (o) => { const k = C.orderPay(o); return `<span class="chip chip--${{ PAID: 'ok', PENDING: 'warn', FAILED: 'bad', REFUNDED: 'info', PART_REFUND: 'info' }[k]}">${o.method === 'COD' && k === 'PENDING' ? 'عند الاستلام' : C.ORDER_PAY[k]}</span>`; };
  const fieldErr = (errs, k) => (errs && errs[k] ? `<div class="err" role="alert">${esc(errs[k])}</div>` : '');
  const csv = (name, rows) => { const b = new Blob(['﻿' + rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 500); };

  /* =============================================================== عام */
  P['public.forgot'] = {
    title: 'استعادة كلمة المرور',
    render() {
      return `<div class="authwrap"><aside class="authside"><div><a class="brandmark" href="index.html"><img src="assets/brand/logo-app.png" alt=""><span>Tech<b>Fix</b></span></a></div><div><h2>استعد الوصول إلى حسابك</h2><p class="mt0" style="color:#BCD6DC">أدخل البريد الإلكتروني أو رقم الهاتف المسجل لبدء طلب إعادة التعيين.</p></div><span></span></aside><main class="authmain"><div class="authbox stack"><h1>استعادة كلمة المرور</h1><div class="note note--warn">${ic('info')}<span>شاشة محاكاة: لا يُرسل أي رمز أو رسالة فعلية قبل ربط مزوّد رسائل.</span></div><form class="stack" data-form="ext-reset" novalidate><div class="field"><label for="reset-id">البريد الإلكتروني أو رقم الهاتف</label><input class="input" id="reset-id" name="identity" autocomplete="username" dir="ltr" style="text-align:end"><div id="reset-err" class="err" role="alert"></div></div><div id="ext-msg" class="note" aria-live="polite">${ic('info')}<span>لن نكشف ما إذا كان الحساب موجودًا أم لا.</span></div><button class="btn btn--primary btn--block" id="reset-btn">إرسال تعليمات الاستعادة</button></form><a href="login.html">العودة لتسجيل الدخول</a></div></main></div>`;
    },
  };
  let resetBusy = false;
  TF.on('form:ext-reset', (f) => {
    const v = f.identity.value.trim(), err = $('#reset-err');
    if (!/^\S+@\S+\.\S+$/.test(v) && !/^01[0125]\d{8}$/.test(v.replace(/\s/g, ''))) { err.textContent = 'أدخل بريدا إلكترونيا صحيحا أو رقم هاتف مصريا من 11 رقما.'; return; }
    err.textContent = '';
    if (resetBusy) return;
    resetBusy = true; $('#reset-btn').disabled = true;
    $('#ext-msg').innerHTML = `${ic('check')}<span>إن كان هذا الحساب مسجلا فستصله تعليمات الاستعادة (محاكاة — لم يُرسل شيء). يمكن إعادة المحاولة بعد دقيقة.</span>`;
    setTimeout(() => { resetBusy = false; const b = $('#reset-btn'); if (b) b.disabled = false; }, 60000);
  });

  const cq = { q: '', cat: '', shop: '', sort: 'new', init: false };
  const pcard = (p) => {
    const s = C.shop(p.shopId);
    return `<article class="card pcard"><a class="pcard__img" href="product.html?p=${p.id}" aria-label="${esc(p.name)}">${ic(CAT_ICON[p.category] || 'package')}</a><div><h3 style="font-size:16px"><a href="product.html?p=${p.id}">${esc(p.name)}</a></h3><div class="muted xs">${esc(s.name)} · ${esc(p.category)}</div></div><div class="row between row--wrap">${priceHtml(p)}${stockChip(p)}</div><button class="btn ${p.qty > 0 ? 'btn--primary' : 'btn--ghost'} btn--block" data-act="add-cart" data-id="${p.id}" ${p.qty > 0 ? '' : 'disabled'}>${ic('shopping-cart')} ${p.qty > 0 ? 'أضف إلى السلة' : 'غير متوفر'}</button></article>`;
  };
  P['public.shop'] = {
    title: 'متجر TechFix',
    shellFor: 'customer',
    shellPage: '../shop/index.html',
    render(c) {
      if (!cq.init) { cq.shop = c.q.get('s') || ''; cq.init = true; }
      const shops = c.S.shops.filter((s) => s.status === 'APPROVED');
      let list = c.S.products.filter(C.visible).filter((p) => (!cq.cat || p.category === cq.cat) && (!cq.shop || p.shopId === cq.shop) && (!cq.q || (p.name + p.sku).toLowerCase().includes(cq.q.toLowerCase())));
      list = list.sort((a, b) => (cq.sort === 'low' ? a.price - b.price : cq.sort === 'high' ? b.price - a.price : b.createdAt - a.createdAt));
      return pubPage(`${TF.head('متجر TechFix', 'منتجات وقطع غيار من متاجر المهندسين المعتمدين.', `<a class="btn btn--ghost btn--sm" href="shops.html">دليل المتاجر</a>`)}
      <div class="card card--flat row row--wrap mb" style="gap:10px"><div class="input-wrap grow" style="min-width:200px">${ic('search')}<input class="input input--icon" id="cq-q" data-live="cq" name="q" value="${esc(cq.q)}" placeholder="ابحث باسم المنتج أو رمزه" aria-label="بحث"></div>
        <select class="select" data-change="cq" name="cat" aria-label="التصنيف" style="max-width:170px"><option value="">كل التصنيفات</option>${C.CATS.map((x) => `<option ${cq.cat === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <select class="select" data-change="cq" name="shop" aria-label="المتجر" style="max-width:200px"><option value="">كل المتاجر</option>${shops.map((s) => `<option value="${s.id}" ${cq.shop === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <select class="select" data-change="cq" name="sort" aria-label="الترتيب" style="max-width:170px"><option value="new" ${cq.sort === 'new' ? 'selected' : ''}>الأحدث</option><option value="low" ${cq.sort === 'low' ? 'selected' : ''}>السعر: الأقل أولًا</option><option value="high" ${cq.sort === 'high' ? 'selected' : ''}>السعر: الأعلى أولًا</option></select></div>
      ${list.length ? `<div class="grid auto">${list.map(pcard).join('')}</div>` : U.empty('search', 'لا توجد منتجات مطابقة', 'غيّر البحث أو التصنيف لعرض نتائج أخرى.', '<button class="btn btn--solid" data-act="cq-reset">مسح الفلاتر</button>')}
      <div class="note mt">${ic('info')}<span>الأسعار والتوفر تُراجع عند إتمام الطلب. الشراء متاح لحسابات العملاء، والشحن عبر ${esc(c.S.settings.carrier)}.</span></div>`);
    },
  };
  TF.on('live:cq', (el) => { cq.q = el.value; TF.refresh(); });
  TF.on('change:cq', (el) => { cq[el.name] = el.value; TF.refresh(); });
  TF.on('cq-reset', () => { Object.assign(cq, { q: '', cat: '', shop: '' }); TF.refresh(); });
  TF.on('add-cart', async (el, e, c) => {
    const m = TF.me();
    const qty = Number(($('#pq') || {}).value) || 1;
    if (!m) {
      const v = await U.confirm({ title: 'سجل الدخول لإضافة المنتج', body: 'الشراء من المتجر متاح لحسابات العملاء. سنضيف المنتج إلى سلتك بعد تسجيل الدخول.', ok: 'تسجيل الدخول' });
      if (v) { TF.get().pendingAdd = { pid: el.dataset.id, qty }; TF.save(); location.href = TF.root + 'login.html?next=customer/cart.html'; }
      return;
    }
    const r = A.addToCart(el.dataset.id, qty); if (!r.ok) { U.toast(r.msg, 'bad'); return; } TF.refresh(); C.openCart();
  });

  P['public.shops'] = {
    title: 'المتاجر',
    shellFor: 'customer',
    shellPage: '../shop/index.html',
    render(c) {
      const shops = c.S.shops.filter((s) => s.status === 'APPROVED');
      return pubPage(`${TF.head('المتاجر المعتمدة', 'تصفح متاجر المهندسين المعتمدين على TechFix.')}${shops.length ? `<div class="grid g2 g2--stack">${shops.map((s) => { const n = c.S.products.filter((p) => p.shopId === s.id && p.status === 'ACTIVE').length; return `<article class="card stack"><div class="row between"><h3>${esc(s.name)}</h3><span class="chip chip--ok">متجر معتمد</span></div><p class="muted sm">${esc(s.desc)}</p><div class="row between"><span class="muted xs">${n} منتج · ${esc(s.city)}</span><a class="btn btn--ghost btn--sm" href="index.html?s=${s.id}" data-act="shop-go" data-id="${s.id}">استعراض المنتجات</a></div></article>`; }).join('')}</div>` : U.empty('store', 'لا توجد متاجر معتمدة بعد', 'ستظهر هنا المتاجر بعد اعتماد الإدارة لها.')}`);
    },
  };
  TF.on('shop-go', (el, e) => { cq.shop = el.dataset.id; cq.init = true; });

  P['public.product'] = {
    title: 'تفاصيل المنتج',
    shellFor: 'customer',
    shellPage: '../shop/index.html',
    render(c) {
      const p = C.prod(c.q.get('p'));
      if (!p || !C.visible(p)) return pubPage(`${TF.back('index.html', 'المتجر')}${U.empty('package', 'المنتج غير متاح', 'هذا المنتج غير موجود أو أخفاه المتجر.', '<a class="btn btn--solid" href="index.html">العودة للمتجر</a>')}`);
      const s = C.shop(p.shopId), more = c.S.products.filter((x) => x.shopId === s.id && x.id !== p.id && C.visible(x)).slice(0, 3);
      return pubPage(`${TF.back('index.html', 'المتجر')}<div class="grid g2 g2--stack"><div class="card"><div class="pcard__img" style="aspect-ratio:1">${ic(CAT_ICON[p.category] || 'package', 'i--lg')}</div><p class="hint mt0">صورة توضيحية للنموذج. صور المنتجات الفعلية يرفعها المتجر بخلفية بيضاء وتُراجع قبل العرض.</p></div>
      <div class="card stack"><div class="muted sm">${esc(p.category)} · <a href="index.html?s=${s.id}" data-act="shop-go" data-id="${s.id}">${esc(s.name)}</a></div><h1>${esc(p.name)}</h1><div>${priceHtml(p)}</div><div>${stockChip(p)} <span class="muted xs">رمز المنتج <span class="ltr">${esc(p.sku)}</span></span></div><p class="muted">${esc(p.desc) || 'لا يوجد وصف.'}</p>
      ${p.qty > 0 ? `<div class="row row--wrap"><label for="pq" class="bold">الكمية</label><input class="input" id="pq" type="number" min="1" max="${p.qty}" value="1" style="width:90px"></div><button class="btn btn--primary btn--block" data-act="add-cart" data-id="${p.id}">${ic('shopping-cart')} أضف إلى السلة</button>` : `<div class="note note--bad">${ic('circle-alert')}<span>نفد مخزون هذا المنتج حاليًا.</span></div>`}
      <ul class="muted sm" style="margin:0;padding-inline-start:20px;line-height:1.9"><li>الشحن عبر ${esc(c.S.settings.carrier)} برسم ${moneyTxt(c.S.settings.shipping)} لكل متجر في الطلب (قيمة توضيحية) يتحمله العميل، ويُسترد كاملا عند الإلغاء قبل الشحن، ويتحمله المتجر إن كان المنتج تالفا أو مختلفا.</li><li>الإرجاع خلال ${c.S.settings.returnDays} يومًا من التسليم وفق مراجعة الإدارة.</li><li>الدفع عند الاستلام أو إلكترونيًا (بوابة محاكاة).</li></ul></div></div>
      ${more.length ? TF.sec('المزيد من ' + s.name, `<div class="grid auto">${more.map(pcard).join('')}</div>`) : ''}`);
    },
  };

  /* ============================================================ العميل */
  const cust = (render) => (c) => render(c);
  const ck = { name: '', phone: '', address: '', method: 'COD', errs: null, init: false };
  P['customer.cart'] = {
    title: 'إتمام الطلب',
    render(c) {
      const S = c.S;
      if (S.pendingAdd) { const r = A.addToCart(S.pendingAdd.pid, S.pendingAdd.qty); S.pendingAdd = null; TF.save(); U.toast(r.ok ? 'أُضيف المنتج إلى السلة' : r.msg, r.ok ? 'ok' : 'bad'); }
      if (!ck.init) { ck.name = c.me.user.name; ck.phone = c.me.user.phone.replace(/\s/g, ''); ck.address = (c.me.user.addresses[0] || {}).text || ''; ck.init = true; }
      const lines = C.cartLines();
      if (!lines.length) return `${TF.head('إتمام الطلب')}${U.empty('shopping-cart', 'السلة فارغة', 'تصفح المتجر وأضف المنتجات التي تحتاجها.', '<a class="btn btn--primary" href="../shop/index.html">تصفح المتجر</a>')}`;
      const by = {};
      lines.forEach((l) => (by[l.p ? l.p.shopId : 'x'] = by[l.p ? l.p.shopId : 'x'] || []).push(l));
      const bad = lines.some((l) => !l.ok || l.over), ship = S.settings.shipping;
      let sub = 0;
      const groups = Object.entries(by).map(([sid, ls]) => { const s = ls.reduce((a, l) => a + (l.p ? l.p.price * l.qty : 0), 0); sub += s; return card(`طلب من ${esc((C.shop(sid) || { name: 'متجر' }).name)}`, ls.map((l) => `<div class="row row--wrap between" style="gap:10px"><div class="grow"><b>${esc(l.p ? l.p.name : 'منتج محذوف')}</b><div class="muted xs">${l.p ? money(l.p.price) + ' للوحدة' : ''}</div>${!l.ok ? `<div class="err">${l.p && l.p.qty < 1 ? 'نفد المخزون' : 'لم يعد المنتج متاحا'} — أزله من السلة.</div>` : l.over ? `<div class="err">المتاح ${l.p.qty} قطعة فقط — عدّل الكمية.</div>` : ''}</div>
        <div class="stepper" role="group" aria-label="الكمية"><button data-act="cart-dec" data-id="${l.pid}" aria-label="إنقاص">−</button><input type="number" min="1" value="${l.qty}" data-change="cart-qty" data-id="${l.pid}" aria-label="الكمية"><button data-act="cart-inc" data-id="${l.pid}" aria-label="زيادة">+</button></div>
        <button class="iconbtn" data-act="cart-del" data-id="${l.pid}" aria-label="حذف">${ic('trash-2')}</button></div>`).join('') + `<div class="divider"></div><div class="row between"><span>إجمالي المنتجات</span><b>${money(s)}</b></div><div class="row between"><span>الشحن (${esc(S.settings.carrier)})</span><b>${money(ship)}</b></div>`, 'store'); });
      const total = sub + ship * Object.keys(by).length, e = ck.errs || {};
      return `${TF.head('إتمام الطلب', 'راجع سلتك وأكمل بيانات التوصيل والدفع. كل متجر يصبح طلبا مستقلا بشحنه وحالته.', '<a class="btn btn--ghost btn--sm" href="../shop/index.html">' + ic('store') + ' متابعة التسوق</a>')}<div class="grid g2 g2--stack" style="align-items:start"><div class="stack">${groups.join('')}</div>
      <form class="card stack" data-form="checkout" data-live="ckf" data-change="ckf" novalidate><h3>إتمام الطلب</h3>
        <div class="field ${e.name ? 'fieldset-err' : ''}"><label for="ck-name">اسم المستلم</label><input class="input" id="ck-name" name="name" value="${esc(ck.name)}">${fieldErr(e, 'name')}</div>
        <div class="field ${e.phone ? 'fieldset-err' : ''}"><label for="ck-phone">رقم الهاتف</label><input class="input" id="ck-phone" name="phone" value="${esc(ck.phone)}" dir="ltr" style="text-align:end" inputmode="tel">${fieldErr(e, 'phone')}</div>
        <div class="field ${e.address ? 'fieldset-err' : ''}"><label for="ck-addr">عنوان التوصيل</label>${c.me.user.addresses.length ? `<div class="row row--wrap">${c.me.user.addresses.map((a) => `<button type="button" class="btn btn--ghost btn--sm" data-act="ck-addr" data-id="${a.id}">${ic('house')} ${esc(a.label)}</button>`).join('')}</div>` : ''}<textarea class="textarea" id="ck-addr" name="address" rows="2" placeholder="المحافظة، المدينة، الشارع، رقم المبنى">${esc(ck.address)}</textarea>${fieldErr(e, 'address')}</div>
        <div class="field"><label>طريقة الدفع</label><label class="choice"><input type="radio" name="method" value="COD" ${ck.method === 'COD' ? 'checked' : ''}>${ic('banknote')} الدفع عند الاستلام</label><label class="choice"><input type="radio" name="method" value="ONLINE" ${ck.method === 'ONLINE' ? 'checked' : ''}>${ic('credit-card')} دفع إلكتروني (بطاقة أو محفظة — بوابة محاكاة)</label></div>
        <div class="divider"></div><div class="row between"><span>عدد الطلبات</span><b>${Object.keys(by).length}</b></div><div class="row between"><b>الإجمالي</b><b style="font-size:20px">${money(total)}</b></div>
        <p class="hint">تُراجع الأسعار والمخزون من الخادم عند الإرسال، وقد تختلف عن المعروض إن تغيّرت. رسم الشحن قيمة توضيحية.</p>
        ${bad ? `<div class="note note--warn">${ic('circle-alert')}<span>عالج المنتجات المعلّمة أعلاه قبل المتابعة.</span></div>` : ''}
        <button class="btn btn--primary btn--block" type="submit" id="ck-go" ${bad ? 'disabled' : ''}>${ck.method === 'ONLINE' ? 'متابعة إلى الدفع' : 'تأكيد الطلب'}</button></form></div>`;
    },
  };
  TF.on('live:ckf', (el) => { if (el.name in ck && el.name !== 'method') ck[el.name] = el.value; });
  TF.on('change:ckf', (el) => { if (el.name === 'method') { ck.method = el.value; TF.refresh(); } else if (el.name in ck) ck[el.name] = el.value; });
  TF.on('ck-addr', (el, e, c) => { const a = c.me.user.addresses.find((x) => x.id === el.dataset.id); if (a) { ck.address = a.text; TF.refresh(); } });
  TF.on('cart-inc', (el) => { const it = C.cart().find((i) => i.pid === el.dataset.id); U.done(A.setCartQty(el.dataset.id, it.qty + 1)); });
  TF.on('cart-dec', (el) => { const it = C.cart().find((i) => i.pid === el.dataset.id); if (it.qty <= 1) U.toast('الكمية لا تقل عن 1. استخدم الحذف لإزالة المنتج.', 'bad'); else U.done(A.setCartQty(el.dataset.id, it.qty - 1)); });
  TF.on('change:cart-qty', (el) => { const r = A.setCartQty(el.dataset.id, el.value); if (!r.ok) { U.toast(r.msg, 'bad'); } TF.refresh(); });
  TF.on('cart-del', async (el) => { const v = await U.confirm({ title: 'إزالة المنتج من السلة؟', body: 'يمكنك إضافته مرة أخرى من المتجر.', ok: 'إزالة', danger: true }); if (v) U.done(A.removeFromCart(el.dataset.id), 'تمت الإزالة'); });
  let ckBusy = false;
  TF.on('form:checkout', (f) => {
    if (ckBusy) return;
    ck.errs = null; ckBusy = true; $('#ck-go').disabled = true;
    const r = A.checkout({ name: f.name.value, phone: f.phone.value, address: f.address.value, method: f.method.value });
    ckBusy = false;
    if (!r.ok) { ck.errs = r.errs || null; if (!r.errs) U.toast(r.msg, 'bad'); TF.refresh(); if (r.errs) U.toast(r.msg, 'bad'); return; }
    if (ck.method === 'ONLINE') TF.gateway({ begin: () => { const b = A.beginOrderPayment(r.ids); if (b.ok) b.attempt.cash = false; return b; }, settle: (a, ok) => A.orderWebhook(a.ref, ok), onDone: () => (location.href = 'orders.html') });
    else { U.toast('تم إرسال طلباتك إلى المتاجر', 'ok'); setTimeout(() => (location.href = 'orders.html'), 600); }
  });

  let otab = 'all';
  const OTABS = [['all', 'الكل', null], ['pay', 'بانتظار الدفع', ['AWAITING_PAYMENT']], ['run', 'قيد المعالجة', ['NEW', 'PREPARING']], ['ship', 'تم الشحن', ['SHIPPED']], ['done', 'مكتملة', ['DELIVERED']], ['off', 'ملغاة ومرتجعة', ['CANCELLED', 'RETURNED']]];
  P['customer.orders'] = {
    title: 'مشترياتي',
    render(c) {
      const all = c.S.orders.filter((o) => o.customerId === c.me.id).sort((a, b) => b.createdAt - a.createdAt), t = OTABS.find((x) => x[0] === otab);
      const list = t[2] ? all.filter((o) => t[2].includes(o.status)) : all;
      return `${TF.head('مشترياتي', 'تابع حالة طلباتك من المتاجر.', '<a class="btn btn--primary" href="../shop/index.html">' + ic('store') + ' تصفح المتجر</a>')}
      <div class="tabs mb" role="tablist">${OTABS.map(([k, n, st]) => `<button role="tab" aria-selected="${otab === k}" data-act="otab" data-t="${k}">${n} ${all.filter((o) => !st || st.includes(o.status)).length ? `<span class="chip">${all.filter((o) => !st || st.includes(o.status)).length}</span>` : ''}</button>`).join('')}</div>
      ${list.length ? table(['رقم الطلب', 'المتجر', 'التاريخ', 'الإجمالي', 'الحالة', 'الدفع', ''], list.map((o) => [`<b class="ltr">${o.id}</b>`, esc(C.shop(o.shopId).name), dt(o.createdAt), money(o.total), C.chip(C.ORDER_ST, o.status), payChip(o), `<a href="order.html?o=${o.id}">التفاصيل</a>`])) : U.empty('package', 'لا توجد طلبات هنا', 'طلباتك من المتجر تظهر هنا بحالتها.', '<a class="btn btn--primary" href="../shop/index.html">تصفح المتجر</a>')}`;
    },
  };
  TF.on('otab', (el) => { otab = el.dataset.t; TF.refresh(); });

  P['customer.order'] = {
    title: 'تفاصيل الطلب',
    render(c) {
      const o = C.order(c.q.get('o'));
      if (!o || o.customerId !== c.me.id) return noAccess('الطلب غير موجود أو غير مرتبط بحسابك.', 'orders.html', 'العودة إلى مشترياتي');
      const s = C.shop(o.shopId), rfs = C.refundOf('order', o.id), left = o.deliveredAt ? Math.max(0, Math.ceil((o.deliveredAt + c.S.settings.returnDays * TF.DAY - Date.now()) / TF.DAY)) : 0;
      let act = '';
      if (o.status === 'AWAITING_PAYMENT') act = `${o.payment.lastFail ? `<div class="note note--bad">${ic('circle-alert')}<span>فشلت محاولة الدفع الأخيرة ولم يخصم أي مبلغ.</span></div>` : `<div class="note note--warn">${ic('hourglass')}<span>الطلب بانتظار الدفع الإلكتروني ولن يصل للمتجر قبل تأكيده.</span></div>`}<div class="row row--wrap"><button class="btn btn--primary grow" data-act="o-pay" data-id="${o.id}">${ic('credit-card')} ادفع ${moneyTxt(o.total)}</button><button class="btn btn--danger" data-act="o-cancel" data-id="${o.id}">إلغاء الطلب</button></div>`;
      else if (o.status === 'NEW') act = `<button class="btn btn--danger" style="align-self:flex-start" data-act="o-cancel" data-id="${o.id}">إلغاء الطلب</button><p class="hint">يمكن الإلغاء حتى يبدأ المتجر التجهيز.</p>`;
      else if (o.status === 'DELIVERED') act = o.returnReq && o.returnReq.status !== 'REJECTED' ? `<div class="note ${o.returnReq.status === 'APPROVED' ? 'note--ok' : 'note--warn'}">${ic('refresh-cw')}<span>طلب الإرجاع: ${o.returnReq.status === 'APPROVED' ? 'تمت الموافقة' : 'بانتظار مراجعة الإدارة'} — ${moneyTxt(o.returnReq.amount)}${o.returnReq.cause === 'DEFECTIVE' ? ' (يشمل الشحن)' : ''}. مرحلة المرتجع: ${RSTAGE(o.returnReq)}</span></div>` : C.returnWindowOpen(o) ? `${o.returnReq ? `<div class="note note--bad">${ic('circle-x')}<span>رُفض طلب الإرجاع السابق. يمكنك تقديم طلب جديد خلال المدة.</span></div>` : ''}<button class="btn btn--ghost" style="align-self:flex-start" data-act="o-return" data-id="${o.id}">${ic('refresh-cw')} طلب إرجاع</button><p class="hint">متبقٍ ${left} يومًا لطلب الإرجاع.</p>` : `<p class="muted sm">انتهت مدة الإرجاع (${c.S.settings.returnDays} يومًا).</p>`;
      return `${TF.back('orders.html', 'مشترياتي')}${TF.head('طلب ' + o.id, `${esc(s.name)} · ${dt(o.createdAt)}`, C.chip(C.ORDER_ST, o.status) + ' ' + payChip(o))}
      <div class="stack">${o.status === 'CANCELLED' ? `<div class="note note--bad">${ic('ban')}<span>${o.events[o.events.length - 1].text}${o.cancelReason ? ': ' + esc(o.cancelReason) : ''}.</span></div>` : card('حالة الطلب', stepRail(o), 'truck')}
      ${act ? `<div class="card stack">${act}</div>` : ''}
      <div class="grid g2 g2--stack">${card('بيانات التوصيل', `<b>${esc(o.address.name)}</b><p class="muted">${esc(o.address.text)}</p>${TF.phone(o.address.phone)}${o.tracking ? `<div class="note">${ic('truck')}<span>${esc(o.carrier)} — رقم التتبع <span class="ltr">${esc(o.tracking)}</span> (للعرض فقط في النموذج)</span></div>` : ''}`, 'map-pin')}
      ${card('ملخص الدفع', `<div class="row between"><span>المنتجات</span><b>${money(o.subtotal)}</b></div><div class="row between"><span>الشحن</span><b>${money(o.shipping)}</b></div><div class="divider"></div><div class="row between"><b>الإجمالي</b><b>${money(o.total)}</b></div><div class="row between sm muted"><span>الطريقة</span><span>${o.method === 'COD' ? 'عند الاستلام' : 'دفع إلكتروني'}</span></div><div class="row between sm muted"><span>الحالة</span>${payChip(o)}</div>${o.payment.refunded ? `<div class="row between sm"><span>المسترد</span><b>${money(o.payment.refunded)}</b></div>` : ''}`, 'receipt')}</div>
      ${card('المنتجات', table(['المنتج', 'الكمية', 'سعر الوحدة', 'الإجمالي'], o.items.map((i) => [esc(i.name), `<span class="num">${i.qty}</span>`, money(i.price), money(i.price * i.qty)])), 'package')}
      ${rfs.length ? card('الاستردادات', rfs.map((x) => `<div class="row between row--wrap"><span><span class="ltr">${x.id}</span> · ${C.REFUND_KIND[x.kind]} · ${moneyTxt(x.status === 'REFUNDED' ? x.amountRefunded : x.requested)}${x.status === 'REJECTED' ? ' — ' + esc(x.note) : ''}</span>${C.chip(C.REFUND_ST, x.status)}</div>`).join(''), 'refresh-cw') : ''}
      ${card('سجل الطلب', timeline(o), 'history')}</div>`;
    },
  };
  TF.on('o-pay', (el) => TF.gateway({ begin: () => { const b = A.beginOrderPayment([el.dataset.id]); if (b.ok) b.attempt.cash = false; return b; }, settle: (a, ok) => A.orderWebhook(a.ref, ok) }));
  TF.on('o-cancel', async (el) => { const v = await U.confirm({ title: 'إلغاء الطلب؟', body: C.order(el.dataset.id).payment.paid > 0 ? 'سيُنشأ طلب استرداد بقيمة المدفوع تراجعه الإدارة قبل إعادة المبلغ.' : 'سيُلغى الطلب وتعود الكميات للمخزون.', ok: 'إلغاء الطلب', cancel: 'تراجع', danger: true, extra: '<select class="select mt"><option>غيرت رأيي</option><option>وجدت سعرا أفضل</option><option>طلبت بالخطأ</option><option>سبب آخر</option></select>' }); if (v) U.done(A.cancelOrderByCustomer(el.dataset.id, v.val), 'تم إلغاء الطلب'); });
  TF.on('o-return', (el) => {
    const o = C.order(el.dataset.id);
    const s = U.sheet(`${U.head('طلب إرجاع')}<form class="stack" data-form="return" data-id="${o.id}"><p class="muted sm">اختر المنتجات والكميات المراد إرجاعها. تراجع الإدارة الطلب قبل إعادة المبلغ.</p><div class="field"><label>سبب الإرجاع</label><label class="choice"><input type="radio" name="cause" value="CHANGED_MIND" checked> غيّرت رأيي — يُسترد ثمن المنتجات فقط وفق سياسة الإرجاع</label><label class="choice"><input type="radio" name="cause" value="DEFECTIVE"> المنتج تالف أو مختلف عن الوصف — يشمل الشحن ويتحمله المتجر</label></div>${o.items.map((i) => `<div class="row between row--wrap"><span>${esc(i.name)} <span class="muted xs">(اشتريت ${i.qty})</span></span><input class="input" type="number" min="0" max="${i.qty}" value="0" name="q-${i.pid}" style="width:80px" aria-label="كمية ${esc(i.name)}"></div>`).join('')}<div class="field"><label for="rr">تفاصيل</label><textarea class="textarea" id="rr" name="reason" placeholder="مثال: المنتج لا يعمل"></textarea></div><div id="rerr" class="err" role="alert"></div><button class="btn btn--primary btn--block">إرسال طلب الإرجاع</button></form>`, { title: 'طلب إرجاع', focus: false });
  });
  TF.on('form:return', (f) => {
    const o = C.order(f.dataset.id), sel = o.items.map((i) => ({ pid: i.pid, qty: Number(f['q-' + i.pid].value) }));
    const r = A.requestReturn(o.id, sel, f.reason.value, f.cause.value);
    if (!r.ok) { $('#rerr', f).textContent = r.msg; return; }
    U.close(); U.done(r, 'تم إرسال طلب الإرجاع للمراجعة');
  });

  /* ======================================================= متجر المهندس */
  const gate = (c, opt = {}) => {
    const e = c.me.user, s = C.myShop();
    if (!s) return `<div class="card stack"><h2>ليس لديك متجر بعد</h2><p class="muted">أنشئ متجرك لتبيع المنتجات وقطع الغيار للعملاء. يراجع المشرف الطلب قبل ظهور متجرك.</p>${e.verification !== 'VERIFIED' ? `<div class="note note--warn">${ic('hourglass')}<span>يلزم توثيق حسابك كمهندس أولا.</span></div>` : '<a class="btn btn--primary" style="align-self:flex-start" href="shop.html">إنشاء المتجر</a>'}</div>`;
    const b = { PENDING: `<div class="note note--warn mb">${ic('hourglass')}<span>متجرك قيد مراجعة الإدارة. يمكنك تجهيز المنتجات، ولن تظهر للعملاء قبل الاعتماد.</span></div>`, REJECTED: `<div class="note note--bad mb">${ic('circle-x')}<span>لم يُعتمد متجرك: ${esc(s.rejectReason || '')}. عدّل البيانات وأعد الإرسال من <a href="shop.html">صفحة المتجر</a>.</span></div>`, SUSPENDED: `<div class="note note--bad mb">${ic('ban')}<span>متجرك موقوف: ${esc(s.rejectReason || '')}. لا يمكن تعديل المنتجات أو المخزون حاليا.</span></div>`, APPROVED: '' }[s.status];
    return b;
  };
  const noShop = (c) => !C.myShop();
  const locked = () => { const s = C.myShop(); return !s || ['SUSPENDED', 'REJECTED'].includes(s.status); };

  P['engineer.shop'] = {
    title: 'متجري',
    render(c) {
      const s = C.myShop(), e = c.me.user;
      if (!s) return `${TF.head('متجري', 'ابدأ البيع للعملاء من حسابك.')}${e.verification !== 'VERIFIED' ? `<div class="note note--warn mb">${ic('hourglass')}<span>يلزم توثيق حسابك كمهندس قبل إنشاء متجر.</span></div>` : ''}<form class="card stack" data-form="shop-create" novalidate><h3>بيانات المتجر</h3><div class="field"><label for="sn">اسم المتجر</label><input class="input" id="sn" name="name"></div><div class="field"><label for="sd">وصف المتجر</label><textarea class="textarea" id="sd" name="desc" rows="3" placeholder="ما الذي يبيعه متجرك؟"></textarea></div><div class="grid g2 g2--stack"><div class="field"><label for="sp">هاتف التواصل</label><input class="input" id="sp" name="phone" dir="ltr" style="text-align:end" value="${esc(e.phone.replace(/\s/g, ''))}"></div><div class="field"><label for="sc">المدينة أو المنطقة</label><input class="input" id="sc" name="city" value="${esc(e.area)}"></div></div><div id="serr" class="err" role="alert"></div><button class="btn btn--primary" ${e.verification !== 'VERIFIED' ? 'disabled' : ''}>إرسال للاعتماد</button><p class="hint">يراجع المشرف المتجر قبل ظهوره في الكتالوج العام.</p></form>`;
      const prods = c.S.products.filter((p) => p.shopId === s.id), oc = c.S.orders.filter((o) => o.shopId === s.id);
      return `${TF.head('متجري', 'إدارة بيانات المتجر وحالة ظهوره.')}${gate(c)}<div class="kpis mb">${TF.stat('المنتجات', prods.length)}${TF.stat('طلبات جديدة', oc.filter((o) => o.status === 'NEW').length, '', oc.some((o) => o.status === 'NEW') ? 'kpi--accent' : '')}${TF.stat('مخزون منخفض أو نافد', prods.filter((p) => C.stockState(p) !== 'OK').length, '', prods.some((p) => C.stockState(p) !== 'OK') ? 'kpi--warn' : '')}</div>
      <div class="grid g2 g2--stack"><form class="card stack" data-form="shop-save" novalidate><h3>بيانات المتجر</h3><div class="field"><label for="sn">اسم المتجر</label><input class="input" id="sn" name="name" value="${esc(s.name)}" ${s.status === 'SUSPENDED' ? 'disabled' : ''}></div><div class="field"><label for="sd">وصف المتجر</label><textarea class="textarea" id="sd" name="desc" rows="3" ${s.status === 'SUSPENDED' ? 'disabled' : ''}>${esc(s.desc)}</textarea></div><div class="grid g2"><div class="field"><label for="sp">هاتف التواصل</label><input class="input" id="sp" name="phone" dir="ltr" style="text-align:end" value="${esc(s.phone)}"></div><div class="field"><label for="sc">المدينة</label><input class="input" id="sc" name="city" value="${esc(s.city)}"></div></div><div id="serr" class="err" role="alert"></div><button class="btn btn--solid" ${s.status === 'SUSPENDED' ? 'disabled' : ''}>حفظ التعديلات</button></form>
      ${card('حالة المتجر', `${C.chip(C.SHOP_ST, s.status)}<p class="muted sm">${{ PENDING: 'بانتظار اعتماد الإدارة. لن تظهر منتجاتك للعملاء قبل ذلك.', APPROVED: 'منتجاتك النشطة ظاهرة في الكتالوج العام.', REJECTED: 'يمكنك تعديل البيانات وإعادة الإرسال.', SUSPENDED: 'تواصل مع الإدارة لإعادة التفعيل.' }[s.status]}</p>${s.status === 'REJECTED' ? '<button class="btn btn--solid" data-act="shop-resubmit">إعادة الإرسال للمراجعة</button>' : ''}<div class="row row--wrap"><a class="btn btn--ghost btn--sm" href="products.html">إدارة المنتجات</a><a class="btn btn--ghost btn--sm" href="inventory.html">المخزون</a><a class="btn btn--ghost btn--sm" href="shop-orders.html">طلبات المتجر</a></div>`, 'shield-check')}</div>`;
    },
  };
  const shopFormRead = (f) => ({ name: f.name.value, desc: f.desc.value, phone: f.phone.value, city: f.city.value });
  TF.on('form:shop-create', (f) => { const r = A.createShop(shopFormRead(f)); if (!r.ok) { $('#serr').textContent = r.msg; return; } U.done(r, 'أُرسل متجرك للاعتماد'); });
  TF.on('form:shop-save', (f) => { const r = A.saveShop(shopFormRead(f)); if (!r.ok) { $('#serr').textContent = r.msg; return; } U.done(r, 'تم حفظ بيانات المتجر'); });
  TF.on('shop-resubmit', () => U.done(A.resubmitShop(), 'أُعيد إرسال المتجر للمراجعة'));

  const pf2 = { q: '', f: 'all' };
  P['engineer.products'] = {
    title: 'منتجات المتجر',
    render(c) {
      const s = C.myShop();
      if (!s) return `${TF.head('منتجات المتجر')}${gate(c)}`;
      let list = c.S.products.filter((p) => p.shopId === s.id);
      const total = list.length;
      list = list.filter((p) => (!pf2.q || (p.name + p.sku).toLowerCase().includes(pf2.q.toLowerCase())) && (pf2.f === 'all' || (pf2.f === 'active' && p.status === 'ACTIVE') || (pf2.f === 'hidden' && p.status === 'HIDDEN') || (pf2.f === 'low' && C.stockState(p) === 'LOW') || (pf2.f === 'out' && C.stockState(p) === 'OUT')));
      return `${TF.head('منتجات المتجر', 'أدر الأسعار والظهور وصور المنتجات.', locked() ? '' : `<a class="btn btn--primary" href="product-form.html">${ic('plus')} إضافة منتج</a>`)}${gate(c)}
      <div class="row row--wrap mb"><div class="input-wrap grow" style="min-width:200px">${ic('search')}<input class="input input--icon" id="pq-q" data-live="pf2" name="q" value="${esc(pf2.q)}" placeholder="بحث بالاسم أو الرمز" aria-label="بحث"></div><select class="select" data-change="pf2" name="f" style="max-width:190px" aria-label="تصفية"><option value="all">كل المنتجات</option>${[['active', 'ظاهرة'], ['hidden', 'مخفية'], ['low', 'مخزون منخفض'], ['out', 'نافدة']].map(([k, t]) => `<option value="${k}" ${pf2.f === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${list.length ? table(['المنتج', 'السعر', 'المخزون', 'الظهور', ''], list.map((p) => [`<b>${esc(p.name)}</b><div class="muted xs"><span class="ltr">${esc(p.sku)}</span> · ${esc(p.category)}</div>`, priceHtml(p), stockChip(p), p.status === 'HIDDEN' ? '<span class="chip">مخفي</span>' : s.status === 'APPROVED' ? '<span class="chip chip--ok">ظاهر</span>' : '<span class="chip chip--warn">بانتظار اعتماد المتجر</span>', `<div class="row row--wrap" style="gap:4px"><a class="btn btn--ghost btn--sm" href="product-form.html?p=${p.id}">تعديل</a><button class="btn btn--quiet btn--sm" data-act="p-toggle" data-id="${p.id}" ${locked() ? 'disabled' : ''}>${p.status === 'ACTIVE' ? 'إخفاء' : 'إظهار'}</button><button class="iconbtn" data-act="p-del" data-id="${p.id}" aria-label="حذف ${esc(p.name)}" ${locked() ? 'disabled' : ''}>${ic('trash-2')}</button></div>`])) : U.empty('package', total ? 'لا توجد منتجات مطابقة' : 'لا توجد منتجات بعد', total ? 'غيّر البحث أو التصفية.' : 'أضف أول منتج ليظهر في متجرك بعد اعتماد المتجر.', total || locked() ? '' : '<a class="btn btn--primary" href="product-form.html">إضافة منتج</a>')}`;
    },
  };
  TF.on('live:pf2', (el) => { pf2.q = el.value; TF.refresh(); });
  TF.on('change:pf2', (el) => { pf2[el.name] = el.value; TF.refresh(); });
  TF.on('p-toggle', (el) => U.done(A.toggleProduct(el.dataset.id), 'تم تحديث ظهور المنتج'));
  TF.on('p-del', async (el) => { const v = await U.confirm({ title: 'حذف المنتج؟', body: 'يُحذف المنتج نهائيا مع سجل حركاته. إن كانت عليه طلبات سابقة فأخفِه بدلا من حذفه.', ok: 'حذف', danger: true }); if (v) U.done(A.deleteProduct(el.dataset.id), 'تم حذف المنتج'); });

  let pf = null;
  P['engineer.product-form'] = {
    title: 'بيانات المنتج',
    render(c) {
      const s = C.myShop();
      if (!s) return `${TF.back('products.html', 'المنتجات')}${gate(c)}`;
      const pid = c.q.get('p'), p = pid ? C.prod(pid) : null;
      if (pid && (!p || p.shopId !== s.id)) return `${TF.back('products.html', 'المنتجات')}${noAccess('المنتج غير موجود في متجرك.', 'products.html', 'العودة للمنتجات')}`;
      if (!pf || pf.id !== (pid || 'new')) pf = { id: pid || 'new', name: p ? p.name : '', sku: p ? p.sku : '', category: p ? p.category : '', price: p ? p.price : '', compareAt: p && p.compareAt ? p.compareAt : '', qty: 0, threshold: p ? p.threshold : 3, desc: p ? p.desc : '', imageName: '', imageOk: !!p, errs: {} };
      const e = pf.errs || {}, fe = (k) => (e[k] ? 'fieldset-err' : '');
      return `${TF.back('products.html', 'المنتجات')}${TF.head(p ? 'تعديل منتج' : 'إضافة منتج', 'الأسعار والمخزون النهائيان يتحقق منهما الخادم عند الطلب.')}${gate(c)}
      <form class="card stack" data-form="pform" data-live="pf" data-change="pf" novalidate>
        <div class="field ${fe('name')}"><label for="f-name">اسم المنتج</label><input class="input" id="f-name" name="name" value="${esc(pf.name)}">${fieldErr(e, 'name')}</div>
        <div class="grid g2 g2--stack"><div class="field ${fe('sku')}"><label for="f-sku">رمز المنتج (SKU)</label><input class="input" id="f-sku" name="sku" value="${esc(pf.sku)}" dir="ltr" style="text-align:end">${fieldErr(e, 'sku')}</div><div class="field ${fe('category')}"><label for="f-cat">التصنيف</label><select class="select" id="f-cat" name="category"><option value="">اختر</option>${C.CATS.map((x) => `<option ${pf.category === x ? 'selected' : ''}>${x}</option>`).join('')}</select>${fieldErr(e, 'category')}</div></div>
        <div class="grid g2 g2--stack"><div class="field ${fe('price')}"><label for="f-price">السعر الحالي (ج.م)</label><input class="input" id="f-price" name="price" type="number" min="0" step="any" value="${esc(pf.price)}">${fieldErr(e, 'price')}</div><div class="field ${fe('compareAt')}"><label for="f-cmp">السعر قبل الخصم (اختياري)</label><input class="input" id="f-cmp" name="compareAt" type="number" min="0" step="any" value="${esc(pf.compareAt)}"><span class="hint">إن أُدخل يظهر الخصم ونسبته تلقائيا على بطاقة المنتج.</span>${fieldErr(e, 'compareAt')}</div></div>
        <div class="grid g2 g2--stack">${p ? `<div class="field"><label>الرصيد الحالي</label><div class="input" style="display:flex;align-items:center">${p.qty} قطعة</div><span class="hint">يتغير الرصيد من صفحة <a href="inventory.html">المخزون</a> بحركات مسجلة.</span></div>` : `<div class="field ${fe('qty')}"><label for="f-qty">الكمية الافتتاحية</label><input class="input" id="f-qty" name="qty" type="number" min="0" step="1" value="${esc(pf.qty)}">${fieldErr(e, 'qty')}</div>`}<div class="field ${fe('threshold')}"><label for="f-thr">حد تنبيه المخزون المنخفض</label><input class="input" id="f-thr" name="threshold" type="number" min="0" step="1" value="${esc(pf.threshold)}">${fieldErr(e, 'threshold')}</div></div>
        <div class="field"><label for="f-desc">الوصف</label><textarea class="textarea" id="f-desc" name="desc" rows="3">${esc(pf.desc)}</textarea></div>
        <div class="field ${fe('image')}"><label for="f-img">صورة المنتج</label><input class="input" id="f-img" name="image" type="file" accept="image/*">${pf.imageName ? `<div class="muted xs">الملف المختار: <span class="ltr">${esc(pf.imageName)}</span></div>` : p ? `<div class="muted xs">الصورة الحالية: <span class="ltr">${esc(p.image.name)}</span></div>` : ''}
          <ul class="muted sm" style="margin:6px 0;padding-inline-start:20px;line-height:1.8"><li>خلفية بيضاء نظيفة.</li><li>المنتج وحده، واضح وغير مقصوص.</li><li>جودة جيدة دون علامات مائية أو نصوص.</li></ul>
          <label class="row" style="gap:10px"><input type="checkbox" name="imageOk" ${pf.imageOk ? 'checked' : ''}> أؤكد أن الصورة واضحة وبخلفية بيضاء</label>${fieldErr(e, 'image')}${simNote('رفع الصور ومراجعة جودتها محاكاة: يُسجَّل اسم الملف فقط ولا يُرفع ملف.')}</div>
        <div class="row row--wrap"><button class="btn btn--primary" type="submit" ${locked() ? 'disabled' : ''}>${p ? 'حفظ التعديلات' : 'إضافة المنتج'}</button><a class="btn btn--ghost" href="products.html">إلغاء</a></div></form>`;
    },
  };
  TF.on('live:pf', (el) => { if (pf && el.name && el.type !== 'file' && el.type !== 'checkbox') pf[el.name] = el.value; });
  TF.on('change:pf', (el) => { if (!pf || !el.name) return; if (el.type === 'file') pf.imageName = el.files[0] ? el.files[0].name : ''; else if (el.type === 'checkbox') pf.imageOk = el.checked; else pf[el.name] = el.value; });
  TF.on('form:pform', (f) => {
    const pid = pf.id === 'new' ? null : pf.id, r = A.saveProduct({ ...pf }, pid);
    if (!r.ok) { pf.errs = r.errs || {}; if (!r.errs) U.toast(r.msg, 'bad'); TF.refresh(); if (r.errs) U.toast(r.msg, 'bad'); return; }
    pf = null; U.toast(pid ? 'تم حفظ المنتج' : 'تمت إضافة المنتج', 'ok'); setTimeout(() => (location.href = 'products.html'), 500);
  });

  const iv = { q: '', f: 'all' };
  P['engineer.inventory'] = {
    title: 'المخزون',
    render(c) {
      const s = C.myShop();
      if (!s) return `${TF.head('المخزون')}${gate(c)}`;
      const all = c.S.products.filter((p) => p.shopId === s.id), low = all.filter((p) => C.stockState(p) === 'LOW'), out = all.filter((p) => C.stockState(p) === 'OUT');
      const list = all.filter((p) => (!iv.q || (p.name + p.sku).toLowerCase().includes(iv.q.toLowerCase())) && (iv.f === 'all' || (iv.f === 'low' && C.stockState(p) === 'LOW') || (iv.f === 'out' && C.stockState(p) === 'OUT') || (iv.f === 'ok' && C.stockState(p) === 'OK')));
      return `${TF.head('المخزون', 'كل تغيير في الكمية يُسجَّل كحركة، والرصيد هو مجموع الحركات.', all.length ? `<button class="btn btn--ghost" data-act="inv-export">${ic('download')} تصدير CSV</button>` : '')}${gate(c)}
      ${low.length + out.length ? `<div class="note note--warn mb">${ic('circle-alert')}<span>${out.length ? out.length + ' منتج نافد' : ''}${out.length && low.length ? ' و' : ''}${low.length ? low.length + ' منتج على وشك النفاد' : ''}.</span></div>` : ''}
      <div class="kpis mb">${TF.stat('إجمالي المنتجات', all.length)}${TF.stat('مخزون منخفض', low.length, '', low.length ? 'kpi--warn' : '')}${TF.stat('نفد المخزون', out.length, '', out.length ? 'kpi--warn' : '')}${TF.stat('قيمة المخزون', money(all.reduce((a, p) => a + p.qty * p.price, 0)), 'بسعر البيع')}</div>
      <div class="row row--wrap mb"><div class="input-wrap grow" style="min-width:200px">${ic('search')}<input class="input input--icon" id="iv-q" data-live="iv" name="q" value="${esc(iv.q)}" placeholder="بحث بالاسم أو الرمز" aria-label="بحث"></div><select class="select" data-change="iv" name="f" style="max-width:190px" aria-label="تصفية">${[['all', 'كل المنتجات'], ['ok', 'متاحة'], ['low', 'منخفضة'], ['out', 'نافدة']].map(([k, t]) => `<option value="${k}" ${iv.f === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${list.length ? table(['المنتج', 'الرصيد', 'حد التنبيه', 'الحالة', 'القيمة', 'إجراء'], list.map((p) => [`<b>${esc(p.name)}</b><div class="muted xs ltr">${esc(p.sku)}</div>`, `<b class="num">${p.qty}</b>`, `<span class="num">${p.threshold}</span>`, stockChip(p), money(p.qty * p.price), `<div class="row row--wrap" style="gap:4px"><button class="btn btn--ghost btn--sm" data-act="inv-adj" data-id="${p.id}" ${locked() ? 'disabled' : ''}>${ic('plus')} تعديل الكمية</button><button class="btn btn--quiet btn--sm" data-act="inv-log" data-id="${p.id}">${ic('history')} السجل</button></div>`])) : U.empty('box', all.length ? 'لا توجد منتجات مطابقة' : 'لا توجد منتجات في المخزون', all.length ? 'غيّر البحث أو التصفية.' : 'أضف منتجات أولا من صفحة المنتجات.', all.length ? '' : '<a class="btn btn--primary" href="product-form.html">إضافة منتج</a>')}`;
    },
  };
  TF.on('live:iv', (el) => { iv.q = el.value; TF.refresh(); });
  TF.on('change:iv', (el) => { iv[el.name] = el.value; TF.refresh(); });
  TF.on('inv-adj', (el) => { const p = C.prod(el.dataset.id); U.sheet(`${U.head('تعديل الكمية')}<form class="stack" data-form="stock" data-id="${p.id}" novalidate><p class="muted sm">${esc(p.name)} — الرصيد الحالي <b>${p.qty}</b></p><div class="field"><label for="st-t">نوع الحركة</label><select class="select" id="st-t" name="type"><option value="ADD">توريد (إضافة)</option><option value="DAMAGED">تالف (خصم)</option><option value="COUNT">جرد (تحديد الرصيد الفعلي)</option></select></div><div class="field"><label for="st-q">الكمية</label><input class="input" id="st-q" name="qty" type="number" min="0" step="1" value="1"><span class="hint">في الجرد أدخل الرصيد الفعلي الذي عددته.</span></div><div class="field"><label for="st-n">ملاحظة</label><input class="input" id="st-n" name="note" placeholder="مثال: توريد من المورد"></div><div id="st-err" class="err" role="alert"></div><button class="btn btn--primary btn--block">تسجيل الحركة</button></form>`, { title: 'تعديل الكمية', focus: false }); });
  TF.on('form:stock', (f) => { const r = A.adjustStock(f.dataset.id, f.type.value, f.qty.value, f.note.value); if (!r.ok) { $('#st-err', f).textContent = r.msg; return; } U.close(); U.done(r, 'تم تسجيل الحركة'); });
  TF.on('inv-log', (el) => { const p = C.prod(el.dataset.id), mv = TF.get().moves.filter((m) => m.pid === p.id); U.sheet(`${U.head('سجل حركات ' + p.name)}${mv.length ? table(['التاريخ', 'الحركة', 'التغيير', 'الرصيد', 'ملاحظة'], mv.map((m) => [when(m.t), C.MOVE[m.type], `<b class="num ltr" style="color:var(--${m.delta > 0 ? 'ok' : 'bad'})">${m.delta > 0 ? '+' : ''}${m.delta}</b>`, `<span class="num">${m.balance}</span>`, esc(m.note) || '—'])) : '<p class="muted">لا توجد حركات.</p>'}`, { title: 'سجل الحركات', wide: true }); });
  TF.on('inv-export', () => { const s = C.myShop(); csv('inventory.csv', [['المنتج', 'الرمز', 'الرصيد', 'حد التنبيه', 'سعر البيع', 'القيمة'], ...TF.get().products.filter((p) => p.shopId === s.id).map((p) => [p.name, p.sku, p.qty, p.threshold, p.price, p.qty * p.price])]); U.toast('تم تنزيل ملف المخزون', 'ok'); });

  const SO_TABS = [['all', 'الكل', null], ['NEW', 'جديدة', ['NEW']], ['PREPARING', 'قيد التجهيز', ['PREPARING']], ['SHIPPED', 'تم الشحن', ['SHIPPED']], ['DELIVERED', 'تم التسليم', ['DELIVERED']], ['off', 'ملغاة ومرتجعة', ['CANCELLED', 'RETURNED']]];
  let sotab = 'all', soq = '';
  P['engineer.shop-orders'] = {
    title: 'طلبات المتجر',
    render(c) {
      const s = C.myShop();
      if (!s) return `${TF.head('طلبات المتجر')}${gate(c)}`;
      const all = c.S.orders.filter((o) => o.shopId === s.id && o.status !== 'AWAITING_PAYMENT').sort((a, b) => b.createdAt - a.createdAt), t = SO_TABS.find((x) => x[0] === sotab);
      const list = all.filter((o) => (!t[2] || t[2].includes(o.status)) && (!soq || (o.id + o.address.name).includes(soq)));
      const name = (o) => TF.firstName(c.S.customers.find((x) => x.id === o.customerId).name);
      return `${TF.head('طلبات المتجر', 'طلبات العملاء الواردة إلى متجرك.')}${gate(c)}<div class="tabs mb" role="tablist">${SO_TABS.map(([k, n, st]) => { const k2 = all.filter((o) => !st || st.includes(o.status)).length; return `<button role="tab" aria-selected="${sotab === k}" data-act="sotab" data-t="${k}">${n} ${k2 ? `<span class="chip">${k2}</span>` : ''}</button>`; }).join('')}</div>
      <div class="input-wrap mb" style="max-width:340px">${ic('search')}<input class="input input--icon" id="so-q" data-live="so" value="${esc(soq)}" placeholder="رقم الطلب أو اسم العميل" aria-label="بحث"></div>
      ${list.length ? table(['الطلب', 'العميل', 'التاريخ', 'المنتجات', 'الإجمالي', 'الحالة', 'الدفع', ''], list.map((o) => [`<b class="ltr">${o.id}</b>`, esc(name(o)), dt(o.createdAt), `<span class="num">${o.items.reduce((a, i) => a + i.qty, 0)}</span>`, money(o.total), C.chip(C.ORDER_ST, o.status), payChip(o), `<a href="shop-order.html?o=${o.id}">فتح</a>`])) : U.empty('truck', 'لا توجد طلبات هنا', 'الطلبات الواردة تظهر هنا. الطلبات الإلكترونية لا تصلك قبل تأكيد الدفع.')}`;
    },
  };
  TF.on('sotab', (el) => { sotab = el.dataset.t; TF.refresh(); });
  TF.on('live:so', (el) => { soq = el.value.trim(); TF.refresh(); });

  P['engineer.shop-order'] = {
    title: 'تفاصيل طلب المتجر',
    render(c) {
      const s = C.myShop(), o = C.order(c.q.get('o'));
      if (!s || !o || o.shopId !== s.id || o.status === 'AWAITING_PAYMENT') return `${TF.back('shop-orders.html', 'الطلبات')}${noAccess('الطلب غير موجود أو غير تابع لمتجرك.', 'shop-orders.html', 'العودة للطلبات')}`;
      const cu = c.S.customers.find((x) => x.id === o.customerId), cm = Math.round(o.subtotal * o.commissionRate / 100);
      let act = '';
      if (o.status === 'NEW') act = `<div class="note">${ic('info')}<span>طلب جديد${o.method === 'COD' ? ' (الدفع عند الاستلام)' : ' مدفوع إلكترونيا'}. ابدأ التجهيز أو اعتذر عنه.</span></div><div class="row row--wrap"><button class="btn btn--primary grow" data-act="so-accept" data-id="${o.id}">${ic('check')} بدء التجهيز</button><button class="btn btn--danger" data-act="so-cancel" data-id="${o.id}">إلغاء الطلب</button></div>`;
      if (o.status === 'PREPARING') act = `<form class="stack" data-form="ship" data-id="${o.id}" novalidate><div class="field"><label for="trk">رقم تتبع الشحنة (${esc(o.carrier)})</label><input class="input" id="trk" name="tracking" dir="ltr" style="text-align:end" placeholder="مثال: JT55012345"><span class="hint">بيانات الشحنة محاكاة في النموذج ولا ترتبط بشركة الشحن.</span><div id="trk-err" class="err" role="alert"></div></div><div class="row row--wrap"><button class="btn btn--primary grow">${ic('truck')} تأكيد الشحن</button><button type="button" class="btn btn--danger" data-act="so-cancel" data-id="${o.id}">إلغاء الطلب</button></div></form>`;
      if (o.status === 'SHIPPED') act = `<div class="note">${ic('truck')}<span>الشحنة مع ${esc(o.carrier)} — رقم التتبع <span class="ltr">${esc(o.tracking)}</span>.</span></div><button class="btn btn--primary" style="align-self:flex-start" data-act="so-deliver" data-id="${o.id}">${ic('check')} تأكيد التسليم${o.method === 'COD' ? ' وتحصيل المبلغ' : ''}</button>`;
      const rq = o.returnReq;
      if (rq && ['DELIVERED', 'RETURNED'].includes(o.status)) {
        const itemsTxt = rq.items.map((i) => { const it = o.items.find((x) => x.pid === i.pid); return `${esc(it.name)} × ${i.qty}`; }).join('، ');
        act = `<div class="note note--warn">${ic('refresh-cw')}<span>طلب العميل إرجاع (${itemsTxt}) بقيمة ${moneyTxt(rq.amount)}${rq.cause === 'DEFECTIVE' ? ' — تالف/مختلف: <b>يتحمل المتجر الشحن المرتبط</b>' : ''}. قرار الإدارة في الاسترداد: ${{ REQUESTED: 'بانتظار المراجعة', APPROVED: 'تمت الموافقة', REJECTED: 'مرفوض' }[rq.status]}. السبب: ${esc(rq.reason)}</span></div>`;
        if (rq.status === 'REJECTED') act += `<p class="muted sm">رفضت الإدارة طلب الاسترداد، فلا حاجة لاستلام المرتجع.</p>`;
        else if (rq.stage === 'REQUESTED') act += `<button class="btn btn--primary" style="align-self:flex-start" data-act="ret-recv" data-id="${o.id}">${ic('package')} تأكيد استلام المرتجع</button><p class="hint">لا تعود الكمية للمخزون قبل الاستلام والفحص.</p>`;
        else if (rq.stage === 'RECEIVED') act += `<form class="stack" data-form="ret-inspect" data-id="${o.id}" novalidate><h4>فحص المرتجع</h4><label class="choice"><input type="radio" name="outcome" value="RESTOCKED" checked> صالح — يعود للمخزون</label><label class="choice"><input type="radio" name="outcome" value="DAMAGED"> تالف — يُسجل ولا يعود للمخزون</label><label class="choice"><input type="radio" name="outcome" value="REJECTED"> مرفوض (لا ينطبق عليه الإرجاع)</label><div class="field"><label for="ri">حالة المنتج بعد الفحص</label><textarea class="textarea" id="ri" name="note" rows="2"></textarea></div><div id="ri-err" class="err" role="alert"></div><button class="btn btn--primary">تسجيل نتيجة الفحص</button></form>`;
        else act += `<div class="note note--ok">${ic('check')}<span>نتيجة الفحص: ${{ RESTOCKED: 'عاد للمخزون', DAMAGED: 'سُجل تالفا', REJECTED: 'مرفوض' }[rq.outcome]} — ${esc(rq.inspection.note)}</span></div>`;
      }
      if (o.method === 'COD' && ['DELIVERED', 'RETURNED'].includes(o.status)) act += `<div class="note ${o.codCollected ? 'note--ok' : 'note--warn'}">${ic(o.codCollected ? 'check' : 'hourglass')}<span>${o.codCollected ? 'أكدت الإدارة وصول مبلغ التحصيل، ويدخل مستحقك في دورة التسوية.' : 'بانتظار تأكيد وصول مبلغ التحصيل للمنصة. لا يدخل مستحقك في التسوية قبل ذلك، وحالة التسليم وحدها لا تكفي.'}</span></div>`;
      if (o.status === 'CANCELLED') act = `<div class="note note--bad">${ic('ban')}<span>${o.events[o.events.length - 1].text}${o.cancelReason ? ': ' + esc(o.cancelReason) : ''}.</span></div>`;
      return `${TF.back('shop-orders.html', 'الطلبات')}${TF.head('طلب ' + o.id, dt(o.createdAt), C.chip(C.ORDER_ST, o.status) + ' ' + payChip(o))}
      <div class="stack">${act ? `<div class="card stack">${act}</div>` : ''}<div class="grid g2 g2--stack">${card('العميل والشحن', `<b>${esc(o.address.name)}</b><p class="muted">${esc(o.address.text)}</p>${TF.phone(o.address.phone)}`, 'truck')}${card('ملخص مالي (توضيحي)', `<div class="row between"><span>قيمة المنتجات</span><b>${money(o.subtotal)}</b></div><div class="row between muted sm"><span>عمولة المنصة ${o.commissionRate}%</span><span>− ${money(cm)}</span></div><div class="row between"><b>صافي المتجر</b><b>${money(o.subtotal - cm)}</b></div><div class="row between muted sm"><span>الشحن ${money(o.shipping)}</span><span>يدفعه العميل ولا يدخل في أرباح المتجر</span></div>${simNote('تتغير النسب بقرار الإدارة، وتُثبَّت نسبة العمولة على الطلب عند إنشائه.')}`, 'wallet')}</div>
      ${card('تفاصيل المنتجات', table(['المنتج', 'الكمية', 'سعر الوحدة', 'الإجمالي'], o.items.map((i) => [esc(i.name), `<span class="num">${i.qty}</span>`, money(i.price), money(i.price * i.qty)])), 'package')}${card('سجل الطلب', timeline(o), 'history')}</div>`;
    },
  };
  TF.on('ret-recv', (el) => U.done(A.returnReceived(el.dataset.id), 'تم تسجيل استلام المرتجع'));
  TF.on('form:ret-inspect', (f) => { const r = A.returnInspect(f.dataset.id, f.outcome.value, f.note.value); if (!r.ok) { $('#ri-err').textContent = r.msg; return; } U.done(r, 'تم تسجيل نتيجة الفحص'); });
  TF.on('so-accept', (el) => U.done(A.shopAccept(el.dataset.id), 'بدأ تجهيز الطلب'));
  TF.on('form:ship', (f) => { const r = A.shopShip(f.dataset.id, f.tracking.value); if (!r.ok) { $('#trk-err').textContent = r.msg; return; } U.done(r, 'تم تأكيد الشحن'); });
  TF.on('so-deliver', async (el) => { const o = C.order(el.dataset.id); const v = await U.confirm({ title: 'تأكيد التسليم؟', body: o.method === 'COD' ? `أكّد فقط بعد تسليم الطلب وتحصيل ${moneyTxt(o.total)} من العميل.` : 'أكّد فقط بعد وصول الشحنة للعميل.', ok: 'تأكيد التسليم' }); if (v) U.done(A.shopDeliver(el.dataset.id), 'تم تأكيد التسليم'); });
  TF.on('so-cancel', async (el) => { const v = await U.confirm({ title: 'إلغاء الطلب؟', body: 'سيُخطر العميل وتعود الكميات إلى المخزون. اذكر السبب.', ok: 'إلغاء الطلب', cancel: 'تراجع', danger: true, extra: '<textarea class="textarea mt" placeholder="سبب الإلغاء يصل للعميل"></textarea>' }); if (v) U.done(A.shopCancel(el.dataset.id, v.val), 'تم إلغاء الطلب'); });
})();
