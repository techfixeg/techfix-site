/* ==========================================================================
   TechFix — بوابة المشرف (الجزء الثاني): المستخدمون، المتاجر، الخدمات، النزاعات،
   التقييمات، الاستردادات، طلبات المتجر، الماليات، سجل النشاط، الإشعارات.
   المشرف لا ينفذ نيابة عن العميل أو المهندس؛ يملك قرارات الإشراف فقط، وكلها تُسجَّل في سجل النشاط.
   ========================================================================== */
(function () {
  'use strict';
  const { esc, ic, money, moneyTxt, num, when, avatar, stars, ui: U, L, A, $ } = TF;
  const C = TF.C, P = TF.pages, F = TF.fin;
  const dt = (t) => TF.shortDate.format(t);
  const table = (heads, rows) => `<div class="tablewrap"><table class="table"><thead><tr>${heads.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const card = (title, body, icon = 'info') => `<section class="card stack"><div class="card__title">${ic(icon)} ${title}</div>${body}</section>`;
  const tabs = (list, cur, act, counts = {}) => `<div class="tabs mb" role="tablist">${list.map(([k, n]) => `<button role="tab" aria-selected="${cur === k}" data-act="${act}" data-t="${k}">${n}${counts[k] ? ` <span class="chip">${counts[k]}</span>` : ''}</button>`).join('')}</div>`;
  const reason = (ph) => `<textarea class="textarea mt" placeholder="${ph}"></textarea>`;
  const sim = (t) => `<p class="hint">${ic('info')} ${t}</p>`;
  const reload = () => { U.close(); TF.refresh(); };
  const cname = (id) => (TF.get().customers.find((c) => c.id === id) || { name: '—' }).name;
  const ename = (id) => (TF.get().engineers.find((e) => e.id === id) || { name: '—' }).name;
  const entityOf = (rf) => (rf.type === 'service' ? TF.req(rf.ref) : C.order(rf.ref));
  const payChip = (o) => { const k = C.orderPay(o); return `<span class="chip chip--${{ PAID: 'ok', PENDING: 'warn', FAILED: 'bad', REFUNDED: 'info', PART_REFUND: 'info' }[k]}">${o.method === 'COD' && k === 'PENDING' ? 'عند الاستلام' : C.ORDER_PAY[k]}</span>`; };
  const simLabel = '<span class="chip">قيم توضيحية</span>';

  /* ============================================================ المستخدمون */
  let uq = '', ut = 'customers';
  P['admin.users'] = {
    title: 'المستخدمون',
    render(c) {
      const S = c.S, q = uq.trim().toLowerCase();
      const cs = S.customers.filter((x) => !q || (x.name + x.phone + x.email).toLowerCase().includes(q));
      const es = S.engineers.filter((x) => !q || (x.name + x.phone + x.email).toLowerCase().includes(q));
      return `${TF.head('المستخدمون', 'العملاء والمهندسون على المنصة. المشرف لا يتصرف نيابة عن أي مستخدم.')}${tabs([['customers', 'العملاء'], ['engineers', 'المهندسون']], ut, 'utab', { customers: S.customers.length, engineers: S.engineers.length })}
      <div class="input-wrap mb" style="max-width:360px">${ic('search')}<input class="input input--icon" data-live="uq" value="${esc(uq)}" placeholder="بحث بالاسم أو الهاتف أو البريد" aria-label="بحث"></div>
      ${ut === 'customers' ? (cs.length ? table(['العميل', 'الهاتف', 'الطلبات', 'مشتريات المتجر', 'الحالة', ''], cs.map((x) => [`<div class="row">${avatar(x.name, 'avatar--sm')}<div><b>${esc(x.name)}</b><div class="muted xs ltr">${esc(x.email)}</div></div></div>`, TF.phone(x.phone), `<span class="num">${S.requests.filter((r) => r.customerId === x.id).length}</span>`, `<span class="num">${S.orders.filter((o) => o.customerId === x.id && o.status !== 'AWAITING_PAYMENT').length}</span>`, x.account === 'SUSPENDED' ? '<span class="chip chip--bad">موقوف</span>' : '<span class="chip chip--ok">نشط</span>', x.account === 'SUSPENDED' ? `<button class="btn btn--solid btn--sm" data-act="cu-react" data-id="${x.id}">إعادة التفعيل</button>` : `<button class="btn btn--ghost btn--sm" data-act="cu-susp" data-id="${x.id}">${ic('ban')} إيقاف</button>`])) : U.empty('search', 'لا نتائج', 'غيّر كلمات البحث.'))
        : (es.length ? table(['المهندس', 'الهاتف', 'التوثيق', 'الحساب', 'المتجر', ''], es.map((x) => { const sh = S.shops.find((s) => s.ownerId === x.id); return [`<div class="row">${avatar(x.name, 'avatar--sm')}<div><b>${esc(x.name)}</b><div class="muted xs">${x.services.map((s) => L.SERVICES[s].name).join('، ')}</div></div></div>`, TF.phone(x.phone), `<span class="chip chip--${x.verification === 'VERIFIED' ? 'ok' : x.verification === 'PENDING' ? 'warn' : 'bad'}">${L.VERIF[x.verification]}</span>`, `<span class="chip ${x.account === 'ACTIVE' ? '' : 'chip--bad'}">${L.ACCOUNT[x.account]}</span>`, sh ? C.chip(C.SHOP_ST, sh.status) : '—', '<a href="engineers.html">إدارة التوثيق والحساب</a>']; })) : U.empty('search', 'لا نتائج', 'غيّر كلمات البحث.'))}
      ${sim('إيقاف حساب عميل يمنعه من إنشاء طلبات جديدة فقط ولا يلغي طلباته الجارية. سياسة التعامل مع الطلبات الجارية عند الإيقاف قرار مفتوح.')}`;
    },
  };
  TF.on('utab', (el) => { ut = el.dataset.t; TF.refresh(); });
  TF.on('live:uq', (el) => { uq = el.value; TF.refresh(); const n = document.querySelector('[data-live="uq"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
  TF.on('cu-susp', async (el) => { const v = await U.confirm({ title: 'إيقاف حساب العميل؟', body: 'لن يتمكن من إنشاء طلبات أو مشتريات جديدة حتى تعيد تفعيله.', ok: 'إيقاف', danger: true }); if (v) U.done(A.setCustomerAccount(el.dataset.id, 'SUSPENDED'), 'تم إيقاف الحساب'); });
  TF.on('cu-react', (el) => U.done(A.setCustomerAccount(el.dataset.id, 'ACTIVE'), 'تمت إعادة التفعيل'));

  /* =============================================================== المتاجر */
  let st = 'PENDING';
  const STABS = [['PENDING', 'قيد المراجعة'], ['APPROVED', 'معتمدة'], ['REJECTED', 'مرفوضة'], ['SUSPENDED', 'موقوفة']];
  P['admin.shops'] = {
    title: 'المتاجر',
    render(c) {
      const S = c.S, list = S.shops.filter((s) => s.status === st), cnt = {};
      STABS.forEach(([k]) => (cnt[k] = S.shops.filter((s) => s.status === k).length));
      return `${TF.head('المتاجر', 'اعتماد متاجر المهندسين ومراقبة حالتها.')}${tabs(STABS, st, 'stab', cnt)}
      ${list.length ? table(['المتجر', 'المالك', 'المدينة', 'المنتجات', 'الطلبات', 'الحالة', ''], list.map((s) => [`<b>${esc(s.name)}</b><div class="muted xs">${dt(s.createdAt)}</div>`, esc(ename(s.ownerId)), esc(s.city), `<span class="num">${S.products.filter((p) => p.shopId === s.id).length}</span>`, `<span class="num">${S.orders.filter((o) => o.shopId === s.id).length}</span>`, C.chip(C.SHOP_ST, s.status), `<button class="btn btn--ghost btn--sm" data-act="shop-open" data-id="${s.id}">${s.status === 'PENDING' ? 'مراجعة' : 'عرض'}</button>`])) : U.empty('store', 'لا توجد متاجر في هذا القسم', 'تنتقل المتاجر هنا حسب حالتها.')}`;
    },
  };
  TF.on('stab', (el) => { st = el.dataset.t; TF.refresh(); });
  TF.on('shop-open', (el, e, c) => {
    const s = C.shop(el.dataset.id), prods = c.S.products.filter((p) => p.shopId === s.id), owner = c.S.engineers.find((x) => x.id === s.ownerId);
    const acts = s.status === 'PENDING' ? `<button class="btn btn--ok grow" data-act="shop-ok" data-id="${s.id}" ${owner.verification === 'VERIFIED' ? '' : 'disabled'}>${ic('check')} اعتماد المتجر</button><button class="btn btn--danger" data-act="shop-no" data-id="${s.id}">رفض</button>` : s.status === 'APPROVED' ? `<button class="btn btn--danger" data-act="shop-sus" data-id="${s.id}">${ic('ban')} إيقاف المتجر</button>` : s.status === 'SUSPENDED' ? `<button class="btn btn--solid" data-act="shop-ok" data-id="${s.id}">إعادة التفعيل</button>` : '<span class="muted sm">بانتظار تعديل المالك وإعادة الإرسال.</span>';
    U.sheet(`${U.head('متجر ' + s.name)}<div class="row between mb">${C.chip(C.SHOP_ST, s.status)}<span class="muted sm">${dt(s.createdAt)}</span></div><p class="muted">${esc(s.desc)}</p>
      <dl class="dl"><dt>المالك</dt><dd>${esc(owner.name)} <span class="chip chip--${owner.verification === 'VERIFIED' ? 'ok' : 'warn'}">${L.VERIF[owner.verification]}</span></dd><dt>الهاتف</dt><dd>${TF.phone(s.phone)}</dd><dt>المدينة</dt><dd>${esc(s.city)}</dd>${s.rejectReason ? `<dt>السبب المسجل</dt><dd>${esc(s.rejectReason)}</dd>` : ''}</dl>
      <h4 class="mt">المنتجات (${prods.length})</h4>${prods.length ? `<ul class="list">${prods.map((p) => `<li><span class="grow">${esc(p.name)}</span><span class="num">${money(p.price)}</span><span class="muted xs">${p.qty} قطعة</span></li>`).join('')}</ul>` : '<p class="muted sm">لا توجد منتجات بعد.</p>'}
      ${s.status === 'PENDING' && owner.verification !== 'VERIFIED' ? `<div class="note note--warn mt">${ic('info')}<span>لا يمكن اعتماد المتجر قبل توثيق حساب مالكه.</span></div>` : ''}<div class="row row--wrap mt">${acts}</div>`, { title: s.name, wide: true });
  });
  TF.on('shop-ok', (el) => U.done(A.approveShop(el.dataset.id), 'تم اعتماد المتجر', reload));
  TF.on('shop-no', async (el) => { const v = await U.confirm({ title: 'رفض المتجر؟', body: 'اذكر السبب ليتمكن المالك من التصحيح وإعادة الإرسال.', ok: 'رفض', danger: true, extra: reason('مثال: بيانات التواصل غير مكتملة') }); if (v) U.done(A.rejectShop(el.dataset.id, v.val), 'تم رفض المتجر', reload); });
  TF.on('shop-sus', async (el) => { const v = await U.confirm({ title: 'إيقاف المتجر؟', body: 'تختفي منتجاته من الكتالوج ولا يستطيع المالك تعديلها. الطلبات القائمة تستمر.', ok: 'إيقاف', danger: true, extra: reason('سبب الإيقاف') }); if (v) U.done(A.suspendShop(el.dataset.id, v.val), 'تم إيقاف المتجر', reload); });

  /* ============================================================== الخدمات */
  P['admin.services'] = {
    title: 'الخدمات',
    render(c) {
      const S = c.S;
      return `${TF.head('الخدمات', 'أنواع الأعمال داخل كل خدمة وإتاحتها للعملاء.')}<div class="grid g2 g2--stack" style="align-items:start">${Object.entries(L.SERVICES).map(([k, v]) => { const subs = C.subs(k); return card(`${v.name}`, `<label class="row between"><span>متاحة للعملاء</span><span class="switch"><input type="checkbox" data-change="svc" value="${k}" ${S.settings.services[k] ? 'checked' : ''} aria-label="${v.name}"><span></span></span></label><ul class="list">${subs.map((n) => `<li><span class="grow">${esc(n)}</span><span class="muted xs">${S.requests.filter((r) => r.service === k && r.sub === n).length} طلب</span><button class="iconbtn" data-act="sub-del" data-k="${k}" data-n="${esc(n)}" aria-label="حذف ${esc(n)}">${ic('trash-2')}</button></li>`).join('')}</ul><form class="row" data-form="sub-add" data-k="${k}"><input class="input grow" name="n" placeholder="نوع عمل جديد" aria-label="نوع عمل جديد في ${v.name}"><button class="btn btn--solid">${ic('plus')} إضافة</button></form><div id="se-${k}" class="err" role="alert"></div>`, v.icon); }).join('')}</div>${sim('حذف نوع عمل لا يؤثر على الطلبات القائمة. إيقاف خدمة يخفيها من الطلبات الجديدة فقط.')}`;
    },
  };
  TF.on('form:sub-add', (f) => { const r = A.addSub(f.dataset.k, f.n.value); if (!r.ok) { $('#se-' + f.dataset.k).textContent = r.msg; return; } U.done(r, 'تمت الإضافة'); });
  TF.on('sub-del', async (el) => { const v = await U.confirm({ title: 'حذف نوع العمل؟', body: `«${esc(el.dataset.n)}» لن يظهر في الطلبات الجديدة. الطلبات القائمة لا تتأثر.`, ok: 'حذف', danger: true }); if (v) U.done(A.removeSub(el.dataset.k, el.dataset.n), 'تم الحذف'); });

  /* ============================================================== النزاعات */
  let dtab = 'open';
  const DTABS = [['open', 'مفتوحة'], ['review', 'قيد المراجعة'], ['done', 'محلولة'], ['all', 'الكل']];
  const dmatch = (d, t) => t === 'all' || (t === 'open' && d.status === 'OPEN') || (t === 'review' && d.status === 'IN_REVIEW') || (t === 'done' && d.status === 'RESOLVED');
  P['admin.disputes'] = {
    title: 'النزاعات',
    render(c) {
      const all = c.S.disputes, list = all.filter((d) => dmatch(d, dtab)), cnt = {};
      DTABS.forEach(([k]) => (cnt[k] = all.filter((d) => dmatch(d, k)).length));
      return `${TF.head('النزاعات', 'بلاغات المشاكل وعدم الحضور وخلافات العروض الإضافية.')}${tabs(DTABS, dtab, 'dtab', cnt)}
      ${list.length ? table(['البلاغ', 'النوع', 'الطلب', 'من', 'التاريخ', 'الحالة', ''], list.map((d) => [`<b class="ltr">${d.id}</b>`, C.DISPUTE_KIND[d.kind], `<a href="requests.html?r=${d.requestId}">${d.requestId}</a>`, d.by === 'customer' ? 'العميل' : 'المهندس', dt(d.createdAt), C.chip(C.DISPUTE_ST, d.status), `<button class="btn btn--${d.status === 'RESOLVED' ? 'ghost' : 'solid'} btn--sm" data-act="dis-open" data-id="${d.id}">${d.status === 'RESOLVED' ? 'عرض' : 'مراجعة'}</button>`])) : U.empty('scale', 'لا توجد بلاغات هنا', 'تظهر البلاغات عندما يفتحها العملاء أو المهندسون.')}`;
    },
  };
  TF.on('dtab', (el) => { dtab = el.dataset.t; TF.refresh(); });
  TF.on('dis-open', (el, e, c) => {
    const d = c.S.disputes.find((x) => x.id === el.dataset.id), r = TF.req(d.requestId), pi = TF.payInfo(r), acts = C.disputeActions(d), msgs = C.chat(r.id);
    let body = '';
    if (d.status === 'OPEN') body = `<div class="note">${ic('info')}<span>ابدأ المراجعة لتأخذ البلاغ وتظهر حالته للأطراف.</span></div><button class="btn btn--primary" style="align-self:flex-start" data-act="dis-start" data-id="${d.id}">بدء المراجعة</button>`;
    else if (d.status === 'IN_REVIEW') body = `<form class="stack" data-form="dis-resolve" data-id="${d.id}" novalidate><h4>قرار الإدارة</h4>${acts.map(([k, t], i) => `<label class="choice"><input type="radio" name="action" value="${k}" ${i === 0 ? 'checked' : ''}> ${t}</label>`).join('')}<div class="field" id="dis-amt" hidden><label for="da">مبلغ الاسترداد (المتبقي القابل للاسترداد ${moneyTxt(pi.paid)})</label><input class="input" id="da" name="amount" type="number" min="1" max="${pi.paid}" step="any"></div><div class="field"><label for="dn">سبب القرار (يصل للطرفين)</label><textarea class="textarea" id="dn" name="note" rows="3" placeholder="اكتب القرار وسببه"></textarea></div><div id="dis-err" class="err" role="alert"></div><button class="btn btn--primary">اعتماد القرار</button></form>`;
    else body = `<div class="note note--ok">${ic('check')}<span><b>${esc(d.resolution.label)}</b> — ${esc(d.resolution.note)}<br><span class="muted xs">${esc(d.resolution.by)} · ${when(d.resolution.at)}</span></span></div>`;
    U.sheet(`${U.head('بلاغ ' + d.id)}<div class="row between mb">${C.chip(C.DISPUTE_ST, d.status)}<span class="muted sm">${C.DISPUTE_KIND[d.kind]}</span></div>
      <blockquote class="note note--warn" style="margin:0">${ic('triangle-alert')}<span>«${esc(d.text)}» — ${d.by === 'customer' ? 'العميل' : 'المهندس'} · ${when(d.createdAt)}</span></blockquote>
      <dl class="dl mt"><dt>الطلب</dt><dd><a href="requests.html?r=${r.id}">${r.id}</a> — ${esc(r.sub)}</dd><dt>العميل</dt><dd>${esc(cname(r.customerId))}</dd><dt>المهندس</dt><dd>${esc(ename(r.engineerId))}</dd><dt>الحالة</dt><dd>${TF.chip(r.status, 'admin')}</dd><dt>المدفوع</dt><dd>${pi.total ? `${moneyTxt(pi.paid)} من ${moneyTxt(pi.total)}${pi.refunded ? ` (مسترد ${moneyTxt(pi.refunded)})` : ''}` : '—'}</dd></dl>
      ${msgs.length ? `<h4 class="mt">محادثة الطلب (للاطلاع)</h4><div class="chat" tabindex="0" aria-label="محادثة الطلب">${msgs.map((m) => `<div class="msg"><div>${esc(m.text)}</div><small>${m.from === 'customer' ? 'العميل' : 'المهندس'} · ${when(m.t)}</small></div>`).join('')}</div>` : ''}
      <h4 class="mt">سجل البلاغ</h4><ul class="list">${d.events.map((x) => `<li><span class="grow">${esc(x.text)}</span><span class="muted xs">${when(x.t)}</span></li>`).join('')}</ul><div class="mt stack">${body}</div>`, { title: 'بلاغ', wide: true, focus: false });
    const f = $('[data-form="dis-resolve"]');
    if (f) { const sync = () => { $('#dis-amt').hidden = f.action.value !== 'REFUND'; }; f.addEventListener('change', sync); sync(); }
  });
  TF.on('dis-start', (el) => U.done(A.startReview(el.dataset.id), 'بدأت مراجعة البلاغ', () => { U.close(); dtab = 'review'; TF.refresh(); const b = document.querySelector(`[data-act="dis-open"][data-id="${el.dataset.id}"]`); if (b) b.click(); }));
  TF.on('form:dis-resolve', (f) => { const r = A.resolveDispute(f.dataset.id, { action: f.action.value, note: f.note.value, amount: f.amount ? f.amount.value : 0 }); if (!r.ok) { $('#dis-err').textContent = r.msg; return; } U.done(r, 'تم اعتماد القرار وإخطار الطرفين', reload); });

  /* ============================================================== التقييمات */
  let vt = 'visible';
  P['admin.reviews'] = {
    title: 'التقييمات',
    render(c) {
      const all = c.S.reviews, list = all.filter((v) => (vt === 'hidden' ? v.hidden : !v.hidden));
      return `${TF.head('التقييمات', 'إخفاء التقييمات المخالفة مع تسجيل السبب. الإخفاء يُحدّث متوسط تقييم المهندس.')}${tabs([['visible', 'ظاهرة'], ['hidden', 'مخفية']], vt, 'vtab', { visible: all.filter((v) => !v.hidden).length, hidden: all.filter((v) => v.hidden).length })}
      ${list.length ? table(['المهندس', 'التقييم', 'التعليق', 'العميل', 'التاريخ', ''], list.map((v) => [esc(ename(v.eid)), `<span class="num">${stars ? stars(v.stars) : v.stars}</span>`, esc(v.text) + (v.hidden ? `<div class="muted xs">سبب الإخفاء: ${esc(v.hideReason)}</div>` : ''), esc(v.name), dt(v.t), v.hidden ? `<button class="btn btn--ghost btn--sm" data-act="rv-show" data-id="${v.id}">إعادة إظهار</button>` : `<button class="btn btn--ghost btn--sm" data-act="rv-hide" data-id="${v.id}">إخفاء</button>`])) : U.empty('star', 'لا توجد تقييمات هنا', vt === 'hidden' ? 'لم تُخفِ أي تقييم.' : 'ستظهر التقييمات بعد اكتمال الطلبات.')}`;
    },
  };
  TF.on('vtab', (el) => { vt = el.dataset.t; TF.refresh(); });
  TF.on('rv-hide', async (el) => { const v = await U.confirm({ title: 'إخفاء التقييم؟', body: 'يختفي من ملف المهندس ويُعاد حساب متوسط تقييمه. اذكر السبب.', ok: 'إخفاء', danger: true, extra: reason('مثال: لغة مسيئة') }); if (v) U.done(A.hideReview(el.dataset.id, v.val), 'تم إخفاء التقييم'); });
  TF.on('rv-show', (el) => U.done(A.restoreReview(el.dataset.id), 'أُعيد إظهار التقييم'));

  /* ============================================================ الاستردادات */
  let rft = 'PENDING_REVIEW';
  const RTABS = [['PENDING_REVIEW', 'بانتظار القرار'], ['REFUNDED', 'تم الاسترداد'], ['REJECTED', 'مرفوضة'], ['all', 'الكل']];
  P['admin.refunds'] = {
    title: 'الاستردادات',
    render(c) {
      const all = c.S.refunds, list = all.filter((x) => rft === 'all' || x.status === rft), cnt = {};
      RTABS.forEach(([k]) => (cnt[k] = all.filter((x) => k === 'all' || x.status === k).length));
      return `${TF.head('الاستردادات', 'لا يُعاد أي مبلغ دون قرار من الإدارة، ولا يتجاوز المتبقي القابل للاسترداد.')}${tabs(RTABS, rft, 'rtab', cnt)}
      ${list.length ? table(['الاسترداد', 'النوع', 'المرجع', 'العميل', 'المطلوب', 'الحالة', ''], list.map((x) => { const e = entityOf(x); return [`<b class="ltr">${x.id}</b><div class="muted xs">${dt(x.createdAt)}</div>`, C.REFUND_KIND[x.kind], (x.type === 'service' ? `<a href="requests.html?r=${x.ref}">${x.ref}</a>` : `<a href="#" data-act="ord-open" data-id="${x.ref}">${x.ref}</a>`), esc(cname(e.customerId)), money(x.status === 'REFUNDED' ? x.amountRefunded : x.requested), C.chip(C.REFUND_ST, x.status), `<button class="btn btn--${x.status === 'PENDING_REVIEW' ? 'solid' : 'ghost'} btn--sm" data-act="rf-open" data-id="${x.id}">${x.status === 'PENDING_REVIEW' ? 'قرار' : 'عرض'}</button>`]; })) : U.empty('refresh-cw', 'لا توجد استردادات هنا', 'تظهر الطلبات عند الإلغاء بعد الدفع الإلكتروني أو الإرجاع أو قرار نزاع.')}${sim('تنفيذ الاسترداد على البوابة محاكاة: الموافقة تسجّل القرار في النموذج دون تحويل أموال، ورسوم البوابة غير المستردة من المزوّد تتحملها المنصة ولا تُخصم من العميل أو المزوّد.')}`;
    },
  };
  TF.on('rtab', (el) => { rft = el.dataset.t; TF.refresh(); });
  TF.on('rf-open', (el, e, c) => {
    const x = c.S.refunds.find((q) => q.id === el.dataset.id), ent = entityOf(x), left = C.remaining(x), pend = x.status === 'PENDING_REVIEW';
    U.sheet(`${U.head('استرداد ' + x.id)}<div class="row between mb">${C.chip(C.REFUND_ST, x.status)}<span class="muted sm">${C.REFUND_KIND[x.kind]}</span></div>
      <dl class="dl"><dt>المرجع</dt><dd>${x.type === 'service' ? 'طلب خدمة' : 'طلب متجر'} <b class="ltr">${x.ref}</b></dd><dt>العميل</dt><dd>${esc(cname(ent.customerId))}</dd><dt>السبب</dt><dd>${esc(x.reason)}</dd><dt>المطلوب</dt><dd>${moneyTxt(x.requested)}${x.shipPart ? ` <span class="muted xs">(منها شحن ${moneyTxt(x.shipPart)} يتحمله المتجر)</span>` : ''}</dd>${x.cause ? `<dt>سبب الإرجاع</dt><dd>${x.cause === 'DEFECTIVE' ? 'تالف أو مختلف عن الوصف' : 'تغيير رأي'}</dd>` : ''}${x.type === 'order' && ent.returnReq ? `<dt>مرحلة المرتجع</dt><dd>${{ REQUESTED: 'بانتظار استلام المتجر', RECEIVED: 'استلمه المتجر وقيد الفحص', INSPECTED: 'تم الفحص: ' + ({ RESTOCKED: 'عاد للمخزون', DAMAGED: 'تالف', REJECTED: 'رفضه المتجر' }[ent.returnReq.outcome] || '') + (ent.returnReq.inspection ? ' — ' + esc(ent.returnReq.inspection.note) : '') }[ent.returnReq.stage || 'REQUESTED']}</dd>` : ''}${x.fee ? `<dt>رسوم إلغاء محجوزة</dt><dd>${moneyTxt(x.fee)}</dd>` : ''}<dt>المدفوع</dt><dd>${moneyTxt(ent.payment.paid)}</dd><dt>المسترد سابقًا</dt><dd>${moneyTxt(ent.payment.refunded || 0)}</dd><dt>المتبقي القابل للاسترداد</dt><dd><b>${moneyTxt(left)}</b></dd>${!pend ? `<dt>القرار</dt><dd>${esc(x.note) || '—'} <span class="muted xs">(${esc(x.decidedBy)} · ${x.decidedAt ? when(x.decidedAt) : ''})</span></dd>` : ''}</dl>
      ${pend ? `<form class="stack mt" data-form="rf-ok" data-id="${x.id}" novalidate><div class="field"><label for="ra">مبلغ الاسترداد</label><input class="input" id="ra" name="amount" type="number" min="1" max="${left}" step="any" value="${Math.min(x.requested, left)}"><span class="hint">يمكن تعديل المبلغ بشرط ذكر السبب، ولا يتجاوز ${moneyTxt(left)}.</span></div><div class="field"><label for="rn">ملاحظة القرار</label><textarea class="textarea" id="rn" name="note" rows="2"></textarea></div><div id="rf-err" class="err" role="alert"></div><div class="row row--wrap"><button class="btn btn--ok grow">الموافقة على الاسترداد</button><button type="button" class="btn btn--danger" data-act="rf-no" data-id="${x.id}">رفض</button></div></form>` : ''}`, { title: 'استرداد', focus: false });
  });
  TF.on('form:rf-ok', (f) => { const r = A.approveRefund(f.dataset.id, f.amount.value, f.note.value); if (!r.ok) { $('#rf-err').textContent = r.msg; return; } U.done(r, 'تمت الموافقة على الاسترداد', reload); });
  TF.on('rf-no', async (el) => { const v = await U.confirm({ title: 'رفض طلب الاسترداد؟', body: 'يصل السبب للعميل.', ok: 'رفض', danger: true, extra: reason('سبب الرفض') }); if (v) U.done(A.rejectRefund(el.dataset.id, v.val), 'تم رفض الاسترداد', reload); });

  /* ============================================================ طلبات المتجر */
  let ot = 'all', oq = '';
  const OT = [['all', 'الكل', null], ['pay', 'بانتظار الدفع', ['AWAITING_PAYMENT']], ['run', 'نشطة', ['NEW', 'PREPARING', 'SHIPPED']], ['done', 'مكتملة', ['DELIVERED']], ['off', 'ملغاة ومرتجعة', ['CANCELLED', 'RETURNED']]];
  P['admin.orders'] = {
    title: 'طلبات المتجر',
    render(c) {
      const all = c.S.orders.slice().sort((a, b) => b.createdAt - a.createdAt), t = OT.find((x) => x[0] === ot), cnt = {};
      OT.forEach(([k, , s]) => (cnt[k] = all.filter((o) => !s || s.includes(o.status)).length));
      const list = all.filter((o) => (!t[2] || t[2].includes(o.status)) && (!oq || (o.id + (C.shop(o.shopId) || {}).name + cname(o.customerId)).includes(oq)));
      return `${TF.head('طلبات المتجر', 'متابعة طلبات المتاجر. المشرف يلغي فقط عند الضرورة، وإدارة الطلب من اختصاص المتجر.')}${tabs(OT.map(([k, n]) => [k, n]), ot, 'otab2', cnt)}<div class="input-wrap mb" style="max-width:340px">${ic('search')}<input class="input input--icon" data-live="oq" value="${esc(oq)}" placeholder="رقم الطلب أو المتجر أو العميل" aria-label="بحث"></div>
      ${list.length ? table(['الطلب', 'المتجر', 'العميل', 'التاريخ', 'الإجمالي', 'الحالة', 'الدفع', ''], list.map((o) => [`<b class="ltr">${o.id}</b>`, esc(C.shop(o.shopId).name), esc(cname(o.customerId)), dt(o.createdAt), money(o.total), C.chip(C.ORDER_ST, o.status), payChip(o), `<button class="btn btn--ghost btn--sm" data-act="ord-open" data-id="${o.id}">عرض</button>`])) : U.empty('package', 'لا توجد طلبات هنا', 'غيّر الفلتر أو البحث.')}`;
    },
  };
  TF.on('otab2', (el) => { ot = el.dataset.t; TF.refresh(); });
  TF.on('live:oq', (el) => { oq = el.value.trim(); TF.refresh(); const n = document.querySelector('[data-live="oq"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
  TF.on('ord-open', (el, e, c) => {
    if (e && e.preventDefault) e.preventDefault();
    const o = C.order(el.dataset.id), s = C.shop(o.shopId), rfs = C.refundOf('order', o.id), cancellable = ['AWAITING_PAYMENT', 'NEW', 'PREPARING'].includes(o.status);
    U.sheet(`${U.head('طلب ' + o.id)}<div class="row between mb">${C.chip(C.ORDER_ST, o.status)}${payChip(o)}</div>
      <dl class="dl"><dt>المتجر</dt><dd>${esc(s.name)}</dd><dt>العميل</dt><dd>${esc(o.address.name)} — ${TF.phone(o.address.phone)}</dd><dt>العنوان</dt><dd>${esc(o.address.text)}</dd><dt>الدفع</dt><dd>${o.method === 'COD' ? 'عند الاستلام' : 'إلكتروني'}</dd>${o.tracking ? `<dt>الشحن</dt><dd>${esc(o.carrier)} — <span class="ltr">${esc(o.tracking)}</span></dd>` : ''}${o.cancelReason ? `<dt>سبب الإلغاء</dt><dd>${esc(o.cancelReason)}</dd>` : ''}</dl>
      <h4 class="mt">المنتجات</h4>${table(['المنتج', 'الكمية', 'الإجمالي'], o.items.map((i) => [esc(i.name), `<span class="num">${i.qty}</span>`, money(i.price * i.qty)]))}<div class="row between mt"><span>الشحن ${money(o.shipping)}</span><b>الإجمالي ${money(o.total)}</b></div>
      ${rfs.length ? `<h4 class="mt">الاستردادات</h4><ul class="list">${rfs.map((x) => `<li><span class="grow">${x.id} · ${C.REFUND_KIND[x.kind]}</span>${C.chip(C.REFUND_ST, x.status)}</li>`).join('')}</ul>` : ''}
      <h4 class="mt">السجل</h4><ul class="list">${o.events.map((x) => `<li><span class="grow">${esc(x.text)}</span><span class="muted xs">${when(x.t)}</span></li>`).join('')}</ul>${o.method === 'COD' && ['DELIVERED', 'RETURNED'].includes(o.status) ? `<div class="note ${o.codCollected ? 'note--ok' : 'note--warn'} mt">${ic(o.codCollected ? 'check' : 'hourglass')}<span>${o.codCollected ? 'تم تأكيد وصول التحصيل — ' + when(o.codCollected.at) : 'بانتظار تأكيد وصول مبلغ التحصيل للمنصة (التسليم وحده لا يكفي لدخول التسوية).'}</span></div>${o.codCollected ? '' : `<button class="btn btn--primary mt" data-act="ord-collect" data-id="${o.id}">تأكيد وصول التحصيل ${moneyTxt(o.payment.paid)}</button>`}` : ''}${cancellable ? `<button class="btn btn--danger mt" data-act="ord-cancel" data-id="${o.id}">إلغاء الطلب من الإدارة</button>` : ''}`, { title: 'طلب ' + o.id, wide: true, focus: false });
  });
  TF.on('ord-collect', async (el) => { const v = await U.confirm({ title: 'تأكيد وصول التحصيل؟', body: 'أكّد فقط بعد وصول المبلغ فعليا للمنصة أو للجهة المسؤولة عن تحصيله. بعدها يدخل مستحق المتجر في دورة التسوية.', ok: 'تأكيد' }); if (v) U.done(A.confirmCollection(el.dataset.id), 'تم تأكيد وصول التحصيل', reload); });
  TF.on('ord-cancel', async (el) => { const v = await U.confirm({ title: 'إلغاء الطلب من الإدارة؟', body: 'تعود الكميات للمخزون، ويُنشأ طلب استرداد إن كان مدفوعًا.', ok: 'إلغاء الطلب', danger: true, extra: reason('سبب الإلغاء') }); if (v) U.done(A.adminCancelOrder(el.dataset.id, v.val), 'تم إلغاء الطلب', reload); });

  /* ============================================================ سجل النشاط */
  let aq = '';
  P['admin.audit'] = {
    title: 'سجل النشاط',
    render(c) {
      const q = aq.trim(), list = c.S.audit.filter((a) => !q || (a.action + a.target + a.note + a.actor).includes(q));
      return `${TF.head('سجل النشاط', 'كل القرارات الإدارية الحساسة بتاريخها ومنفذها. لا يمكن تعديل السجل.')}<div class="input-wrap mb" style="max-width:340px">${ic('search')}<input class="input input--icon" data-live="aq" value="${esc(aq)}" placeholder="بحث في السجل" aria-label="بحث"></div>
      ${list.length ? table(['الوقت', 'المنفذ', 'الإجراء', 'الهدف', 'تفاصيل'], list.map((a) => [when(a.t), esc(a.actor), `<b>${esc(a.action)}</b>`, esc(a.target), esc(a.note) || '—'])) : U.empty('history', 'لا توجد سجلات', 'تظهر هنا القرارات الإدارية فور تنفيذها.')}${sim('السجل هنا محفوظ في المتصفح لأغراض النموذج. في النظام الفعلي يُحفظ في الخادم ولا يُحذف.')}`;
    },
  };
  TF.on('live:aq', (el) => { aq = el.value; TF.refresh(); const n = document.querySelector('[data-live="aq"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });

  P['admin.notifications'] = TF.notifPage('admin');

  /* ================================================================ الماليات */
  let ft = 'overview';
  const FT = [['overview', 'نظرة عامة'], ['balances', 'أرصدة المزوّدين'], ['ledger', 'السجل المالي'], ['settings', 'الرسوم والإعدادات']];
  P['admin.finance'] = {
    title: 'الماليات',
    render(c) {
      const S = c.S, pl = F.platform();
      let body = '';
      if (ft === 'overview') {
        const pend = S.requests.filter((r) => r.status === 'COMPLETED' && TF.payInfo(r).due > 0);
        body = `<div class="kpis mb">${TF.stat('إجمالي المحصّل', money(pl.gross), 'قبل الاستردادات')}${TF.stat('المسترد', money(pl.refunded), pl.pendingRefunds ? `${moneyTxt(pl.pendingRefunds)} بانتظار قرارك` : '', pl.pendingRefunds ? 'kpi--warn' : '')}${TF.stat('عمولة المنصة', money(pl.commission), `منها ${moneyTxt(pl.commissionDue)} مستحقة على مزوّدين`, 'kpi--accent')}${TF.stat('إيراد المنصة بعد رسوم البوابة', money(pl.revenue), 'توضيحي')}</div>
        <div class="grid g2 g2--stack" style="align-items:start">${card('أين يذهب المبلغ المحصّل؟', `<div class="row between"><span>صافي بعد الاسترداد</span><b>${money(pl.net)}</b></div><div class="row between"><span>حصة المزوّدين (مهندسون ومتاجر)</span><b>${money(pl.provider)}</b></div><div class="row between"><span>عمولة المنصة</span><b>${money(pl.commission)}</b></div><div class="row between"><span>رسوم الشحن (تمر للشحن)</span><b>${money(pl.ship)}</b></div><div class="divider"></div><div class="row between muted sm"><span>رسوم البوابة المقدّرة ${S.settings.gatewayPct}%</span><span>− ${money(pl.fee)}</span></div>${sim('إيراد المنصة منفصل عن أرباح المزوّدين. كل الأرقام تُحسب من الطلبات والاستردادات والتسويات ولا تُخزَّن منفصلة.')}`, 'wallet')}
        ${card('نقد بانتظار تأكيد المهندس', pend.length ? `<ul class="list">${pend.map((r) => `<li><a class="grow" href="requests.html?r=${r.id}">${r.id} — ${esc(r.sub)}</a><b>${money(TF.payInfo(r).due)}</b></li>`).join('')}</ul>` : '<p class="muted">لا توجد مبالغ نقدية معلّقة.</p>', 'banknote')}</div>`;
      } else if (ft === 'balances') {
        const parties = [...S.engineers.filter((e) => F.balance('engineer', e.id).rows.length || S.settlements.some((x) => x.partyId === e.id)).map((e) => ['engineer', e.id, e.name]), ...S.shops.filter((s) => F.balance('shop', s.id).rows.length).map((s) => ['shop', s.id, s.name])];
        body = `${parties.length ? table(['الطرف', 'النوع', 'قيد التحصيل', 'متاح', 'بانتظار تأكيد تحصيل COD', 'عمولة نقد مستحقة (مديونية)', 'احتياطي استردادات', 'تمت تسويته', 'القابل للتسوية', ''], parties.map(([p, id, n]) => { const b = F.balance(p, id); return [`<b>${esc(n)}</b>${b.debt && C.overDebt(id) ? ' <span class="chip chip--bad">تجاوز حد المديونية</span>' : ''}`, p === 'engineer' ? 'مهندس' : 'متجر', money(b.pending), money(b.available), money(b.awaitingCollection), money(b.cashDue), money(b.reserve), money(b.settled), `<b>${money(b.payable)}</b>`, `<button class="btn btn--${b.payable > 0 ? 'solid' : 'ghost'} btn--sm" data-act="settle" data-p="${p}" data-id="${id}" ${b.payable > 0 ? '' : 'disabled'}>تسوية</button>`]; })) : U.empty('wallet', 'لا توجد أرصدة', 'تظهر الأرصدة بعد أول دفعة.')}
        <div class="card mt stack"><div class="card__title">${ic('history')} التسويات المسجلة</div>${S.settlements.length ? table(['الرقم', 'الطرف', 'المبلغ', 'التاريخ', 'ملاحظة'], S.settlements.map((x) => [`<b class="ltr">${x.id}</b>`, esc(C.partyName(x.party, x.partyId)), money(x.amount), dt(x.t), esc(x.note) || '—'])) : '<p class="muted">لا توجد تسويات.</p>'}</div><div class="note mt">${ic('calendar')}<span>إغلاق التسوية الأسبوعي: <b>كل سبت</b> — القادم ${dt(C.nextClose())}. التحويل بعد اعتماد المشرف، وما لم يكتمل ينتقل للدورة التالية.</span></div>${sim('«قيد التحصيل»: العمل أو التسليم لم يكتمل. «متاح»: اكتمل (وللـCOD بعد تأكيد التحصيل). عمولة النقد تُسجَّل مديونية على المزوّد ولا تُصفَّر إلا بتسوية فعلية. الاحتياطي يحجز مبلغ الاستردادات المعلقة. التسوية هنا تسجيل في النموذج دون تحويل فعلي.')}`;
      } else if (ft === 'ledger') {
        const lg = F.ledger();
        body = `<div class="row between mb"><span class="muted sm">${lg.length} قيدًا مشتقًا من الطلبات والاستردادات والتسويات</span><button class="btn btn--ghost btn--sm" data-act="lg-export">${ic('download')} تصدير CSV</button></div>${table(['الوقت', 'النوع', 'المرجع', 'تفاصيل', 'المبلغ'], lg.map((x) => [when(x.t), x.kind, `<span class="ltr">${esc(x.ref)}</span>`, esc(x.note), `<b class="num ltr" style="color:var(--${x.amount < 0 ? 'bad' : 'ok'})">${x.amount < 0 ? '−' : ''}${num(Math.abs(x.amount))}</b>`]))}${sim('الإشارة السالبة: مبلغ يخرج أو يُخصم. القيد المحاسبي المزدوج الكامل خارج نطاق النموذج.')}`;
      } else {
        const s = S.settings;
        body = `<form class="card stack" data-form="fees" novalidate style="max-width:720px"><div class="row between"><h3>الرسوم والإعدادات المالية</h3>${simLabel}</div><p class="muted sm">القيم المعتمدة: عمولة موحدة 15% (نقدا وإلكترونيا)، مهلة رد 15 دقيقة، صلاحية عرض 48 ساعة. رسوم البوابة تتحملها المنصة وتُسجَّل منفصلة. حد المديونية ورسم الشحن ورسوم الإلغاء قيم توضيحية. تُثبَّت نسبة العمولة على الطلب فلا تتغير بأثر رجعي.</p>
        <div class="grid g2 g2--stack"><div class="field"><label for="f-cm">عمولة الخدمات %</label><input class="input" id="f-cm" name="commission" type="number" min="0" max="30" value="${s.commission}"></div><div class="field"><label for="f-sc">عمولة المتاجر %</label><input class="input" id="f-sc" name="shopCommission" type="number" min="0" max="30" value="${s.shopCommission}"></div><div class="field"><label for="f-gp">رسوم البوابة المقدّرة %</label><input class="input" id="f-gp" name="gatewayPct" type="number" min="0" max="10" step="0.1" value="${s.gatewayPct}"></div><div class="field"><label for="f-cf">رسوم الإلغاء بعد التأكيد (ج.م)</label><input class="input" id="f-cf" name="cancelFee" type="number" min="0" max="1000" value="${s.cancelFee}"><span class="hint">الافتراضي 0 — قرار مفتوح.</span></div><div class="field"><label for="f-sh">رسم الشحن لكل متجر (ج.م)</label><input class="input" id="f-sh" name="shipping" type="number" min="0" max="500" value="${s.shipping}"></div><div class="field"><label for="f-rd">مدة الإرجاع (يوم)</label><input class="input" id="f-rd" name="returnDays" type="number" min="0" max="60" step="1" value="${s.returnDays}"></div><div class="field"><label for="f-rm">مهلة رد المهندس (دقيقة)</label><input class="input" id="f-rm" name="responseMinutes" type="number" min="1" max="120" step="1" value="${s.responseMinutes}"></div><div class="field"><label for="f-qh">صلاحية عرض السعر (ساعة)</label><input class="input" id="f-qh" name="quoteHours" type="number" min="1" max="168" step="1" value="${s.quoteHours}"></div><div class="field"><label for="f-dl">حد مديونية العمولة النقدية (ج.م)</label><input class="input" id="f-dl" name="debtLimit" type="number" min="0" max="100000" value="${s.debtLimit}"><span class="hint">إذا تجاوزه المهندس لا يظهر في الترشيح. 0 = غير مفعّل (القيمة غير محسومة).</span></div></div>
        <div id="fees-err" class="err" role="alert"></div><button class="btn btn--solid" style="align-self:flex-start">حفظ الإعدادات</button><p class="hint">التغيير يسري على الطلبات الجديدة، ويُسجَّل في سجل النشاط.</p></form>`;
      }
      return `${TF.head('الماليات', 'إيراد المنصة وأرصدة المزوّدين والسجل المالي.')}${tabs(FT, ft, 'ftab')}${body}`;
    },
  };
  TF.on('ftab', (el) => { ft = el.dataset.t; TF.refresh(); });
  TF.on('settle', (el) => {
    const p = el.dataset.p, id = el.dataset.id, b = F.balance(p, id);
    U.sheet(`${U.head('تسوية ' + C.partyName(p, id))}<form class="stack" data-form="settle" data-p="${p}" data-id="${id}" novalidate><div class="note">${ic('info')}<span>القابل للتسوية: <b>${moneyTxt(b.payable)}</b> (المتاح ${moneyTxt(b.available)} − عمولة نقد ${moneyTxt(b.cashDue)} − مسوّى ${moneyTxt(b.settled)} − احتياطي ${moneyTxt(b.reserve)}).</span></div><div class="field"><label for="sa">مبلغ التسوية</label><input class="input" id="sa" name="amount" type="number" min="1" max="${b.payable}" step="any" value="${b.payable}"></div><div class="field"><label for="sn2">ملاحظة</label><input class="input" id="sn2" name="note" placeholder="مثال: تحويل بنكي أسبوعي"></div><div id="se" class="err" role="alert"></div><button class="btn btn--primary btn--block">تسجيل التسوية</button>${sim('تسجيل فقط — لا يتم تحويل أموال في النموذج.')}</form>`, { title: 'تسوية', focus: false });
  });
  TF.on('form:settle', (f) => { const r = A.createSettlement(f.dataset.p, f.dataset.id, f.amount.value, f.note.value); if (!r.ok) { $('#se').textContent = r.msg; return; } U.done(r, 'تم تسجيل التسوية', reload); });
  TF.on('form:fees', (f) => {
    const cm = Number(f.commission.value);
    if (!(cm >= 0 && cm <= 30)) { $('#fees-err').textContent = 'عمولة الخدمات بين 0 و30%.'; return; }
    const r = A.saveFees({ gatewayPct: f.gatewayPct.value, shopCommission: f.shopCommission.value, cancelFee: f.cancelFee.value, shipping: f.shipping.value, returnDays: f.returnDays.value, responseMinutes: f.responseMinutes.value, quoteHours: f.quoteHours.value, debtLimit: f.debtLimit.value });
    if (!r.ok) { $('#fees-err').textContent = r.msg; return; }
    U.done(A.saveSettings({ commission: cm }), 'تم حفظ الإعدادات');
  });
  TF.on('lg-export', () => {
    const rows = [['الوقت', 'النوع', 'المرجع', 'التفاصيل', 'المبلغ'], ...F.ledger().map((x) => [new Date(x.t).toISOString(), x.kind, x.ref, x.note, x.amount])];
    const b = new Blob(['﻿' + rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'ledger.csv'; document.body.appendChild(a); a.click(); a.remove();
    U.toast('تم تنزيل السجل المالي', 'ok');
  });
})();
